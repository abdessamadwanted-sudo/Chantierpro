"""Construit la candidate graphique à partir du paquet OTA publié et vérifié."""

import hashlib
import json
import re
import sys
from copy import copy
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
BASE_VERSION = "1.0.350"
BASE_ZIP_SHA256 = "3dee1f745b7d7ea9aef37f81f7fd1e198970cd6f60cadff6acce598957efc440"
WEB_FILES = ("js/app.js", "js/plantrack.js", "js/siteteam.js", "js/studio.js",
             "js/ui.js", "js/viewer.js", "styles.css")


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def metrics(archive):
    return {
        "files": sum(not entry.is_dir() for entry in archive.infolist()),
        "size": sum(entry.file_size for entry in archive.infolist()),
    }


def build(published, output):
    archive_path = published / "www.zip"
    require(hashlib.sha256(archive_path.read_bytes()).hexdigest() == BASE_ZIP_SHA256,
            "Le ZIP ne correspond pas à la version publique vérifiée.")
    metadata = json.loads((published / "ota.json").read_bytes())
    version = json.loads((ROOT / "release/siteteam.json").read_bytes())["version"]
    require(re.fullmatch(r"\d+\.\d+\.\d+", version) and
            tuple(map(int, version.split("."))) > tuple(map(int, BASE_VERSION.split("."))),
            "Version candidate invalide.")

    # Même ordre que le workflow de publication de l'APK installé.
    native_files = ["package.json", "capacitor.config.json", "keystore/debug.keystore",
                    "ci/signing.sh", ".github/workflows/build-siteteam.yml"]
    native_files += sorted(str(p.relative_to(ROOT)) for p in (ROOT / "assets").iterdir() if p.is_file())
    native_files += sorted(str(p.relative_to(ROOT)) for p in (ROOT / "native").rglob("*") if p.is_file())
    fingerprint = hashlib.sha1()
    for name in native_files:
        fingerprint.update((ROOT / name).read_bytes())
    native_id = fingerprint.hexdigest()[:16]
    require(metadata["version"] == BASE_VERSION and metadata["native"] == native_id,
            "L’empreinte Android ou la version source diffère de l’application publiée.")

    patches = {name: (ROOT / "www" / name).read_bytes() for name in WEB_FILES}
    require(patches["js/app.js"].count(b"__APP_VERSION__") == 1, "Marqueur de version absent ou ambigu.")
    patches["js/app.js"] = patches["js/app.js"].replace(b"__APP_VERSION__", version.encode())

    output.mkdir(parents=True, exist_ok=True)
    candidate_path = output / "www.zip"
    with ZipFile(archive_path) as base:
        require(all(metadata[key] == value for key, value in metrics(base).items()),
                "La taille ou le nombre de fichiers du ZIP public ne correspond pas à ota.json.")
        require(f"const NATIVE_ID = '{native_id}';".encode() in base.read("js/modules.js"),
                "Le moteur OTA publié ne porte pas l’empreinte attendue.")
        index = base.read("index.html")
        old_cache_key = f"?v={BASE_VERSION}\"".encode()
        require(old_cache_key in index, "Cache-busting de la publication absent.")
        patches["index.html"] = index.replace(old_cache_key, f'?v={version}"'.encode())
        require(set(patches) <= set(base.namelist()), "Un fichier candidat est absent du paquet publié.")
        with ZipFile(candidate_path, "w", ZIP_DEFLATED, compresslevel=9) as candidate:
            for entry in base.infolist():
                name = entry.filename
                candidate.writestr(copy(entry), patches[name] if name in patches else base.read(name),
                                   compress_type=ZIP_DEFLATED, compresslevel=9)

        with ZipFile(candidate_path) as candidate:
            require(candidate.namelist() == base.namelist(), "L’inventaire de l’archive a changé.")
            changed = {name for name in candidate.namelist() if base.read(name) != candidate.read(name)}
            require(changed == set(patches), f"Fichiers modifiés inattendus : {sorted(changed)}")
            new_metadata = {"version": version, "native": native_id, **metrics(candidate)}
    (output / "ota.json").write_text(json.dumps(new_metadata) + "\n")
    digest = hashlib.sha256(candidate_path.read_bytes()).hexdigest()
    print(f"OTA {version} · natif {native_id} · SHA-256 {digest}")


if __name__ == "__main__":
    build(*(Path(value).resolve() for value in sys.argv[1:]))
