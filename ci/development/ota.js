// Ce module n'est copié que dans les builds Development.
const DevelopmentOTA = (() => {
  const base = 'http://127.0.0.1:8766/feed/';
  const developmentId = 'com.siteteam.app.development';
  const version = /^(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})(?![\s\S])/;
  const maxZip = 48 * 1024 * 1024, maxUnpacked = 96 * 1024 * 1024;
  let busy = false;

  async function download(name, limit) {
    const response = await fetch(base + name, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(60000) });
    if (!response.ok || !response.body) throw new Error('Source de développement indisponible');
    const reader = response.body.getReader(), chunks = [];
    let bytes = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > limit) throw new Error('Paquet trop volumineux');
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => {}); }
    const result = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
    return result;
  }

  async function verify(envelope, current, native, publicKey, subtle) {
    if (typeof envelope?.manifest !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature))
      throw new Error('Signature de développement absente');
    const key = await subtle.importKey('spki', b64ToBytes(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const valid = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64ToBytes(envelope.signature),
      new TextEncoder().encode(envelope.manifest));
    if (!valid) throw new Error('Signature de développement invalide');
    const meta = JSON.parse(envelope.manifest);
    if (meta.schema !== 1 || meta.channel !== 'development' || meta.appId !== developmentId || meta.native !== native ||
        typeof meta.version !== 'string' || !version.test(meta.version) || !version.test(current) ||
        typeof meta.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(meta.sha256) ||
        !Number.isSafeInteger(meta.bytes) || meta.bytes < 1 || meta.bytes > maxZip ||
        !Number.isSafeInteger(meta.files) || meta.files < 1 || meta.files > 1000 ||
        !Number.isSafeInteger(meta.contentBytes) || meta.contentBytes < 1 || meta.contentBytes > maxUnpacked)
      throw new Error('Paquet de développement incompatible');
    return verCmp(meta.version, current) > 0 ? meta : null;
  }

  async function unpack(bytes, meta) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (bytes.length !== meta.bytes || Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') !== meta.sha256)
      throw new Error('Empreinte SHA-256 incorrecte');
    await loadScript('vendor/fflate.min.js');
    const candidates = new Set();
    let declared = 0;
    const files = fflate.unzipSync(bytes, { filter(entry) {
      if (!/^[A-Za-z0-9_.@-]+(?:\/[A-Za-z0-9_.@-]+)*$/.test(entry.name) ||
          entry.name.split('/').some(part => part === '.' || part === '..') ||
          candidates.has(entry.name) || candidates.size >= meta.files) throw new Error('Chemin ZIP inadmissible');
      candidates.add(entry.name);
      declared += entry.originalSize;
      if (declared > meta.contentBytes) throw new Error('Taille décompressée invalide');
      return true;
    } });
    if (!files['index.html'] || Object.keys(files).length !== meta.files || declared !== meta.contentBytes ||
        Object.values(files).reduce((size, data) => size + data.length, 0) !== meta.contentBytes)
      throw new Error('Archive de développement incomplète');
    return files;
  }

  async function check(manual) {
    // Une vérification manuelle évite les redémarrages pendant un travail ou lorsque le câble est débranché.
    if (!manual || busy) return;
    const P = window.Capacitor?.Plugins, FS = P?.Filesystem, WV = P?.WebView;
    if (!FS || !WV?.setServerBasePath || !P?.App?.getInfo || !crypto.subtle || location.hostname !== 'siteteam-development.localhost') {
      toast('La mise à jour requiert SiteTeam Development sur Android.'); return;
    }
    busy = true;
    let progress;
    try {
      if ((await P.App.getInfo())?.id !== developmentId) throw new Error('Identité Android Development requise');
      progress = loading('Vérification du canal Development…');
      const envelope = JSON.parse(new TextDecoder().decode(await download('latest.json', 8192)));
      const meta = await verify(envelope, APP_VERSION, NATIVE_ID, DEVELOPMENT_OTA_KEY, crypto.subtle);
      if (!meta) { toast('SiteTeam Development est à jour.'); return; }
      if (localStorage.getItem('ota.bad') === meta.version) throw new Error('Version écartée après un échec de démarrage');
      const files = await unpack(await download(meta.sha256 + '.zip', meta.bytes), meta);
      const dir = 'ota/' + meta.version;
      // Une écriture partielle ne change jamais la version active.
      await FS.rmdir({ path: dir, directory: 'DATA', recursive: true }).catch(() => {});
      for (const [name, data] of Object.entries(files))
        await FS.writeFile({ path: dir + '/' + name, data: bytesToB64(data), directory: 'DATA', recursive: true });
      const { uri } = await FS.getUri({ path: dir, directory: 'DATA' });
      if (!uri.startsWith('file:///')) throw new Error('Chemin local de développement invalide');
      localStorage.setItem('ota.try', JSON.stringify({ v: meta.version, at: Date.now() }));
      await WV.setServerBasePath({ path: decodeURIComponent(uri.slice('file://'.length)) });
    } catch (error) { toast(error.message || 'Mise à jour de développement indisponible'); }
    finally { progress?.close(); busy = false; }
  }
  return { check };
})();
