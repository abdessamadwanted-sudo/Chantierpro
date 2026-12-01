"""Charge ou retire une candidate OTA locale sur l'APK de recette déjà installé."""

import argparse
import json
import re
import shlex
import subprocess
import tarfile
import tempfile
import xml.etree.ElementTree as ET
from io import BytesIO
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

PACKAGE = "com.siteteam.app"
PUBLIC = "1.0.350"
VERSION = "1.0.351"
NATIVE = "9f79655d4284b535"
PREFS = "shared_prefs/CapWebViewSettings.xml"
APP_DIR = f"files/ota/{VERSION}"


def adb(*args, stdin=None):
    return subprocess.run(["adb", *args], input=stdin, stdout=subprocess.PIPE, check=True).stdout


def shell(*args, stdin=None):
    return adb("shell", "-T", shlex.join(args), stdin=stdin)


def app(command, stdin=None):
    return shell("run-as", PACKAGE, "sh", "-c", command, stdin=stdin)


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def check_apk():
    paths = shell("pm", "path", PACKAGE).decode().splitlines()
    base = next((line.removeprefix("package:") for line in paths if line.endswith("/base.apk")), None)
    require(base, f"APK {PACKAGE} introuvable.")
    with tempfile.TemporaryDirectory() as directory:
        apk = Path(directory) / "base.apk"
        adb("pull", base, str(apk))
        with ZipFile(apk) as archive:
            web = archive.read("assets/public/js/app.js")
            native = archive.read("assets/public/js/modules.js")
    require(f"const APP_VERSION = '{PUBLIC}';".encode() in web and
            f"const NATIVE_ID = '{NATIVE}';".encode() in native, "APK public incompatible.")
    directory = app("pwd").decode().strip()
    require(re.fullmatch(r"/data/(?:data|user/0)/com\.siteteam\.app", directory),
            "Profil Android 0 et accès run-as nécessaires.")
    return directory


def payload(candidate):
    metadata = json.loads((candidate / "ota.json").read_bytes())
    require(metadata["version"] == VERSION and metadata["native"] == NATIVE, "Métadonnées OTA incompatibles.")
    with ZipFile(candidate / "www.zip") as archive:
        entries = [info for info in archive.infolist() if not info.is_dir()]
        require(len(entries) == metadata["files"] and sum(info.file_size for info in entries) == metadata["size"],
                "Archive OTA incomplète.")
        names = {entry.filename for entry in entries}
        require(len(names) == len(entries) and "index.html" in names and
                f"const APP_VERSION = '{VERSION}';".encode() in archive.read("js/app.js"),
                "Contenu OTA inattendu.")
        buffer = BytesIO()
        with tarfile.open(fileobj=buffer, mode="w:gz") as bundle:
            for entry in entries:
                path = PurePosixPath(entry.filename)
                require(not path.is_absolute() and ".." not in path.parts and bool(path.parts),
                        "Chemin invalide dans l’archive OTA.")
                info = tarfile.TarInfo(entry.filename)
                info.size = entry.file_size
                with archive.open(entry) as stream:
                    bundle.addfile(info, stream)
        return buffer.getvalue()


def write_prefs(data):
    app(f"cat > {PREFS}.recette && mv {PREFS}.recette {PREFS}", stdin=data)


def stop():
    shell("am", "force-stop", PACKAGE)


def restore(original):
    stop()
    write_prefs(original)
    app(f"rm -rf {APP_DIR}")


def install(candidate, state):
    device = check_apk()
    bundle = payload(candidate)
    stop()
    original = app(f"test ! -e {PREFS}.bak && cat {PREFS}")
    preferences = ET.fromstring(original)
    previous = preferences.find("./string[@name='serverBasePath']")
    require(previous is None or not previous.text, "Un paquet OTA est déjà actif sur cet appareil.")
    require(app('if [ -d files/ota ]; then ls -A files/ota; fi').strip() == b"",
            "Le dossier OTA contient déjà des mises à jour.")
    state.mkdir(mode=0o700)
    (state / "serial").write_bytes(adb("get-serialno").strip())
    (state / "CapWebViewSettings.xml").write_bytes(original)
    if previous is None:
        previous = ET.SubElement(preferences, "string", {"name": "serverBasePath"})
    previous.text = f"{device}/{APP_DIR}"
    try:
        app(f"mkdir -p {APP_DIR} && tar -xzf - -C {APP_DIR}", stdin=bundle)
        write_prefs(ET.tostring(preferences, encoding="utf-8", xml_declaration=True))
    except BaseException:
        restore(original)
        raise
    print(f"Ouvrez SiteTeam. La sauvegarde pour revenir à {PUBLIC} se trouve dans {state}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    add = sub.add_parser("charger")
    add.add_argument("candidate", type=Path)
    add.add_argument("state", type=Path, help="Répertoire de sauvegarde à créer")
    remove = sub.add_parser("revenir")
    remove.add_argument("state", type=Path)
    args = parser.parse_args()
    if args.action == "charger":
        require(not args.state.exists(), "Utilisez un nouveau répertoire de sauvegarde.")
        install(args.candidate, args.state)
    else:
        require((args.state / "serial").read_bytes() == adb("get-serialno").strip(),
                "La sauvegarde appartient à un autre appareil.")
        check_apk()
        original = (args.state / "CapWebViewSettings.xml").read_bytes()
        restore(original)
        print(f"Rouvrez SiteTeam {PUBLIC}. Les données de l’application ont été conservées.")


if __name__ == "__main__":
    main()
