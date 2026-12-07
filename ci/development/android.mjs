import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.argv[2]);
const config = JSON.parse(readFileSync(resolve(root, 'capacitor.config.json'), 'utf8'));
const build = JSON.parse(readFileSync(resolve(root, 'development-build.json'), 'utf8'));
if (config.appId !== 'com.siteteam.app.development' || config.server.hostname !== 'siteteam-development.localhost')
  throw new Error('La politique réseau est réservée au paquet Development.');
const path = resolve(root, 'android/app/src/main/AndroidManifest.xml');
const original = readFileSync(path, 'utf8');
if (!/<application\s/.test(original) || /android:networkSecurityConfig=/.test(original))
  throw new Error('Vérifiez la politique réseau du manifeste Development.');
const resources = resolve(root, 'android/app/src/main/res/xml');
mkdirSync(resources, { recursive: true });
writeFileSync(resolve(resources, 'development_network.xml'), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false"/>
  <domain-config cleartextTrafficPermitted="true"><domain>127.0.0.1</domain></domain-config>
</network-security-config>
`);
const permissions = ['CAMERA', 'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS'].filter(permission =>
  !original.includes('android.permission.' + permission)).map(permission =>
  '    <uses-permission android:name="android.permission.' + permission + '" />').join('\n');
writeFileSync(path, original.replace(/<application\s/, '<application android:networkSecurityConfig="@xml/development_network" ')
  .replace('</manifest>', permissions + '\n</manifest>'));
if (!/^(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}$/.test(build.version)) throw new Error('Version Development invalide.');
const gradle = resolve(root, 'android/app/build.gradle');
const content = readFileSync(gradle, 'utf8');
if (!/versionName "[^"]+"/.test(content)) throw new Error('versionName Android introuvable.');
writeFileSync(gradle, content.replace(/versionName "[^"]+"/, 'versionName "' + build.version + '"'));
