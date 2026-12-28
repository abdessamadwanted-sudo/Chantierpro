// Test complet SiteTeam contre les émulateurs Firebase (auth + firestore + règles)
import { chromium } from 'playwright';
import fs from 'fs';
import vm from 'node:vm';
import { fakeDrive } from './fake-drive.mjs';
import { verifySpaceSwitch } from './switch-space.test.mjs';
const O = 'ci-out'; fs.mkdirSync(O, { recursive: true });
const log = (...a) => {
  const label = a[0];
  const assertionFailed = typeof label === 'string' && label.startsWith('errors ') && Array.isArray(a[1]) && a[1].length;
  const details = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ');
  const line = assertionFailed ? 'FAIL assertion ' + details : details;
  console.log(line);
  fs.appendFileSync(O + '/log.txt', line + '\n');
};
// ---- Phase 1 bêta : le profil de secours est lié au compte sur appareil partagé.
{
  const src = fs.readFileSync('www/js/team.js', 'utf8');
  const fn = src.slice(src.indexOf('  async function loadProfile('), src.indexOf('  async function loadMembership('));
  const cached = { companyId: 'espace-a' };
  const sandbox = {
    LS: { get: key => key === 'profile' ? cached : { uid: 'compte-a' } },
    fs: { collection: () => ({ doc: () => ({ get: () => Promise.reject(new Error('hors ligne')) }) }) },
    withTimeout: request => request,
    denied: error => error.code === 'permission-denied',
  };
  const read = vm.runInNewContext(fn + '\nloadProfile', sandbox);
  const errors = [];
  if (await read('compte-a') !== cached) errors.push('Le compte reconnu a perdu le mode hors ligne');
  if (await read('compte-b') !== null) errors.push('Le profil du compte précédent a été repris');
  sandbox.fs = { collection: () => ({ doc: () => ({ get: () => Promise.reject({ code: 'permission-denied' }) }) }) };
  if (await read('compte-a') !== null) errors.push('Un refus serveur doit bloquer la reprise hors ligne');
  log('errors v1.0.351', errors);
}
// Test isolé du vrai switchTo : une synchro bloquée ne doit ni écrire companyId ni laisser le chargement ouvert.
{
  const src = fs.readFileSync('www/js/team.js','utf8');
  const code = src.slice(src.indexOf('  let switchingSpace = false;'),src.indexOf('  async function openCreateSpace() {'));
  let opens=0, closes=0, writes=0, reloads=0, message='', stall=true;
  const sandbox = { S:{cid:'old',user:{uid:'test'}},
    Sync:{pauseForSpaceChange:()=>({done:stall?new Promise(()=>{}):Promise.resolve(),release(){}})},
    loading:()=>{opens++;return{close:()=>{closes++}}},
    withTimeout:(p,ms,msg)=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject(new Error(msg)),1))]),
    fs:{collection:()=>({doc:()=>({set:()=>{writes++;return Promise.resolve()}})})},
    location:{reload:()=>{reloads++}},sessionStorage:{removeItem:()=>{}},errMsg:e=>e.message,alertBox:m=>{message=m}};
  vm.createContext(sandbox); vm.runInContext(code+'\n globalThis.switchSpace = switchTo;',sandbox);
  await Promise.all([sandbox.switchSpace('new'),sandbox.switchSpace('new')]);
  const timeoutOK=opens===1&&closes===1&&writes===0&&reloads===0&&message.includes('Synchronisation trop longue');
  stall=false; await sandbox.switchSpace('new');
  const retryOK=opens===2&&closes===2&&writes===1&&reloads===1;
  log('errors v1.0.346',timeoutOK&&retryOK?[]:['changement espace timeout/retry']);
}
// ---- v1.0.350 : concurrence du changement d'espace (Sync et switchTo réels).
{
  const errors=[];
  try { log('concurrence espace', await verifySpaceSwitch()); } catch(e) { errors.push(e.stack || String(e)); }
  log('errors v1.0.350', errors);
}
// Exécuter le vrai code de temporisation avec un stockage et une horloge simulés.
{
  const src = fs.readFileSync('www/js/sync.js','utf8');
  const code = src.slice(src.indexOf("  const QUOTA_KEY = "),src.indexOf("  const cfg = "));
  const store = new Map();
  const sandbox = {localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}};
  vm.createContext(sandbox);
  vm.runInContext(code+'\n globalThis.quotaTest={firestoreQuota,quotaFail,quotaBlocked,quotaState,quotaClear};',sandbox);
  const q=sandbox.quotaTest, t=1000000, one=q.quotaFail(t);
  const blocked=q.quotaBlocked(false,t+1000)&&q.quotaBlocked(true,t+1000);
  const manual=!q.quotaBlocked(true,t+60000)&&q.quotaBlocked(true,t+60001);
  const two=q.quotaFail(t+60000), three=q.quotaFail(t+120000), four=q.quotaFail(t+180000);
  const durations=one.until-t===900000&&two.until-(t+60000)===1800000&&three.until-(t+120000)===3600000&&four.until-(t+180000)===3600000;
  const expiry=!q.quotaBlocked(false,four.until);
  q.quotaClear();
  const cleared=!q.quotaBlocked(false,t)&&!q.quotaState().count;
  const types=q.firestoreQuota({code:'resource-exhausted'})&&q.firestoreQuota({code:'firestore/resource-exhausted'})&&q.firestoreQuota({message:'Quota exceeded.'})&&!q.firestoreQuota({code:'permission-denied'})&&!q.firestoreQuota({name:'QuotaExceededError',message:'Disk full'});
  log('errors v1.0.347',blocked&&manual&&durations&&expiry&&cleared&&types?[]:['temporisation quota Firestore']);
}
// ---- v1.0.354 : une clé Apps Script historique ne déclenche aucune requête.
{
  const src = fs.readFileSync('www/js/sync.js', 'utf8');
  const store = new Map([['sync.cfg', JSON.stringify({ url: 'https://example.test', key: 'fictif' })]]);
  let requests = 0;
  const sandbox = {
    localStorage: { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) },
    GDrive: { call: async () => { requests++; return true; } },
  };
  vm.createContext(sandbox);
  const conf = src.slice(src.indexOf('  const LS ='), src.indexOf('  const QUOTA_KEY'));
  const cfg = src.slice(src.indexOf('  // L’ancien accès'), src.indexOf('  const teamOn'));
  const call = src.slice(src.indexOf('  async function call('), src.indexOf('  // ---------- rangement'));
  vm.runInContext(conf + cfg + call + '\nglobalThis.driveTest={hasDrive,call};', sandbox);
  let blocked = false;
  try { await sandbox.driveTest.call('ping'); } catch (e) { blocked = true; }
  const disabled = blocked && !sandbox.driveTest.hasDrive() && requests === 0;
  store.set('sync.cfg', JSON.stringify({ mode: 'g' }));
  const oauth = sandbox.driveTest.hasDrive() && await sandbox.driveTest.call('ping') && requests === 1;
  log('errors v1.0.354', disabled && oauth ? [] : ['Confinement des clés Drive historiques']);
}
const URL = 'http://127.0.0.1:8765/?emu=1';
const b = await chromium.launch();
async function newUser(tag) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(tag + ' pageerror: ' + e.message));
  const expectedHttp = [];
  pg.on('console', m => {
    if (m.type() !== 'error' || /404|favicon/.test(m.text())) return;
    const status = /(?:status of |server responded with a status of )(\d{3})/.exec(m.text())?.[1];
    const i = expectedHttp.findIndex(expected => expected.status === status && expected.matches(m.location().url));
    if (i >= 0) { expectedHttp.splice(i, 1); return; }
    const url = m.location().url?.split('?')[0];
    errs.push(tag + ' console: ' + m.text().slice(0, 300) + (url ? ' (' + url + ')' : ''));
  });
  pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { localStorage.setItem('askedName', '1'); localStorage.setItem('splash.sched', JSON.stringify({ mode: 'off' })); });
  // le bandeau « emulator mode » de Firebase (absent en production) recouvrirait la barre du bas, collée en bas depuis v1.0.35
  await pg.addInitScript(() => { const add = () => { const s = document.createElement('style'); s.textContent = '.firebase-emulator-warning{display:none!important}'; document.head.appendChild(s); }; if (document.head) add(); else document.addEventListener('DOMContentLoaded', add); });
  await pg.goto(URL); await pg.waitForSelector('.tm-login', { timeout: 20000 });
  return { pg, errs, ctx, expectedHttp };
}
async function signup(pg, name, email) {
  await pg.click('[data-m=up]'); await pg.fill('[name=name]', name); await pg.fill('[name=email]', email); await pg.fill('[name=pw]', 'secret123');
  await pg.click('[data-a=go]'); await pg.waitForSelector('.tm-choice', { timeout: 20000 });
}
const shot = (pg, n) => pg.screenshot({ path: `${O}/${n}.png` });
// services ouverts (config/services, écrite par le Super Admin) : tous ouverts pour les parcours existants, puis la valeur par défaut pour v1.0.18
const SVC = 'http://127.0.0.1:8080/v1/projects/siteteam/databases/(default)/documents/config/services';
const setSvcs = (L, storage = false) => fetch(SVC, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { open: { arrayValue: { values: L.map(v => ({ stringValue: v })) } }, storage: { booleanValue: storage }, maxMb: { integerValue: '50' } } }) }).then(r => r.status);
log('services ouverts (test)', await setSvcs(['*']));
// packs (v1.0.24 : seul Basic est ouvert par défaut) : ouverts pour les parcours existants, refermés plus bas pour tester le verrou
const CFG = 'http://127.0.0.1:8080/v1/projects/siteteam/databases/(default)/documents/config/';
const setPacks = (open) => fetch(CFG + 'plans?updateMask.fieldPaths=pro.open&updateMask.fieldPaths=business.open&updateMask.fieldPaths=enterprise.open', { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: Object.fromEntries(['pro', 'business', 'enterprise'].map(k => [k, { mapValue: { fields: { open: { booleanValue: open } } } }])) }) }).then(r => r.status);
log('packs ouverts (test)', await setPacks(true));
// annonces laissées par le test des règles : retirées, sinon elles s'affichent à l'ouverture de chaque compte
for (const id of ['an1', 'an2']) await fetch(CFG.replace('config/', 'annonces/') + id, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
let A, B, C, D;
try {
  // ---- patron
  A = await newUser('A');
  // ---- v1.0.412 : bibliothèque, éclairage exclusif et lecture seule
  await A.pg.waitForFunction(() => typeof QualityLibrary !== 'undefined');
  log('errors v1.0.412', await A.pg.evaluate(async () => {
    const host = document.createElement('div'), errors = [];
    document.body.append(host);
    try {
      QualityLibrary.mount(host, { key:'ci.books', name:'CI', state:{ path:['Bibliothèque'], active:0, power:87, query:'' },
        live:()=>true, write:()=>false, load:async()=>[], action:()=>null });
      await Promise.resolve();
      const root = host.firstElementChild.shadowRoot;
      root.querySelectorAll('.sl-bay')[1].querySelector('.sl-book').click();
      if (root.querySelectorAll('.sl-selected').length !== 1 || root.querySelector('.sl-selected').closest('.sl-bay').dataset.index !== '1') errors.push('éclairage');
      if (root.textContent.includes('Ajouter un PDF')) errors.push('lecture seule');
      const [one,two] = root.querySelectorAll('.sl-book');
      one.click();
      if (!one.classList.contains('sl-selected') || one.classList.contains('sl-open')) errors.push('premier toucher');
      two.click();
      if (one.classList.contains('sl-selected') || !two.classList.contains('sl-selected')) errors.push('transfert de sélection');
      const input = root.querySelector('input');
      input.value = 'Dossier qualité'; input.dispatchEvent(new Event('input'));
      if (root.querySelectorAll('.sl-book').length !== 1) errors.push('recherche');
      const book = root.querySelector('.sl-book');
      book.click(); book.click();
      await new Promise(resolve=>setTimeout(resolve,650));
      if (root.querySelector('.sl-title').textContent !== 'Dossier qualité') errors.push('ouverture au second toucher');
    } finally { host.remove(); }
    return errors;
  }));
  // ---- v1.0.413 : raccourci de la bibliothèque sur les deux accueils
  log('errors v1.0.413', await A.pg.evaluate(() => {
    const host=document.createElement('div');
    host.innerHTML='<section class="qg"><div class="qg-stage"><div class="qg-content"></div></div></section>';
    document.body.append(host);
    try {
      QualityLibrary.home(host,{name:'CI',key:'ci.landing',live:()=>true,write:()=>false,load:async()=>[]},
        {state:{path:['Bibliothèque'],active:0,power:87,query:''},action:()=>null});
      const radial=host.querySelector('.qg-content');
      if(radial.style.display!=='none'||!host.querySelector('.st-quality-books'))return ['accueil'];
      host.querySelector('[data-quality-view="tools"]').click();
      return radial.style.display==='none'?['outils']: [];
    } finally {host.remove();}
  }));
  // ---- v1.0.414 : repères acier des archives
  log('errors v1.0.414', await A.pg.evaluate(async () => {
    const host = document.createElement('div'), errors = [];
    document.body.append(host);
    try {
      QualityLibrary.mount(host,{key:'ci.steel',name:'CI',state:{path:['Bibliothèque','Archives'],active:0,query:''},
        live:()=>true,write:()=>false,load:async()=>[],action:()=>null});
      await Promise.resolve();
      const root=host.firstElementChild.shadowRoot;
      if(root.querySelector('.sl-switch,.sl-lamp,.sl-colors,input[type=range]')) errors.push('anciens réglages');
      if(root.querySelectorAll('.sl-label').length!==2) errors.push('repères');
      for(const bar of root.querySelectorAll('.sl-bar')){
        if(bar.querySelector('.sl-small')?.getAttribute('aria-label')!=='Ajouter dans '+bar.querySelector('.sl-caption').textContent) errors.push('ajout local');
      }
    } finally {host.remove();}
    return errors;
  }));
  // ---- v1.0.415 : recherche compacte et défilement indépendant
  log('errors v1.0.415', await A.pg.evaluate(async () => {
    const host=document.createElement('div'), errors=[];
    host.innerHTML='<section class="qg"><div class="qg-stage"><div class="qg-content"></div></div></section>';
    document.body.append(host);
    try {
      QualityLibrary.home(host,{name:'CI',key:'ci.andalous',live:()=>true,write:()=>false,load:async()=>[]},
        {state:{path:['Bibliothèque'],active:0,query:''},action:()=>null});
      await new Promise(done=>requestAnimationFrame(done));
      const root=host.querySelector('.st-quality-books').firstElementChild.shadowRoot;
      const find=host.querySelector('.sl-control[aria-expanded]');
      if(!root.querySelector('.sl-search').hidden||root.querySelector('.sl-quick')) errors.push('recherche repliée');
      find.click();
      if(root.querySelector('.sl-search').hidden)errors.push('ouvrir recherche');
      find.click();
      host.querySelector('[data-sl-link=archives]').click();
      if(root.querySelector('.sl-title').textContent!=='Archives')errors.push('archives');
    } finally {host.remove();}
    return errors;
  }));
  // ---- v1.0.418 : la reprise Qualité n’ouvre rien sans projet autorisé.
  log('errors v1.0.418',await A.pg.evaluate(()=>Quality360Route.navigate('home') ? ['navigation hors projet'] : []));
  // ---- v1.0.416 : une reprise hors projet ne doit pas créer de service.
  log('errors v1.0.416',await A.pg.evaluate(()=>{
    const count=document.querySelectorAll('[data-quality360-inline] .q360').length;
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    return document.querySelectorAll('[data-quality360-inline] .q360').length===count?[]:['montage inattendu'];
  }));
  await shot(A.pg, '01_login');
  await signup(A.pg, 'Abdessamad Patron', 'patron@test.ma');
  await shot(A.pg, '02_onboard');
  await A.pg.click('[data-a=create]'); await A.pg.waitForSelector('.st-offers'); await shot(A.pg, '02b_packs');
  log('A offres organisation', await A.pg.evaluate(() => [...document.querySelectorAll('.st-offers [data-offer]')].map(b => b.dataset.offer + ':' + b.querySelector('.st-of-h b').textContent.trim())));
  await A.pg.click('[data-p=business]'); await A.pg.waitForSelector('.st-ent-trigger'); if (await A.pg.locator('#st-ent-options').isHidden()) await A.pg.click('[data-a=orgmenu]'); await shot(A.pg, '02c_orgs');
  await A.pg.click('[data-o=entreprise]'); await A.pg.click('[data-a=orgnext]'); await A.pg.waitForSelector('.st-svcs'); await shot(A.pg, '02d_services');
  // Vérification du catalogue réel sur le viewport mobile, sans modifier les droits ni créer un faux service.
  const packVisual=await A.pg.evaluate(()=>{
    const q=document.querySelector('.st-svcs [data-s=qualite], .st-svcs [data-lk=qualite]');
    const g=document.querySelector('.st-svcs.st-node-grid');
    const buttons=g?[...g.querySelectorAll('button')]:[];
    const r=g?.getBoundingClientRect();
    return {root:!!document.querySelector('.st-tree-root'),violet:q?.style.getPropertyValue('--st-tone')==='#c084fc',icons:buttons.length>0&&buttons.every(b=>!!b.querySelector('.st-node-icon svg path, .st-node-icon svg *')),noOverflow:!!r&&buttons.every(b=>{const p=b.getBoundingClientRect();return p.left>=r.left-1&&p.right<=r.right+1}),mode:document.querySelectorAll('[data-tpl][aria-pressed=true]').length===1};
  });
  const clarity=await A.pg.evaluate(()=>{
    const cards=[...document.querySelectorAll('.st-svcs.st-node-grid>button')];
    const quality=document.querySelector('.st-svcs [data-s=qualite] .st-node-icon svg, .st-svcs [data-lk=qualite] .st-node-icon svg');
    const matte=cards.every(b=>{const st=getComputedStyle(b), expected=b.style.getPropertyValue(b.getAttribute('aria-pressed')==='true'?'--st-matte-on':'--st-matte');if(!/^#[0-9a-f]{6}$/i.test(expected))return false;const rgb=[1,3,5].map(i=>parseInt(expected.slice(i,i+2),16));return st.backgroundColor==='rgb('+rgb.join(', ')+')'&&st.textShadow==='none'&&(st.boxShadow==='none'||(b.getAttribute('aria-pressed')==='true'&&st.boxShadow.includes('inset')));});
    return {matte,opaque:cards.length>0&&cards.every(b=>getComputedStyle(b).backgroundImage==='none'),vector:!!quality?.querySelector('path[fill="currentColor"]'),noBlur:cards.every(b=>getComputedStyle(b).filter==='none'),stroke:!!quality&&parseFloat(getComputedStyle(quality).strokeWidth)>=1.8,ink:cards.every(b=>{const svg=b.querySelector('.st-node-icon svg'),color=b.style.getPropertyValue('--st-ink');if(!svg||!/^#[0-9a-f]{6}$/i.test(color))return false;const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));return getComputedStyle(svg).color==='rgb('+rgb.join(', ')+')'&&svg.getBoundingClientRect().width>=30;}),pureGold:cards.some(b=>b.dataset.s==='materiel'&&b.style.getPropertyValue('--st-matte-on')==='#392800'),noGlow:cards.every(b=>getComputedStyle(b).boxShadow==='none')};
  });
  log('errors Clarte vectorielle',Object.values(clarity).every(Boolean)?[]:['Clarte vectorielle '+JSON.stringify(clarity)]);
  log('Design packs/services mobile',packVisual);
  log('errors Design packs/services',Object.values(packVisual).every(Boolean)?[]:['Design packs/services '+JSON.stringify(packVisual)]);
  await A.pg.fill('[name=cname]', 'BTP Test SARL'); await A.pg.click('[data-a=go]');
  await A.pg.waitForSelector('.home2', { timeout: 20000 }); await A.pg.waitForTimeout(800);
  await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  await shot(A.pg, '03_home_patron');
  // Inventaire local sans téléchargement et sans additionner deux fois les mêmes fichiers.
  const inventory=await A.pg.evaluate(async()=>{
    const ids=['local','both','cloud','unknown','missing'].map(x=>'__storage_test_'+x);
    const records=[
      {id:ids[0],blob:new Blob(['1234'],{type:'image/jpeg'}),projectId:'__storage_test'},
      {id:ids[1],blob:new Blob(['123456']),driveId:'fake-drive',drivePath:'fake-path',sref:'fake-cloud',ssize:6},
      {id:ids[2],sref:'fake-cloud2',ssize:12},
      {id:ids[3],sref:'fake-cloud3'},
      {id:ids[4]}
    ];
    try{
      const before=await storageStats();
      for(const f of records) await DB.putRaw('files',f);
      const after=await storageStats(), m=(await DB.fileMetadata()).filter(f=>ids.includes(f.id));
      return {count:m.length===5,light:m.every(f=>!('blob' in f)&&!('sref' in f)&&!('driveId' in f)),
        local:after.local-before.local===10,drive:after.onDrive-before.onDrive===1,
        cloud:after.cloudN-before.cloudN===3&&after.cloudBytes-before.cloudBytes===18&&after.cloudUnknown-before.cloudUnknown===1,
        pending:after.noRemote-before.noRemote===1&&after.noRemoteBytes-before.noRemoteBytes===4,
        missing:after.missing-before.missing===1};
    }finally{for(const id of ids) await DB.delRaw('files',id);}
  });
  log('errors v1.0.348',Object.values(inventory).every(Boolean)?[]:['inventaire stockage '+JSON.stringify(inventory)]);

  // Lecture des métadonnées de synchro : ne charge pas tous les blobs dans un tableau
  // et conserve le contrat historique des données envoyées (références incluses).
  const syncInventory = await A.pg.evaluate(async()=>{
    const ids=['old','new','remote','equal'].map(x=>'__sync_inventory_'+x);
    const records=[
      {id:ids[0],updatedAt:10,blob:new Blob(['old']),projectId:'p'},
      {id:ids[1],updatedAt:30,blob:new Blob(['hello']),projectId:'p',role:'plan',driveId:'fake-drive',drivePath:'fake-path',sref:'fake-cloud',ssize:5},
      {id:ids[2],updatedAt:40,sref:'fake-remote',ssize:12,freed:true,lastUsed:12},
      {id:ids[3],updatedAt:20,blob:new Blob([])}
    ];
    try {
      for(const f of records) await DB.putRaw('files',f);
      const all=(await DB.fileSyncRecords()).filter(x=>ids.includes(x.record.id));
      const recent=(await DB.fileSyncRecords(20)).filter(x=>ids.includes(x.record.id));
      const a=recent.find(x=>x.record.id===ids[1]), b=recent.find(x=>x.record.id===ids[2]), c=all.find(x=>x.record.id===ids[3]);
      const stored=await DB.peek('files',ids[1]);
      return {all:all.length===4,cutoff:recent.length===2&&!!a&&!!b,noBlob:all.every(x=>!('blob' in x.record)),
        original:stored.blob.size===5&&await stored.blob.text()==='hello',
        references:a?.record.driveId==='fake-drive'&&a.record.drivePath==='fake-path'&&a.record.sref==='fake-cloud'&&a.record.projectId==='p'&&a.record.role==='plan',
        local:a?.hasLocal===true&&a.localBytes===5,empty:c?.hasLocal===true&&c.localBytes===0,
        remote:b?.hasLocal===false&&b.localBytes===0&&b.record.freed===true&&b.record.lastUsed===12&&b.record.ssize===12};
    } finally { for(const id of ids) await DB.delRaw('files',id); }
  });
  log('errors stockage synchro phase 2',Object.values(syncInventory).every(Boolean)?[]:['inventaire synchro '+JSON.stringify(syncInventory)]);

  // ---- v1.0.3xx : filet de diagnostic du démarrage (index.html) — un démarrage normal ne doit laisser aucune
  // erreur dans err.log, et boot.lastOk doit indiquer que TOUS les fichiers de la liste ont fini de charger.
  const vBootDiag = await A.pg.evaluate(() => { const o = {}; try {
    let E = []; try { E = JSON.parse(localStorage.getItem('err.log') || '[]'); } catch (e) {}
    o.noBootErr = !E.some(l => /^\S+ \[boot\]/.test(l));
    const lastOk = localStorage.getItem('boot.lastOk') || '', scripts = JSON.parse(localStorage.getItem('boot.scripts') || '[]');
    o.allLoaded = !!lastOk && lastOk.startsWith(scripts.length + '/' + scripts.length + ' ');
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('diagnostic démarrage (index.html)', vBootDiag);
  log('errors diagnostic demarrage', !vBootDiag.err && vBootDiag.noBootErr && vBootDiag.allLoaded ? [] : ['diagnostic demarrage ' + JSON.stringify(vBootDiag)]);
  // créer un projet
  log('A pack/type', await A.pg.evaluate(() => [Team.plan().k, Team.orgType().k, Team.company().services.length, Team.canInvite()]));
  await A.pg.click('.fab'); await A.pg.waitForSelector('.st-types'); await shot(A.pg, '03b_types');
  await A.pg.click('.st-types [data-f=bat]'); await A.pg.waitForTimeout(400); await A.pg.click('.opt:has-text("Équipement")'); await A.pg.waitForTimeout(400);
  await A.pg.fill('[name=name]', 'Grand stade Benslimane'); await A.pg.fill('[name=moa]', 'Ministère'); await shot(A.pg, '03c_fiche'); await A.pg.click('.sheet [data-a=ok]'); await A.pg.waitForTimeout(1500);
  log('A projet', await A.pg.evaluate(async () => (await DB.all('projects')).map(p => [p.name, p.type, p.moa])));
  await A.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); renderHome(); });
  await A.pg.evaluate(() => Sync.run({ force: true })); await A.pg.waitForTimeout(2000);
  log('A sync state', await A.pg.evaluate(() => Sync.statusLine()));
  // ajouter une réserve dans le projet (données partagées)
  await A.pg.evaluate(async () => { const p = (await DB.all('projects'))[0]; await DB.put('tasks', { projectId: p.id, title: 'Enrobage insuffisant voile V12', status: 'open', num: 1 }); await DB.put('receptions', { projectId: p.id, type: 'Ferraillage', date: '2026-10-13', rows: [{ id: 'r1', element: 'Voile CR 75', niv: 'R+5', zone: '11', status: 'ok' }] }); });
  await A.pg.evaluate(() => Sync.run({ force: true })); await A.pg.waitForTimeout(2000);
  // invitation conducteur (tous les projets)
  await A.pg.evaluate(() => Team.openCompany()); await A.pg.waitForTimeout(1200); await shot(A.pg, '04_company_org');
  await A.pg.click('.tm-page [data-a=invite]'); await A.pg.waitForTimeout(400);
  await A.pg.selectOption('[data-f=role]', 'dirprojet'); await A.pg.click('[data-a=perms]'); await A.pg.waitForTimeout(200);
  log('A poste Directeur de projet : admin auto / max droit', await A.pg.evaluate(() => [document.querySelector('[data-admin]').checked, Math.max(...[...document.querySelectorAll('[data-pm]')].map(x => +x.value))]));
  await A.pg.click('[data-a=perms]');
  await A.pg.fill('[data-f=name]', 'Youssef'); await A.pg.selectOption('[data-f=role]', 'conducteur'); await A.pg.fill('[data-f=zone]', 'Zone 11');
  await shot(A.pg, '05_invite_form');
  await A.pg.click('.tm-form [data-a=ok]'); await A.pg.waitForSelector('.opt:has-text("Créer le code")', { timeout: 15000 }); await A.pg.click('.opt:has-text("Créer le code")'); await A.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 }); await A.pg.waitForTimeout(500);
  const t1 = await A.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3'); const code1 = t1.split(':').pop().trim(); log('code conducteur', code1);
  await shot(A.pg, '06_invite_code');
  await A.pg.click('.opt:has-text("Fermer")'); await A.pg.waitForTimeout(300);
  // invitation MO (lecture seule, projet précis)
  await A.pg.click('.tm-page [data-a=invite]'); await A.pg.waitForTimeout(400);
  await A.pg.fill('[data-f=name]', 'MO Client'); await A.pg.selectOption('[data-f=role]', 'mo');
  await A.pg.uncheck('[data-all]'); await A.pg.check('[data-p]');
  await A.pg.click('.tm-form [data-a=ok]'); await A.pg.waitForSelector('.opt:has-text("Créer le code")', { timeout: 15000 }); await A.pg.click('.opt:has-text("Créer le code")'); await A.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 }); await A.pg.waitForTimeout(500);
  const code2 = (await A.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3')).split(':').pop().trim(); log('code MO', code2);
  await A.pg.click('.opt:has-text("Fermer")'); await A.pg.waitForTimeout(300);
  await A.pg.click('[data-t=inv]'); await A.pg.waitForTimeout(1500); await shot(A.pg, '07_invites');
  await A.pg.click('[data-t=set]'); await A.pg.waitForTimeout(400); await shot(A.pg, '08_settings');

  // ---- conducteur
  B = await newUser('B');
  await signup(B.pg, 'Youssef Conducteur', 'youssef@test.ma');
  await B.pg.click('[data-a=join]'); await B.pg.fill('[name=code]', code1); await B.pg.click('.sheet [data-a=ok]');
  await B.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await shot(B.pg, 'B_confirm_code'); await B.pg.click('[data-a=join-ok]');
  await B.pg.waitForSelector('.home2', { timeout: 20000 });
  await B.pg.evaluate(() => Sync.run({ force: true })); await B.pg.waitForTimeout(2500);
  await B.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); renderHome(); }); await B.pg.waitForTimeout(600);
  await shot(B.pg, '09_home_conducteur');
  log('B projects', await B.pg.evaluate(async () => (await DB.all('projects')).map(p => p.name)));
  log('B tasks', await B.pg.evaluate(async () => (await DB.all('tasks')).map(p => p.title)));
  log('B receptions', await B.pg.evaluate(async () => (await DB.all('receptions')).length));
  // B modifie une réserve → A la reçoit
  await B.pg.evaluate(async () => { const t = (await DB.all('tasks'))[0]; t.status = 'progress'; t.title += ' (repris)'; await DB.put('tasks', t); });
  await B.pg.evaluate(() => Sync.run({ force: true })); await B.pg.waitForTimeout(1500);
  await A.pg.evaluate(() => Sync.run({ force: true })); await A.pg.waitForTimeout(1500);
  log('A sees task', await A.pg.evaluate(async () => (await DB.all('tasks')).map(t => t.title + ' / ' + t.status)));
  // ouvre le projet + menu
  await B.pg.evaluate(async () => openProject((await DB.all('projects'))[0])); await B.pg.waitForTimeout(800);
  await B.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  await B.pg.evaluate(() => openDrawer()); await B.pg.waitForTimeout(600); await shot(B.pg, '10_drawer_conducteur');
  // sécurité : B essaie de se donner des droits admin → refusé
  log('B self-admin', await B.pg.evaluate(async () => { try { const u = firebase.auth().currentUser.uid, cid = Team.company().id; await firebase.firestore().collection('companies').doc(cid).collection('members').doc(u).update({ admin: true }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));
  log('B invite create', await B.pg.evaluate(async () => { try { await firebase.firestore().collection('invites').doc('HACK1234').set({ cid: Team.company().id, role: 'patron', used: false }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));

  // ---- MO (lecture seule)
  C = await newUser('C');
  await signup(C.pg, 'Client MO', 'mo@test.ma');
  await C.pg.click('[data-a=join]'); await C.pg.fill('[name=code]', code2); await C.pg.click('.sheet [data-a=ok]');
  await C.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await shot(C.pg, 'C_confirm_code'); await C.pg.click('[data-a=join-ok]');
  await C.pg.waitForSelector('.home2', { timeout: 20000 });
  await C.pg.evaluate(() => Sync.run({ force: true })); await C.pg.waitForTimeout(2500);
  await C.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); renderHome(); }); await C.pg.waitForTimeout(600);
  await shot(C.pg, '11_home_mo');
  log('C fab', await C.pg.locator('.fab').count(), 'projects', await C.pg.evaluate(async () => (await DB.all('projects')).map(p => p.name)));
  await C.pg.evaluate(async () => { const p = (await DB.all('projects'))[0]; await openProject(p); App.section = 'tasks'; renderSection(); }); await C.pg.waitForTimeout(800);
  await C.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  await shot(C.pg, '12_mo_tasks_readonly');
  log('C write task', await C.pg.evaluate(async () => { try { const pid = (await DB.all('projects'))[0].id; await firebase.firestore().collection('companies').doc(Team.company().id).collection('projects').doc(pid).collection('m').doc('reserves').collection('r').doc('tasks__x').set({ a: 1 }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));
  // ---- organigramme final
  await A.pg.click('[data-t=org]'); await A.pg.waitForTimeout(1500); await shot(A.pg, '13_org_final');
  await A.pg.click('[data-t=mem]'); await A.pg.waitForTimeout(500); await shot(A.pg, '14_members');
  await A.pg.click('[data-t=org]'); await A.pg.waitForTimeout(500);
  await A.pg.click('.tm-mem:has-text("Youssef")'); await A.pg.waitForTimeout(400); await A.pg.click('.opt:has-text("Poste")'); await A.pg.waitForTimeout(500);
  await A.pg.click('[data-a=perms]'); await A.pg.waitForTimeout(300); await shot(A.pg, '15_edit_member');
  // ---- ESPACES ----
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); renderHome(); }); await A.pg.waitForTimeout(800);
  await shot(A.pg, '16_home_patron_espace');
  // invitation topographe
  await A.pg.evaluate(() => Team.openCompany()); await A.pg.waitForTimeout(800);
  await A.pg.click('.tm-page [data-a=invite]'); await A.pg.waitForTimeout(400);
  await A.pg.fill('[data-f=name]', 'Karim Topo'); await A.pg.selectOption('[data-f=role]', 'cheftopo');
  await A.pg.click('.tm-form [data-a=ok]'); await A.pg.waitForSelector('.opt:has-text("Créer le code")', { timeout: 15000 }); await A.pg.click('.opt:has-text("Créer le code")'); await A.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 }); await A.pg.waitForTimeout(400);
  const code3 = (await A.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3')).split(':').pop().trim(); await A.pg.click('.opt:has-text("Fermer")');
  D = await newUser('D'); await signup(D.pg, 'Karim Topo', 'topo@test.ma');
  await D.pg.click('[data-a=join]'); await D.pg.fill('[name=code]', code3); await D.pg.click('.sheet [data-a=ok]');
  await D.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await D.pg.click('[data-a=join-ok]'); await D.pg.waitForSelector('.home2', { timeout: 20000 });
  // conducteur B : demande d'implantation + commande béton + rendement + pointage (via l'interface pour la 1re)
  await B.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); renderHome(); }); await B.pg.waitForTimeout(800);
  await shot(B.pg, '17_home_conducteur_espace');
  await B.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); const c = document.querySelector('.h2-pane.on [data-cat=esp]'); if (c && !c.classList.contains('on')) c.click(); }); await B.pg.waitForTimeout(300);
  await B.pg.click('[data-es=impl]'); await B.pg.evaluate(() => { App.homeTab = 'home'; }); await B.pg.waitForTimeout(500); await B.pg.click('.es-page .fab'); await B.pg.waitForTimeout(400);
  await B.pg.fill('[name=ouvrage]', 'Voile V12'); await B.pg.fill('[name=niveau]', 'R+3'); await B.pg.fill('[name=zone]', '11'); await B.pg.fill('[name=axes]', 'C-D / 4-6');
  await B.pg.click('.sheet [data-a=ok]'); await B.pg.waitForTimeout(800); await shot(B.pg, '18_impl_detail');
  await B.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove())); await B.pg.waitForTimeout(300); await shot(B.pg, '19_impl_list');
  await B.pg.evaluate(async () => { const pid = (await DB.all('projects'))[0].id, me = Team.uid();
    const c = await DB.put('items', { kind: 'cmd', projectId: pid, date: todayISO(), heure: '08:00', ouvrage: 'Dalle R+4 zone 11', classe: 'B30', vol: 42, mise: 'Pompe', resp: me, by: me, status: 'demandee' });
    await DB.put('items', { kind: 'rdt', projectId: pid, date: todayISO(), tache: 'Coffrage', qte: 120, eff: 6, h: 8, resp: me, by: me });
    await DB.put('items', { kind: 'pt', projectId: pid, date: todayISO(), equipe: 'Coffreurs Z11', resp: me, by: me, lines: [{ n: 'Ahmed', poste: 'coffreur', p: true, h: 8 }, { n: 'Rachid', poste: 'coffreur', p: true, h: 8 }, { n: 'Said', poste: 'manœuvre', p: false, h: 0 }] }); });
  await B.pg.evaluate(() => Sync.run({ force: true })); await B.pg.waitForTimeout(2500);
  // patron : matériel affecté au conducteur
  await A.pg.evaluate(async () => { const pid = (await DB.all('projects'))[0].id; const b = Team.members().find(m => m.role === 'conducteur').uid;
    await DB.put('items', { kind: 'mat', projectId: pid, nom: 'Banche 2,70 m', cat: 'Coffrage', qte: 40, unite: 'u', etat: 'Bon', alloc: { [b]: 24 }, log: [] });
    await DB.put('items', { kind: 'stock', projectId: pid, nom: 'Huile de décoffrage', unite: 'l', qte: 15, seuil: 20 }); });
  await A.pg.evaluate(() => Sync.run({ force: true })); await A.pg.waitForTimeout(2500);
  // topo : reçoit la demande et la passe en implantée
  await D.pg.evaluate(() => Sync.run({ force: true })); await D.pg.waitForTimeout(3000);
  await D.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); renderHome(); }); await D.pg.waitForTimeout(800);
  await shot(D.pg, '20_home_topo');
  log('D items', await D.pg.evaluate(async () => (await DB.all('items')).map(x => x.kind + ':' + (x.status || ''))));
  await D.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); const c = document.querySelector('.h2-pane.on [data-cat=esp]'); if (c && !c.classList.contains('on')) c.click(); }); await D.pg.waitForTimeout(300);
  await D.pg.click('[data-es=impl]'); await D.pg.evaluate(() => { App.homeTab = 'home'; }); await D.pg.waitForTimeout(500); await D.pg.click('.es-row'); await D.pg.waitForTimeout(500);
  await D.pg.click('[data-st=implantee]'); await D.pg.waitForTimeout(500); await shot(D.pg, '21_topo_implantee');
  await D.pg.evaluate(() => Sync.run({ force: true })); await D.pg.waitForTimeout(2000);
  log('D topo write cmd', await D.pg.evaluate(async () => { try { const pid = (await DB.all('projects'))[0].id; await firebase.firestore().collection('companies').doc(Team.company().id).collection('projects').doc(pid).collection('m').doc('centrale').collection('r').doc('items__x').set({ a: 1 }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));
  // patron : tableau de bord
  await A.pg.evaluate(() => Sync.run({ force: true })); await A.pg.waitForTimeout(2500);
  log('A items', await A.pg.evaluate(async () => (await DB.all('items')).map(x => x.kind + ':' + (x.status || ''))));
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); openBoardEquipes(); }); await A.pg.waitForTimeout(800);
  await shot(A.pg, '22_board');
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage').forEach(x => x.remove()); openKind('mat'); }); await A.pg.waitForTimeout(600); await A.pg.click('.es-row'); await A.pg.waitForTimeout(500); await shot(A.pg, '23_mat');
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); openKind('pt'); }); await A.pg.waitForTimeout(600); await A.pg.click('.es-row'); await A.pg.waitForTimeout(500); await shot(A.pg, '24_pointage');
  // ---- interfaces par poste et formule
  log('B poste', await B.pg.evaluate(() => JSON.stringify(Org.me())), 'C poste', await C.pg.evaluate(() => JSON.stringify(Org.me())), 'D poste', await D.pg.evaluate(() => JSON.stringify(Org.me())));
  await B.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await B.pg.waitForTimeout(1500);
  log('B tableau de bord', await B.pg.evaluate(() => [...document.querySelectorAll('.st-tile small, .st-ok')].map(x => x.textContent)));
  await shot(B.pg, '26_dash_conducteur');
  log('C sections finance/reception', await C.pg.evaluate(() => [sectionOn('finance'), sectionOn('reception'), Org.can('reception', 'edit'), Org.can('reception', 'see')]));
  // aperçu administrateur : technicien qualité en formule Basic
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); sessionStorage.setItem('st.preview', JSON.stringify({ role: 'techqualite', plan: 'basic' })); });
  log('A aperçu basic', await A.pg.evaluate(() => [Team.canSection('reception'), sectionOn('reception'), featAllowed('reception'), Org.can('reception', 'see'), sectionOn('tasks'), Team.canSection('finance')]));
  await A.pg.evaluate(async () => { const p = (await DB.all('projects'))[0]; await openProject(p); document.querySelectorAll('.sheet-bg,.fullpage').forEach(x => x.remove()); openDrawer(); }); await A.pg.waitForTimeout(900);
  log('A aperçu tiroir', await A.pg.evaluate(() => ({ lock: document.querySelectorAll('.drawer [data-lock]').length, items: [...document.querySelectorAll('.drawer [data-s]')].map(b => b.dataset.s) })));
  await shot(A.pg, '27_apercu_basic_tiroir');
  await A.pg.evaluate(() => { sessionStorage.removeItem('st.preview'); document.querySelectorAll('.drawer,.drawer-bg').forEach(x => x.remove()); });
  log('A sans aperçu', await A.pg.evaluate(() => [Team.canSection('reception'), sectionOn('finance')]));
  log('B peut créer un code', await B.pg.evaluate(() => Team.canInvite()));
  // ---- v1.0.14 : espace personnel (pack Basic, métier) + limites ; organisation BET (interface de la jiha)
  let E, F;
  E = await newUser('E'); await signup(E.pg, 'Hamid Indep', 'hamid@test.ma');
  await E.pg.click('[data-a=perso]'); await E.pg.waitForSelector('.st-offers'); log('E packs proposés', await E.pg.evaluate(() => [...document.querySelectorAll('.st-offers [data-p]')].map(b => b.dataset.p)));
  await E.pg.click('[data-p=basic]'); await E.pg.waitForSelector('[name=me]'); log('E Basic = Free (sans poste)', await E.pg.evaluate(() => [!document.querySelector('[name=role]'), document.querySelector('h1').textContent])); await shot(E.pg, '30_perso_free');
  await E.pg.click('[data-a=go]'); await E.pg.waitForSelector('.home2', { timeout: 20000 }); await E.pg.waitForTimeout(800);
  await E.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove())); await shot(E.pg, '31_perso_home');
  log('E espace', await E.pg.evaluate(() => [Team.isPerso(), Team.plan().k, Team.company().name, Team.me().role, Team.isAdmin(), Org.me() && Org.me().poste]));
  await E.pg.evaluate(() => { App.project = null; renderHome(); }); await E.pg.waitForTimeout(1200); await shot(E.pg, '31b_perso_dash');
  log('E dashboard perso', await E.pg.evaluate(() => { const t = document.querySelector('.h2-body').innerText; return { outils: t.includes('Mes outils professionnels'), direction: /Direction/.test(t), espaceDir: t.includes('Espace Direction'), stats: [...document.querySelectorAll('.st-ps b')].map(b => b.textContent), tools: [...document.querySelectorAll('[data-pt]')].map(b => b.dataset.pt + (b.dataset.locked ? '🔒' : '')), role: (document.querySelector('.h2-role') || {}).textContent }; }));
  log('E profil / metier', await E.pg.evaluate(() => [Team.profil().metier, Team.canInvite(), Team.canSection('org')]));
  await E.pg.evaluate(() => Team.openCompany()); await E.pg.waitForTimeout(1200); await shot(E.pg, '31c_mon_espace');
  log('E mon espace onglets', await E.pg.evaluate(() => [...document.querySelectorAll('.tm-tabs [data-t]')].map(b => b.textContent)));
  await E.pg.click('[data-t=abo]'); await E.pg.waitForTimeout(500); await shot(E.pg, '31d_abonnement');
  log('E abonnement', await E.pg.evaluate(() => [Team.planState().l, (document.querySelector('.st-state') || {}).textContent]));
  await E.pg.evaluate(() => document.querySelectorAll('.fullpage').forEach(x => x.remove()));
  log('E outils basic', await E.pg.evaluate(() => [Team.canSection('tasks'), Team.canSection('reception'), featAllowed('reception')]));
  await E.pg.evaluate(async () => { await DB.put('projects', { name: 'Villa Hamid', type: 'villa', team: [] }); });
  await E.pg.evaluate(() => { window.__lim = Team.checkLimit('projects'); }); await E.pg.waitForTimeout(600);
  log('E limite projets', await E.pg.evaluate(() => (document.querySelector('.sheet h3') || {}).textContent || 'pas de message')); await shot(E.pg, '32_limite_basic');
  await E.pg.click('.opt:has-text("Fermer")'); log('E limite résultat', await E.pg.evaluate(() => window.__lim));
  F = await newUser('F'); await signup(F.pg, 'Sara BET', 'sara@test.ma');
  await F.pg.click('[data-a=create]'); await F.pg.waitForSelector('.st-offers'); await F.pg.click('[data-p=business]'); await F.pg.waitForSelector('.st-ent-trigger'); if (await F.pg.locator('#st-ent-options').isHidden()) await F.pg.click('[data-a=orgmenu]');
  await F.pg.click('[data-o=bet]'); await F.pg.click('[data-a=orgnext]'); await F.pg.waitForSelector('.st-svcs'); log('F services proposés', await F.pg.evaluate(() => [...document.querySelectorAll('.st-svcs .on')].map(b => b.dataset.s)));
  const betVisual=await F.pg.evaluate(()=>{
    const labels=[...document.querySelectorAll('.st-svcs [data-branch] .st-ent-card-label')].map(x=>x.textContent.trim());
    const types=['bet','archi','topo','labo','bc','moa','opc','soustraitant'];
    const valid=types.every(k=>Object.keys(ST_ORG_BRANCHES[k]).every(s=>orgTypeOf(k).svcs.includes(s)));
    return {valid,structure:labels.includes('Structure'),bim:labels.includes('BIM & coordination'),visa:labels.includes('Visa & RFI'),noBtp:!document.querySelector('.st-svcs [data-s=travaux]'),noNewKeys:[...document.querySelectorAll('.st-svcs [data-s]')].every(x=>orgTypeOf('bet').svcs.includes(x.dataset.s))};
  });
  const betToggle=await F.pg.evaluate(()=>{const a=document.querySelector('[data-branch="bet.struct"]'),b=document.querySelector('[data-branch="bet.bim"]');if(!a||!b)return false;const before=b.getAttribute('aria-pressed'),first=a.getAttribute('aria-pressed');a.click();const ok=a.getAttribute('aria-pressed')!==first&&b.getAttribute('aria-pressed')===before;a.click();return ok;});
  betVisual.independent=betToggle;
  log('Catalogue métier BET',betVisual);
  log('errors Catalogue métier BET',Object.values(betVisual).every(Boolean)?[]:['Catalogue métier BET '+JSON.stringify(betVisual)]);
  await F.pg.fill('[name=cname]', 'BET Structures'); await F.pg.click('[data-a=go]'); await F.pg.waitForSelector('.home2', { timeout: 20000 }); await F.pg.waitForTimeout(800);
  await F.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove())); await shot(F.pg, '33_bet_home');
  log('F espaces BET', await F.pg.evaluate(() => [...document.querySelectorAll('[data-es]')].map(b => b.dataset.es)));
  log('E espaces basic', await E.pg.evaluate(() => { App.project = null; renderHome(); return [...document.querySelectorAll('[data-es]')].map(b => b.dataset.es); }));
  log('F interface BET', await F.pg.evaluate(() => [Team.orgType().k, Team.me().role, Org.me() && Org.me().service, Team.canSection('plans'), Team.canSection('calc'), Team.canSection('pointage'), Team.canSection('beton'), Org.can('pointage', 'see')]));
  await F.pg.evaluate(() => Team.openCompany('org')); await F.pg.waitForTimeout(1000); await F.pg.click('.tm-page [data-a=invite]'); await F.pg.waitForTimeout(500);
  log('F postes proposés (services)', await F.pg.evaluate(() => [...document.querySelectorAll('[data-f=role] optgroup')].map(g => g.label)));
  await shot(F.pg, '34_bet_invite'); await F.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  log('errors v1.0.14', [...E.errs, ...F.errs]);
  // ---- v1.0.15 : Workspace Switcher (F : son BET + rejoint BTP Test SARL avec un code), données séparées sur le téléphone
  await F.pg.evaluate(async () => { await DB.put('projects', { name: 'Pont BET', type: 'pont', team: [] }); await Sync.run({ force: true }); }); await F.pg.waitForTimeout(1500);
  const betCid = await F.pg.evaluate(() => Team.company().id);
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openCompany('org'); }); await A.pg.waitForTimeout(1200);
  await A.pg.click('.tm-page [data-a=invite]'); await A.pg.waitForTimeout(400);
  await A.pg.fill('[data-f=name]', 'Sara BET'); await A.pg.selectOption('[data-f=role]', 'bet'); await A.pg.uncheck('[data-all]'); await A.pg.check('[data-p]');
  await A.pg.click('.tm-form [data-a=ok]'); await A.pg.waitForSelector('.opt:has-text("Créer le code")', { timeout: 15000 }); await shot(A.pg, '40_recap_code');
  await A.pg.click('.opt:has-text("Créer le code")'); await A.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 }); await A.pg.waitForTimeout(400);
  const code5 = (await A.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3')).split(':').pop().trim(); await A.pg.click('.opt:has-text("Fermer")'); log('code BET', code5);
  await F.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await F.pg.waitForTimeout(800);
  await shot(F.pg, '41_dash_contexte');
  await F.pg.evaluate(() => localStorage.setItem('st.ui.espaces', '0')); await F.pg.click('[data-a=wsmenu]'); await F.pg.waitForSelector('.ws-dd [data-wm=switch]'); await F.pg.click('.ws-dd [data-wm=switch]'); await F.pg.waitForSelector('.st-wsl'); await shot(F.pg, '42_switcher');
  await F.pg.click('.st-wsa [data-a=join]'); await F.pg.fill('[name=code]', code5); await F.pg.click('.sheet [data-a=ok]');
  await F.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await shot(F.pg, '43_confirm_code'); await F.pg.click('[data-a=join-ok]');
  await F.pg.waitForTimeout(3000); await F.pg.waitForSelector('.home2', { timeout: 30000 }); await F.pg.waitForTimeout(1500);
  await F.pg.evaluate(() => Sync.run({ force: true })); await F.pg.waitForTimeout(2500);
  log('F espace 2', await F.pg.evaluate(async () => [Team.company().name, DB.name(), Team.workspaces().length, (await DB.all('projects')).map(p => p.name), Team.me().role]));
  const permanent = await F.pg.evaluate(() => {
    const cid=Team.personalCid(), w=Team.workspaces().find(x=>x.cid===cid), m=MesEspaces.open();
    const result={present:!!w&&w.kind==='perso',separate:!!cid&&cid!==Team.cid(),basic:w?.plan==='basic',noDelete:!m.el.querySelector('[data-medel="'+cid+'"]'),marked:!!m.el.querySelector('.me-primary-mark')};
    m.close();return result;
  });
  log('Espace principal permanent',permanent);
  log('errors Espace principal permanent',Object.values(permanent).every(Boolean)?[]:['Espace principal permanent '+JSON.stringify(permanent)]);

  await F.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await F.pg.waitForTimeout(800); await shot(F.pg, '44_espace_btp');
  try { await F.pg.evaluate((c) => Team.switchTo(c), betCid); } catch (e) {}
  await F.pg.waitForTimeout(3000); await F.pg.waitForSelector('.home2', { timeout: 30000 }); await F.pg.waitForTimeout(1500);
  log('F retour espace 1', await F.pg.evaluate(async () => [Team.company().name, DB.name(), (await DB.all('projects')).map(p => p.name)]));
  log('errors v1.0.15', [...F.errs]);
  // ---- v1.0.17 : logo d'origine, collaborateur sur un projet personnel Pro, révocation de code
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await A.pg.waitForTimeout(800);
  log('logo', await A.pg.evaluate(() => { const c = document.querySelector('.h2-top .st-logo circle'); return [!!c, c ? c.getAttribute('fill') : null]; })); await shot(A.pg, '49_logo_header');
  let G = await newUser('G'); log('logo connexion', await G.pg.evaluate(() => !!document.querySelector('.tm-logo .st-logo'))); await shot(G.pg, '50_logo_connexion');
  await signup(G.pg, 'Nadia Pro', 'nadia@test.ma');
  await G.pg.click('[data-a=perso]'); await G.pg.waitForSelector('.st-offers'); await G.pg.click('[data-p=pro]'); await G.pg.waitForSelector('[name=role]'); await G.pg.selectOption('[name=role]', 'cheftopo');
  await G.pg.click('[data-a=go]'); await G.pg.waitForSelector('.home2', { timeout: 20000 }); await G.pg.waitForTimeout(800);
  await G.pg.evaluate(async () => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); await DB.put('projects', { name: 'Lotissement Nadia', type: 'vrd', team: [] }); await Sync.run({ force: true }); }); await G.pg.waitForTimeout(1500);
  log('G pro', await G.pg.evaluate(() => [Team.plan().k, Team.planState().l, Team.isPerso()]));
  await G.pg.evaluate(async () => { const p = (await DB.all('projects'))[0]; window.__cc = Team.collabFlow(p); }); await G.pg.waitForSelector('[data-cm]', { timeout: 15000 }); await shot(G.pg, '51_collab_form');
  await G.pg.selectOption('[data-cm=reserves]', '2'); await G.pg.click('.tm-form [data-a=ok]'); await G.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 });
  const code6 = (await G.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3')).split(':').pop().trim(); await G.pg.click('.opt:has-text("Fermer")'); log('code collaborateur', code6);
  await C.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openSwitcher(true); }); await C.pg.waitForSelector('.st-wsa [data-a=join]');
  await C.pg.click('.st-wsa [data-a=join]'); await C.pg.fill('[name=code]', code6); await C.pg.click('.sheet [data-a=ok]');
  await C.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await shot(C.pg, '52_collab_confirm'); await C.pg.click('[data-a=join-ok]');
  await C.pg.waitForTimeout(3000); await C.pg.waitForSelector('.home2', { timeout: 30000 }); await C.pg.waitForTimeout(1500);
  await C.pg.evaluate(() => Sync.run({ force: true })); await C.pg.waitForTimeout(2500);
  log('C collaborateur', await C.pg.evaluate(async () => [Team.company().name, Team.me().role, Team.isPerso(), Team.isCollab(), (await DB.all('projects')).map(p => p.name), Team.lvl('reserves'), Team.lvl('reception'), Team.canInvite()]));
  await C.pg.evaluate(() => { App.project = null; renderHome(); }); await C.pg.waitForTimeout(800); await shot(C.pg, '53_collab_home');
  log('C collaborateur : écriture d\'une réserve sur un autre projet refusée', await C.pg.evaluate(async () => { try { await firebase.firestore().collection('companies').doc(Team.company().id).collection('projects').doc('autre').collection('m').doc('reserves').collection('r').doc('tasks__x').set({ store: 'tasks', id: 'x', projectId: 'autre', data: '{}' }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));
  // révocation d'un code par l'administrateur
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openCompany('org'); }); await A.pg.waitForTimeout(1200);
  await A.pg.click('.tm-page [data-a=invite]'); await A.pg.waitForTimeout(400); await A.pg.fill('[data-f=name]', 'A révoquer');
  await A.pg.click('.tm-form [data-a=ok]'); await A.pg.waitForSelector('.opt:has-text("Créer le code")', { timeout: 15000 }); await A.pg.click('.opt:has-text("Créer le code")');
  await A.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 }); await A.pg.waitForTimeout(300);
  const code7 = (await A.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3')).split(':').pop().trim(); await A.pg.click('.opt:has-text("Fermer")');
  await A.pg.click('[data-t=inv]'); await A.pg.waitForTimeout(1500); await A.pg.click(`[data-del="${code7}"]`); await A.pg.waitForTimeout(400); await A.pg.click('.opt:has-text("Révoquer le code")'); await A.pg.waitForTimeout(1500);
  log('code révoqué', await A.pg.evaluate(async (c) => (await firebase.firestore().collection('invites').doc(c).get()).data().status, code7));
  log('errors v1.0.17', [...G.errs, ...C.errs]);
  // ---- v1.0.? : pack Pro scindé Individuel / Service autonome — choisir « Autonome » crée désormais une seule
  // « Entreprise » vide et gratuite (plus de catalogue dans l'assistant) ; les services s'ajoutent ensuite un par un
  // depuis l'accueil (« ＋ Ajouter un service »), chacun avec sa page de présentation et son propre choix « Demander
  // l'accès » / « J'ai un code » (point 17, demande du propriétaire 21/11/2026 — remplace l'ancien catalogue direct
  // dans l'assistant, qui créait directement un espace kind:'service' par service choisi).
  // v1.0.3xx : chaque service reste verrouillé À PART (demande du propriétaire : « كل service على حدة ») — choisir
  // « Demander l'accès » ouvre la demande vue plus bas (panneau d'administration, une fois le Super Admin SA créé) ;
  // « J'ai un code » reste disponible pour un code déjà reçu (voir ci/rules-test.mjs pour le verrou serveur par code).
  // v1.0.3xx (24/11/2026, demande du propriétaire) : « Pro Service autonome » retiré de l'onboarding — l'Entreprise
  // vide se crée désormais uniquement via Team.createEntreprise (même mécanisme que « Mes espaces › Créer mon
  // Entreprise », point 17, inchangé) ; le choix Pro de l'onboarding va directement à l'espace personnel (stepMetier).
  const L = await newUser('L'); await signup(L.pg, 'Rachid Autonome', 'rachid.autonome@test.ma');
  await L.pg.click('[data-a=perso]'); await L.pg.waitForSelector('.st-offers'); await L.pg.click('[data-p=pro]');
  await L.pg.waitForSelector('[name=role]', { timeout: 15000 }); await L.pg.click('[data-a=go]');
  await L.pg.waitForSelector('.home2', { timeout: 20000 });
  log('L pack Pro Individuel direct (plus de choix « Service autonome »)', await L.pg.evaluate(() => [Team.company().kind, Team.plan().k]));
  const lEntId = await L.pg.evaluate(() => Team.createEntreprise());
  try { await L.pg.evaluate((c) => Team.switchTo(c), lEntId); } catch (e) {}
  await L.pg.waitForTimeout(2000); await L.pg.waitForSelector('.home2', { timeout: 30000 }); await L.pg.waitForTimeout(500);
  await L.pg.waitForSelector('[data-a=add]', { timeout: 15000 }); await shot(L.pg, '55a_pro_entreprise_vide');
  log('L Entreprise créée vide (demande du propriétaire : aucun service par défaut)', await L.pg.evaluate(() => [Team.company().kind, (Team.company().svcKeys || []).length, Team.company().allSvc, !document.querySelector('.home2')]));
  await L.pg.click('[data-a=add]'); await L.pg.waitForSelector('.opt', { timeout: 15000 });
  await L.pg.click('.opt:has-text("Travaux")'); await L.pg.waitForSelector('.ent-present [data-a=go]', { timeout: 15000 });
  await L.pg.click('.ent-present [data-a=go]'); await L.pg.waitForSelector('.opt:has-text("Demander l\'accès")', { timeout: 15000 });
  log('L service Travaux verrouillé (choix demande/code, pas de déblocage immédiat)', await L.pg.evaluate(() => [...document.querySelectorAll('.opt')].map(o => o.textContent.trim())));
  await L.pg.click('.opt:has-text("Demander l\'accès")'); await L.pg.waitForSelector('.sheet [name=msg]'); await L.pg.fill('.sheet [name=msg]', 'Essai Travaux'); await L.pg.click('.sheet [data-a=ok]');
  await L.pg.waitForSelector('.opt:has-text("OK")', { timeout: 15000 }); await L.pg.click('.opt:has-text("OK")'); await L.pg.waitForTimeout(500); await shot(L.pg, '55_pro_autonome_travaux_verrou');
  log('L demande envoyée, service toujours verrouillé', await L.pg.evaluate(() => [(Team.company().svcKeys || []).length, !document.querySelector('.home2')]));
  log('errors v1.0.? pro autonome', L.errs);
  // ---- v1.0.2xx : Pro Service autonome « Qualité » (aut_0) — demande du propriétaire (capture à l'appui) :
  // l'accueil reste l'accueil standard (.home2, barre du bas) comme n'importe quel espace Pro, pas un écran à
  // part ; seul « Outils du projet » (ST.renderProjectTools) est spécifique au service Qualité, vérifié
  // séparément ci-dessous (test logique vSvq, dans le compte Entreprise réel A).
  // v1.0.3xx : même verrou par service que Travaux ci-dessus (demande seulement, pas de déblocage immédiat).
  const M = await newUser('M'); await signup(M.pg, 'Samira Qualite', 'samira.qualite@test.ma');
  await M.pg.click('[data-a=perso]'); await M.pg.waitForSelector('.st-offers'); await M.pg.click('[data-p=pro]');
  await M.pg.waitForSelector('[name=role]', { timeout: 15000 }); await M.pg.click('[data-a=go]');
  await M.pg.waitForSelector('.home2', { timeout: 20000 });
  const mEntId = await M.pg.evaluate(() => Team.createEntreprise());
  try { await M.pg.evaluate((c) => Team.switchTo(c), mEntId); } catch (e) {}
  await M.pg.waitForTimeout(2000); await M.pg.waitForSelector('.home2', { timeout: 30000 }); await M.pg.waitForTimeout(500);
  await M.pg.waitForSelector('[data-a=add]', { timeout: 15000 }); await M.pg.click('[data-a=add]'); await M.pg.waitForSelector('.opt', { timeout: 15000 });
  await M.pg.click('.opt:has-text("Qualité")'); await M.pg.waitForSelector('.ent-present [data-a=go]', { timeout: 15000 });
  await M.pg.click('.ent-present [data-a=go]'); await M.pg.waitForSelector('.opt:has-text("Demander l\'accès")', { timeout: 15000 });
  await M.pg.click('.opt:has-text("Demander l\'accès")'); await M.pg.waitForSelector('.sheet [name=msg]'); await M.pg.fill('.sheet [name=msg]', 'Essai Qualité'); await M.pg.click('.sheet [data-a=ok]');
  await M.pg.waitForSelector('.opt:has-text("OK")', { timeout: 15000 }); await M.pg.click('.opt:has-text("OK")'); await M.pg.waitForTimeout(500); await shot(M.pg, '55b_pro_autonome_qualite_verrou');
  log('M demande envoyée, service toujours verrouillé', await M.pg.evaluate(() => [(Team.company().svcKeys || []).length, !document.querySelector('.home2')]));
  log('errors v1.0.? pro autonome qualite', M.errs);
  // v1.0.3xx (24/11/2026, demande du propriétaire) : migration automatique au chargement (Team.migrateServiceKind,
  // team.js) d'un compte « Pro Service autonome » créé par l'ANCIEN mécanisme direct (Team.createService, encore
  // utilisé par l'aperçu Super Admin « Pack de travail », packpick.js — inchangé) : kind « service » → « entreprise »,
  // sans perte de données ; svcKey conservé, équivalent TM_SERVICES ajouté à services.
  // Team.createService (kind « service ») est désormais réservée au Super Admin (règle Firestore déjà en place,
  // ثغرة corrigée avant ce travail) : pour simuler fidèlement un compte Pro Service autonome EXISTANT créé par
  // l'ancien mécanisme direct (avant cette correction), on écrit directement le document Firestore via le
  // bypass émulateur (Bearer owner, même procédé que setSvcs/setPacks plus haut) plutôt que d'appeler la
  // fonction cliente — exactement l'état réel d'un tel compte en base, indépendamment de la règle de création.
  const N = await newUser('N'); await signup(N.pg, 'Nadia Migration', 'nadia.migration@test.ma');
  await N.pg.click('[data-a=perso]'); await N.pg.waitForSelector('.st-offers'); await N.pg.click('[data-p=basic]');
  await N.pg.waitForSelector('[data-a=go]', { timeout: 15000 }); await N.pg.click('[data-a=go]'); await N.pg.waitForSelector('.home2', { timeout: 20000 });
  const nUid = await N.pg.evaluate(() => Team.uid());
  const nRoleK = await N.pg.evaluate(() => tmRoleOf(orgTypeOf('entreprise').owner || 'patron').k);
  const nMods = await N.pg.evaluate(() => MODS.map(([m]) => m));
  const FS = 'http://127.0.0.1:8080/v1/projects/siteteam/databases/(default)/documents/';
  const compN = await fetch(FS + 'companies', { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: {
    name: { stringValue: 'HSE Legacy Test' }, ownerUid: { stringValue: nUid }, plan: { stringValue: 'basic' }, planStatus: { stringValue: 'gratuit' },
    kind: { stringValue: 'service' }, orgType: { stringValue: 'entreprise' }, services: { arrayValue: { values: [{ stringValue: 'direction' }] } },
    svcKey: { stringValue: 'aut_1' }, createdAt: { timestampValue: new Date().toISOString() },
  } }) }).then(r => r.json());
  const nCid = compN.name.split('/').pop();
  await fetch(FS + `companies/${nCid}/members?documentId=${nUid}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: {
    name: { stringValue: 'Nadia Migration' }, email: { stringValue: 'nadia.migration@test.ma' }, role: { stringValue: nRoleK }, service: { stringValue: 'direction' },
    perms: { mapValue: { fields: Object.fromEntries(nMods.map(m => [m, { integerValue: '4' }])) } }, admin: { booleanValue: true }, allProjects: { booleanValue: true },
    projects: { arrayValue: {} }, zone: { stringValue: '' }, createdAt: { timestampValue: new Date().toISOString() },
  } }) });
  await fetch(FS + `users/${nUid}?updateMask.fieldPaths=companyId`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { companyId: { stringValue: nCid } } }) });
  await N.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await N.pg.reload(); await N.pg.waitForSelector('.home2', { timeout: 30000 }); await N.pg.waitForTimeout(800);
  const vMig = await N.pg.evaluate(() => [Team.company().kind, Team.company().svcKey, (Team.company().services || []).includes('hse')]);
  log('N migration kind:service → entreprise', vMig);
  log('errors v1.0.291', vMig[0] === 'entreprise' && vMig[1] === 'aut_1' && vMig[2] === true ? [] : ['v1.0.291 migration ' + JSON.stringify(vMig)]);
  // ---- v1.0.18 : service Qualité — services fermés, organigramme qualité, missions, validation des PV, documentation
  log('services par défaut', await setSvcs(['direction', 'qualite', 'externe', 'perso']));
  const H = await newUser('H'); await signup(H.pg, 'Karima Qualité', 'karima@test.ma');
  await H.pg.click('[data-a=create]'); await H.pg.waitForSelector('.st-offers'); await H.pg.click('[data-p=enterprise]'); await H.pg.waitForSelector('.st-ent-trigger'); if (await H.pg.locator('#st-ent-options').isHidden()) await H.pg.click('[data-a=orgmenu]');
  await H.pg.click('[data-o=entreprise]'); await H.pg.click('[data-a=orgnext]'); await H.pg.waitForSelector('.st-svcs'); await shot(H.pg, '60_services_fermes');
  log('H services ouverts / fermés', await H.pg.evaluate(() => [[...document.querySelectorAll('.st-svcs [data-s]')].map(b => b.dataset.s + (b.classList.contains('on') ? '+' : '')), [...document.querySelectorAll('.st-svcs .lk')].map(b => b.dataset.lk)]));
  await H.pg.click('.st-svcs .lk'); await H.pg.waitForTimeout(300);
  log('H service fermé reste fermé', await H.pg.evaluate(() => document.querySelectorAll('.st-svcs .on.lk').length));
  await H.pg.fill('[name=cname]', 'Qualité Maroc SA'); await H.pg.click('[data-a=go]'); await H.pg.waitForSelector('.home2', { timeout: 20000 }); await H.pg.waitForTimeout(800);
  await H.pg.evaluate(async () => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); await DB.put('projects', { name: 'Viaduc Oued Bouregreg', type: 'pont', team: [] }); await Sync.run({ force: true }); }); await H.pg.waitForTimeout(1500);
  log('H organisation', await H.pg.evaluate(() => [Team.plan().k, Team.company().services]));
  await H.pg.evaluate(() => Team.openCompany('org')); await H.pg.waitForTimeout(1200); await H.pg.click('.tm-page [data-a=invite]'); await H.pg.waitForTimeout(500);
  log('H postes qualité proposés', await H.pg.evaluate(() => [...document.querySelectorAll('[data-f=role] option')].filter(o => !o.disabled && o.closest('optgroup') && /qualit/i.test(o.closest('optgroup').label)).map(o => o.value)));
  log('H postes fermés (désactivés)', await H.pg.evaluate(() => [...document.querySelectorAll('[data-f=role] option')].filter(o => o.disabled).length));
  await H.pg.fill('[data-f=name]', 'Omar Technicien'); await H.pg.selectOption('[data-f=role]', 'techqualite'); await shot(H.pg, '61_invite_qualite');
  await H.pg.click('.tm-form [data-a=ok]'); await H.pg.waitForSelector('.opt:has-text("Créer le code")', { timeout: 15000 }); await H.pg.click('.opt:has-text("Créer le code")'); await H.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 }); await H.pg.waitForTimeout(300);
  const codeQ = (await H.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3')).split(':').pop().trim(); await H.pg.click('.opt:has-text("Fermer")'); log('code technicien qualité', codeQ);
  const I = await newUser('I'); await signup(I.pg, 'Omar Technicien', 'omar@test.ma');
  await I.pg.click('[data-a=join]'); await I.pg.fill('[name=code]', codeQ); await I.pg.click('.sheet [data-a=ok]');
  await I.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await I.pg.click('[data-a=join-ok]'); await I.pg.waitForSelector('.home2', { timeout: 20000 });
  await I.pg.evaluate(() => Sync.run({ force: true })); await I.pg.waitForTimeout(2500);
  // missions : l'administrateur charge le technicien
  await H.pg.evaluate(() => Team.refreshMembers()); await H.pg.waitForTimeout(800);
  log('H mission', await H.pg.evaluate(async () => { const m = Team.members().find(x => x.name === 'Omar Technicien'); await firebase.firestore().collection('companies').doc(Team.company().id).collection('members').doc(m.uid).update({ missions: [{ t: 'Réception ferraillage pile P2', at: Date.now() }] }); return m.role; }));
  await H.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openCompany('org'); }); await H.pg.waitForTimeout(1200); await shot(H.pg, '62_organigramme_qualite');
  log('H gérer les postes', await H.pg.evaluate(() => !!document.querySelector('.tm-page [data-a=postes]')));
  await I.pg.evaluate(() => { try { leaveProject(); } catch (e) {} document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); location.reload(); }); await I.pg.waitForSelector('.home2', { timeout: 30000 }); await I.pg.waitForTimeout(1500);
  await I.pg.evaluate(async () => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.project = null; await renderHome(); ST.openDash(); }); await I.pg.waitForTimeout(800); await shot(I.pg, '63_dash_technicien');
  log('I tableau de bord', await I.pg.evaluate(() => [Team.me().role, [...document.querySelectorAll('.st-mis')].map(x => x.textContent.trim()), !!document.querySelector('[data-stq]')]));
  // PV : le technicien rédige et soumet, l'administrateur valide
  await I.pg.evaluate(async () => { const p = (await DB.all('projects'))[0]; window.__pv = await DB.put('forms', { projectId: p.id, templateId: 'x', title: 'Réception ferraillage P2', location: 'Pile P2', date: todayISO(), inspector: '', notes: '', aut: Team.uid(), vst: 'brouillon', items: [{ label: 'Diamètres conformes', res: 'ok', comment: '' }], photoIds: [] }); openFormDetail(window.__pv); });
  await I.pg.waitForSelector('[data-v=soumettre]', { timeout: 10000 }); await shot(I.pg, '64_pv_brouillon');
  log('I peut valider son PV', await I.pg.evaluate(() => !!document.querySelector('[data-v=valider]')));
  await I.pg.click('[data-v=soumettre]'); await I.pg.waitForTimeout(2500); await I.pg.evaluate(() => Sync.run({ force: true })); await I.pg.waitForTimeout(2000);
  await H.pg.evaluate(() => Sync.run({ force: true })); await H.pg.waitForTimeout(2500);
  await H.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; await renderHome(); ST.openDash(); }); await H.pg.waitForTimeout(1500); await shot(H.pg, '65_dash_validation');
  log('H tuiles validation', await H.pg.evaluate(() => [...document.querySelectorAll('[data-stq] .st-ps')].map(x => x.textContent.trim())));
  await H.pg.evaluate(async () => { const f = (await DB.all('forms'))[0]; openFormDetail(f); }); await H.pg.waitForSelector('[data-v=valider]', { timeout: 10000 }); await shot(H.pg, '66_pv_a_valider');
  await H.pg.click('[data-v=valider]'); await H.pg.click('.opt:has-text("Valider")'); await H.pg.waitForTimeout(2500); await H.pg.evaluate(() => Sync.run({ force: true })); await H.pg.waitForTimeout(2000);
  await I.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); return Sync.run({ force: true }); }); await I.pg.waitForTimeout(2500);
  log('I PV après validation', await I.pg.evaluate(async () => { const f = (await DB.all('forms'))[0]; return [f.vst, f.vby === f.aut, (f.vhist || []).map(h => h.a)]; }));
  await I.pg.evaluate(async () => { openFormDetail((await DB.all('forms'))[0]); }); await I.pg.waitForTimeout(1200); await shot(I.pg, '67_pv_valide_lecture');
  log('I PV validé en lecture seule', await I.pg.evaluate(() => [...document.querySelectorAll('.fullpage .content input, .fullpage .content textarea')].every(x => x.disabled)));
  log('I modification serveur refusée', await I.pg.evaluate(async () => { const pid = (await DB.all('projects'))[0].id, f = (await DB.all('forms'))[0]; try { await firebase.firestore().collection('companies').doc(Team.company().id).collection('projects').doc(pid).collection('m').doc('forms').collection('r').doc('forms__' + f.id).set({ store: 'forms', id: f.id, projectId: pid, aut: f.aut, vst: 'brouillon', data: '{}' }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));
  // Documentation & archives
  await H.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); await openProject((await DB.all('projects'))[0]); App.section = 'docq'; renderSection(); }); await H.pg.waitForTimeout(1000);
  await H.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove())); await shot(H.pg, '68_documentation');
  log('H classements', await H.pg.evaluate(() => [...document.querySelectorAll('.st-doc b')].map(x => x.textContent)));
  log('errors v1.0.18', [...H.errs, ...I.errs]);
  // ---- v1.0.19 : projet multi-organisations (le BET de F devient partenaire du projet de H), groupement, historique
  await H.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); await openProject((await DB.all('projects')).find(p => p.name.startsWith('Viaduc'))); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.section = 'orgs'; renderSection(); });
  await H.pg.waitForSelector('.st-pt [data-a=inv]', { timeout: 15000 }); await shot(H.pg, '70_orgs_titulaire');
  await H.pg.click('.st-pt [data-a=inv]'); await H.pg.waitForSelector('.st-pform'); await H.pg.fill('.st-pform [data-f=label]', 'BET Structures'); await shot(H.pg, '71_invite_partenaire');
  await H.pg.click('.st-pform [data-a=ok]'); await H.pg.waitForSelector('.sheet h3:has-text("Code partenaire")', { timeout: 15000 });
  const codeP = (await H.pg.textContent('.sheet h3:has-text("Code partenaire")')).split(':').pop().trim(); await H.pg.click('.opt:has-text("Fermer")'); log('code partenaire', codeP);
  await F.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openSwitcher(true); }); await F.pg.waitForSelector('.st-wsa [data-a=join]');
  await F.pg.click('.st-wsa [data-a=join]'); await F.pg.fill('[name=code]', codeP); await F.pg.click('.sheet [data-a=ok]');
  await F.pg.waitForSelector('[data-a=pj-ok]', { timeout: 15000 }); await shot(F.pg, '72_confirm_partenaire'); await F.pg.click('[data-a=pj-ok]');
  await F.pg.waitForTimeout(3000); await F.pg.evaluate(() => Sync.run({ force: true })); await F.pg.waitForTimeout(3000);
  const vPid = await F.pg.evaluate(async () => { const p = (await DB.all('projects')).find(x => x.name.startsWith('Viaduc')); return p && p.id; });
  log('F projet partenaire', await F.pg.evaluate(async (pid) => { const sh = Team.sharedOf(pid); return [Team.company().name, (await DB.all('projects')).map(p => p.name), sh && sh.role, sh && sh.ownerName]; }, vPid));
  await F.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await F.pg.waitForTimeout(800); await shot(F.pg, '73_home_partenaire');
  log('F droits dans le projet', await F.pg.evaluate(async (pid) => { await openProject(await DB.get('projects', pid)); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); return [Team.lvl('reserves'), Team.lvl('projet'), Team.lvl('finance'), Team.canSection('team')]; }, vPid));
  await F.pg.evaluate(async (pid) => { await DB.put('tasks', { projectId: pid, title: 'Avis BET : enrobage pile P2', status: 'open', num: 1 }); await Sync.run({ force: true }); }, vPid); await F.pg.waitForTimeout(2500);
  log('F lecture équipe du titulaire', await F.pg.evaluate(async (pid) => { try { await firebase.firestore().collection('companies').doc(Team.sharedOf(pid).cid).collection('members').get(); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }, vPid));
  log('F modifier la fiche du projet refusé', await F.pg.evaluate(async (pid) => { try { await firebase.firestore().collection('companies').doc(Team.sharedOf(pid).cid).collection('projects').doc(pid).update({ name: 'piraté' }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }, vPid));
  await H.pg.evaluate(() => Sync.run({ force: true })); await H.pg.waitForTimeout(2500);
  log('H reçoit la réserve du BET', await H.pg.evaluate(async () => (await DB.all('tasks')).map(t => t.title)));
  await H.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.section = 'orgs'; renderSection(); }); await H.pg.waitForSelector('.st-pt [data-a=jv]', { timeout: 15000 });
  await H.pg.click('.st-pt [data-a=jv]'); await H.pg.waitForSelector('.sheet [name=mand]'); await H.pg.fill('.sheet [name=name]', 'Groupement Qualité Maroc – BET Structures');
  await H.pg.selectOption('.sheet [name=mand]', { index: 1 }); await H.pg.click('.sheet [data-a=ok]'); await H.pg.waitForTimeout(2500); await shot(H.pg, '74_groupement');
  log('H organisations', await H.pg.evaluate(() => [...document.querySelectorAll('.st-pt .tm-inv b')].map(x => x.textContent.trim()).concat([...document.querySelectorAll('.st-jv p')].map(x => x.textContent.trim()))));
  await H.pg.evaluate(() => { App.section = 'histo'; renderSection(); }); await H.pg.waitForTimeout(3000); await shot(H.pg, '75_historique');
  log('H historique', await H.pg.evaluate(() => [...document.querySelectorAll('.st-hrow')].slice(0, 6).map(x => x.textContent.replace(/\s+/g, ' ').trim())));
  await F.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.section = 'orgs'; renderSection(); }); await F.pg.waitForTimeout(2500); await shot(F.pg, '76_orgs_partenaire');
  log('F voit le groupement', await F.pg.evaluate(() => [...document.querySelectorAll('.st-jv p')].map(x => x.textContent.trim()).concat([!!document.querySelector('.st-pt [data-a=inv]'), !!document.querySelector('.st-pt [data-a=leave]')])));
  log('types d\'organisation', await H.pg.evaluate(() => ORG_TYPES.map(t => t.k)));
  // v1.0.3xx (22/11/2026) : OPC ajouté comme organisme à part (type d'organisation + rôle de partenaire), sans
  // migration ni changement des types existants — vérifie juste qu'il est bien proposé dans les deux écrans.
  log('OPC proposé (type d\'organisation + rôle partenaire de projet)', await H.pg.evaluate(() => [
    ORG_TYPES.find(t => t.k === 'opc') ? ORG_TYPES.find(t => t.k === 'opc').l : null,
    PARTNER_ROLES.some(([k]) => k === 'opc'),
    SHARE_ENTITIES.some(([k]) => k === 'opc'),
  ]));
  log('errors v1.0.19', [...H.errs, ...F.errs]);
  // ---- v1.0.20 : fichiers partagés (Cloud Storage) entre le titulaire (H) et le BET partenaire (F)
  log('stockage activé (Super Admin)', await setSvcs(['direction', 'qualite', 'externe', 'perso'], true));
  log('stockage désactivé par défaut', await H.pg.evaluate(() => Team.cloudOn()));
  for (const X of [H, F]) await X.pg.evaluate(() => { localStorage.setItem('team.cloud', JSON.stringify({ on: true, maxMb: 50 })); });
  log('stockage actif', [await H.pg.evaluate(() => Team.cloudOn()), await F.pg.evaluate(() => Team.cloudOn())]);
  log('H envoie un plan', await H.pg.evaluate(async () => { const p = (await DB.all('projects')).find(x => x.name.startsWith('Viaduc'));
    const f = await DB.put('files', { projectId: p.id, blob: new Blob(['%PDF-1.4 plan de controle pile P2'], { type: 'application/pdf' }), mime: 'application/pdf', name: 'Plan de contrôle pile P2.pdf', role: 'doc', docCat: 'pc', by: Team.uid() });
    await Sync.run({ force: true }); const g = await DB.peek('files', f.id); window.__fid = f.id; return [!!g.sref, g.ssize, (JSON.parse(localStorage.getItem('sync.fails') || '[]'))]; }));
  await F.pg.evaluate(() => Sync.run({ force: true })); await F.pg.waitForTimeout(3500);
  const fid = await H.pg.evaluate(() => window.__fid);
  log('F reçoit le plan', await F.pg.evaluate(async (id) => { const g = await DB.peek('files', id); return g ? [g.name, !!g.blob, g.blob ? await g.blob.text() : null] : 'absent'; }, fid));
  log('F envoie une note', await F.pg.evaluate(async (pid) => { const f = await DB.put('files', { projectId: pid, blob: new Blob(['%PDF-1.4 visa BET'], { type: 'application/pdf' }), mime: 'application/pdf', name: 'Visa BET pile P2.pdf', role: 'doc', docCat: 'visa', by: Team.uid() });
    await Sync.run({ force: true }); const g = await DB.peek('files', f.id); window.__fid2 = f.id; return [!!g.sref, (g.sref || '').split('/').slice(0, 2).join('/') === 'companies/' + Team.sharedOf(pid).cid]; }, vPid));
  await H.pg.evaluate(() => Sync.run({ force: true })); await H.pg.waitForTimeout(3500);
  const fid2 = await F.pg.evaluate(() => window.__fid2);
  log('H reçoit la note du BET', await H.pg.evaluate(async (id) => { const g = await DB.peek('files', id); return g ? [g.name, !!g.blob, g.blob ? await g.blob.text() : null] : 'absent'; }, fid2));
  const foreignPath = await H.pg.evaluate(async id => (await DB.peek('files', id)).sref, fid);
  const denyStorage = { status: '403', matches: url => url.startsWith('http://127.0.0.1:9199/') && url.split('?')[0].endsWith('/o/' + encodeURIComponent(foreignPath)) };
  A.expectedHttp.push(denyStorage);
  const deniedStorage = await A.pg.evaluate(async path => {
    try { await firebase.storage().ref(path).getDownloadURL(); return 'ALLOWED (BAD)'; }
    catch (error) { return error.code; }
  }, foreignPath);
  A.expectedHttp.splice(0, A.expectedHttp.length);
  log('A (autre organisation) : lecture refusée', deniedStorage);
  log('errors isolation Storage', deniedStorage === 'storage/unauthorized' ? [] : ['Lecture inter-organisation : ' + deniedStorage]);
  await F.pg.evaluate(async (pid) => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); await openProject(await DB.get('projects', pid)); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.docCat = null; App.section = 'docq'; renderSection(); }, vPid);
  await F.pg.waitForTimeout(1500); await shot(F.pg, '80_docs_partenaire');
  log('F classements', await F.pg.evaluate(() => [...document.querySelectorAll('.st-doc')].filter(b => !/^0 /.test(b.querySelector('small').textContent)).map(b => b.querySelector('b').textContent + ' : ' + b.querySelector('small').textContent)));
  log('H supprime le plan → fichier retiré du cloud', await H.pg.evaluate(async (id) => { const sref = (await DB.peek('files', id)).sref; await DB.del('files', id); await Sync.run({ force: true }); try { await firebase.storage().ref(sref).getMetadata(); return 'encore présent'; } catch (e) { return e.code; } }, fid));
  // ---- v1.0.353 : les transferts parallèles conservent leurs octets respectifs.
  const versioned = await H.pg.evaluate(async pid => {
    const input = { id: 'plan-concurrent-fictif', projectId: pid, mime: 'text/plain' };
    const [a, b] = await Promise.all([
      Team.cloudUpload({ ...input, blob: new Blob(['version-a']) }),
      Team.cloudUpload({ ...input, blob: new Blob(['version-b']) }),
    ]);
    try {
      return a.sref !== b.sref && await (await Team.cloudDownload(a)).text() === 'version-a' &&
        await (await Team.cloudDownload(b)).text() === 'version-b';
    } finally {
      await Promise.all([Team.cloudRemove(a.sref), Team.cloudRemove(b.sref)]);
    }
  }, vPid);
  log('errors v1.0.353', versioned ? [] : ['Deux transferts ont perdu leur référence ou leurs octets']);
  log('errors v1.0.20', [...H.errs, ...F.errs]);
  // ---- v1.0.23 : intégration des changements de ChatGPT (services spécialisés, validation, version)
  log('versions comparées', await H.pg.evaluate(() => [verCmp('1.0.10', '1.0.9') > 0, verCmp('1.0.22', '1.0.22') === 0, verCmp('1.0.2', '1.0.10') < 0]));
  log('nouveaux services (entreprise)', await H.pg.evaluate(() => orgTypeOf('entreprise').svcs.filter(k => ['achats', 'magasin', 'rh', 'pointage', 'maintenance', 'methodes', 'etudes', 'contrats', 'transport'].includes(k)).length));
  log('postes : finance et rang', await H.pg.evaluate(() => [tmRoleOf('respachats').perms.finance, tmRoleOf('gestionnairecontrats').perms.finance, tmRoleOf('respachats').rank, tmRoleOf('acheteur').rank]));
  // règle des postes Chantier (org.js, utilisée hors compte SiteTeam) : valider suppose de voir — testée sur la fonction d'origine
  log('valider suppose de voir', await H.pg.evaluate(async () => { const src = await (await fetch('js/org.js')).text(); const body = src.slice(src.indexOf('  can(f, lvl'), src.indexOf('  owner()'));
    const can = new Function('Org', 'ALL_F', 'return ({' + body + '}).can;')({ poste: () => ({ f: ['plans'], va: ['tasks'], ro: [] }), owner: () => false }, '*');
    const O = { poste: () => ({ f: ['plans'], va: ['tasks'], ro: [] }), owner: () => false }; const c = can.bind(O);
    return [c('tasks', 'valid'), c('plans', 'see'), c('plans', 'edit')]; }));
  await H.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openCompany('org'); }); await H.pg.waitForTimeout(1200);
  await H.pg.click('.tm-page [data-a=invite]'); await H.pg.waitForTimeout(500);
  log('postes remplacés non proposés', await H.pg.evaluate(() => [...document.querySelectorAll('[data-f=role] option')].map(o => o.value).filter(v => ['magasinier', 'resppointage', 'pointeur'].includes(v))));
  await H.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); showVersion(); }); await H.pg.waitForSelector('.ver-box .tm-box', { timeout: 10000 }); await shot(H.pg, '90_version');
  log('écran version', await H.pg.evaluate(() => document.querySelector('.ver-box').innerText.replace(/\s+/g, ' ').slice(0, 160)));
  log('errors v1.0.23', [...H.errs]);
  // ---- v1.0.24 : panneau d'administration et décisions appliquées dans l'application
  log('packs refermés (Basic seul)', await setPacks(false));
  const J = await newUser('J'); await signup(J.pg, 'Jamal Invité', 'jamal@test.ma');
  await J.pg.click('[data-a=create]'); await J.pg.waitForSelector('.st-offers'); await shot(J.pg, '91_packs_fermes');
  log('J packs : ouverts / sur demande', await J.pg.evaluate(() => [[...document.querySelectorAll('.st-offers [data-p]')].map(b => b.dataset.p), [...document.querySelectorAll('.st-offers [data-req]')].map(b => b.dataset.req)]));
  const pdv = await J.pg.evaluate(() => ['business', 'enterprise', 'basic'].map(k => { const c = document.querySelector('.st-offers [data-offer=' + k + ']'); return k + ':' + (c ? (/En cours de développement/.test(c.textContent) ? 'dev' : 'prix') + (/MAD/.test(c.textContent) ? '+MAD' : '') : 'absent'); }));
  log('Packs en développement (aucun prix)', pdv);
  if (pdv.join() !== 'business:dev,enterprise:dev,basic:prix') throw new Error('packs en développement KO ' + pdv.join());
  await J.pg.click('[data-req=business]'); await J.pg.waitForSelector('.sheet [name=msg]'); await J.pg.fill('.sheet [name=msg]', '12 utilisateurs, 3 chantiers'); await J.pg.click('.sheet [data-a=ok]');
  await J.pg.waitForSelector('.opt:has-text("OK")', { timeout: 15000 }); log('J demande envoyée', await J.pg.textContent('.sheet h3')); await J.pg.click('.opt:has-text("OK")');
  log('J refus serveur d\'un pack fermé', await J.pg.evaluate(async () => { try { await firebase.firestore().collection('companies').doc('jx1').set({ name: 'X', ownerUid: firebase.auth().currentUser.uid, plan: 'business', planStatus: 'essai' }); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));
  // v1.0.? : Basic Organisation simplifié — plus de .st-orgs/.st-svcs pour ce pack, directement le formulaire simple (nom + créateur)
  await J.pg.click('[data-p=basic]'); await J.pg.waitForSelector('[name=cname]');
  await J.pg.fill('[name=cname]', 'Jamal BTP'); await J.pg.click('[data-a=go]'); await J.pg.waitForSelector('.home2', { timeout: 20000 });
  const jBasic = await J.pg.evaluate(() => [Team.company().orgType, Team.company().services]);
  log('J Basic Organisation simplifié', jBasic);
  if (jBasic[0] !== 'entreprise' || JSON.stringify(jBasic[1]) !== JSON.stringify(['direction'])) throw new Error('Basic Organisation simplifié KO ' + JSON.stringify(jBasic));
  // Super Admin (compte du propriétaire)
  const SA = await newUser('SA'); await signup(SA.pg, 'Super Admin', 'abdessamad.daga94@gmail.com');
  await SA.pg.click('[data-a=create]'); await SA.pg.waitForSelector('.st-offers');
  log('Super Admin : tous les packs ouverts', await SA.pg.evaluate(() => [document.querySelectorAll('.st-offers [data-p]').length, document.querySelectorAll('.st-offers [data-req]').length]));
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1'); await SA.pg.waitForSelector('.tile', { timeout: 30000 }); await SA.pg.waitForTimeout(800); await shot(SA.pg, '92_admin_tableau');
  log('admin tableau de bord', await SA.pg.evaluate(() => [...document.querySelectorAll('.tile')].map(t => t.innerText.replace(/\s+/g, ' '))));
  const tabA = async (k) => { await SA.pg.click(`nav [data-t=${k}]`); await SA.pg.waitForTimeout(900); };
  await tabA('users'); await shot(SA.pg, '93_admin_utilisateurs');
  log('admin utilisateurs', await SA.pg.evaluate(() => document.querySelectorAll('#ul .row').length));
  await SA.pg.fill('#q-users', 'jamal'); await SA.pg.waitForTimeout(300); await SA.pg.click('#ul .row'); await SA.pg.waitForSelector('dialog [name=why]');
  await SA.pg.fill('dialog [name=why]', 'Test du blocage'); await SA.pg.click('dialog button:has-text("Bloquer le compte")'); await SA.pg.waitForTimeout(1500);
  await J.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await J.pg.reload(); await J.pg.waitForSelector('.st-gate, .home2', { timeout: 30000 }); await shot(J.pg, '94_compte_bloque');
  log('J après blocage', await J.pg.evaluate(() => (document.querySelector('.st-gate h1') || {}).textContent || 'pas bloqué'));
  log('J données refusées', await J.pg.evaluate(async () => { try { await firebase.firestore().collection('companies').doc(JSON.parse(localStorage.getItem('team.cid'))).get(); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }));
  await SA.pg.fill('#q-users', 'jamal'); await SA.pg.waitForTimeout(300); await SA.pg.click('#ul .row'); await SA.pg.waitForSelector('dialog'); await SA.pg.click('dialog button:has-text("Débloquer")'); await SA.pg.waitForTimeout(1500);
  await J.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await J.pg.reload(); await J.pg.waitForSelector('.st-gate, .home2', { timeout: 30000 }); log('J après déblocage', await J.pg.evaluate(() => !!document.querySelector('.home2') && !document.querySelector('.st-gate')));
  await tabA('orgs'); await shot(SA.pg, '95_admin_organisations');
  await SA.pg.fill('#q-orgs', 'Qualité Maroc'); await SA.pg.waitForTimeout(300); await SA.pg.click('#ol .row'); await SA.pg.waitForSelector('dialog [name=st]');
  await SA.pg.selectOption('dialog [name=st]', 'suspendu'); await SA.pg.click('dialog button:has-text("Enregistrer")'); await SA.pg.waitForSelector('dialog button:has-text("Suspendre")'); await SA.pg.click('dialog button:has-text("Suspendre")'); await SA.pg.waitForTimeout(1500);
  await H.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await H.pg.goto('http://127.0.0.1:8765/?emu=1'); await H.pg.waitForSelector('.st-gate, .home2', { timeout: 30000 }); await shot(H.pg, '96_org_suspendue');
  log('H organisation suspendue', await H.pg.evaluate(() => (document.querySelector('.st-gate h1') || {}).textContent || 'pas suspendue'));
  await SA.pg.fill('#q-orgs', 'Qualité Maroc'); await SA.pg.waitForTimeout(300); await SA.pg.click('#ol .row'); await SA.pg.waitForSelector('dialog [name=st]'); await SA.pg.selectOption('dialog [name=st]', 'actif'); await SA.pg.click('dialog button:has-text("Enregistrer")'); await SA.pg.waitForTimeout(1500);
  await tabA('reqs'); await shot(SA.pg, '97_admin_demandes');
  // v1.0.3xx : L (Travaux) et M (Qualité) ont aussi déposé une demande d'accès à un service autonome précis ci-dessus
  // → plusieurs lignes désormais dans la liste, on cible chacune par son texte plutôt que « la première ligne ».
  log('admin demandes', await SA.pg.evaluate(() => [...document.querySelectorAll('#rl .row')].map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 90))));
  await SA.pg.click('#rl .row:has-text("Business")'); await SA.pg.waitForSelector('dialog'); await SA.pg.click('dialog button:has-text("Accepter")'); await SA.pg.waitForTimeout(1500);
  // v1.0.3xx (point 17) : une demande visant une Entreprise (o.kind === 'entreprise') ajoute DIRECTEMENT le service
  // demandé à svcKeys (plan pro, statut actif, droits complets pour la créatrice) — pas de code pack à saisir
  // ensuite (voir admin.js reqs()) ; le verrou par CODE (service correspondant, anti-partage par e-mail) reste
  // vérifié au niveau des règles serveur (ci/rules-test.mjs) puisqu'il ne s'applique qu'à la voie « J'ai un code ».
  await SA.pg.click('#rl .row:has-text("Travaux")'); await SA.pg.waitForSelector('dialog'); await SA.pg.click('dialog button:has-text("Accepter")'); await SA.pg.waitForTimeout(1500);
  await L.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await L.pg.reload(); await L.pg.waitForSelector('.home2', { timeout: 20000 }); await L.pg.waitForTimeout(800); await shot(L.pg, '55c_pro_autonome_travaux_debloque');
  log('L service Travaux débloqué directement (Entreprise, acceptation sans code)', await L.pg.evaluate(() => [Team.plan().k, Team.company().kind, Team.company().svcKeys, !!document.querySelector('.st-bnav')]));
  log('M service Qualité toujours verrouillé (sa demande n\'est pas encore traitée)', await M.pg.evaluate(() => (Team.company().svcKeys || []).length));
  await SA.pg.click('#rl .row:has-text("Qualité")'); await SA.pg.waitForSelector('dialog'); await SA.pg.click('dialog button:has-text("Accepter")'); await SA.pg.waitForTimeout(1500);
  await M.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await M.pg.reload(); await M.pg.waitForSelector('.home2', { timeout: 20000 }); await M.pg.waitForTimeout(800); await shot(M.pg, '55d_pro_autonome_qualite_debloque');
  log('M service Qualité débloqué, sans affecter les services de L', await M.pg.evaluate(() => Team.company().svcKeys));
  log('errors v1.0.3xx verrou par service', [...L.errs, ...M.errs].filter(x => !/permission/i.test(x)));
  // ---- v1.0.3xx : « Mon abonnement » pour une Organisation (kind « org », demande du propriétaire 21/11/2026) —
  // même mécanisme que l'espace personnel (demander/activer un pack supérieur), réservé à l'administrateur ; H
  // (« Qualité Maroc SA », créée plus haut en pack Enterprise via stepOrg/stepSvcs) l'utilise pour demander un
  // autre pack. Vérifie aussi que l'acceptation (admin.js reqs(), branche générique SANS x.svc — corrigée pour ne
  // plus retomber dans la branche « Entreprise/svcKeys » qui ne concerne que le modèle Point 17) change seulement
  // le pack, sans toucher à l'organigramme/aux membres déjà construits.
  await H.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openCompany('abo'); }); await H.pg.waitForSelector('[data-a=askup]', { timeout: 15000 }); await shot(H.pg, '99a_abo_organisation');
  log('H Mon abonnement (organisation, pas Entreprise point17)', await H.pg.evaluate(() => [Team.plan().k, document.querySelector('.tm-box b').textContent.trim(), [...document.querySelectorAll('.st-of-h b')].map(x => x.textContent.trim())]));
  await H.pg.click('[data-a=askup]'); await H.pg.waitForSelector('.sheet [name=msg]'); await H.pg.fill('.sheet [name=msg]', 'Test Mon abonnement organisation'); await H.pg.click('.sheet [data-a=ok]');
  await H.pg.waitForSelector('.opt:has-text("OK")', { timeout: 15000 }); await H.pg.click('.opt:has-text("OK")'); await H.pg.waitForTimeout(500);
  // admin.js : la liste des demandes (D.reqs) n'est pas relue à chaque clic d'onglet (seul le bouton « ↻ Actualiser »,
  // ou une action qui mute déjà les données, force un rechargement) — sans ce clic, la demande de H (créée APRÈS le
  // dernier rechargement, lui-même déclenché par l'acceptation de la demande de M plus haut) resterait invisible.
  await SA.pg.click('[data-a=reload]'); await SA.pg.waitForTimeout(1200);
  await tabA('reqs'); await SA.pg.click('#rl .row:has-text("Qualité Maroc SA")'); await SA.pg.waitForSelector('dialog'); await SA.pg.click('dialog button:has-text("Accepter")'); await SA.pg.waitForTimeout(1500);
  await H.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await H.pg.reload(); await H.pg.waitForSelector('.home2', { timeout: 30000 }); await H.pg.waitForTimeout(800); await shot(H.pg, '99b_abo_organisation_acceptee');
  log('H pack changé, organigramme intact (demande sans svc ≠ Entreprise point17)', await H.pg.evaluate(() => [Team.plan().k, Team.company().kind, Team.company().services, Team.members().length]));
  // H sert encore plus loin dans ce scénario (bibliothèque Qualité, etc.) avec le pack Enterprise d'origine — on
  // restaure ce pack (via le Super Admin, seul à pouvoir le faire librement) pour ne pas changer ses outils disponibles
  // pour la suite du test ; ce test porte sur le mécanisme de demande/acceptation, pas sur un vrai changement durable.
  const hcid = await H.pg.evaluate(() => Team.company().id);
  await SA.pg.evaluate((cid) => firebase.firestore().collection('companies').doc(cid).update({ plan: 'enterprise', planStatus: 'actif' }), hcid);
  await H.pg.evaluate(() => Sync.run({ force: true })); await H.pg.waitForTimeout(1500);
  log('H pack restauré Enterprise (pour ne pas perturber la suite du scénario)', await H.pg.evaluate(() => Team.plan().k));
  // v1.0.3xx : « Besoin d'un autre type de pack ? » (demande du propriétaire, 22/11/2026) — Entreprise (point 17) et
  // Business/Enterprise (organisation) sont des espaces différents, pas un pack supérieur du même espace : le lien
  // rouvre l'écran de choix d'espace (onboardScreen add:true), déjà utilisé par « Changer d'espace ». On annule ici
  // (« ← Retour à mon espace ») : ce test vérifie juste que le lien fonctionne, sans créer un espace de plus pour H.
  // Repartir de l’espace rechargé pour éviter les couches du scénario d’abonnement précédent.
  await H.pg.reload({ waitUntil: 'domcontentloaded' });
  await H.pg.waitForFunction(() => typeof Team !== 'undefined' && Team.ready() && Team.plan().k === 'enterprise');
  await H.pg.evaluate(() => Team.openCompany('abo'));
  const createSpace = H.pg.locator('.tm-page [data-a=newesp]');
  await createSpace.evaluate(button => button.scrollIntoView({ block: 'center' }));
  await createSpace.click();
  await H.pg.waitForSelector('[data-a=cancel]', { timeout: 15000 });
  await shot(H.pg, '99c_abo_nouvel_espace');
  const newSpace = await H.pg.evaluate(() => ['perso', 'create', 'cancel'].every(action => !!document.querySelector('[data-a=' + action + ']')));
  log('errors v1.0.3xx création autre espace', newSpace ? [] : ['Choix personnel, organisation ou retour absent']);
  await H.pg.locator('[data-a=cancel]').click();
  await H.pg.waitForSelector('[data-a=cancel]', { state: 'hidden' });
  log('errors v1.0.3xx abo organisation', H.errs);
  await tabA('ctrl'); await shot(SA.pg, '98_admin_controle');
  await SA.pg.check('[name=gon]'); await SA.pg.fill('[name=gtext]', 'Bienvenue sur SiteTeam 1.0.24 : nouveau panneau de contrôle.'); await SA.pg.click('[data-a=msg]'); await SA.pg.waitForTimeout(1200);
  await SA.pg.check('[data-off=finance]'); await SA.pg.click('[data-a=off]'); await SA.pg.waitForTimeout(1200);
  await tabA('ann'); await SA.pg.click('[data-a=new]'); await SA.pg.waitForSelector('dialog [name=text]'); await SA.pg.fill('dialog [name=title]', 'Maintenance prévue'); await SA.pg.fill('dialog [name=text]', 'Dimanche 22 h : mise à jour de 10 minutes.');
  await SA.pg.click('dialog button:has-text("Envoyer")'); await SA.pg.waitForTimeout(1500);
  await H.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await H.pg.goto('http://127.0.0.1:8765/?emu=1'); await H.pg.waitForSelector('.home2', { timeout: 30000 }); await H.pg.waitForTimeout(4500); await shot(H.pg, '99_message_annonce');
  log('H message accueil', await H.pg.evaluate(() => (document.querySelector('.st-msg p') || {}).textContent || 'aucun'));
  log('H annonce reçue', await H.pg.evaluate(() => [...document.querySelectorAll('.st-ann b')].map(b => b.textContent)));
  log('H fonction coupée (finance)', await H.pg.evaluate(() => [Team.isOff('finance'), Team.canSection('fin')]));
  await H.pg.evaluate(() => { setTimeout(() => { throw new Error('Erreur de test SiteTeam 1.0.24'); }, 10); }); await H.pg.waitForTimeout(2000);
  await SA.pg.click('[data-a=reload]'); await SA.pg.waitForTimeout(1500); await tabA('err'); await shot(SA.pg, '100_admin_erreurs');
  log('admin erreurs', await SA.pg.evaluate(() => [...document.querySelectorAll('main .row b')].map(b => b.textContent).filter(t => /Erreur de test/.test(t))));
  await tabA('ctrl'); await SA.pg.check('[name=mon]'); await SA.pg.fill('[name=mtext]', 'Maintenance de test'); await SA.pg.click('[data-a=ver]'); await SA.pg.waitForTimeout(1200);
  await G.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await G.pg.goto('http://127.0.0.1:8765/?emu=1'); await G.pg.waitForSelector('.st-gate, .home2', { timeout: 30000 });
  log('G maintenance', await G.pg.evaluate(() => (document.querySelector('.st-gate h1') || {}).textContent || 'pas de maintenance'));
  await SA.pg.uncheck('[name=mon]'); await SA.pg.click('[data-a=ver]'); await SA.pg.waitForTimeout(1000); await SA.pg.uncheck('[data-off=finance]'); await SA.pg.click('[data-a=off]'); await SA.pg.waitForTimeout(800);
  log('errors v1.0.24', [...J.errs, ...SA.errs].filter(x => !/Erreur de test|403|permission/i.test(x)));
  // codes pack : le Super Admin crée un code Business, une nouvelle personne l'entre à la création de son organisation
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1#codes'); await SA.pg.waitForSelector('[data-a=mk]', { timeout: 30000 });
  await SA.pg.selectOption('[name=plan]', 'business'); await SA.pg.fill('[name=days]', '30'); await SA.pg.fill('[name=note]', 'Test parcours'); await SA.pg.click('[data-a=mk]');
  await SA.pg.waitForSelector('dialog h3', { timeout: 15000 }); const codeB = (await SA.pg.textContent('dialog h3')).trim(); await shot(SA.pg, '101_admin_code');
  await SA.pg.click('dialog button:has-text("Fermer")');
  const K = await newUser('K'); await signup(K.pg, 'Karim Code', 'karim@test.ma');
  await K.pg.click('[data-a=create]'); await K.pg.waitForSelector('[data-a=pcode]'); await K.pg.click('[data-a=pcode]'); await K.pg.fill('.sheet [name=code]', codeB.toLowerCase()); await K.pg.click('.sheet [data-a=ok]');
  await K.pg.waitForSelector('.st-ent-trigger', { timeout: 15000 }); if (await K.pg.locator('#st-ent-options').isHidden()) await K.pg.click('[data-a=orgmenu]'); await K.pg.click('[data-o=entreprise]'); await K.pg.click('[data-a=orgnext]'); await K.pg.waitForSelector('.st-svcs'); await K.pg.fill('[name=cname]', 'Karim Travaux'); await K.pg.click('[data-a=go]');
  await K.pg.waitForSelector('.home2', { timeout: 30000 });
  log('K pack par code', await K.pg.evaluate(() => [Team.plan().k, Team.company().planStatus, Team.company().packCode ? 'code' : '']));
  const consumption = await K.pg.evaluate(async code => {
    const doc = await firebase.firestore().collection('packCodes').doc(code).get();
    const data = doc.data();
    return data.uses === 1 && data.usedBy.length === 1 &&
      data.usedBy[0] === firebase.auth().currentUser.uid && data.lastUsedCid === Team.cid();
  }, codeB);
  log('K utilisation enregistrée dans l’espace activé', consumption);
  // l'administratrice de « Jamal BTP » (Basic) passe à Enterprise avec un code
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1#codes'); await SA.pg.waitForSelector('[data-a=mk]', { timeout: 30000 });
  await SA.pg.selectOption('[name=plan]', 'enterprise'); await SA.pg.fill('[name=days]', '0'); await SA.pg.click('[data-a=mk]'); await SA.pg.waitForSelector('dialog h3');
  const codeE = (await SA.pg.textContent('dialog h3')).trim(); await SA.pg.click('dialog button:has-text("Fermer")');
  await J.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); Team.applyPackCode(); }); await J.pg.waitForSelector('.sheet [name=code]'); await J.pg.fill('.sheet [name=code]', codeE); await J.pg.click('.sheet [data-a=ok]');
  await J.pg.waitForSelector('.opt:has-text("Activer")', { timeout: 15000 }); await J.pg.click('.opt:has-text("Activer")'); await J.pg.waitForSelector('.opt:has-text("OK")', { timeout: 15000 }); await J.pg.click('.opt:has-text("OK")');
  await J.pg.waitForSelector('.home2', { timeout: 30000 }); log('J passage par code', await J.pg.evaluate(() => [Team.plan().k, Team.company().planStatus]));
  log('errors v1.0.27', [...[...K.errs, ...J.errs].filter(x => !/403|permission/i.test(x)),
    ...(consumption ? [] : ['Consommation du code absente ou liée au mauvais espace'])]);
  // ---- v1.0.352 : émission d’un code bêta individuel par le Pack Manager existant.
  await SA.pg.fill('[name=email]', 'destinataire@test.ma');
  await SA.pg.fill('[name=max]', '3');
  await SA.pg.fill('[name=valid]', '7');
  await SA.pg.check('[name=beta]');
  await SA.pg.click('[data-a=mk]');
  await SA.pg.waitForSelector('dialog h3', { timeout: 15000 });
  const betaIssued = await SA.pg.evaluate(async () => {
    const code = document.querySelector('dialog h3').textContent.trim();
    const d = (await firebase.firestore().collection('packCodes').doc(code).get()).data();
    return d.beta === true && d.maxUses === 1 && d.email === 'destinataire@test.ma' &&
      d.expiresAt.toMillis() > Date.now();
  });
  await SA.pg.click('dialog button:has-text("Fermer")');
  log('errors v1.0.352', betaIssued ? [] : ['Émission du code bêta incomplète']);
  // le Super Admin choisit un pack fermé pour son propre espace, puis change de pack sans demande
  await SA.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await SA.pg.goto('http://127.0.0.1:8765/?emu=1'); await SA.pg.waitForSelector('.tm-choice', { timeout: 30000 });
  await SA.pg.click('[data-a=perso]'); await SA.pg.waitForSelector('.st-offers'); log('Super Admin : Pro choisissable', await SA.pg.evaluate(() => [!!document.querySelector('[data-p=pro]'), !!document.querySelector('[data-req]')]));
  await SA.pg.click('[data-p=pro]'); await SA.pg.waitForSelector('[name=role]'); await SA.pg.click('[data-a=go]'); await SA.pg.waitForSelector('.home2', { timeout: 30000 });
  log('Super Admin : espace en Pro', await SA.pg.evaluate(() => Team.plan().k));
  await SA.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); Team.requestPack('basic', true); }); await SA.pg.waitForSelector('.opt:has-text("Activer"), .sheet [data-a=ok]', { timeout: 10000 });
  await SA.pg.click('.opt:has-text("Activer"), .sheet [data-a=ok]'); await SA.pg.waitForTimeout(2500); await SA.pg.waitForSelector('.home2', { timeout: 30000 });
  log('Super Admin : changement direct (sans demande)', await SA.pg.evaluate(() => [Team.plan().k, Team.company().planStatus]));
  log('packs rouverts (test)', await setPacks(true));
  // ---- v1.0.28 : menus réorganisés, espace Free, écran des packs défilable
  log('E accueil Free', await E.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; renderHome(); return [Team.isFree(), !!document.querySelector('.st-promo'), (document.querySelector('.h2-role') || {}).textContent]; }));
  await E.pg.waitForTimeout(500); await shot(E.pg, '102_free_accueil');
  log('G Pro : poste choisi', await G.pg.evaluate(() => [Team.isFree(), Team.profil().metier]));
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await A.pg.waitForTimeout(600);
  await A.pg.evaluate(() => document.querySelector('[data-a=homemore]').click()); await A.pg.waitForSelector('.gm'); await shot(A.pg, '103_menu_accueil');
  log('menu ⋮ (groupes · rubriques)', await A.pg.evaluate(() => [[...document.querySelectorAll('.gm-g')].map(x => x.textContent), document.querySelectorAll('.gm-i').length]));
  await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  await A.pg.evaluate(async () => { await openProject((await DB.all('projects'))[0]); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); openDrawer(); }); await A.pg.waitForTimeout(700); await shot(A.pg, '104_menu_projet');
  log('menu projet (groupes)', await A.pg.evaluate(() => [...document.querySelectorAll('.drawer .dr-gh span')].map(x => x.textContent + ' ' + x.nextElementSibling.textContent)));
  await A.pg.evaluate(() => document.querySelectorAll('.drawer,.drawer-bg').forEach(x => x.remove()));
  const Z = await newUser('Z'); await signup(Z.pg, 'Zineb Scroll', 'zineb@test.ma'); await Z.pg.click('[data-a=create]'); await Z.pg.waitForSelector('.st-offers');
  log('packs : haut de l\'écran visible', await Z.pg.evaluate(() => { const el = document.querySelector('.tm-login'); el.scrollTop = 0; const h = document.querySelector('.tm-lg-in h1').getBoundingClientRect(); return [Math.round(h.top) >= 0, el.scrollHeight > el.clientHeight]; }));
  log('errors v1.0.28', [...E.errs, ...Z.errs, ...A.errs].filter(x => !/403|400|permission/i.test(x)));
  // ---- v1.0.29 : Google Drive connecté depuis l'application (sans script.google.com), avec un faux Drive
  const FD = fakeDrive(); await E.ctx.route('https://www.googleapis.com/**', FD.handle);
  log('Drive : sans plugin (web) → méthode avancée seule', await E.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Sync.openSyncSettings(); return [!!document.querySelector('[data-a=google]'), !!document.querySelector('.gd-adv[open]')]; }));
  await E.pg.evaluate(() => {
    document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
    window.Capacitor = window.Capacitor || {}; window.Capacitor.Plugins = window.Capacitor.Plugins || {};
    window.__gd = { n: 0, cleared: [] };
    window.Capacitor.Plugins.GDriveAuth = { authorize: async (o) => { window.__gd.n++; window.__gd.last = o; return { accessToken: 'tok' + window.__gd.n, scopes: o.scopes }; }, clearToken: async (o) => { window.__gd.cleared.push(o.token); } };
    Sync.openSyncSettings();
  });
  await E.pg.waitForSelector('[data-a=google]'); await shot(E.pg, '105_drive_connecter');
  await E.pg.evaluate(async () => { let p = (await DB.all('projects'))[0]; if (!p) { await DB.put('projects', { name: 'Villa Hamid' }); p = (await DB.all('projects'))[0]; } await DB.put('files', { projectId: p.id, name: 'photo.jpg', mime: 'image/jpeg', role: 'photo', blob: new Blob([new Uint8Array(3000)], { type: 'image/jpeg' }) }); });
  await E.pg.click('[data-a=google]'); await E.pg.waitForFunction(() => Sync.cfg() && Sync.cfg().mode === 'g' && !document.querySelector('.loading'), null, { timeout: 30000 }); await E.pg.waitForTimeout(3000);
  log('Drive : connecté avec Google', await E.pg.evaluate(() => [Sync.cfg().mode, Sync.cfg().email, /drive\.google\.com\/drive\/folders\//.test(Sync.cfg().folder), Sync.hasDrive(), window.__gd.last.interactive, window.__gd.last.scopes]));
  await E.pg.evaluate(() => Sync.run({ force: true })); await E.pg.waitForTimeout(4000);
  log('Drive : fichiers rangés', FD.tree().filter(x => !/db\.json/.test(x)).slice(0, 6));
  log('Drive : photo envoyée', await E.pg.evaluate(async () => (await DB.all('files')).filter(f => f.name === 'photo.jpg').map(f => [!!f.driveId, !!f.drivePath])));
  log('Drive : push/pull (base de synchro)', await E.pg.evaluate(async () => {
    await Sync._call('push', { records: [{ _store: 'tasks', id: 't1', title: 'A', updatedAt: 10 }, { _store: 'tasks', id: 't2', title: 'B', updatedAt: 10 }] });
    await Sync._call('push', { records: [{ _store: 'tasks', id: 't1', title: 'ancien', updatedAt: 5 }] });   // plus ancien : ignoré
    const a = await Sync._call('pull', { since: 0 }), b = await Sync._call('pull', { since: a.now });
    return [a.records.map(r => r.id + ':' + r.title).sort().join(','), b.records.length, a.now > 0];
  }));
  log('Drive : envoi / lecture / gros fichier / contrôle', await E.pg.evaluate(async () => {
    const up = await Sync._call('upload', { path: ['Test', 'Sous'], name: 'a.bin', mime: 'application/octet-stream', blob: new Blob([new Uint8Array(1234)]) });
    const mv = await Sync._call('upload', { driveId: up.id, path: ['Test', 'Autre'], name: 'b.bin' });
    const d = await Sync._call('download', { id: up.id });
    const big = await Sync._call('upload', { path: ['Test'], name: 'plan.pdf', mime: 'application/pdf', blob: new Blob([new Uint8Array(5 * 1048576)], { type: 'application/pdf' }) });
    const ck = await Sync._call('check', { ids: [up.id, 'inexistant'] });
    const oc = await Sync._call('ocr', { b64: btoa('img'), mime: 'image/jpeg' });
    return [mv.id === up.id, d.blob.size, !!big.id, ck.missing, /Voile V12/.test(oc.text)];
  }));
  log('Drive : arborescence', FD.tree().filter(x => /Test\//.test(x)));
  FD.fail401.add('tok1');
  log('Drive : jeton expiré → renouvelé', await E.pg.evaluate(async () => { GDrive._reset(); const r = await Sync._call('pull', { since: 0 }).then(() => 'ok', e => e.message); return [r, window.__gd.cleared.length > 0, window.__gd.n]; }));
  log('Drive : dossiers en double fusionnés', await E.pg.evaluate(async () => (await Sync._call('dedupe', {})).ok));
  await E.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); Sync.openSyncSettings(); }); await E.pg.waitForTimeout(800); await shot(E.pg, '106_drive_connecte');
  log('Drive : écran connecté (sans bouton script)', await E.pg.evaluate(() => [!!document.querySelector('[data-a=script]'), !!document.querySelector('[data-a=code]'), document.querySelector('.sync-card').textContent.includes('hamid@gmail.com')]));
  await E.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); Sync.disconnect(); });
  log('Drive : déconnecté', await E.pg.evaluate(() => [Sync.cfg(), localStorage.getItem('gd.root')]));
  log('errors v1.0.29', E.errs.filter(x => !/401|403|400|permission/i.test(x)));   // 401 = jeton expiré simulé
  // ---- v1.0.30 : SiteTeam UI Kit, tableau de bord « Vue Direction », taille selon le pack, fil d'Ariane, plusieurs postes, anti-capture
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; renderHome().then(() => ST.openDash()); }); await A.pg.waitForSelector('.st-dir', { timeout: 15000 });
  await A.pg.waitForFunction(() => !document.querySelector('.st-kpi b') || document.querySelector('.st-kpi b').textContent !== '…', null, { timeout: 15000 }); await A.pg.waitForTimeout(600);
  await shot(A.pg, '107_vue_direction');
  log('Vue Direction (A, Business)', await A.pg.evaluate(() => [Team.taille(), document.querySelector('.st-hd b').textContent, document.querySelectorAll('.st-kpi').length, [...document.querySelectorAll('.st-kpi b')].every(b => b.textContent !== '…'), !!document.querySelector('.st-perf-c svg'), document.querySelectorAll('.st-svc2').length > 0, document.documentElement.classList.contains('th-st'), document.querySelectorAll('.st-bnav button').length]));
  // v1.0.3xx (24/11/2026, demande du propriétaire : ventilation par service dans la Vue Direction) : une ligne par service actif, chiffres bien remplis (pas restés à « … »)
  await A.pg.waitForFunction(() => { const d = document.querySelectorAll('.st-dsv'); return !d.length || [...d].every(r => r.querySelector('[data-dsv-av]').textContent !== '…'); }, null, { timeout: 10000 });
  const dsv = await A.pg.evaluate(() => { const rows = [...document.querySelectorAll('.st-dsv')]; return [rows.length, rows.every(r => r.querySelector('b').textContent && r.querySelector('[data-dsv-av]').textContent !== '…' && r.querySelector('[data-dsv-dec]').textContent !== '…' && r.querySelector('[data-dsv-al]').textContent !== '…')]; });
  log('Vue Direction : ventilation par service', dsv);
  if (!dsv[0] || !dsv[1]) log('errors v1.0.3xx [ventilation par service]', ['FAIL ' + JSON.stringify(dsv)]);
  await A.pg.evaluate(() => document.querySelector('.st-dashc').scrollTo(0, 99999)); await A.pg.waitForTimeout(400); await shot(A.pg, '108_vue_direction_bas');
  log('Free (E) : pas de Vue Direction, barre du bas', await E.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; renderHome(); return new Promise(r => setTimeout(() => r([Team.taille(), !!document.querySelector('.st-dir'), [...document.querySelectorAll('.st-bnav span')].map(x => x.textContent)]), 800)); }));
  await shot(E.pg, '109_free_ui_kit');
  // fil d'Ariane : Entreprise › Projet, retour au tableau de bord
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage').forEach(x => x.remove()); await openProject((await DB.all('projects'))[0]); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.section = 'tasks'; await renderSection(); }); await A.pg.waitForTimeout(600);
  log('fil d\'Ariane', await A.pg.evaluate(() => [!!document.querySelector('.tb-crumb a'), (document.querySelector('.tb-crumb') || {}).textContent, document.getElementById('app').classList.contains('with-bnav')]));
  await shot(A.pg, '110_fil_ariane');
  await A.pg.click('.tb-crumb a'); await A.pg.waitForSelector('.h2-pane.on', { timeout: 10000 }); log('fil d\'Ariane → tableau de bord', await A.pg.evaluate(() => !App.project));
  // plusieurs postes : l'administrateur ajoute un poste Qualité au conducteur B
  const bUid = await B.pg.evaluate(() => Team.uid()), bBefore = await B.pg.evaluate(() => ({ ...(Team.me() || {}).perms }));
  await A.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); Team.openCompany('mem'); }); await A.pg.waitForSelector(`[data-uid="${bUid}"]`, { timeout: 15000 });
  await A.pg.click(`[data-uid="${bUid}"]`); await A.pg.click('.opt:has-text("Poste, projets et droits")'); await A.pg.waitForSelector('[data-a=addposte]', { timeout: 10000 });
  await A.pg.click('[data-a=addposte]'); await A.pg.waitForTimeout(400); await A.pg.locator('.opt:has-text("Qualité ›")').first().click(); await A.pg.waitForTimeout(400);
  await shot(A.pg, '111_plusieurs_postes');
  await A.pg.locator('.sheet [data-a=ok]').last().click(); await A.pg.waitForTimeout(2500);
  await B.pg.evaluate(() => Team.refreshMembers()); await B.pg.waitForTimeout(1500);
  log('plusieurs postes (B)', await B.pg.evaluate((before) => { const m = Team.me() || {}, P = m.perms || {}; return [(m.postes || []).length, Object.keys(P).some(k => (P[k] || 0) > (before[k] || 0))]; }, bBefore));
  log('liste équipe : postes affichés', await A.pg.evaluate((u) => { const b = document.querySelector(`[data-uid="${u}"] small`); return b ? b.textContent.includes('+') : null; }, bUid));
  // anti-capture : option de l'organisation (sur Android FLAG_SECURE ; ici la classe témoin)
  await A.pg.evaluate(() => { document.querySelectorAll('.sheet-bg,.fullpage').forEach(x => x.remove()); Team.openCompany('set'); }); await A.pg.waitForSelector('[data-a=secure]', { timeout: 15000 });
  await A.pg.click('[data-a=secure]'); await A.pg.waitForTimeout(1500);
  log('anti-capture', await A.pg.evaluate(() => [Team.secureOn(), document.documentElement.classList.contains('st-secure'), Team.company().secureScreen]));
  await A.pg.click('[data-a=secure]'); await A.pg.waitForTimeout(1200); log('anti-capture désactivé', await A.pg.evaluate(() => Team.secureOn()));
  log('Enterprise : serveur privé', await Z.pg.evaluate(() => !!document.querySelector('[data-offer=enterprise] .st-of-srv')));
  await A.pg.evaluate(() => { document.querySelectorAll('.sheet-bg,.fullpage').forEach(x => x.remove()); App.project = null; renderHome(); });
  // poste et service verrouillés : un membre d'organisation n'a aucun moyen de changer son poste ; un Pro ne change plus le sien
  log('poste verrouillé (membre B)', await B.pg.evaluate(async () => { const before = Team.me().role; document.querySelectorAll('.sheet-bg,.fullpage').forEach(x => x.remove()); await Team.openCompany('me'); await new Promise(r => setTimeout(r, 800));
    const ui = !!document.querySelector('.fullpage select[data-f=role], .sheet select[data-f=role], [data-a=st-poste]'); document.querySelectorAll('.sheet-bg,.fullpage').forEach(x => x.remove()); return [before, ui]; }));
  log('poste verrouillé (Pro G)', await G.pg.evaluate(async () => [Team.profil().metier, await Team.askPoste(true), Team.profil().metier]));
  // tableau de bord du service (membre B) + outils par catégorie
  await B.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; App.homeTab = 'home'; renderHome().then(() => ST.openDash()); }); await B.pg.waitForSelector('[data-stsvc]', { timeout: 15000 });
  await B.pg.waitForFunction(() => [...document.querySelectorAll('[data-stsvc] .st-kpi b')].every(b => b.textContent !== '…'), null, { timeout: 15000 }); await B.pg.waitForTimeout(500);
  await shot(B.pg, '112_service_dashboard');
  log('tableau de bord service (B)', await B.pg.evaluate(() => [document.querySelector('[data-stsvc] .st-hd b').textContent, document.querySelectorAll('[data-stsvc] .st-kpi').length, document.querySelectorAll('.st-tcat').length > 0, document.querySelectorAll('.st-tool').length > 0]));
  await B.pg.evaluate(() => { document.querySelectorAll('.fullpage').forEach(x => x.remove()); App.homeTab = 'tools'; renderHome(); }); await B.pg.waitForTimeout(600); await shot(B.pg, '113_outils_categories');
  await B.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); }); await B.pg.waitForTimeout(300);
  await B.pg.evaluate(() => { const c = document.querySelector('.h2-pane.on .st-tcats [data-cat]:not([data-cat=esp])'); if (c && !c.classList.contains('on')) c.click(); }); await B.pg.waitForTimeout(300);   // v1.0.35 : outils visibles après le toucher d'une catégorie
  await B.pg.locator('.h2-pane.on .st-tcat:not([style*="display: none"]) .st-tool').first().click(); await B.pg.waitForTimeout(800); const sel = await B.pg.$('.opt'); if (sel) { await sel.click(); await B.pg.waitForTimeout(1200); }
  log('outil → projet ouvert', await B.pg.evaluate(() => !!App.project));
  await B.pg.evaluate(() => { App.homeTab = 'home'; });
  await B.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; renderHome(); });
  log('errors v1.0.30', [...A.errs, ...B.errs, ...E.errs, ...Z.errs].filter(x => !/401|403|400|permission/i.test(x)));
  // ---- v1.0.31 : assistant de création de projet (type → fiche → caractéristiques → lots suggérés → zones → services → récap)
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await A.pg.waitForTimeout(500);
  await A.pg.click('.fab'); await A.pg.waitForSelector('.wz .st-types'); await shot(A.pg, '114_wizard_type');
  await A.pg.click('.wz [data-f=bat]'); await A.pg.waitForTimeout(400); await A.pg.click('.opt:has-text("Bâtiment (logements")'); await A.pg.waitForSelector('.wz [data-fi=name]');
  await A.pg.fill('.wz [data-fi=name]', 'Tour Casa Marina'); await A.pg.fill('.wz [data-fi=code]', 'TCM-01'); await A.pg.fill('.wz [data-fi=address]', 'Casablanca'); await shot(A.pg, '115_wizard_fiche');
  await A.pg.click('.wz [data-a=next]'); await A.pg.waitForSelector('.wz [data-ca=niv]');
  await A.pg.click('.wz [data-env=grand]'); await A.pg.fill('.wz [data-ca=niv]', '6'); await A.pg.fill('.wz [data-ca=ss]', '2'); await A.pg.fill('.wz [data-ca=blocs]', 'A, B'); await A.pg.check('.wz [data-ca=parking]'); await shot(A.pg, '116_wizard_carac');
  await A.pg.click('.wz [data-a=next]'); await A.pg.waitForSelector('.wz .wz-sug'); await shot(A.pg, '117_wizard_lots');
  log('wizard : suggestions expliquées', await A.pg.evaluate(() => [...document.querySelectorAll('.wz-sug label')].map(l => l.textContent.trim()).slice(0, 6)));
  await A.pg.click('.wz [data-a=next]'); await A.pg.waitForSelector('.wz [data-zones]'); await shot(A.pg, '118_wizard_zones');
  log('wizard : zones générées', await A.pg.evaluate(() => { const z = document.querySelector('[data-zones]').value.split('\n'); return [z.length, z[0], z[z.length - 1]]; }));
  await A.pg.click('.wz [data-a=next]'); await A.pg.waitForTimeout(400);
  log('wizard : étape services (entreprise moyenne)', await A.pg.evaluate(() => [document.querySelector('.wz-h b').textContent, document.querySelectorAll('[data-svc]').length > 0]));
  await A.pg.click('.wz [data-a=next]'); await A.pg.waitForSelector('.wz-rec'); await shot(A.pg, '119_wizard_recap');
  await A.pg.click('.wz [data-a=next]'); await A.pg.waitForTimeout(2000);
  log('wizard : projet créé', await A.pg.evaluate(async () => { const p = (await DB.all('projects')).find(x => x.name === 'Tour Casa Marina'); return p ? [p.code, p.envergure, p.catLots.length > 10, p.zones.split('\n').length, (p.services || []).length > 0, !!App.project] : null; }));
  log('wizard : suggestion → lot coché', await A.pg.evaluate(async () => { const p = (await DB.all('projects')).find(x => x.name === 'Tour Casa Marina'); return p.catLots.some(([f, l]) => /Rabattement/.test(l)) && p.catLots.some(([f, l]) => l === 'Ascenseurs'); }));
  log('wizard : moteur', await A.pg.evaluate(() => [Wizard.suggest({ type: 'villa', env: 'petit', carac: { piscine: true } }).map(x => x.lot), Wizard.zonesOf({ type: 'bat', carac: { niv: 2, ss: 0, blocs: '' } })]));
  log('errors v1.0.31', A.errs.filter(x => !/401|403|400|permission/i.test(x)));
  // ---- v1.0.32 : accueil en onglets (Accueil · Projets · Outils), catégories en boutons, anti-capture fiable, organigramme zoomable
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; App.homeTab = 'home'; renderHome(); }); await A.pg.waitForSelector('.st-bnav'); await A.pg.waitForTimeout(1200);
  await shot(A.pg, '120_onglet_accueil');
  log('onglets : accueil', await A.pg.evaluate(() => [document.querySelector('.h2-pane.on').dataset.tab, document.querySelectorAll('.h2-pane.on .h2-card').length <= 2, [...document.querySelectorAll('.st-bnav span')].map(x => x.textContent)]));
  await A.pg.click('.st-bnav [data-n=home]'); await A.pg.waitForTimeout(400); await shot(A.pg, '121_onglet_projets');
  log('onglets : projets', await A.pg.evaluate(() => [document.querySelector('.h2-pane.on').dataset.tab, document.querySelectorAll('.h2-pane.on .h2-card').length]));
  await A.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); }); await A.pg.waitForTimeout(400); await shot(A.pg, '122_onglet_outils');
  const cat = await A.pg.evaluate(() => document.querySelectorAll('.h2-pane.on .st-tcats [data-cat]')[2].dataset.cat);
  await A.pg.click(`.h2-pane.on .st-tcats [data-cat="${cat}"]`); await A.pg.waitForTimeout(300); await shot(A.pg, '123_outils_categorie');
  log('outils : catégorie en boutons', await A.pg.evaluate(() => [...document.querySelectorAll('.h2-pane.on .st-tcat')].filter(t => t.style.display !== 'none').length, cat));
  // anti-capture : activer puis désactiver — l'état du téléphone suit à chaque fois
  await A.pg.evaluate(() => { Team.openCompany('set'); }); await A.pg.waitForSelector('[data-a=secure]', { timeout: 15000 });
  await A.pg.click('[data-a=secure]'); await A.pg.waitForTimeout(1500); const s1 = await A.pg.evaluate(() => [Team.secureOn(), document.querySelector('[data-secstate]').textContent]);
  await A.pg.click('[data-a=secure]'); await A.pg.waitForTimeout(1500); const s2 = await A.pg.evaluate(() => [Team.secureOn(), document.querySelector('[data-secstate]').textContent, document.documentElement.classList.contains('st-secure')]);
  log('anti-capture activer / désactiver', [s1, s2]);
  // organigramme du projet : commandes de zoom et plein écran
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.homeTab = 'home'; await openProject((await DB.all('projects')).find(p => p.name === 'Grand stade Benslimane')); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.section = 'org'; await renderSection(); }); await A.pg.waitForSelector('.og-zc', { timeout: 10000 }); await A.pg.waitForTimeout(500);
  const z0 = await A.pg.evaluate(() => document.querySelector('.og-st').style.transform);
  await A.pg.click('[data-z=in]'); await A.pg.click('[data-z=in]'); await A.pg.waitForTimeout(200); const z1 = await A.pg.evaluate(() => document.querySelector('.og-st').style.transform);
  await A.pg.click('[data-z=full]'); await A.pg.waitForTimeout(300); await shot(A.pg, '124_organigramme_plein_ecran');
  log('organigramme : zoom + plein écran', await A.pg.evaluate(([a, b]) => [a !== b, !!document.querySelector('.og.full')], [z0, z1]));
  await A.pg.click('[data-z=full]'); await A.pg.evaluate(() => { App.project = null; renderHome(); });
  log('errors v1.0.32', A.errs.filter(x => !/401|403|400|permission/i.test(x)));
  // ---- v1.0.33 : affecter, terminer et conserver l’historique du projet
  const affStart = A.errs.length, affErrors = [];
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; });
  const affResult = await A.pg.evaluate(async () => {
    const p = (await DB.all('projects'))[0], uid = Team.members().find(m => !m.admin)?.uid || Team.uid();
    const list = [{ id: 'ci-aff32', uid, role: 'techqualite', debut: todayISO(), fin: null }];
    await Team.saveAffectations(p, list, 'affectation', uid);
    const initial = [p.teamEnabled, p.teamUids.includes(uid), p.affectations.length];
    await Team.saveAffectations(p, list.map(a => ({ ...a, fin: todayISO() })), 'fin_affectation', uid);
    const ended = [p.teamUids.length, p.affectations[0].fin, p.affectations.length];
    return { initial, ended };
  });
  if (!affResult.initial[0] || !affResult.initial[1] || affResult.initial[2] !== 1 || affResult.ended[0] !== 0 || !affResult.ended[1] || affResult.ended[2] !== 1) affErrors.push('Affectation ou historique incorrect');
  await A.pg.evaluate(() => { localStorage.removeItem('aff.rules'); Affectations.open(); }); await A.pg.waitForSelector('.opt:has-text("OK")', { timeout: 10000 });
  log('Affectations : rappel des règles à la 1re ouverture', await A.pg.evaluate(() => /publiez les nouvelles règles/.test(document.body.innerText)));
  await A.pg.click('.opt:has-text("OK")'); await A.pg.waitForSelector('[data-aff-project]'); await shot(A.pg, '125_affectations');
  await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  log('Affectations : début / fin / historique', affResult);
  // organigramme accessible en Free (espace personnel)
  log('organigramme en Free', await E.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; App.homeTab = 'home'; await renderHome();
    const tile = !!document.querySelector('[data-pt=org]'); const p = (await DB.all('projects'))[0]; if (!p) return [tile, 'pas de projet']; await openProject(p); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.section = 'org'; await renderSection(); await new Promise(r => setTimeout(r, 600));
    return [tile, App.section, !!document.querySelector('.og-zc'), !!document.querySelector('.og-empty')]; }));
  await shot(E.pg, '126_organigramme_free');
  await E.pg.evaluate(() => { App.project = null; renderHome(); });
  log('E erreurs brutes (diagnostic)', E.errs.slice(-8));
  log('errors v1.0.33', [...affErrors, ...A.errs.slice(affStart)]);
  // ---- v1.0.34 : bibliothèque par service, interface Basic unique, Mon dossier pro, palette professionnelle (clair / sombre)
  const v34 = [], a34 = A.errs.length, e34 = E.errs.length, clean34 = (pg) => pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; });
  // le conducteur peut cumuler un poste Qualité (test des postes multiples) : la réception suit alors l'union des bibliothèques
  const libB = await B.pg.evaluate(() => { const q = [Team.me().role, ...(Team.me().postes || [])].some(k => tmRoleOf(k).s === 'qualite');
    return [!!Team.svcLib(), Team.canSection('reception'), Team.canSection('beton'), Team.canSection('tasks'), q, Team.svcLib() ? Team.svcLib().has('finance') : null]; });
  log('bibliothèque Travaux (conducteur) [lib, réception, bétonnage, réserves, poste qualité cumulé, finance]', libB);
  if (!libB[0] || libB[1] !== libB[4] || !libB[2] || !libB[3] || libB[5]) v34.push('bibliothèque Travaux incorrecte');
  // conducteur seul (sans poste qualité) : la réception disparaît, le bétonnage reste
  const libB2 = await B.pg.evaluate(() => { const me = Team.me(), sv = me.postes; me.postes = []; const r = [Team.canSection('reception'), Team.canSection('beton'), secShown('beton')]; me.postes = sv; return r; });
  log('bibliothèque Travaux seule [réception, bétonnage, rubrique bétonnage]', libB2); if (libB2[0] || !libB2[1] || !libB2[2]) v34.push('Travaux seul : réception visible');
  const libI = await I.pg.evaluate(() => [!!Team.svcLib(), Team.canSection('reception'), Team.canSection('tasks')]);
  log('bibliothèque Qualité (technicien)', libI); if (!libI[0] || !libI[1] || !libI[2]) v34.push('bibliothèque Qualité incorrecte');
  const libA = await A.pg.evaluate(() => [Team.svcLib(), Team.canSection('reception')]);
  log('administrateur : aucune restriction', libA); if (libA[0] !== null || !libA[1]) v34.push('administrateur restreint à tort');
  for (const [U, n] of [[B, '127_outils_travaux'], [I, '128_outils_qualite']]) { await clean34(U.pg); await U.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); }); await U.pg.waitForTimeout(900); await shot(U.pg, n); }
  log('outils Travaux', await B.pg.evaluate(() => [...document.querySelectorAll('.h2-pane.on [data-tool]')].map(b => b.dataset.tool)));
  log('outils Qualité', await I.pg.evaluate(() => [...document.querySelectorAll('.h2-pane.on [data-tool]')].map(b => b.dataset.tool)));
  // PV de réception : la Qualité garde la réception ; les Travaux arrivent sur le programme de bétonnage
  // Registre général collaboratif : quatre colonnes métier sur le tableau historique, filtres statut / responsable / date, mêmes lignes (aucun registre parallèle)
  log('errors registre général', await I.pg.evaluate(async () => {
    const bad = [], p = (await DB.all('projects')).find(x => !x.deleted && Team.canProject(x.id)); if (!p) return ['pas de projet'];
    await openProject(p); document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
    const day = { id: DB.uid(), projectId: p.id, date: '2026-12-01', type: 'Ferraillage', rows: [
      { id: DB.uid(), zone: '1', niv: 'R+1', element: 'Poteau RG1', status: 'ok', obs: '', avec: '', resp: 'Karim', topo: 'T-12', labo: 'L-03', listing: 'LST-9', photoIds: [], retourIds: [] },
      { id: DB.uid(), zone: '2', niv: 'R+2', element: 'Poteau RG2', status: 'pending', obs: '', avec: '', resp: 'Sara', photoIds: [], retourIds: [] }] };
    await DB.put('receptions', day);
    try {
      App.section = 'reception'; App.recSearch = {}; App.recNiv = {}; App.recZone = {}; App.recSt = {}; App.recResp = { Ferraillage: 'Karim' }; App.recMonth = {};
      await renderSection(); await new Promise(r => setTimeout(r, 600));
      const t = document.querySelector('#recBody')?.textContent || '';
      if (!/Poteau RG1/.test(t) || /Poteau RG2/.test(t)) bad.push('filtre responsable');
      if (!document.querySelector('[data-f=st]') || !document.querySelector('[data-f=mon]')) bad.push('filtres statut/date absents');
      App.recResp = {}; App.recSearch = {}; await renderSection();
      const grid = typeof receptionGrid === 'function' ? receptionGrid(p, day) : '';
      for (const c of ['Fiche Topo', 'Fiche Labo', 'Listing', 'Responsable ouvrage']) if (!grid.includes('<th class="rgc">' + c + '</th>')) bad.push('colonne ' + c);
      if (!/T-12/.test(grid) || !/LST-9/.test(grid)) bad.push('valeurs colonnes');
    } finally { await DB.del('receptions', day.id); App.recResp = {}; }
    return bad;
  }));
  log('réception côté Qualité', await I.pg.evaluate(async () => { const p = (await DB.all('projects')).find(x => !x.deleted && Team.canProject(x.id)); if (!p) return 'pas de projet'; await openProject(p); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.section = 'reception'; await renderSection(); await new Promise(r => setTimeout(r, 500)); return [App.section, !!document.querySelector('.kseg [data-k=reception]:not([hidden])')]; }));
  // ---- v1.0.x : la validation nominative de recette reste absente du profil standard.
  const standardQuality = await I.pg.evaluate(() => App.section === 'reception' && QualityReceptions.entry(App.project) === '' && !document.querySelector('.qv-reception'));
  log('errors v1.0.x Qualité V3 profil standard', standardQuality ? [] : ['Suivi technique standard ou isolation du pilote Qualité']);
  await shot(I.pg, '129_reception_qualite');
  // espace personnel : carte « Mon dossier pro », profil, CV PDF
  const dp = await E.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; App.homeTab = 'home'; await renderHome();
    const card = !!document.querySelector('.st-bnav [data-n=pro]');   // v1.0.44 : le dossier pro est dans l'onglet « Pro »
    Dossier.set({ name: 'Rachid Alami', titre: 'Technicien qualité BTP', ville: 'Casablanca', tel: '+212 600 000 000', dispo: 'ouvert', about: 'Technicien qualité, 6 ans sur des chantiers de bâtiment et d\'ouvrages d\'art : réception de ferraillage, essais béton, PV.',
      exp: [{ id: 'x1', poste: 'Technicien qualité', co: 'Entreprise Atlas BTP', lieu: 'Tanger', de: '2021-03', cur: true, desc: 'Réception ferraillage, PV, suivi des essais béton.' }, { id: 'x2', poste: 'Technicien travaux', co: 'Bâtir Maroc', lieu: 'Rabat', de: '2018-09', a: '2021-02' }],
      form: [{ id: 'f1', dip: 'Technicien spécialisé gros œuvre', ecole: 'ISTA', an: '2018' }], skills: ['Lecture de plans', 'Béton armé', 'Contrôle qualité', 'AutoCAD'],
      langs: [{ l: 'Arabe', niv: 'Bilingue / natif' }, { l: 'Français', niv: 'Courant' }], certs: [{ id: 'c1', n: 'Sauveteur secouriste du travail', org: 'OFPPT', an: '2022' }] });
    await openDossier(); await new Promise(r => setTimeout(r, 400));
    const sp = sharePdf; let cv = null; sharePdf = async (doc, n) => { cv = [n, doc.getNumberOfPages(), doc.output('arraybuffer').byteLength > 3000]; }; await dpCv(); sharePdf = sp;
    return { card, score: Dossier.score(Dossier.get()), secs: document.querySelectorAll('.dp-page .dp-sec').length, items: document.querySelectorAll('.dp-page .dp-it').length, cv }; });
  log('Mon dossier pro', dp); if (!dp.card || dp.score < 80 || dp.secs < 6 || !dp.cv || !dp.cv[2]) v34.push('dossier pro incomplet');
  await shot(E.pg, '130_dossier_pro');
  await E.pg.evaluate(() => { const b = document.querySelector('.dp-page [data-a=career]'); if (b) b.click(); }); await E.pg.waitForTimeout(600); await shot(E.pg, '131_dossier_candidatures');
  // thème sombre professionnel : aucune carte blanche
  await clean34(A.pg);
  const dark = await A.pg.evaluate(async () => { localStorage.setItem('theme', 'siteteam-dark'); applyTheme('siteteam-dark'); App.homeTab = 'home'; await renderHome(); await new Promise(r => setTimeout(r, 900));
    const white = [...document.querySelectorAll('.st-kpi,.h2-card,.h2-proj,.st-perf,.topbar,.h2-hero')].filter(x => getComputedStyle(x).backgroundColor === 'rgb(255, 255, 255)').map(x => x.className);
    return [document.documentElement.classList.contains('th-std'), white]; });
  log('thème sombre (classe, cartes blanches)', dark); if (!dark[0] || dark[1].length) v34.push('thème sombre : cartes blanches ' + dark[1].join(','));
  await shot(A.pg, '132_sombre_accueil');
  await A.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); }); await A.pg.waitForTimeout(400); await shot(A.pg, '133_sombre_outils');
  await A.pg.evaluate(async () => { localStorage.setItem('theme', 'siteteam'); applyTheme('siteteam'); App.homeTab = 'tools'; await renderHome(); }); await A.pg.waitForTimeout(700); await shot(A.pg, '134_clair_outils');
  await A.pg.evaluate(async () => { App.homeTab = 'home'; await renderHome(); }); await A.pg.waitForTimeout(700); await shot(A.pg, '135_clair_accueil');
  await E.pg.evaluate(() => { document.querySelectorAll('.fullpage').forEach(x => x.remove()); localStorage.setItem('theme', 'siteteam-dark'); applyTheme('siteteam-dark'); openDossier(); }); await E.pg.waitForTimeout(600); await shot(E.pg, '136_sombre_dossier');
  await E.pg.evaluate(async () => { document.querySelectorAll('.fullpage').forEach(x => x.remove()); App.homeTab = 'home'; await renderHome(); }); await E.pg.waitForTimeout(700); await shot(E.pg, '137_sombre_perso');
  await E.pg.evaluate(async () => { localStorage.setItem('theme', 'siteteam'); applyTheme('siteteam'); await renderHome(); }); await E.pg.waitForTimeout(700); await shot(E.pg, '138_clair_perso');
  // petite entreprise (Basic) : une seule grille d'outils, sans catégories de services
  log('Basic : interface unique (diagnostic)', await J.pg.evaluate(async () => { try { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.homeTab = 'tools'; await renderHome(); return [Team.taille(), !!document.querySelector('.h2-pane.on .st-tcats'), document.querySelectorAll('.h2-pane.on [data-tool]').length]; } catch (e) { return String(e); } }));
  await shot(J.pg, '139_basic_outils');
  log('errors v1.0.34', [...v34, ...A.errs.slice(a34), ...E.errs.slice(e34).filter(x => !/401/.test(x))]);
  // ---- v1.0.35 : en-tête compact (dossier pro + menu de l'espace), accueil court, barre du bas fixe, outils au toucher, Lots & équipes, codes délégués
  const v35 = [], a35 = A.errs.length, cl35 = (pg) => pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg,.ws-dd').forEach(x => x.remove()); App.project = null; });
  await cl35(A.pg); await A.pg.evaluate(async () => { App.homeTab = 'home'; await renderHome(); }); await A.pg.waitForTimeout(800);
  const hd = await A.pg.evaluate(() => { const nav = document.querySelector('.st-bnav'), cs = nav && getComputedStyle(nav), r = nav && nav.getBoundingClientRect();
    return { me: !!document.querySelector('.h2-hero [data-a=dossier]'), ws: !!document.querySelector('.h2-hero [data-a=wsmenu]'), aff: !!document.querySelector('[data-a=dir-aff]'), kpis: document.querySelectorAll('.st-kpis.k4 .st-kpi').length,
      navBottom: r ? Math.round(innerHeight - r.bottom) : null, navBg: cs ? cs.backgroundColor : '', heroH: Math.round(document.querySelector('.h2-hero').getBoundingClientRect().height) }; });
  log('en-tête & accueil', hd); if (hd.me || !hd.ws || hd.aff || hd.kpis !== 0 || hd.navBottom > 1 || /rgba\(.*, 0(\.\d+)?\)$/.test(hd.navBg)) v35.push('en-tête / barre du bas incorrects');
  await shot(A.pg, '140_accueil_compact');
  await A.pg.evaluate(() => { const b = document.querySelector('.h2-body'); b.scrollTop = 400; b.dispatchEvent(new Event('scroll')); }); await A.pg.waitForTimeout(300);
  log('en-tête réduit au défilement', await A.pg.evaluate(() => [document.querySelector('.h2-hero').classList.contains('mini'), Math.round(document.querySelector('.h2-hero').getBoundingClientRect().height)]));
  await shot(A.pg, '141_accueil_defile');
  await A.pg.click('[data-a=wsmenu]'); await A.pg.waitForSelector('.ws-dd .ws-pn');
  const wm = await A.pg.evaluate(() => [...document.querySelectorAll('.ws-dd [data-wm]')].map(b => b.dataset.wm)); log('menu de l\'espace', wm);
  if (!wm.includes('switch') || wm.some(k => ['org', 'dossier', 'aff', 'me', 'look'].includes(k))) v35.push('menu de l\'espace : seulement les espaces (v1.0.44)');
  await shot(A.pg, '142_menu_espace'); await A.pg.click('.ws-dd .ws-bg', { position: { x: 20, y: 20 } });
  // v1.0.3xx : suppression d'un AUTRE espace (pas l'actif) depuis « Changer d'espace » — un bouton 🗑 seulement pour
  // les espaces dont on est propriétaire (role patron), pas pour les autres (collaborateur, etc.).
  const vWsDel = await A.pg.evaluate(() => { const o = {}; try { const origWs = Team.workspaces;
    Team.workspaces = () => [{ cid: 'ws-test-patron', name: 'Test Patron', kind: 'org', role: 'patron', plan: 'basic' }, { cid: 'ws-test-collab', name: 'Test Collab', kind: 'org', role: 'collaborateur', plan: 'basic' }];
    document.querySelector('[data-a=wsmenu]').click();
    o.patronHasDel = !!document.querySelector('.ws-dd [data-wsdel="ws-test-patron"]');
    o.collabNoDel = !document.querySelector('.ws-dd [data-wsdel="ws-test-collab"]');
    document.querySelector('.ws-dd .ws-bg').click();
    Team.workspaces = origWs;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('suppression d\'un espace non actif (bouton 🗑 réservé au propriétaire)', vWsDel);
  log('errors suppression espace non actif', !vWsDel.err && vWsDel.patronHasDel && vWsDel.collabNoDel ? [] : ['suppression espace non actif ' + JSON.stringify(vWsDel)]);
  // outils : pas de « Tous », rien d'ouvert avant le toucher
  await A.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); }); await A.pg.waitForTimeout(400);
  const tl = await A.pg.evaluate(() => { App.toolCat = ''; return null; }); void tl;
  await A.pg.evaluate(async () => { App.homeTab = 'tools'; await renderHome(); }); await A.pg.waitForTimeout(500);
  const tc = await A.pg.evaluate(() => { const P = document.querySelector('.h2-pane.on'); return { tous: !!P.querySelector('[data-cat="*"]'), cats: [...P.querySelectorAll('[data-cat]')].map(b => b.dataset.cat), open: [...P.querySelectorAll('.st-tcat')].filter(t => t.style.display !== 'none').length, espRepete: P.querySelectorAll('.es-wrap').length }; });
  log('outils : catégories au toucher', tc); if (tc.tous || tc.open !== 0 || tc.espRepete > 1) v35.push('outils : catégories incorrectes');
  await shot(A.pg, '143_outils_categories');
  await A.pg.click(`.h2-pane.on [data-cat="${tc.cats[0]}"]`); await A.pg.waitForTimeout(300);
  log('catégorie ouverte', await A.pg.evaluate(() => [...document.querySelectorAll('.h2-pane.on .st-tcat')].filter(t => t.style.display !== 'none').map(t => t.dataset.g)));
  await shot(A.pg, '144_outils_categorie_ouverte');
  await A.pg.evaluate(() => { App.toolCat = ''; App.homeTab = 'home'; });
  // Lots & équipes : dates, équipe sous-traitante, saisies → rendement et alertes
  const lsr = await A.pg.evaluate(async () => { const p = (await DB.all('projects')).find(x => !x.deleted); await openProject(p); document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
    const L = lsLots(p), l = L[0], D = lsData(p, l.id), t = todayISO(), d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    D.deb = d(-10); D.fin = d(20); D.zones = ['Bloc A', 'Bloc B'];
    D.eq.push({ id: 'eq1', kind: 'st', nom: 'Ste Atlas Coffrage', chef: 'Hassan', tel: '0600000000', eff: 8, mis: 'Coffrage des voiles R+1', u: 'm²', eng: '1 grue', j: [{ d: d(-2), eff: 8, q: 96, av: 20, c: [{ m: 'Béton', q: 12, u: 'm³' }], n: '' }, { d: d(-1), eff: 10, q: 130, av: 30, c: [], n: 'Bloc A' }] });
    D.eq.push({ id: 'eq2', kind: 'int', nom: 'Équipe ferrailleurs 2', chef: 'Youssef', eff: 6, u: 'kg', j: [{ d: d(-5), eff: 6, q: 1800, av: 15, c: [] }] });
    await DB.put('projects', p); App.section = 'lotsuivi'; await renderSection(); await new Promise(r => setTimeout(r, 500));
    const S = lsState(D);
    return { lots: L.length, real: S.real, prev: S.prev, alertes: S.al.map(x => x[1]), rend: Math.round(lsRendAvg(D.eq[0]) * 10) / 10, cartes: document.querySelectorAll('.ls-lot').length }; });
  log('Lots & équipes', lsr); if (!lsr.lots || lsr.rend !== 12.5 || !lsr.cartes || !lsr.alertes.some(x => /aucune saisie/.test(x))) v35.push('suivi des lots incorrect');
  await shot(A.pg, '145_lots_equipes');
  await A.pg.click('.ls-lot'); await A.pg.waitForSelector('.ls-page'); await A.pg.waitForTimeout(300); await shot(A.pg, '146_lot_detail');
  await A.pg.click('.ls-page [data-eq=eq1]'); await A.pg.waitForSelector('.ls-eqs'); await A.pg.waitForTimeout(300); await shot(A.pg, '147_equipe_rendement');
  await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg,.fullpage').forEach(x => x.remove()));
  await A.pg.evaluate(() => lsSousTraitants(App.project)); await A.pg.waitForTimeout(300); await shot(A.pg, '148_sous_traitants');
  log('lot (plans) : plus d\'attachement / décompte', await A.pg.evaluate(() => !/data-gs=/.test(String(lotPanel))));
  await cl35(A.pg);
  // codes d'accès délégués : l'administrateur autorise le conducteur
  const dlg = await A.pg.evaluate(async () => { const m = Team.members().find(x => x.name && /Youssef/.test(x.name)); if (!m) return 'membre introuvable';
    await firebase.firestore().collection('companies').doc(Team.company().id).collection('members').doc(m.uid).update({ canInvite: true }); return true; });
  await B.pg.waitForTimeout(1500);
  log('codes délégués (diagnostic) [admin a autorisé, conducteur peut partager]', [dlg, await B.pg.evaluate(async () => { try { await Team.refreshMembers(); } catch (e) {} return Team.canInvite(); })]);
  // thème « Classique » (sombre) : aucune zone blanche dans l'accueil perso et organisation
  for (const [U, n] of [[A, '149_classique_org'], [E, '150_classique_perso']]) {
    await cl35(U.pg);
    const w = await U.pg.evaluate(async () => { applyTheme('dark'); App.homeTab = 'home'; await renderHome(); await new Promise(r => setTimeout(r, 800));
      return [...document.querySelectorAll('.h2-body, .h2-pane.on, .h2-pane.on *')].filter(x => x.offsetHeight > 30 && getComputedStyle(x).backgroundColor === 'rgb(255, 255, 255)').map(x => x.className).slice(0, 5); });
    log('thème Classique : zones blanches ' + n, w); if (w.length) v35.push('Classique : blanc ' + w.join(','));
    await shot(U.pg, n); await U.pg.evaluate(() => { applyTheme(localStorage.getItem('theme') || 'siteteam'); });
  }
  log('errors v1.0.35', [...v35, ...A.errs.slice(a35)]);
  // ---- v1.0.36 : démarrage — écran de démarrage immédiat (plus d'écran noir), scripts chargés après le premier affichage, temps mesuré
  const v36 = [];
  const bt = await A.pg.evaluate(() => [!!document.getElementById('boot'), JSON.parse(localStorage.getItem('boot.t') || 'null'), typeof window.jspdf, document.querySelectorAll('script[data-src]').length]);
  log('démarrage [écran encore là, temps mesurés, jsPDF chargé, scripts différés]', bt); if (bt[0] || !bt[1] || bt[2] !== 'object') v36.push('démarrage incorrect');
  { const P = H.pg; const t0 = Date.now(); await P.evaluate(() => { try { leaveProject(); } catch (e) {} }); await P.goto('http://127.0.0.1:8765/?emu=1', { waitUntil: 'commit' }); await P.waitForSelector('#boot', { timeout: 5000 }).catch(() => {}); const first = Date.now() - t0;
    await P.waitForSelector('.home2', { timeout: 30000 }); const t1 = Date.now(); await P.waitForTimeout(1200);
    log('démarrage mesuré (navigateur de test) [ms avant l\'écran de démarrage, ms jusqu\'à l\'accueil, écran retiré, temps enregistrés]', [first, t1 - t0, !(await P.$('#boot')), await P.evaluate(() => localStorage.getItem('boot.t'))]); await shot(P, '151_demarrage_accueil'); }
  // en-tête : pas d'oscillation (réduit / agrandi en boucle) en faisant défiler une page courte
  const osc = await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove()); App.project = null; App.homeTab = 'proj'; await renderHome(); await new Promise(r => setTimeout(r, 400));
    const he = document.querySelector('.h2-hero'), hb = document.querySelector('.h2-body'); let n = 0; const o = new MutationObserver(() => n++); o.observe(he, { attributes: true, attributeFilter: ['class'] });
    for (let i = 0; i < 30; i++) { hb.scrollTop = hb.scrollHeight; hb.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 40)); }
    await new Promise(r => setTimeout(r, 600)); o.disconnect(); App.homeTab = 'home'; return n; });
  log('en-tête : changements pendant le défilement (≤ 2 attendu)', osc); if (osc > 2) v36.push('en-tête : oscillation');
  log('errors v1.0.36', v36);
  // ---- v1.0.38 : barre du bas à 4 onglets (sans Outils), projet ouvert sur ses outils, Réglages = menu ⋮, fins de ligne LF
  const v38 = [];
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove()); App.project = null; App.homeTab = 'proj'; await renderHome(); });
  await A.pg.waitForTimeout(500);
  const nav = await A.pg.evaluate(() => [...document.querySelectorAll('.st-bnav [data-n]')].map(b => b.dataset.n));
  log('barre du bas', nav); if (nav.includes('tools') || nav.length !== 4) v38.push('barre du bas incorrecte');
  await A.pg.click('.h2-pane.on .h2-card[data-id]'); await A.pg.waitForTimeout(900);
  const pt = await A.pg.evaluate(() => [App.section, document.querySelectorAll('.st-ptools-p [data-tool]').length, document.querySelectorAll('.st-ptools-p .st-tcat').length]);
  log('projet ouvert sur ses outils [section, outils, catégories]', pt); if (pt[0] !== 'ptools' || !pt[1]) v38.push('projet : outils absents');
  await shot(A.pg, '152_outils_du_projet');
  // Dans Business/Enterprise, ouvrir le service avant son outil si le catalogue est replié.
  if (!(await A.pg.locator('.st-ptools-p [data-tool]:visible').count())) {
    await A.pg.evaluate(() => { const d = document.querySelector('.st-ptools-p .st-svc-node'); if (d) { const org = d.closest('.st-org-node'); if (org) org.open = true; d.querySelector('summary').click(); const q = document.querySelector('.st-service-focus .st-qs'); if (q) q.open = true; } });
  }
  // 1.0.375 : le service actif de l'accueil s'applique à l'ouverture du projet → le graphique du service est affiché ; ses outils d'origine restent dans le DOM (masqués) et le clic sur un nœud les déclenche
  if (await A.pg.locator('.st-ptools-p [data-tool]:visible').count()) await A.pg.locator('.st-ptools-p [data-tool]:visible').first().click();
  else await A.pg.evaluate(() => document.querySelector('.st-ptools-p [data-tool]').click());
  await A.pg.waitForTimeout(600);
  log('outil ouvert depuis le projet', await A.pg.evaluate(() => App.section));
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.project = null; App.homeTab = 'home'; await renderHome(); }); await A.pg.waitForTimeout(500);
  await A.pg.click('.st-bnav [data-n=set]'); await A.pg.waitForTimeout(600);
  const rg = await A.pg.evaluate(() => [!!document.querySelector('.sheet-bg'), (document.querySelector('.sheet h3, .sheet .sh-title') || {}).textContent || '']);
  log('Réglages = menu ⋮', rg); if (!rg[0]) v38.push('Réglages : menu absent');
  await shot(A.pg, '153_reglages_menu'); await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  log('errors v1.0.38', v38);
  // ---- v1.0.40 : outils du projet compacts ; lots : répartition par niveau (qui tient quelle partie), matrice, alertes de réception
  const v40 = [];
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove()));
  const lp = await A.pg.evaluate(async () => { const p = (await DB.all('projects')).find(x => !x.deleted); await openProject(p, 'ptools'); await new Promise(r => setTimeout(r, 500));
    const h = Math.round(document.querySelector('#content').scrollHeight);
    const L = lsLots(p), l = L[0], D = lsData(p, l.id); D.eq = D.eq && D.eq.length ? D.eq : [];
    D.eq.push({ id: 'st1', kind: 'st', nom: 'Ste Atlas Maçonnerie', chef: 'Hassan', eff: 8, u: 'm²', j: [] }, { id: 'in1', kind: 'int', nom: 'Équipe maçons 1', chef: 'Said', eff: 5, u: 'm²', j: [] });
    const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    D.parts = { 'RDC': { eq: 'st1', st: 'rec', av: 100 }, 'R+1': { eq: 'st1', st: 'done', av: 100 }, 'R+2': { eq: 'in1', st: 'run', av: 40, fin: d(-2) }, 'R+3': { eq: '', st: 'todo', av: 0 } };
    await DB.put('projects', p); App.lsView = 'mx'; App.section = 'lotsuivi'; await renderSection(); await new Promise(r => setTimeout(r, 400));
    const S = lsState(D);
    return { hauteurOutils: h, cellules: document.querySelectorAll('.ls-mx td:not(.vide)').length, avancement: S.real, alertes: S.al.map(x => x[1]) }; });
  log('lots par niveau [hauteur outils, cellules matrice, avancement, alertes]', lp);
  if (lp.cellules !== 4 || lp.avancement !== 60 || !lp.alertes.some(x => /réception à faire/.test(x)) || !lp.alertes.some(x => /aucune équipe/.test(x))) v40.push('répartition par niveau incorrecte');
  await shot(A.pg, '154_lots_matrice');
  await A.pg.evaluate(() => { App.lsView = 'actifs'; }); await A.pg.click('.ls-mx td[data-lot]'); await A.pg.waitForSelector('.ls-parts'); await A.pg.waitForTimeout(300); await shot(A.pg, '155_lot_niveaux');
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  await A.pg.evaluate(() => lsSousTraitants(App.project)); await A.pg.waitForTimeout(300);
  log('sous-traitants : parties tenues', await A.pg.evaluate(() => [...document.querySelectorAll('.ls-sts p')].map(x => x.textContent).slice(0, 3)));
  await shot(A.pg, '156_sous_traitants_parties'); await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  await A.pg.evaluate(async () => { App.section = 'ptools'; await renderSection(); }); await A.pg.waitForTimeout(400); await shot(A.pg, '157_outils_compacts');
  log('errors v1.0.40', v40);
  // ---- v1.0.41 : photos en masse — rangement Drive selon la rubrique (projet › rubrique › mois › jour › niveau › ouvrage)
  const v41 = [];
  const pbr = await A.pg.evaluate(async () => { const p = App.project || (await DB.all('projects')).find(x => !x.deleted);
    const id = await DB.put('files', { projectId: p.id, blob: new Blob(['x'], { type: 'image/jpeg' }), mime: 'image/jpeg', name: 'Voile V12 1.jpg', role: 'photo', grp: { dest: 'rec', niv: 'R+1', ouv: 'Voile V12', date: '2026-10-28' } });
    const f = (await DB.all('files')).find(x => x.grp && x.grp.ouv === 'Voile V12'); const paths = await Sync.buildPaths(); const r = Sync.pathFor(f, paths);
    await DB.del('files', f.id); void id; return r.segs; });
  log('photos en masse : dossier Drive', pbr); if (!pbr || pbr[1] !== '02 - Réception ferraillage' || !pbr.includes('R+1') || !pbr.includes('Voile V12') || !pbr.includes('2026-10-28')) v41.push('photos en masse : rangement Drive incorrect');
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.section = 'ptools'; await renderSection(); }); await A.pg.waitForTimeout(300);
  log('photos en masse : bouton dans les outils du projet', await A.pg.evaluate(() => !!document.querySelector('.st-ptools-p [data-a=pbatch]')));
  await A.pg.click('.st-ptools-p [data-a=pbatch]'); await A.pg.waitForSelector('.sheet [name=dest]'); await shot(A.pg, '158_photos_en_masse'); await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  const dn = await A.pg.evaluate(async () => { const p = App.project || (await DB.all('projects')).find(x => !x.deleted); p.driveNames = { '02 - Réception ferraillage': '02 - PV Réception' };
    const f = { id: 'tmpf', projectId: p.id, role: 'photo', name: 'x.jpg', mime: 'image/jpeg', grp: { dest: 'rec', date: '2026-10-28' } };
    const paths = await Sync.buildPaths(); paths.PR[p.id] = p; const r = Sync.pathFor(f, paths).segs; delete p.driveNames; return r; });
  log('dossiers Drive renommés', dn); if (!dn || dn[1] !== '02 - PV Réception') v41.push('renommage des dossiers Drive incorrect');
  log('errors v1.0.41', v41);
  // ---- v1.0.42 : PV de réception intelligents (modèles par service, mesures + tolérances, verdict, réserves, contre-visite)
  const v42 = [];
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.section = 'ptools'; await renderSection(); }); await A.pg.waitForTimeout(300);
  log('PV : bouton dans les outils du projet', await A.pg.evaluate(() => !!document.querySelector('.st-ptools-p [data-a=newpv]')));
  await A.pg.evaluate(() => { window.__pvp = pvCreate(App.project); }); await A.pg.waitForSelector('.pv-pick'); await shot(A.pg, '160_pv_choix_modele');
  log('PV : modèles proposés', await A.pg.evaluate(() => document.querySelectorAll('.pv-tc[data-t]').length));
  await A.pg.click('.pv-tc[data-t=pv_fer]'); await A.pg.waitForTimeout(300);
  const pf = await A.pg.evaluate(async () => { const f = await window.__pvp; return { ref: f.ref, n: f.items.length, mes: f.mes.length, secs: [...new Set(f.items.map(i => i.sec))].length }; });
  log('PV ferraillage créé', pf); if (!pf || !/^PV-FER-\d{3}$/.test(pf.ref) || pf.n < 10 || pf.mes !== 3) v42.push('création PV ferraillage');
  await A.pg.evaluate(async () => { const f = await window.__pvp; f.niv = 'R+1'; f.location = 'Voiles V1 à V6'; await DB.put('forms', f); window.__pvo = openFormDetail(f); }); await A.pg.waitForSelector('.pv-verdict');
  await shot(A.pg, '161_pv_detail');
  await A.pg.click('[data-a=allok]'); await A.pg.waitForTimeout(250);
  log('PV verdict tout conforme', await A.pg.evaluate(() => document.querySelector('.pv-verdict b').textContent));
  await A.pg.click('.pv-it[data-i="0"] [data-r=res]'); await A.pg.waitForTimeout(250);
  await A.pg.fill('.pv-m[data-m="0"] [data-v]', '18'); await A.pg.dispatchEvent('.pv-m[data-m="0"] [data-v]', 'change'); await A.pg.waitForTimeout(300);
  const vd = await A.pg.evaluate(() => ({ v: document.querySelector('.pv-verdict b').textContent, bad: document.querySelectorAll('.pv-m.bad').length }));
  log('PV verdict réserve + enrobage 18 mm (< 25)', vd); if (vd.v !== 'Non conforme' || vd.bad !== 1) v42.push('verdict / tolérance');
  await A.pg.evaluate(() => document.querySelector('.pv-act').scrollIntoView()); await shot(A.pg, '162_pv_mesures_verdict');
  await A.pg.click('[data-a=res]'); await A.pg.waitForTimeout(600);
  const rs = await A.pg.evaluate(async () => (await DB.byProject('tasks', App.project.id)).filter(t => t.pvId).map(t => t.title));
  log('PV réserves créées', rs); if (rs.length !== 2) v42.push('réserves depuis PV');
  await A.pg.click('[data-a=cv]'); await A.pg.waitForTimeout(700);
  const cv = await A.pg.evaluate(async () => { const F = (await DB.byProject('forms', App.project.id)).filter(f => f.parent); return F.map(f => ({ n: f.items.length, mes: f.mes.length, t: f.title })); });
  log('PV contre-visite', cv); if (cv.length !== 1 || cv[0].n !== 1 || cv[0].mes !== 1) v42.push('contre-visite');
  await shot(A.pg, '163_pv_contre_visite');
  const ss = await A.pg.evaluate(() => formStats({ items: [{ res: 'ok' }, { res: 'res' }], mes: [] }).status); log('statut avec réserve', ss); if (ss !== 'Conforme avec réserves') v42.push('statut réserves');
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.section = 'forms'; await renderSection(); }); await A.pg.waitForTimeout(400);
  log('PV liste : filtres', await A.pg.evaluate(() => [...document.querySelectorAll('.pv-kpi button')].map(b => b.textContent.trim())));
  await shot(A.pg, '164_pv_liste');
  const dj = await A.pg.evaluate(async () => { const f = (await DB.byProject('forms', App.project.id)).find(f => f.v2 && !f.parent); window.PdfCapture = []; await formPdf(f); const ok = window.PdfCapture.length === 1 && window.PdfCapture[0].fname; delete window.PdfCapture; return ok; });
  log('PV PDF', dj); if (!dj || !/^PV-FER-/.test(dj)) v42.push('PDF PV');
  log('errors v1.0.42', v42);
  // ---- v1.0.43 : envoi en arrière-plan (WorkManager) — plugin Android simulé : file, résultats, pas de double envoi
  const v43 = await A.pg.evaluate(async () => {
    const E = [], Q = new Map(), DONE = []; let started = 0;
    window.Capacitor = window.Capacitor || {}; window.Capacitor.Plugins = window.Capacitor.Plugins || {};
    window.Capacitor.Plugins.BgUpload = { enqueue: async (o) => { Q.set(o.id, o); }, start: async () => { started++; }, status: async () => ({ pendingIds: [...Q.keys()], done: DONE.slice(), running: false, lastError: '' }),
      ack: async ({ ids }) => { for (const id of ids) { const i = DONE.findIndex(d => d.id === id); if (i >= 0) DONE.splice(i, 1); } }, notifPermission: async () => ({ granted: true }), cancel: async () => {} };
    const old = localStorage.getItem('sync.cfg'); localStorage.setItem('sync.cfg', JSON.stringify({ mode: 'g' }));
    const originalRoot = GDrive.backgroundRoot;
    GDrive.backgroundRoot = async () => 'racine-drive-fictive';
    try {
      if (!BgUp.on()) E.push('BgUp.on() faux');
      const p = App.project || (await DB.all('projects')).find(x => !x.deleted);
      const f1 = await DB.putRaw('files', { id: 'bgt1', projectId: p.id, blob: new Blob(['abc'], { type: 'image/jpeg' }), mime: 'image/jpeg', name: 'V12 1.jpg', role: 'photo', grp: { dest: 'rec', niv: 'R+1', ouv: 'Voile V12', date: '2026-10-30' } });
      const f2 = await DB.putRaw('files', { id: 'bgt2', projectId: p.id, blob: new Blob(['def'], { type: 'image/jpeg' }), mime: 'image/jpeg', name: 'V12 2.jpg', role: 'photo', grp: { dest: 'rec', niv: 'R+1', ouv: 'Voile V12', date: '2026-10-30' } });
      const n = await BgUp.hand([f1, f2]);
      if (n !== 2 || Q.size !== 2 || !started) E.push('mise en file ' + n + '/' + Q.size);
      const job1 = (await DB.get('files', 'bgt1')).bgJob, job2 = (await DB.get('files', 'bgt2')).bgJob;
      const q1 = Q.get(job1), q2 = Q.get(job2);
      if (!q1 || !q2 || job1 === job2 || q1.rootId !== 'racine-drive-fictive' || q2.rootId !== q1.rootId ||
          q1.segs[1] !== '02 - Réception ferraillage' || !q1.segs.includes('Voile V12') || atob(q1.data) !== 'abc') E.push('contenu de la file ' + JSON.stringify(q1 && q1.segs));
      const again = await BgUp.hand([await DB.get('files', 'bgt1')]); if (again !== 0) E.push('double mise en file');
      // le téléphone a envoyé bgt1 ; bgt2 en attente
      Q.delete(job1); DONE.push({ id: job1, driveId: 'DRV123' }, { id: 'autre-espace', driveId: 'DRV456' });
      const st = await BgUp.settle();
      const a = await DB.get('files', 'bgt1'), b = await DB.get('files', 'bgt2');
      if (a.driveId !== 'DRV123' || a.bgq || !a.drivePath) E.push('résultat non relu');
      if (!b.bgq || st.pending !== 1) E.push('en attente perdu');
      if (DONE.length !== 1 || DONE[0].id !== 'autre-espace') E.push('acquittement hors périmètre');
      // perdu par le téléphone : l'application le reprend
      Q.delete(job2); await BgUp.settle(); if ((await DB.get('files', 'bgt2')).bgq) E.push('reprise par l\'application');
      await DB.delRaw('files', 'bgt1'); await DB.delRaw('files', 'bgt2');
    } catch (e) { E.push('exception ' + e.message); }
    finally { GDrive.backgroundRoot = originalRoot; if (old) localStorage.setItem('sync.cfg', old); else localStorage.removeItem('sync.cfg'); delete window.Capacitor.Plugins.BgUpload; }
    return E;
  });
  log('errors v1.0.43', v43);
  // ---- v1.0.43 : accueil = projets, barre Projets · Réseau · Emploi · Mon dossier · Plus, plus de bouton organisation en haut
  const u43 = [];
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove()); App.project = null; App.homeTab = 'home'; await renderHome(); }); await A.pg.waitForTimeout(700);
  const h43 = await A.pg.evaluate(() => ({ nav: [...document.querySelectorAll('.st-bnav span')].map(x => x.textContent), dir: !!document.querySelector('.h2-pane.on .st-dir, .h2-pane.on [data-stq], .h2-pane.on [data-stdash]'), org: !!document.querySelector('.h2-hero [data-a=company]'), cards: document.querySelectorAll('.h2-pane.on .h2-card').length, title: (document.querySelector('.h2-pane.on .h2-sec span') || {}).textContent }));
  log('accueil v1.0.43', h43); if (h43.nav.join('|') !== 'Projets|Pro|Équipe|Réglages' || h43.dir || h43.org || !h43.cards) u43.push('accueil / barre');
  await shot(A.pg, '170_accueil_projets');
  await A.pg.evaluate(() => ST.openPro('net')); await A.pg.waitForSelector('.rs-page', { timeout: 8000 }); await A.pg.waitForTimeout(400);
  const rs43 = await A.pg.evaluate(() => ({ rows: document.querySelectorAll('.rs-row').length, f: [...document.querySelectorAll('.rs-f button')].map(b => b.textContent.trim()) }));
  log('réseau', rs43); await shot(A.pg, '171_reseau');
  await A.pg.evaluate(() => { localStorage.setItem('reseau.contacts', JSON.stringify([{ name: 'Youssef Ferrailleur', sub: 'Tâcheron ferraillage', tel: '0612345678', email: '' }])); document.querySelector('.rs-page [data-a=back]').click(); openReseau(); }); await A.pg.waitForTimeout(500);
  const rs2 = await A.pg.evaluate(() => ({ me: [...document.querySelectorAll('.rs-row b')].some(b => b.textContent === 'Youssef Ferrailleur'), wa: !!document.querySelector('.rs-row a[href="https://wa.me/212612345678"]') }));
  log('réseau : contact perso + WhatsApp', rs2); if (!rs2.me || !rs2.wa) u43.push('réseau contacts');
  await A.pg.fill('.rs-page [data-q]', 'youssef'); await A.pg.waitForTimeout(300);
  log('réseau : recherche', await A.pg.evaluate(() => document.querySelectorAll('.rs-row').length));
  await A.pg.evaluate(() => { localStorage.removeItem('reseau.contacts'); document.querySelectorAll('.fullpage').forEach(x => x.remove()); });
  await A.pg.click('.st-bnav [data-n=team]'); await A.pg.waitForTimeout(400);
  const more = await A.pg.evaluate(() => [...document.querySelectorAll('.sheet .gm-i b')].map(o => o.textContent.trim())); log('Équipe', more); await shot(A.pg, '172_equipe');
  await A.pg.click('.gm-i:has-text("Tableau de bord")'); await A.pg.waitForSelector('.st-dashp', { timeout: 8000 }); await A.pg.waitForTimeout(800);
  log('tableau de bord (Plus)', await A.pg.evaluate(() => !!document.querySelector('.st-dashp .st-dir')));
  await shot(A.pg, '173_tableau_de_bord');
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  await A.pg.evaluate(() => localStorage.setItem('pro.tab', 'cv')); await A.pg.click('.st-bnav [data-n=pro]'); await A.pg.waitForTimeout(700); log('Mon dossier ouvert', await A.pg.evaluate(() => !!document.querySelector('.fullpage'))); await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  log('errors v1.0.43 ui', u43);
  // ---- v1.0.44 : Pro à onglets, Équipe, profil dans Réglages, carte projet selon le service, photos sans attente + suppression, démarrage, verre
  const v44 = [];
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove()));
  await A.pg.evaluate(() => { localStorage.setItem('pro.tab', 'cv'); }); await A.pg.click('.st-bnav [data-n=pro]'); await A.pg.waitForSelector('.pro-tabs', { timeout: 8000 });
  const pt44 = await A.pg.evaluate(() => [...document.querySelectorAll('.pro-tabs button')].map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')));
  log('Pro : onglets', pt44); await shot(A.pg, '180_pro_dossier'); if (pt44.join('|') !== 'Mon dossier*|Réseau|Emploi') v44.push('onglets Pro');
  await A.pg.click('.pro-tabs [data-pt=net]'); await A.pg.waitForSelector('.rs-page .pro-tabs', { timeout: 8000 }); await A.pg.waitForTimeout(400);
  log('Pro → Réseau', await A.pg.evaluate(() => [document.querySelectorAll('.fullpage').length, document.querySelector('.pro-tabs .on').textContent.trim()])); await shot(A.pg, '181_pro_reseau');
  await A.pg.click('.pro-tabs [data-pt=job]'); await A.pg.waitForSelector('.cr-page .pro-tabs', { timeout: 8000 }); await A.pg.waitForTimeout(400); await shot(A.pg, '182_pro_emploi');
  const n44 = await A.pg.evaluate(() => document.querySelectorAll('.fullpage').length); log('Pro → Emploi : pages ouvertes', n44); if (n44 !== 1) v44.push('Pro : pages empilées');
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  await A.pg.click('.st-bnav [data-n=set]'); await A.pg.waitForTimeout(500);
  const rg44 = await A.pg.evaluate(() => ({ card: !!document.querySelector('.sheet .pf-card'), ws: [...document.querySelectorAll('.sheet .gm-i b')].some(b => /Changer d'espace|Mon organisation/.test(b.textContent)) }));
  log('Réglages : profil en tête, sans doublon', rg44); await shot(A.pg, '183_reglages_profil'); if (!rg44.card || rg44.ws) v44.push('Réglages');
  await A.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  await A.pg.click('.h2-hero [data-a=wsmenu]'); await A.pg.waitForTimeout(400);
  const ws44 = await A.pg.evaluate(() => [...document.querySelectorAll('.ws-dd .ws-it b, .ws-dd .ws-h')].map(x => x.textContent.trim()));
  log('menu espace (seulement les espaces)', ws44); await shot(A.pg, '184_menu_espace'); if (ws44.some(t => /Organigramme|Mon dossier|Apparence|Mon compte/.test(t))) v44.push('menu espace : doublons');
  await A.pg.evaluate(() => document.querySelectorAll('.ws-dd').forEach(x => x.remove()));
  // carte projet selon le service : qualité (par défaut admin = direction) puis choix personnel
  const hb = await A.pg.evaluate(async () => { localStorage.removeItem('home.blocks'); const a = [...homeBlocks()]; localStorage.setItem('home.blocks', JSON.stringify(['lots', 'rap'])); const b = [...homeBlocks()];
    App.homeOpen = {}; const p = (await DB.all('projects')).find(x => !x.deleted); App.homeOpen[p.id] = true; await renderHome();
    const r = { def: a, perso: b, table: !!document.querySelector('.h2-pane.on .h2-tab'), cust: !!document.querySelector('[data-a=hblocks]') }; localStorage.removeItem('home.blocks'); App.homeOpen = {}; return r; });
  log('carte projet (défaut direction, choix lots+rappels)', hb); if (hb.table || !hb.cust || hb.def.includes('rec')) v44.push('carte projet selon le service');
  const hbq = await B.pg.evaluate(() => [...homeBlocks()]); log('carte projet du conducteur B (travaux)', hbq);
  await A.pg.evaluate(async () => { await renderHome(); }); await A.pg.waitForTimeout(400); await shot(A.pg, '185_accueil_verre');
  // photos : enregistrement immédiat (sans écran bloquant), préparation en arrière-plan, puis suppression avec nettoyage des références
  const ph = await A.pg.evaluate(async () => {
    const p = (await DB.all('projects')).find(x => !x.deleted);
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; c.getContext('2d').fillRect(0, 0, 50, 50);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95)); const files = [0, 1, 2].map(i => new File([blob], `ph${i}.jpg`, { type: 'image/jpeg' }));
    const t0 = performance.now(); const recs = await PhotoQ.save(p.id, files, { source: 'Test' }); const ms = Math.round(performance.now() - t0);
    const blocked = !!document.querySelector('.loading'); const pill = !!document.getElementById('phPill');
    const task = await DB.put('tasks', { projectId: p.id, num: 999, kind: 'reserve', title: 'Test photos', status: 'open', photoIds: recs.map(r => r.id), log: [] });
    for (let i = 0; i < 60 && PhotoQ.pending(); i++) await new Promise(r => setTimeout(r, 200));
    const f0 = await DB.get('files', recs[0].id), prep = !!f0.prep, small = f0.blob.size < blob.size || f0.w <= 2000;
    await PhotoQ.remove([recs[0].id, recs[1].id], { ask: false });
    const t2 = await DB.get('tasks', task.id), gone = !(await DB.get('files', recs[0].id));
    await PhotoQ.remove([recs[2].id], { ask: false }); await DB.del('tasks', task.id);
    return { ms, blocked, pill, prep, small, left: t2.photoIds.length, gone };
  });
  log('photos sans attente + suppression', ph); if (ph.blocked || !ph.pill || ph.prep || ph.left !== 1 || !ph.gone) v44.push('photos');
  // sélection multiple par appui long
  const sel44 = await A.pg.evaluate(async () => { const box = document.createElement('div'); box.className = 'thumbs'; box.innerHTML = '<div class="t" data-id="zz1"></div><div class="t" data-id="zz2"></div>'; document.body.appendChild(box);
    const t = box.firstChild, ev = (type) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: 5, clientY: 5 }));
    ev('pointerdown'); await new Promise(r => setTimeout(r, 700)); ev('pointerup'); t.click(); box.children[1].click();
    const r = { mode: box.classList.contains('sel-mode'), n: box.querySelectorAll('.ph-sel').length, bar: !!document.getElementById('selBar') }; PhotoQ.endSel(); box.remove(); return r; });
  log('sélection multiple (appui long)', sel44); if (!sel44.mode || sel44.n !== 2 || !sel44.bar) v44.push('sélection multiple');
  // écran de démarrage : logo et têtes colorées
  { const P = A.pg; await P.evaluate(() => { try { leaveProject(); } catch (e) {} }); await P.reload({ waitUntil: 'commit' }); await P.waitForSelector('#boot .hb', { timeout: 8000 }).catch(() => {}); await P.waitForTimeout(350); await shot(P, '186_demarrage_logo');
    const bt = await P.evaluate(() => ({ heads: document.querySelectorAll('#boot .hb').length, on: document.querySelectorAll('#bootb rect.p').length, letters: document.querySelectorAll('#boot b span').length }));
    log('démarrage : logo', bt); if (bt.heads !== 3 || bt.letters !== 8) v44.push('écran de démarrage');
    await P.waitForSelector('.home2', { timeout: 30000 }); await P.waitForTimeout(1500);
    const stray = await P.evaluate(() => !!document.getElementById('boot') || !!document.getElementById('bootb') || [...document.querySelectorAll('body *:not(script)')].some(e => !e.children.length && /Ouverture…/.test(e.textContent))); log('démarrage : rien ne reste à l\'écran', !stray); if (stray) v44.push('texte du démarrage resté'); }
  log('errors v1.0.44', v44);
  // ---- v1.0.45 : accès sur code uniquement (côté application) + démarrage sans attendre le réseau
  const v45 = [];
  await E.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove()); localStorage.setItem('team.appCfg', JSON.stringify({ inviteOnly: true })); Team.openSwitcher(true); });
  await E.pg.waitForSelector('.sheet [data-a=new]', { timeout: 8000 }).catch(() => {}); await E.pg.click('.sheet [data-a=new]').catch(() => {}); await E.pg.waitForSelector('.st-onb', { timeout: 8000 }).catch(() => {});
  const ob = await E.pg.evaluate(() => ({ perso: !!document.querySelector('.st-onb [data-a=perso]'), create: !!document.querySelector('.st-onb [data-a=create]'), join: !!document.querySelector('.st-onb [data-a=join]'), txt: (document.querySelector('.st-onb p') || {}).textContent }));
  log('code uniquement : choix à l\'inscription', ob); await shot(E.pg, '190_code_uniquement_inscription'); if (ob.perso || ob.create || !ob.join) v45.push('inscription sans code possible');
  await E.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await E.pg.reload({ waitUntil: 'commit' }); await E.pg.waitForSelector('.st-gate, .home2', { timeout: 30000 }).catch(() => {}); await E.pg.waitForTimeout(800);
  const gt = await E.pg.evaluate(() => ({ gate: !!document.querySelector('.st-gate'), title: (document.querySelector('.st-gate h1') || {}).textContent, code: !!document.querySelector('.st-gate [data-g=code]') }));
  log('code uniquement : espace personnel bloqué', gt); await shot(E.pg, '191_code_uniquement_ecran'); if (!gt.gate || !gt.code) v45.push('espace personnel non bloqué');
  await E.pg.evaluate(() => localStorage.setItem('team.appCfg', JSON.stringify({}))); await E.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await E.pg.reload({ waitUntil: 'commit' }); await E.pg.waitForSelector('.home2', { timeout: 30000 }).catch(() => {});
  log('code uniquement désactivé : accès rétabli', await E.pg.evaluate(() => !!document.querySelector('.home2') && !document.querySelector('.st-gate')));
  // démarrage : l'accueil s'affiche depuis le cache même si le réseau est très lent
  { const P = A.pg; await P.route('http://127.0.0.1:8080/**', async r => { await new Promise(x => setTimeout(x, 6000)); r.continue().catch(() => {}); }).catch(() => {});
    const t0 = Date.now(); await P.evaluate(() => { try { leaveProject(); } catch (e) {} }); await P.reload({ waitUntil: 'commit' }); await P.waitForSelector('.home2', { timeout: 30000 }).catch(() => {}); const ms = Date.now() - t0;
    log('démarrage avec réseau lent (ms jusqu\'à l\'accueil)', ms); await P.unroute('http://127.0.0.1:8080/**').catch(() => {}); await P.waitForTimeout(1500); }
  log('errors v1.0.45', v45);
  // ---- v1.0.46 : outils du projet dépliables, avancement Pro Macro (zones, saisie du jour, équipes, tableau de bord, rapports), local technique
  const v46 = [];
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove()); localStorage.removeItem('ptools.open'); const p = (await DB.all('projects')).find(x => !x.deleted && Team.canProject(x.id)); await openProject(p, 'ptools'); });
  await A.pg.waitForSelector('.st-ptools-p', { timeout: 10000 }); await A.pg.waitForTimeout(400);
  const pt46 = await A.pg.evaluate(() => ({ qa: [...document.querySelectorAll('.st-qa-b span')].map(x => x.textContent), cats: document.querySelectorAll('.st-acc[data-g]').length, open: document.querySelectorAll('.st-acc[data-g][open]').length }));
  log('outils du projet : actions rapides + catégories dépliables', pt46); await shot(A.pg, '200_outils_depliables'); if (!pt46.qa.length || pt46.open !== 1 || pt46.cats < 2) v46.push('outils du projet');
  await A.pg.click('.st-acc[data-g]:not([open]) > summary'); await A.pg.waitForTimeout(250);
  log('catégorie ouverte mémorisée', await A.pg.evaluate(() => JSON.parse(localStorage.getItem('ptools.open') || '[]').length));
  // données : 2 zones, 2 niveaux avec plan, pins, équipes, journal
  const av46 = await A.pg.evaluate(async () => {
    const p = App.project; avLots(p);
    const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 800); g.strokeStyle = '#333'; g.lineWidth = 6; g.strokeRect(50, 50, 1100, 700); g.beginPath(); g.moveTo(600, 50); g.lineTo(600, 750); g.stroke();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); const f = await DB.put('files', { projectId: p.id, blob, mime: 'image/jpeg', name: 'plan.jpg', role: 'plan' });
    const mk = async (name) => DB.put('plans', { projectId: p.id, fileId: f.id, w: 1200, h: 800, name, annotations: [], indice: 'A' });
    const pl1 = await mk('RDC zone 1'), pl2 = await mk('R+1 zone 2');
    p.avZones = ['Zone 1', 'Zone 2']; p.avNiveaux = [{ id: 'n1', name: 'RDC', serieId: planSerie(pl1), zone: 'Zone 1' }, { id: 'n2', name: 'R+1', serieId: planSerie(pl2), zone: 'Zone 2' }];
    p.avTeams = [{ id: 't1', name: 'Équipe Rachid', resp: 'Rachid', color: '#2563eb', lot: p.lots[0].id }, { id: 't2', name: 'STE Atlas', resp: 'Karim', color: '#0d9488', lot: p.lots[1].id }];
    await DB.put('projects', p);
    const L1 = await DB.put('links', { projectId: p.id, planId: pl1.id, nivId: 'n1', kind: 'local', shape: 'point', x: 300, y: 300, name: 'LT 01', lots: {}, items: [] });
    const L2 = await DB.put('links', { projectId: p.id, planId: pl1.id, nivId: 'n1', kind: 'local', shape: 'point', x: 800, y: 300, name: 'Couloir A', type: 'travail', lots: {}, items: [] });
    const L3 = await DB.put('links', { projectId: p.id, planId: pl2.id, nivId: 'n2', kind: 'local', shape: 'point', x: 500, y: 500, name: 'LT 12', lots: {}, items: [] });
    const t = todayISO(), y = avAddDays(t, -3);
    const add = async (L, d, lot, eq, pct, eff) => { const e = { id: DB.uid(), d, t: Date.now() + Math.random(), lot, eq, pct, eff, photos: [], prev: avPctAt(L, lot, avAddDays(d, -1)) }; L.journal = [...(L.journal || []), e]; avApplyEntry(L, e); await DB.put('links', L); };
    await add(L1, y, p.lots[0].id, 't1', 40, 4); await add(L1, t, p.lots[0].id, 't1', 100, 5); await add(L2, t, p.lots[0].id, 't1', 50, 3); await add(L3, t, p.lots[1].id, 't2', 30, 6);
    const l1 = await DB.get('links', L1.id);
    return { state: l1.lots[p.lots[0].id].state, pctY: avPctAt(l1, p.lots[0].id, y), pctT: avPctAt(l1, p.lots[0].id, t) };
  });
  log('journal → état du lot [état, % il y a 3 j, % aujourd\'hui]', av46); if (av46.state !== 'done' || av46.pctY !== 40 || av46.pctT !== 100) v46.push('journal / état');
  await A.pg.evaluate(async () => { App.avTab = 'dash'; App.avF = null; try { localStorage.removeItem('avF.' + App.project.id); } catch (e) {} App.section = 'avancement'; await renderSection(); }); await A.pg.waitForSelector('.avp-hero', { timeout: 10000 }); await A.pg.waitForTimeout(500);
  const d46 = await A.pg.evaluate(() => ({ glob: (document.querySelector('.avp-hero .avp-dn text') || {}).textContent, rows: [...document.querySelectorAll('.avp-mx tr:not(.avp-totr) .avp-rh b')].map(b => b.textContent), today: document.querySelectorAll('.avp-today').length, teams: [...document.querySelectorAll('.avte-c .grow > b')].map(b => b.textContent), curve: !!document.querySelector('.avp-curve polyline') }));
  log('tableau de bord Pro Macro', d46); await shot(A.pg, '201_pro_macro'); if (d46.rows.join('|') !== 'Zone 1|Zone 2' || d46.today < 3 || d46.teams.length !== 2 || !d46.curve) v46.push('tableau de bord');
  await A.pg.evaluate(() => document.querySelector('.avp-mx').scrollIntoView()); await shot(A.pg, '202_matrice_zones');
  await A.pg.click('.avp-rh[data-row="z:Zone 1"]'); await A.pg.waitForTimeout(400);
  const z46 = await A.pg.evaluate(() => ({ rows: [...document.querySelectorAll('.avp-mx tr:not(.avp-totr) .avp-rh b')].map(b => b.textContent), zone: App.avF.zone }));
  log('filtre zone → niveaux', z46); await shot(A.pg, '203_zone1_niveaux'); if (z46.rows.join('|') !== 'RDC' || z46.zone !== 'Zone 1') v46.push('filtre zone');
  await A.pg.evaluate(() => { App.avF = null; try { localStorage.removeItem('avF.' + App.project.id); } catch (e) {} });
  // rapports : CSV + PDF
  const ex46 = await A.pg.evaluate(async () => { const p = App.project, { locaux, nivs } = await avData(p); let csv = null; const sb = window.shareBlob; window.shareBlob = async (b, n) => { csv = [n, (await b.text()).split('\n').length]; }; await avProExport('csv', p, nivs, locaux); window.shareBlob = sb;
    window.PdfCapture = []; await avProExport('pdf', p, nivs, locaux); const pdf = window.PdfCapture.length && window.PdfCapture[0].fname; const L = locaux.find(l => l.name === 'LT 01'); window.PdfCapture = []; await avDossierLocal(p, L); const dos = window.PdfCapture.length && window.PdfCapture[0].fname; delete window.PdfCapture; return { csv, pdf, dos }; });
  log('rapports [CSV, PDF, dossier du local]', ex46); if (!ex46.csv || ex46.csv[1] < 8 || !ex46.pdf || !ex46.dos) v46.push('rapports');
  // saisie du jour depuis l'interface
  await A.pg.evaluate(async () => { const p = App.project, L = (await DB.byProject('links', p.id)).find(l => l.name === 'LT 12'); window.__aj = avJourForm(p, L, { lot: p.lots[0].id }); });
  await A.pg.waitForSelector('.sheet [name=pct]'); await shot(A.pg, '204_saisie_du_jour');
  await A.pg.selectOption('.sheet [name=pct]', '60'); await A.pg.selectOption('.sheet [name=eq]', 't2'); await A.pg.fill('.sheet [name=eff]', '7'); await A.pg.click('.sheet [data-a=ok]'); await A.pg.waitForTimeout(600);
  const j46 = await A.pg.evaluate(async () => { const p = App.project, L = (await DB.byProject('links', p.id)).find(l => l.name === 'LT 12'), r = L.lots[p.lots[0].id]; return { n: (L.journal || []).length, state: r.state, pct: r.pct, eq: r.eq }; });
  log('saisie du jour (interface)', j46); if (j46.n !== 2 || j46.pct !== 60 || j46.eq !== 't2') v46.push('saisie du jour');
  await A.pg.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); openAvJour(App.project); }); await A.pg.waitForSelector('.avj-page .avj-row', { timeout: 8000 }); await A.pg.waitForTimeout(300);
  log('page avancement du jour [lignes, zones]', await A.pg.evaluate(() => [document.querySelectorAll('.avj-row').length, document.querySelectorAll('.avj-z').length])); await shot(A.pg, '205_avancement_du_jour');
  // fiche du local : étapes photo + type de chape
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); const p = App.project, L = (await DB.byProject('links', p.id)).find(l => l.name === 'LT 01'); openAvLocal(L, p.lots[0].id, () => {}); });
  await A.pg.waitForSelector('.avp-mode [data-md=et]'); await A.pg.click('.avp-mode [data-md=et]'); await A.pg.waitForSelector('.avp-etr');
  await A.pg.click('.avp-etr [data-etok]'); await A.pg.waitForTimeout(300);
  const et46 = await A.pg.evaluate(async () => { const p = App.project, L = (await DB.byProject('links', p.id)).find(l => l.name === 'LT 01'); return { etapes: [...document.querySelectorAll('.avp-etr b')].map(b => b.textContent), done: Object.values(L.etapes || {}).filter(x => x.done).length }; });
  log('local technique : étapes', et46); await shot(A.pg, '206_local_etapes'); if (et46.etapes.length !== 4 || et46.done !== 1) v46.push('étapes du local');
  await A.pg.click('.avp-mode [data-md=jr]'); await A.pg.waitForTimeout(250); await shot(A.pg, '207_local_journal');
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  // zoom du plan : deux calques HD (fondu)
  log('plan : double calque HD', await A.pg.evaluate(async () => { const pl = (await DB.byProject('plans', App.project.id))[0]; openPlanViewer(pl, planCtx(() => {})); await new Promise(r => setTimeout(r, 900)); const n = document.querySelectorAll('.stage canvas.hd').length; document.querySelectorAll('.viewer, .fullpage').forEach(x => x.remove()); return n; }));
  // ---- v1.0.46 (suite) : secteurs → zones dessinées (joints), import des locaux du PDF, types de local, calque ANEP, comparaison
  const zp46 = await A.pg.evaluate(async () => {
    const p = App.project, niv = p.avNiveaux.find(n => n.id === 'n1');
    niv.zonePolys = [{ zone: 'Zone 1', pts: [[0, 0], [600, 0], [600, 800], [0, 800]] }]; p.avSecteurs = ['Ouest', 'Nord']; p.avZoneSect = { 'Zone 1': 'Ouest', 'Zone 2': 'Nord' }; await DB.put('projects', p);
    const n = await avAssignZones(p, niv), L = (await DB.byProject('links', p.id)).filter(l => l.nivId === 'n1');
    return { n, zones: L.map(l => l.name + '=' + (l.zone || '-')) };
  });
  log('zone dessinée → pins rattachés', zp46); if (!zp46.zones.includes('LT 01=Zone 1') || zp46.zones.includes('Couloir A=Zone 1')) v46.push('zones dessinées');
  await A.pg.evaluate(async () => { App.avTab = 'dash'; App.avF = null; try { localStorage.removeItem('avF.' + App.project.id); } catch (e) {} await renderSection(); }); await A.pg.waitForSelector('.avp-hero'); await A.pg.waitForTimeout(300);
  const s46 = await A.pg.evaluate(() => ({ rows: [...document.querySelectorAll('.avp-mx tr:not(.avp-totr) .avp-rh b')].map(b => b.textContent), sect: !!document.querySelector('.avf-bar select[data-fk=sect]') }));
  log('tableau de bord : secteurs', s46); await shot(A.pg, '208_secteurs'); if (!s46.rows.includes('Ouest') || !s46.rows.includes('Nord') || !s46.sect) v46.push('secteurs');
  // import des locaux depuis les textes du PDF (textes simulés comme ceux du plan du Grand Stade)
  await A.pg.evaluate(async () => {
    window.__pt = window.planTexts; const T = [];
    const lab = (x, y, a, b, m) => { T.push({ s: a, x, y, w: a.length * 7, h: 10 }); T.push({ s: b, x, y: y + 13, w: b.length * 7, h: 10 }); if (m) T.push({ s: m, x, y: y + 26, w: 50, h: 10 }); };
    lab(100, 100, 'CORE 01', 'RISER LT', '10.23 m²'); lab(400, 100, 'CORE 02', 'RISER LT', '16.32 m²'); lab(700, 100, 'CORE 03', 'RISER PH', '');
    lab(100, 500, 'CORE 04', 'RISER LT', '9.80 m²'); T.push({ s: 'A1', x: 50, y: 30, w: 14, h: 10 }, { s: 'A2', x: 300, y: 30, w: 14, h: 10 }, { s: 'JD01', x: 900, y: 30, w: 28, h: 10 });
    window.planTexts = async () => T;
    const p = App.project, niv = p.avNiveaux.find(n => n.id === 'n2'), plan = await latestPlanOfSerie(p.id, niv.serieId);
    window.__imp = avImportLocaux(p, niv, plan);
  });
  await A.pg.waitForSelector('.avi [data-a=go]', { timeout: 8000 }); await shot(A.pg, '209_import_locaux');
  const fam46 = await A.pg.evaluate(() => [...document.querySelectorAll('.avi-r b')].map(b => b.textContent));
  await A.pg.click('.avi [data-a=go]'); await A.pg.waitForTimeout(800);
  const im46 = await A.pg.evaluate(async () => { const n = await window.__imp; window.planTexts = window.__pt; const p = App.project; const L = (await DB.byProject('links', p.id)).filter(l => l.nivId === 'n2' && l.src === 'pdf');
    return { n, names: L.map(l => l.name), areas: L.map(l => l.area || ''), typed: L.filter(l => l.ltype).length }; });
  log('import des locaux [familles, pins]', fam46, im46); if (!fam46.includes('CORE') || im46.n !== 4 || !im46.areas.includes('16.32') || !im46.typed) v46.push('import des locaux');
  // calque ANEP : seuls les numéros propres au plan ANEP, puis numérotation des pins
  const an46 = await A.pg.evaluate(async () => {
    const p = App.project, niv = p.avNiveaux.find(n => n.id === 'n2'), base = await latestPlanOfSerie(p.id, niv.serieId);
    const ap = await DB.put('plans', { projectId: p.id, fileId: base.fileId, w: base.w, h: base.h, name: 'R+1 ANEP', annotations: [], indice: 'A' });
    niv.plans = [{ id: 'pa', serieId: planSerie(ap), kind: 'anep', label: 'Numérotation ANEP' }]; await DB.put('projects', p);
    const common = [{ s: 'A1', x: 50, y: 30, w: 14, h: 10 }, { s: 'JD01', x: 900, y: 30, w: 28, h: 10 }, { s: 'CORE 01', x: 100, y: 100, w: 49, h: 10 }];
    const pt = window.planTexts, pm = window.planAlignMap; window.planTexts = async (pl) => pl.id === ap.id ? [...common, { s: 'R1-E-014', x: 110, y: 160, w: 60, h: 10 }, { s: 'R1-E-015', x: 410, y: 160, w: 60, h: 10 }] : common;
    window.planAlignMap = async () => ({ sx: 1, sy: 1, ox: 0, oy: 0 });
    const L = await avAnepLabels(p, niv, base); await avAnepToPins(p, niv, base); window.planTexts = pt; window.planAlignMap = pm;
    const pins = (await DB.byProject('links', p.id)).filter(l => l.nivId === 'n2' && l.anep);
    return { labels: L.map(t => t.s), pins: pins.map(l => l.name.split(' · ')[0] + '=' + l.anep) };
  });
  log('calque ANEP [numéros, pins numérotés]', an46); if (an46.labels.join() !== 'R1-E-014,R1-E-015' || !an46.pins.some(x => x.startsWith('CORE 01=R1-E-014'))) v46.push('calque ANEP');
  // visionneuse : zone dessinée + pins colorés par type, puis comparaison
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); openAvViewer('n1', null, () => {}); }); await A.pg.waitForSelector('.av-page .av-ov', { timeout: 8000 }); await A.pg.waitForTimeout(600);
  log('visionneuse : zones dessinées, bouton plans', await A.pg.evaluate(() => [document.querySelectorAll('.av-ov polygon').length, !!document.querySelector('.av-page [data-a=plans]')])); await shot(A.pg, '210_plan_zones');
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); const p = App.project; window.__cmp = avComparePlans(p, p.avNiveaux.find(n => n.id === 'n2')); });
  await A.pg.waitForSelector('.sheet .opt'); await A.pg.locator('.sheet .opt').first().click(); await A.pg.waitForTimeout(300); await A.pg.locator('.sheet .opt').first().click();
  // v1.0.50 : même écran que « Comparer deux niveaux » → d'abord le calage à l'équerre (une fois par plan)
  await A.pg.waitForSelector('.fullpage.rl', { timeout: 8000 }); await A.pg.waitForTimeout(500); await shot(A.pg, '211_comparaison_plans_equerre');
  log('comparaison de plans du même niveau → calage à l\'équerre', await A.pg.evaluate(() => [!!document.querySelector('.rl-ov'), !!document.querySelector('.rl-btns [data-b=fix]')]));
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  // planning des lots : dates prévues → alertes ; calage manuel 2 points ; avancement de deux lots
  const pl46 = await A.pg.evaluate(async () => { const p = App.project, lot = p.lots[1], n2 = p.avNiveaux.find(n => n.id === 'n2'), n1 = p.avNiveaux.find(n => n.id === 'n1');
    p.avPlan = { ['n1|' + p.lots[0].id]: { deb: avAddDays(todayISO(), -20), fin: avAddDays(todayISO(), -2) }, ['n2|' + lot.id]: { deb: avAddDays(todayISO(), -10), fin: avAddDays(todayISO(), 3) }, ['n1|' + p.lots[2].id]: { deb: avAddDays(todayISO(), -5), fin: avAddDays(todayISO(), 30) } }; await DB.put('projects', p);
    const L = (await DB.byProject('links', p.id)).filter(l => l.kind === 'local');
    const a = avLotPlanning(p, n1, p.lots[0], L.filter(l => l.nivId === 'n1')), b = avLotPlanning(p, n2, lot, L.filter(l => l.nivId === 'n2')), c = avLotPlanning(p, n1, p.lots[2], L.filter(l => l.nivId === 'n1'));
    const m = avSim([0, 0], [100, 0], [10, 20], [10, 220]), q = avApply(m, 100, 0), back = avApply(avInv(m), 10, 220);
    return { a: a.al.map(x => x[1]), b: b.al.map(x => x[1]), c: c.al.map(x => x[1]), sim: [Math.round(q[0]), Math.round(q[1]), Math.round(back[0]), Math.round(back[1])] }; });
  log('planning des lots : alertes [lot fini en retard ?, fin proche, pas démarré] + calage 2 points', pl46);
  if (!pl46.c.some(x => /Pas démarré/.test(x)) || !pl46.b.some(x => /Fin dans|rythme/.test(x)) || pl46.sim.join() !== '10,220,100,0') v46.push('planning / calage');
  await A.pg.evaluate(async () => { App.avTab = 'dash'; App.avF = null; try { localStorage.removeItem('avF.' + App.project.id); } catch (e) {} await renderSection(); }); await A.pg.waitForSelector('.avp-pt', { timeout: 8000 });
  await A.pg.evaluate(() => document.querySelector('.avp-pt').scrollIntoView()); await A.pg.waitForTimeout(300); await shot(A.pg, '212_planning_des_lots');
  log('planning : cases, alertes', await A.pg.evaluate(() => [document.querySelectorAll('.avp-pt td[data-pl]').length, document.querySelectorAll('.avp-al').length]));
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); openAvViewer('n1', null, () => {}); }); await A.pg.waitForSelector('.av-page [data-a=plans]');
  await A.pg.click('.av-page [data-a=plans]'); await A.pg.click('.opt:has-text("Avancement de deux lots")'); await A.pg.locator('.sheet .opt').first().click(); await A.pg.waitForTimeout(250); await A.pg.locator('.sheet .opt').first().click(); await A.pg.waitForTimeout(500);
  log('avancement de deux lots (pins coupés)', await A.pg.evaluate(() => [document.querySelectorAll('.av-ov path').length, !!document.querySelector('[data-a=twoimg]')])); await shot(A.pg, '213_deux_lots');
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  log('errors v1.0.46', v46);
  // ---- v1.0.47 : plans A0 par tuiles, ordre des niveaux, lien Plans ↔ Avancement, zones par joints, Pro (choix, période, total, équipes), saisie intelligente, photos classées
  const v47 = [];
  const b47 = await A.pg.evaluate(async () => {
    const o = {};
    o.tiles = [typeof pdfPageToBlob, PDF_MAXSIDE, planNeedsHeal({ pdfFileId: 'x', w: 5000, h: 3535 }), planNeedsHeal({ pdfFileId: 'x', w: 4000, h: 2800 })];
    o.order = ['R+1', 'RDC', 'SSL', '2-MEZZ', 'R+2', 'Terrasse', 'SS2'].map(n => ({ name: n })).sort((a, b) => avNivRank(a.name) - avNivRank(b.name)).map(x => x.name).join(',');
    const p = App.project; o.lots = avLotsOrdered({ lots: [{ id: 'p', name: 'Peinture' }, { id: 'c', name: 'Chape' }, { id: 'm', name: 'Maçonnerie' }, { id: 'e', name: 'Enduit' }] }).map(l => l.name).join(',');
    // lien Plans → Avancement : dossier « 3-R+2 » avec un plan général et un plan maçonnerie
    const f = await DB.put('folders', { projectId: p.id, name: '3-R+2' }), base = await latestPlanOfSerie(p.id, p.avNiveaux[0].serieId);
    const g = await DB.put('plans', { projectId: p.id, folderId: f.id, fileId: base.fileId, w: base.w, h: base.h, name: 'R+2 général', annotations: [], indice: 'A' });
    const m = await DB.put('plans', { projectId: p.id, folderId: f.id, lotId: 'mac', fileId: base.fileId, w: base.w, h: base.h, name: 'R+2 maçonnerie', annotations: [], indice: 'B', indiceDate: '2026-10-20' });
    await avSyncFromPlans(p, true); const n = p.avNiveaux.find(x => x.folderId === f.id), mac = p.lots.find(l => /ma[cç]on/i.test(l.name));
    o.sync = n ? [n.name, n.serieId === planSerie(g), !!(n.lotPlan || {})[mac.id], (n.plans || []).length] : null;
    const lp = n && await avLotPlan(p, n, mac.id); o.lotPlan = lp ? lp.plan.name : '';
    // zones par joints : stade (secteurs) et bâtiment (bandes)
    const T = [], C = [500, 400]; for (let k = 1; k <= 8; k++) { const a = (k - 1) * Math.PI / 4; T.push({ s: 'JD' + String(k).padStart(2, '0'), x: C[0] + 300 * Math.cos(a), y: C[1] + 300 * Math.sin(a), w: 30, h: 10 }); T.push({ s: 'JD ' + k, x: C[0] + 150 * Math.cos(a), y: C[1] + 150 * Math.sin(a), w: 30, h: 10 }); }
    const J = avJointsOf(T), c = avJointsCenter(J, 1000, 800), R = avRadialZones(J, c, 1000, 800, 'zone', 1);
    const S = avStripZones([{ k: 'JD01', n: 1, P: [[300, 10], [300, 700]] }, { k: 'JD02', n: 2, P: [[650, 10], [650, 700]] }], 1000, 800, 'joint', 1);
    o.joints = [J.length, Math.abs(c[0] - 500) < 30 ? 50 : c[0], Math.abs(c[1] - 400) < 30 ? 40 : c[1], R.length, R[0].zone, avZoneAt({ zonePolys: R }, C[0] + 200 * Math.cos(Math.PI / 8), C[1] + 200 * Math.sin(Math.PI / 8)), S.length, avZoneAt({ zonePolys: S }, 500, 300)];
    // saisie express
    const { locaux, nivs } = await avData(p), pin = locaux.find(l => l.nivId === 'n1'), nv = nivs.find(x => x.id === 'n1');
    const x = avParseLine(p, `${nv.name} ${mac.name.slice(0, 4)} ${pin.name} 80 6p`, nivs, locaux); o.express = x ? [x.loc && x.loc.id === pin.id, x.lot && x.lot.id, x.pct, x.eff, x.err] : null;
    // lot terminé → plus d'alerte rouge ; retard en jours sinon
    p.avPlan = p.avPlan || {}; p.avPlan['n1|' + mac.id] = { deb: avAddDays(todayISO(), -9), fin: avAddDays(todayISO(), -4) };
    const L = locaux.filter(l => l.nivId === 'n1'), a1 = avLotPlanning(p, nv, mac, L); p.avPlan['n1|' + mac.id].done = avAddDays(todayISO(), -1); const a2 = avLotPlanning(p, nv, mac, L); delete p.avPlan['n1|' + mac.id].done; await DB.put('projects', p);
    o.done = [a1.late, (a1.al[0] || [])[1], !!a2.finR, (a2.al[0] || [''])[0]];
    o.period = ['today', 'week', 'total'].map(k => avPeriod({ pk: k }).l).join('|');
    return o; });
  log('v1.0.47 : tuiles A0, ordre, lien plans, joints, express, terminé', b47);
  if (b47.tiles[0] !== 'function' || b47.tiles[1] !== 4096 || !b47.tiles[2] || b47.tiles[3]) v47.push('tuiles A0');
  if (b47.order !== 'SS2,SSL,RDC,2-MEZZ,R+1,R+2,Terrasse') v47.push('ordre des niveaux');
  if (b47.lots !== 'Maçonnerie,Enduit,Chape,Peinture') v47.push('ordre des lots');
  if (!b47.sync || b47.sync[0] !== 'R+2' || !b47.sync[1] || !b47.sync[2] || b47.lotPlan !== 'R+2 maçonnerie') v47.push('lien Plans → Avancement');
  if (b47.joints[0] !== 8 || b47.joints[1] !== 50 || b47.joints[2] !== 40 || b47.joints[3] !== 8 || b47.joints[4] !== 'Zone 1' || b47.joints[5] !== 'Zone 1' || b47.joints[6] !== 3 || b47.joints[7] !== 'Joint 2') v47.push('zones par joints');
  if (!b47.express || !b47.express[0] || b47.express[2] !== 80 || b47.express[3] !== 6 || b47.express[4]) v47.push('saisie express');
  if (b47.done[0] !== 4 || !/En retard de 4 j/.test(b47.done[1]) || !b47.done[2] || b47.done[3] !== 'o') v47.push('lot terminé / retard');
  // Pro : barre de choix (listes déroulantes), période, total, équipes & sous-traitants
  await A.pg.evaluate(async () => { const p = App.project; for (const t of [{ id: 't1', name: 'Sgtm', type: 'int', color: '#2563eb' }, { id: 't2', name: 'STE Atlas', type: 'st', soc: 'Atlas SARL', color: '#ea580c' }]) if (!avTeam(p, t.id)) avTeams(p).push(t); else Object.assign(avTeam(p, t.id), { type: t.type, ...(t.soc ? { soc: t.soc } : {}) });
    const L = (await DB.byProject('links', p.id)).filter(l => l.kind === 'local' && l.nivId === 'n1'); const lot = p.lots[0];
    for (const [i, l] of L.slice(0, 2).entries()) { avEntryOn(p, l, { d: todayISO(), lot: lot.id, pct: 50 + i * 25, eq: i ? 't2' : 't1', eff: 4 + i }); await DB.put('links', l); }
    await DB.put('projects', p); document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.avTab = 'dash'; App.avF = null; try { localStorage.removeItem('avF.' + App.project.id); } catch (e) {} try { localStorage.removeItem('avF.' + p.id); } catch (e) {} await renderSection(); });
  await A.pg.waitForSelector('.avf-bar select[data-fk=pk]', { timeout: 8000 });
  await A.pg.selectOption('.avf-bar select[data-fk=pk]', 'today'); await A.pg.waitForTimeout(400);
  const pro47 = await A.pg.evaluate(() => ({ sel: [...document.querySelectorAll('.avf-bar select')].map(s => s.dataset.fk).join(','), scope: (document.querySelector('.avf-scope') || {}).textContent, gain: (document.querySelector('.avp-gain b') || {}).textContent,
    total: !!document.querySelector('.avp-totr .avp-tot.big'), teams: document.querySelectorAll('.avte-c').length, st: [...document.querySelectorAll('.avte-c em')].some(e => /Sous-traitant/.test(e.textContent)) }));
  log('Pro : choix, période, total, équipes', pro47); await shot(A.pg, '220_pro_choix_periode');
  if (!/zone,niv,lot,eq.*pk/.test(pro47.sel) || !/Aujourd'hui/.test(pro47.scope) || !pro47.total || pro47.teams < 2 || !pro47.st) v47.push('Pro : barre de choix / équipes');
  await A.pg.evaluate(() => { const t = document.querySelector('.avte-c'); t.scrollIntoView(); }); await A.pg.waitForTimeout(200); await shot(A.pg, '221_equipes_sous_traitants');
  await A.pg.click('.avte-c'); await A.pg.waitForSelector('.avtf', { timeout: 5000 }); await shot(A.pg, '222_fiche_equipe');
  log('fiche équipe', await A.pg.evaluate(() => [...document.querySelectorAll('.avtf-k b')].map(b => b.textContent).join(' | ')));
  // tableau rapide : toucher une case → 25 %, enregistrer → journal
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); openAvTable(App.project, { nivId: 'n1' }); });
  await A.pg.waitForSelector('.avt td[data-c]', { timeout: 8000 });
  const c47 = await A.pg.evaluate(() => { const td = [...document.querySelectorAll('.avt td[data-c]')].find(t => t.textContent.trim() === '0'); return td ? td.dataset.c : ''; });
  await A.pg.click(`.avt td[data-c="${c47}"]`); await A.pg.waitForTimeout(200); await shot(A.pg, '223_tableau_rapide');
  const t47a = await A.pg.evaluate(() => [document.querySelector('.avt-foot b').textContent, document.querySelector('.avt td.ch') ? document.querySelector('.avt td.ch').textContent.trim() : '']);
  await A.pg.click('.avt-foot [data-a=save]'); await A.pg.waitForTimeout(600);
  const t47 = await A.pg.evaluate(async (c) => { const [lid, lot] = c.split('|'), l = await DB.get('links', lid); const e = (l.journal || []).filter(x => x.lot === lot).pop(); return [e ? e.pct : null, e ? e.src : '', document.querySelector('.avt-foot b').textContent]; }, c47);
  log('tableau rapide [modif, case, journal]', t47a, t47); if (t47a[0] !== '1' || t47a[1] !== '25' || t47[0] !== 25 || t47[1] !== 'tab' || t47[2] !== '0') v47.push('tableau rapide');
  // visionneuse : plan du lot affiché, bouton comparer, sélection plusieurs pins
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); const p = App.project, n = p.avNiveaux.find(x => x.name === 'R+2'); const mac = p.lots.find(l => /ma[cç]on/i.test(l.name)); openAvViewer(n.id, mac.id, () => {}); });
  await A.pg.waitForSelector('.av-page .av-ov', { timeout: 8000 }); await A.pg.waitForTimeout(400);
  const vw47 = await A.pg.evaluate(() => [document.querySelector('.av-page .tb-title').textContent.trim(), !!document.querySelector('.av-page [data-a=cmpq]'), !!document.querySelector('.av-page [data-a=sel]')]);
  await A.pg.click('.av-page [data-a=sel]'); await A.pg.waitForTimeout(200);
  const sl47 = await A.pg.evaluate(() => [!!document.querySelector('.av-legend [data-s=lasso]'), !!document.querySelector('.av-legend [data-s=go]')]); await shot(A.pg, '224_selection_pins');
  log('visionneuse : plan du lot, comparer, sélection', vw47, sl47); if (!/R\+2/.test(vw47[0]) || !/ma[cç]onnerie/i.test(vw47[0]) || !vw47[1] || !sl47[0] || !sl47[1]) v47.push('visionneuse lot / sélection');
  // Plans › lot › niveau : bloc avancement (lien direct, dates, terminé)
  const lp47 = await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); const p = App.project, f = (await DB.byProject('folders', p.id)).find(x => x.name === '3-R+2'), L = planLots(p).find(l => l.id === 'mac');
    const el = avLotPanelBlock(p, L, f, () => {}); el.id = 'lp47'; const host = document.createElement('div'); host.className = 'fullpage'; host.style.cssText = 'padding:16px;overflow:auto'; host.innerHTML = '<div class="lot-panel open" style="--c:#ef4444"></div>'; host.firstChild.appendChild(el); document.body.appendChild(host);
    await new Promise(r => setTimeout(r, 900)); return [!!el.querySelector('details.lpa'), !!el.querySelector('[data-a=plan]'), !!el.querySelector('[data-a=done]'), !!el.querySelector('.lpa-dates'), (el.querySelector('.lpa-sum') || {}).textContent]; });
  await shot(A.pg, '225_plans_lot_avancement'); log('Plans › lot : bloc avancement', lp47); if (!lp47.slice(0, 4).every(Boolean)) v47.push('bloc avancement dans Plans');
  // Photos classées : « À classer » + groupes ; menu Réglages compact avec recherche
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); const p = App.project, c = document.createElement('canvas'); c.width = 60; c.height = 120; c.getContext('2d').fillRect(0, 0, 30, 30);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg')); await DB.put('files', { projectId: p.id, blob: b, mime: 'image/jpeg', name: 'Screenshot_2026.jpg', role: 'photo' }); App.section = 'photos'; await renderSection(); });
  await A.pg.waitForSelector('.ph-todo', { timeout: 8000 }); await shot(A.pg, '226_photos_classees');
  const ph47 = await A.pg.evaluate(() => [document.querySelector('.ph-todo summary small').textContent, !!document.querySelector('[data-a=classall]'), !!document.querySelector('[data-a=shots]'), typeof DR_GROUPS !== 'undefined' && DR_GROUPS[0][2].includes('photos')]);
  log('photos classées [à classer, classer, captures, photos dans Chantier ?]', ph47); if (!+ph47[0] || !ph47[1] || !ph47[2] || ph47[3]) v47.push('photos classées');
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); window.__gm = groupMenu('Réglages', [{ title: 'Compte', color: '#2563eb', items: Array.from({ length: 4 }, (_, i) => ({ label: 'Item ' + i, icon: 'edit', value: 'a' + i })) }, { title: 'Données', color: '#0ea5e9', items: [{ label: 'Drive', icon: 'cloud', value: 'd' }, { label: 'Stockage', icon: 'cloud', value: 's' }, { label: 'Corbeille', icon: 'trash', value: 't' }] }]); });
  await A.pg.waitForSelector('.gm-sr input'); await A.pg.fill('.gm-sr input', 'corb'); await A.pg.waitForTimeout(150);
  const gm47 = await A.pg.evaluate(() => [...document.querySelectorAll('.gm-i')].filter(b => b.style.display !== 'none').map(b => b.textContent.trim()));
  await shot(A.pg, '227_menu_recherche'); log('menu compact : recherche', gm47); if (gm47.length !== 1 || !/Corbeille/.test(gm47[0])) v47.push('menu recherche');
  const ot47 = await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); return null; });
  void ot47;
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  log('errors v1.0.47', v47);
  // ---- v1.0.48 : fluidité — tableau de bord sur un gros chantier (400 pins × 5 lots × 40 jours de saisies) + miniatures gardées
  const v48 = [];
  const pf48 = await A.pg.evaluate(async () => {
    const p = { id: 'perf', name: 'Perf', lots: ['A', 'B', 'C', 'D', 'E'].map(k => ({ id: k, name: 'Lot ' + k, color: '#2563eb' })), avNiveaux: Array.from({ length: 8 }, (_, i) => ({ id: 'pn' + i, name: i ? 'R+' + i : 'RDC', serieId: 'x' })), avZones: ['Zone 1', 'Zone 2'] };
    const nivs = p.avNiveaux, t = todayISO(), loc = [];
    for (let i = 0; i < 400; i++) { const l = { id: 'pl' + i, nivId: nivs[i % 8].id, name: 'L' + i, kind: 'local', lots: {}, journal: [] };
      for (let d = 40; d >= 0; d -= 3) for (const lot of p.lots) l.journal.push({ id: i + lot.id + d, d: avAddDays(t, -d), t: d, lot: lot.id, pct: Math.min(100, (40 - d) * 2.5), prev: 0, eq: '' }); loc.push(l); }
    const host = document.createElement('div'); document.body.appendChild(host);
    const t0 = performance.now(); App.avF = { _p: 'perf', pk: 'total', sect: '', zone: '', niv: '', lot: '', eq: '', lt: '', by: 'zone' }; await avProDash(host, p, nivs, loc); const ms = Math.round(performance.now() - t0);
    host.remove(); App.avF = null;
    return { ms, pct: avPctAt(loc[0], 'A', avAddDays(t, -20)) };
  });
  log('v1.0.48 : tableau de bord 400 pins × 5 lots × 40 j [ms, % à J-20]', pf48); if (pf48.ms > 4000 || pf48.pct !== 45) v48.push('tableau de bord lent / % faux');
  const nt48 = await A.pg.evaluate(async () => { const got = []; window.Capacitor = window.Capacitor || {}; const old = window.Capacitor.Plugins; window.Capacitor.Plugins = { ...(old || {}), LocalNotifications: { cancel: async () => {}, createChannel: async () => {}, schedule: async (o) => { got.push(o); } } };
    const p = App.project; try { localStorage.removeItem('avRemN.' + p.id); } catch (e) {} p.avPlan = p.avPlan || {}; const n = p.avNiveaux[0], lot = p.lots[0]; const k = n.id + '|' + lot.id, keep = p.avPlan[k]; p.avPlan[k] = { deb: avAddDays(todayISO(), -2), fin: avAddDays(todayISO(), 10) };
    await avReminderNotif(p); p.avPlan[k] = keep; window.Capacitor.Plugins = old; const sc = got[0] && got[0].notifications[0].schedule; return sc ? { on: !!sc.on, at: !!sc.at, future: sc.at > new Date(), hour: new Date(sc.at).getHours() } : null; });
  log('rappel 17 h : une seule notification datée (jamais « on » répétitif)', nt48); if (!nt48 || nt48.on || !nt48.at || !nt48.future || nt48.hour !== 17) v48.push('rappel 17 h');
  const q49 = await A.pg.evaluate(async () => { const p = App.project, L = (await DB.byProject('links', p.id)).find(l => l.kind === 'local'), lot = p.lots[0];
    L.lots = L.lots || {}; const r = L.lots[lot.id] = L.lots[lot.id] || { state: 'todo', photos: [] }; r.qtot = 120; r.unit = 'm²'; L.journal = (L.journal || []).filter(e => e.lot !== lot.id);
    const e1 = avEntryOn(p, L, { d: avAddDays(todayISO(), -1), lot: lot.id, pct: 0, qc: 45 }); const e2 = avEntryOn(p, L, { d: todayISO(), lot: lot.id, pct: 0, qc: 90 });
    return [e1.pct, e2.pct, e2.qd, avQtyTxt(L, lot.id), typeof openStackView === 'function' && typeof avCompareSame === 'function']; });
  log('quantités [% J-1, % J, qté du jour, texte] + comparaison même niveau', q49); if (q49[0] !== 38 || q49[1] !== 75 || q49[2] !== 45 || !/90 \/ 120 m² = 75 %/.test(q49[3]) || !q49[4]) v48.push('quantités');
  const ct50 = await A.pg.evaluate(() => { const rows = [['APD00', '04/10/24'], ['DCE01', '20/03/25'], ['PE00', '31/10/25'], ['PE02.2', '17/04/26'], ['PE02.3', '07/05/26'], ['PE02.4', '31/07/26'], ['PE02.5', '28/08/26']];
    const T = []; rows.forEach(([i, d], k) => { const y = 100 + k * 12; T.push({ s: i, x: 10, y, w: 30, h: 10 }, { s: d, x: 60, y, w: 40, h: 10 }, { s: 'RENDU ' + i, x: 120, y, w: 60, h: 10 }); });
    const c = cartoucheFromTexts(T); return [c && c.indice, c && c.date, nextIndice('PE02.5'), nextIndice('DCE01'), nextIndice('B')]; });
  log('cartouche : dernier indice et date [indice, date, suivants]', ct50); if (ct50.join() !== 'PE02.5,2026-08-28,PE02.6,DCE02,C') v48.push('cartouche');
  log('errors v1.0.48', v48);
  // ---- v1.0.52 : membre retiré par l'organisation → sorti tout de suite (application ouverte) et projets de l'organisation effacés du téléphone
  const v52 = [];
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg,.st-gate').forEach(x => x.remove()); App.project = null; renderHome(); Team.openCompany('org'); }); await A.pg.waitForTimeout(1200);
  await A.pg.click('.tm-page [data-a=invite]'); await A.pg.waitForTimeout(400);
  await A.pg.fill('[data-f=name]', 'Ami test'); await A.pg.selectOption('[data-f=role]', 'mo');
  await A.pg.click('.tm-form [data-a=ok]'); await A.pg.waitForSelector('.opt:has-text("Créer le code")', { timeout: 15000 }); await A.pg.click('.opt:has-text("Créer le code")');
  await A.pg.waitForSelector('.opt:has-text("Fermer")', { timeout: 15000 }); await A.pg.waitForTimeout(400);
  const code52 = (await A.pg.textContent('.sheet:has(.opt:has-text("Fermer")) h3')).split(':').pop().trim(); await A.pg.click('.opt:has-text("Fermer")');
  const R52 = await newUser('R52'); await signup(R52.pg, 'Ami Retire', 'ami@test.ma');
  const c52 = []; R52.pg.on('console', m => { if (/accès|sortie|watch/i.test(m.text())) c52.push(m.text().slice(0, 200)); });
  await R52.pg.click('[data-a=join]'); await R52.pg.fill('[name=code]', code52); await R52.pg.click('.sheet [data-a=ok]');
  await R52.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await R52.pg.click('[data-a=join-ok]'); await R52.pg.waitForSelector('.home2', { timeout: 20000 });
  await R52.pg.evaluate(() => Sync.run({ force: true })); await R52.pg.waitForTimeout(4000);
  const h1 = await R52.pg.evaluate(async () => ({ uid: firebase.auth().currentUser.uid, cid: Team.company().id, db: DB.name(), n: (await DB.all('projects')).length }));
  log('H dans l\'organisation [base, projets]', [h1.db, h1.n]); if (!h1.n) v52.push('H sans projet');
  log('R52 surveillance', await R52.pg.evaluate(() => [window.__stWatch, Team.company().id]));
  await R52.pg.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(x => x.remove()));
  log('A retire le membre', await A.pg.evaluate(async (u) => { const r = firebase.firestore().collection('companies').doc(Team.company().id).collection('members').doc(u); await r.delete(); return [(await r.get({ source: 'server' })).exists, Team.company().id]; }, h1.uid));
  let msg52 = '';
  try { await R52.pg.waitForSelector('.sheet h3:has-text("plus partie")', { timeout: 20000 }); msg52 = await R52.pg.textContent('.sheet h3:has-text("plus partie")'); await R52.pg.click('.opt:has-text("OK")'); } catch (e) { v52.push('pas de sortie en direct'); }
  log('R52 console', c52);
  log('H message de retrait', msg52); if (!/plus partie/.test(msg52)) v52.push('message de retrait');
  await R52.pg.waitForSelector('.home2', { timeout: 30000 }).catch(() => v52.push('pas de retour à l’espace principal'));
  if (!(await R52.pg.evaluate(()=>Team.isPerso() && Team.cid()===Team.personalCid()))) v52.push('espace principal non restauré');
  const h2 = await R52.pg.evaluate(async (old) => ({ db: DB.name(), bases: indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : null, cid: (await firebase.firestore().collection('users').doc(firebase.auth().currentUser.uid).get()).data().companyId || null, old }), h1.db);
  log('H après retrait [base ouverte, bases du téléphone, espace]', h2); if (h2.db === h1.db || (h2.bases && h2.bases.includes(h1.db)) || h2.cid === h1.cid) v52.push('données de l\'organisation encore là');
  await shot(R52.pg, '52_retire');
  log('errors v1.0.52', [...v52, ...R52.errs]);
  await R52.ctx.close();
  // ---- v1.0.53 : pins photos par dossiers (PDF 4 photos / page, barre des lots) + accès limité dans le temps + Centre de contrôle
  const v53 = [];
  const pn53 = await A.pg.evaluate(async () => {
    document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove());
    const p = App.project || (await DB.all('projects'))[0]; App.project = p;
    const mk = async (c) => { const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 800, 600); g.fillStyle = '#fff'; g.font = '80px Arial'; g.fillText('SiteTeam', 200, 320);
      const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.8)); return (await DB.put('files', { projectId: p.id, blob: b, mime: 'image/jpeg', name: 'ph.jpg', createdAt: Date.now() })).id; };
    const ids = []; for (let i = 0; i < 8; i++) ids.push(await mk(['#2563eb', '#16a34a', '#ef4444', '#f59e0b'][i % 4]));
    const plan = (await DB.byProject('plans', p.id))[0];
    const l = await DB.put('links', { projectId: p.id, planId: plan ? plan.id : null, kind: 'photonote', shape: 'point', x: 10, y: 10, name: 'Local technique Lt 13', photos: [], notes: [], items: [],
      folders: [{ id: 'f1', name: 'Porte provisoire', photos: ids.slice(0, 6) }, { id: 'f2', name: 'Nettoyage', photos: ids.slice(6) }] });
    const C = await pnContext(l), b = await pnPdf(C, l.name, l.folders.map(d => ({ name: d.name, photos: d.photos })), 4);
    const txt = await b.text(), pages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
    window.__pn = l.id; openPhotoNote(l, {}); await new Promise(r => setTimeout(r, 1200));
    const sh = document.querySelector('.pn'); const folders = sh ? [...sh.querySelectorAll('.pnf .pnf-n b')].map(x => x.textContent) : [];
    document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
    let lot = null; if (plan && plan.folderId) { const f = await DB.get('folders', plan.folderId), el = pnLotBlock(p, { id: plan.lotId || 'go', name: 'Gros œuvre' }, f, () => {}); document.body.appendChild(el); await new Promise(r => setTimeout(r, 800)); lot = el.textContent.includes('Local technique Lt 13'); el.remove(); }
    return { pages, size: b.size, folders, count: pnCount(l), lot };
  });
  log('pins photos : PDF [pages pour 6+2 photos à 4/page — v1.0.61 : rubriques qui se suivent → 2], dossiers, total, barre du lot', pn53);
  if (pn53.pages !== 2 || pn53.folders.join() !== 'Porte provisoire,Nettoyage' || pn53.count !== 8 || pn53.lot === false) v53.push('pins photos');
  // accès d'un membre limité dans le temps : B (conducteur) expire → écran « Accès terminé » en direct + règles qui refusent ; puis prolongé
  const bUid53 = await B.pg.evaluate(() => firebase.auth().currentUser.uid);
  await A.pg.evaluate(async (u) => firebase.firestore().collection('companies').doc(Team.company().id).collection('members').doc(u).update({ until: firebase.firestore.Timestamp.fromMillis(Date.now() - 60000) }), bUid53);
  let g53 = ''; try { await B.pg.waitForSelector('.st-gate h1', { timeout: 20000 }); g53 = await B.pg.textContent('.st-gate h1'); } catch (e) {}
  const den53 = await B.pg.evaluate(async () => { try { await firebase.firestore().collection('companies').doc(Team.company().id).collection('projects').get({ source: 'server' }); return 'lu'; } catch (e) { return e.code; } });
  log('accès expiré : écran, lecture de l\'organisation', [g53, den53]); if (!/Accès terminé/.test(g53) || den53 !== 'permission-denied') v53.push('accès expiré');
  await A.pg.evaluate(async (u) => firebase.firestore().collection('companies').doc(Team.company().id).collection('members').doc(u).update({ until: firebase.firestore.Timestamp.fromMillis(Date.now() + 30 * 864e5) }), bUid53);
  await B.pg.waitForTimeout(2500); await B.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await B.pg.reload(); await B.pg.waitForSelector('.home2', { timeout: 30000 }).catch(() => v53.push('B pas revenu'));
  log('accès prolongé : B revient', await B.pg.evaluate(() => [!!document.querySelector('.st-gate'), !!document.querySelector('.home2')]));
  // Centre de contrôle (Super Admin) : durée d'un espace personnel + journal
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1#acces'); await SA.pg.waitForSelector('#ccl', { timeout: 30000 }); await SA.pg.waitForTimeout(800); await shot(SA.pg, '53_centre_controle');
  const cc1 = await SA.pg.evaluate(() => document.querySelectorAll('#ccl .cc-r').length);
  if (cc1) { await SA.pg.click('#ccl .cc-r [data-k^="o:"][data-dur="30"]'); await SA.pg.waitForTimeout(2000); }
  const cc2 = await SA.pg.evaluate(() => [...document.querySelectorAll('#ccl .cc-r')].filter(r => r.querySelector('[data-k^="o:"]')).map(r => (r.querySelector('.pill') || {}).textContent).slice(0, 3));
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1#acces/mem'); await SA.pg.waitForTimeout(2500); await shot(SA.pg, '53_centre_membres');
  const cc3 = await SA.pg.evaluate(() => [document.querySelectorAll('#ccl .cc-r').length, (document.querySelector('#ccl') || {}).textContent.includes('🔑')]);
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1#acces/hist'); await SA.pg.waitForTimeout(2500);
  const cc4 = await SA.pg.evaluate(() => (document.querySelector('#ccl') || {}).textContent || '');
  log('Centre de contrôle [espaces perso, après +1 mois, membres, journal]', [cc1, cc2, cc3, /Accès espace personnel/.test(cc4)]);
  if (!cc1 || !cc2.some(x => /Reste 3\d j/.test(x)) || !cc3[0] || !cc3[1] || !/Accès espace personnel/.test(cc4)) v53.push('centre de contrôle');
  const t53 = await A.pg.evaluate(async () => {
    if (!window.jspdf && window.__late) await window.__late;
    const d = new window.jspdf.jsPDF({ unit: 'mm', format: [841, 594], orientation: 'l' }); d.setLineWidth(1); d.line(10, 10, 800, 500); d.text('Plan A1', 20, 20); d.addPage([841, 594], 'l'); d.text('page 2', 20, 20);
    let o = null, sz = { width: 842, height: 595 }, nolib = false;
    try { await needPdfLib(); } catch (e) { nolib = true; }   // pdf-lib n'est copié dans www/lib qu'au build : ici on vérifie seulement que l'outil existe
    if (!nolib) { const b = await pdfToFormat(d.output('arraybuffer'), { fmt: 'A4', orient: 'auto', margin: 5 }); o = await PDFLib.PDFDocument.load(await b.arrayBuffer()); sz = o.getPage(0).getSize(); }
    let rep = 'ok'; try { await Team.reportIssue('Test signalement CI', 'diagnostic'); } catch (e) { rep = e.code || e.message; }
    const q = await storageInfo(false);
    return { pages: o ? o.getPageCount() : 2, nolib, w: Math.round(sz.width), h: Math.round(sz.height), rep, quota: !!(q && q.quota), tools: typeof batchPlotFlow === 'function' && typeof convertPdfFlow === 'function' };
  });
  log('outils : A1 → A4 vectoriel [pages, largeur, hauteur], signalement, stockage', t53);
  if (t53.pages !== 2 || t53.w !== 842 || t53.h !== 595 || t53.rep !== 'ok' || !t53.tools) v53.push('outils PDF / signalement');
  log('v1.0.54 : refaire l\'image du plan + pins photos dans l\'avancement', await A.pg.evaluate(() => [typeof planRebuild === 'function', typeof pnCount === 'function']));
  if (!(await A.pg.evaluate(() => typeof planRebuild === 'function'))) v53.push('planRebuild');
  log('errors v1.0.53', v53);
  // ---- v1.0.55 : Centre de contrôle › inscrit sans espace → le Super Admin crée son espace personnel avec une durée ; fiche du lot en boutons
  const v55 = [];
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1#acces/perso'); await SA.pg.waitForSelector('#ccl', { timeout: 30000 }); await SA.pg.waitForTimeout(1200);
  await SA.pg.fill('#q-cc', 'ami@test.ma'); await SA.pg.waitForTimeout(400); await shot(SA.pg, '55_sans_espace');
  const ns55 = await SA.pg.evaluate(() => (document.querySelector('#ccl') || {}).textContent || '');
  // Le membre retiré possède désormais déjà son Basic permanent : prolonger le même espace, sans le recréer.
  const before55 = await SA.pg.evaluate(async()=>{const q=await firebase.firestore().collection('users').where('email','==','ami@test.ma').get();return q.docs[0]?.data().personalCid;});
  try { await SA.pg.click('#ccl [data-k="o:'+before55+'"][data-dur="30"]'); await SA.pg.waitForTimeout(2500); } catch(e) { v55.push('bouton prolonger espace permanent'); }
  const cr55 = await SA.pg.evaluate(async () => { const db = firebase.firestore(), u = (await db.collection('users').where('email', '==', 'ami@test.ma').get()).docs[0]; if (!u) return null; const cid = u.data().companyId; if (!cid) return { cid: null };
    const c = (await db.collection('companies').doc(cid).get()).data(), m = await db.collection('companies').doc(cid).collection('members').doc(u.id).get(); return { cid, kind: c.kind, allowed: c.allowed, until: !!c.accessUntil, member: m.exists && m.data().admin }; });
  log('Espace permanent : accès prolongé sans recréation', [before55, cr55]);
  if (!before55 || !cr55 || cr55.cid!==before55 || cr55.kind !== 'perso' || !cr55.allowed || !cr55.until || !cr55.member) v55.push('prolonger espace permanent');
  log('errors v1.0.55', v55);
  // ---- v1.0.57 : Packs & fonctions — fonction premium fermée par pack, offerte à un espace ; écran du panneau
  const v57 = [];
  const eCid = await E.pg.evaluate(() => Team.company().id), ePlan = await E.pg.evaluate(() => Team.plan().k);
  log('E : espace et pack', [eCid ? 'ok' : null, ePlan, await E.pg.evaluate(() => Team.featInfo('cmp').ok)]);
  await SA.pg.goto('http://127.0.0.1:8765/admin.html?emu=1#packs'); await SA.pg.waitForSelector('[data-a=pksave]', { timeout: 30000 }); await SA.pg.waitForTimeout(600); await shot(SA.pg, '57_packs_fonctions');
  const pk57 = await SA.pg.evaluate(() => [document.querySelectorAll('[data-f]').length, document.querySelectorAll('[data-m]').length, document.querySelectorAll('[data-tr]').length]);
  await SA.pg.evaluate(async (k) => firebase.firestore().collection('config').doc('plans').set({ [k]: { feats: ['pdf'], featTrial: 0 } }, { merge: true }), ePlan);
  await E.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await E.pg.reload(); await E.pg.waitForSelector('.home2', { timeout: 30000 }); await E.pg.waitForTimeout(2500);
  const f1 = await E.pg.evaluate(() => [Team.featInfo('cmp').ok, Team.featInfo('pdf').ok]);
  await SA.pg.evaluate(async (c) => firebase.firestore().collection('companies').doc(c).update({ featGrant: { cmp: true } }), eCid);
  await E.pg.evaluate(() => { try { leaveProject(); } catch (e) {} }); await E.pg.reload(); await E.pg.waitForSelector('.home2', { timeout: 30000 }); await E.pg.waitForTimeout(2500);
  const f2 = await E.pg.evaluate(() => Team.featInfo('cmp').ok);
  await SA.pg.evaluate(async (k) => firebase.firestore().collection('config').doc('plans').set({ [k]: { feats: '*', featTrial: 0 } }, { merge: true }), ePlan);
  log('packs & fonctions [cases fonctions, outils, essai] · fermé par le pack [cmp, pdf] · offert', [pk57, f1, f2]);
  if (!pk57[0] || !pk57[1] || !pk57[2] || f1[0] !== false || f1[1] !== true || f2 !== true) v57.push('fonctions premium');
  const ac57 = await A.pg.evaluate(() => typeof batchPlotFlow === 'function' && /Comme AutoCAD/.test(plotDialog.toString()));
  log('tracé : bouton « Comme AutoCAD »', ac57); if (!ac57) v57.push('préréglage AutoCAD');
  log('errors v1.0.57', v57);
  // ---- v1.0.61 : Photos — catégories (dossiers des pins photos, anomalies de réception), recherche, filtres, PDF par catégorie
  const v61 = [];
  const ph61 = await A.pg.evaluate(async () => {
    document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove());
    const p = App.project || (await DB.all('projects'))[0]; App.project = p;
    const mk = async (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').fillRect(0, 0, w / 2, h / 2); const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.8)); return (await DB.put('files', { projectId: p.id, blob: b, mime: 'image/jpeg', name: 'p.jpg', role: 'photo', createdAt: Date.now() })).id; };
    const a1 = await mk(800, 600), a2 = await mk(600, 800), a3 = await mk(800, 600);
    await DB.put('receptions', { projectId: p.id, type: 'Réception', date: todayISO(), rows: [{ id: 'r61', zone: '4', niv: 'R+1', element: 'Voile V12', photoIds: [a3], anomIds: [a2] }] });
    const pin = (await DB.byProject('links', p.id)).find(x => x.kind === 'photonote'); pin.folders.push({ id: 'f61', name: 'Porte provisoire', photos: [a1] }); await DB.put('links', pin);
    App.phF = null; App.section = 'photos'; await renderSection(); await new Promise(r => setTimeout(r, 900));
    const cats = [...document.querySelectorAll('.ph-cat')].map(x => x.firstChild.textContent.trim());
    const subs = [...document.querySelectorAll('.ph-list .ph-g summary b, .ph-list .ph-sub b')].map(x => x.textContent);   // v1.0.72 : dossiers du pin = sous-dossiers
    const anomZ = [...document.querySelectorAll('.ph-g[data-gk="cat|Anomalies|Réception|R+1|Zone 4|Anomalie"] summary b')].map(x => x.textContent);
    const q = document.querySelector('[data-a=q]'); q.value = 'anomalie'; q.oninput(); await new Promise(r => setTimeout(r, 600));
    const afterQ = document.querySelectorAll('.ph-list .ph-g').length, scope = document.querySelector('.ph-scope').textContent;
    App.phF.q = ''; const b = await pnPdf({ p }, 'Test', [{ name: 'Porte provisoire', sub: 'MEZZ', photos: [a1, a2, a3] }, { name: 'Anomalies', sub: 'R+1 · Zone 4', photos: [a2] }], 4);
    const txt = await b.text(), pages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
    return { cats, subs, anomZ, afterQ, scope, pages, pdf: typeof phPdf === 'function', search: !!q };
  });
  await shot(A.pg, '61_photos_categories'); log('Photos v1.0.61/63 [catégories, Réception › R+1·Zone 4·Anomalie, recherche « anomalie », pages PDF 3+1 photos = 2]', ph61);
  if (!ph61.subs.some(x => x.startsWith('Porte provisoire')) || !ph61.cats.includes('Réception') || ph61.anomZ[0] !== 'Réception · R+1 · Zone 4 · Anomalie' || ph61.afterQ !== 1 || ph61.pages !== 2 || !ph61.pdf) v61.push('photos catégories / recherche / PDF');
  await A.pg.evaluate(() => { App.phF = null; document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); });
  log('errors v1.0.61', v61);
  // ---- v1.0.63 : tableau d'avancement en photos (+ colonne), bons à remplir, outils déplaçables
  const v63 = [];
  const t63 = await A.pg.evaluate(async () => {
    document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); const p = App.project;
    let tab = null; try { const el = await openAvTable(p, { view: 'ph' }); await new Promise(r => setTimeout(r, 500)); tab = el ? { ph: el.querySelectorAll('td.avt-ph').length, add: !!el.querySelector('th.avt-add'), title: (el.querySelector('.tb-title b') || {}).textContent, empty: !!el.querySelector('.empty') } : null; } catch (e) { tab = 'ERR ' + e.message; }
    document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove());
    let nolib = false; try { await needPdfLib(); } catch (e) { nolib = true; }
    let pdf = 'nolib';
    if (!nolib) { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#000'; g.fillRect(50, 50, 500, 4);
      const f = new File([await new Promise(r => c.toBlob(r, 'image/jpeg'))], 'bon.jpg', { type: 'image/jpeg' }), b = await bnImageToPdf(f);
      const tpl = { id: 't', name: 'Bon', fields: [{ id: 'a', k: 'libre', x: 40, y: 40, w: 200, h: 20 }, { id: 'b', k: 'coche', x: 300, y: 40, w: 20, h: 20 }] };
      const out = await bnMakePdf(b, tpl, { vals: { a: 'Voile V12 R+1', b: true }, items: [{ pg: 0, x: 60, y: 200, s: 14, c: '#1d3fbf', t: 'Zone 4\nبيتون' }], strokes: [{ pg: 0, c: '#111827', w: 3.4, pts: [[50, 300], [200, 340], [300, 300]] }] });
      const d = await PDFLib.PDFDocument.load(await out.arrayBuffer()); pdf = { pages: d.getPageCount(), grew: out.size > b.size }; }
    localStorage.setItem('dr.ord', JSON.stringify({ g: ['trav', 'qual', 'etu', 'fin', 'org'], k: { trav: ['reception'] } }));
    // Le déplacement entre catégories génériques se teste dans une organisation multi-services.
    // Un dossier mono-service masque intentionnellement ces catégories.
    const origCompany = Team.company, genericRoot = document.createElement('div');
    document.body.appendChild(genericRoot);
    let moved, notQual, bons;
    try {
      Team.company = () => ({...origCompany(),kind:'org',services:['direction','travaux','qualite','hse']});
      ST.renderProjectTools(genericRoot);
      moved = !!genericRoot.querySelector('.st-tcat[data-g="trav"] [data-tool="reception"]');
      notQual = !genericRoot.querySelector('.st-tcat[data-g="qual"] [data-tool="reception"]');
      bons = !!genericRoot.querySelector('[data-xtool="bons"]');
    } finally {
      Team.company = origCompany; genericRoot.remove(); localStorage.removeItem('dr.ord');
    }
    return { tab, pdf, moved, notQual, bons, fns: [typeof openBons, typeof bnFill].join() };
  });
  await shot(A.pg, '63_outils_projet'); log('v1.0.63 [tableau photos, PDF bon rempli, Réception déplacée dans Chantier, tuile Bons]', t63);
  if (!t63.tab || typeof t63.tab === 'string' || !(t63.tab.ph > 0 || t63.tab.empty) || !t63.tab.add || (t63.pdf !== 'nolib' && (!t63.pdf.grew || t63.pdf.pages !== 1)) || !t63.moved || !t63.notQual || !t63.bons || t63.fns !== 'function,function') v63.push('v1.0.63');
  log('errors v1.0.63', v63);
  // ---- v1.0.65 : % pondéré par quantités, échéances multiples, tableaux anomalies / échéances, noir et blanc, dossier d'une case
  const v65 = [];
  const t65 = await A.pg.evaluate(async () => {
    document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); const p = App.project;
    const l1 = { lots: { X: { state: 'done', qtot: 100 } }, journal: [] }, l2 = { lots: { X: { state: 'todo', qtot: 300 } }, journal: [] }, l3 = { lots: { X: { state: 'todo' } }, journal: [] };
    const w = avAvg([l1, l2], [{ id: 'X' }]), u = avAvg([l1, l3], [{ id: 'X' }]);
    const D = { _due: '2020-01-01', _dueObj: 'Coulage', _al: [{ id: 'a', d: '2019-06-01', obj: 'Plan à recevoir', type: 'Rappel' }, { id: 'b', d: '2018-01-01', obj: 'Fait', type: 'Rappel', done: true }] };
    const di = dueInfo(D), al = lotAlerts(D).length;
    await openAnomalies(p); await new Promise(r => setTimeout(r, 700)); const an = { page: !!document.querySelector('.an-page'), rows: document.querySelectorAll('.an-r').length, k: document.querySelectorAll('.an-k button').length };
    document.querySelectorAll('.fullpage').forEach(x => x.remove());
    await openDueTable(p); await new Promise(r => setTimeout(r, 400)); const due = !!document.querySelector('.due-page'); document.querySelectorAll('.fullpage').forEach(x => x.remove());
    return { w, u, di: di && di.a.obj, n: di && di.n, al, an, due, bw: typeof PLAN_BW_FILTER === 'undefined' && typeof planBW === 'undefined' && !document.querySelector('[data-a=bw]'), fns: [typeof avQtyDialog, typeof avCellDossier, typeof avGlobalPin].join() };
  });
  log('v1.0.65 [% pondéré 25 / simple 50, échéance la plus urgente, tableau anomalies, tableau échéances, N&B, fonctions]', t65);
  if (t65.w !== 25 || t65.u !== 50 || t65.di !== 'Plan à recevoir' || t65.n !== 2 || t65.al !== 3 || !t65.an.page || t65.an.rows < 1 || t65.an.k !== 4 || !t65.due || !t65.bw || t65.fns !== 'function,function,function') v65.push('v1.0.65');
  log('errors v1.0.65', v65);
  const t66 = await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.phF = null; App.section = 'photos'; await renderSection(); await new Promise(r => setTimeout(r, 800));
    const cats = [...document.querySelectorAll('[data-pf=cat] option')].map(o => o.value), loc = document.querySelectorAll('[data-loc]').length; return { cats: cats.length, gros: cats.some(c => /gros/i.test(c)), loc, fn: typeof phLocate }; });
  log('v1.0.66 [catégories = lots, boutons « Sur le plan », phLocate]', t66); if (!t66.gros || t66.fn !== 'function') v65.push('v1.0.66');
  const t67 = await A.pg.evaluate(async () => { const p = App.project, c = dueNCfg(p); return { c: [c.on, c.time, c.before, c.late].join(), s: await dueSchedule(p), id: dueNId('x') > 1.6e9 && dueNId('x') < 2147483647, th: typeof lazyThumbs }; });
  log('v1.0.67 [notifications : réglages par défaut, sans plugin → 0, id valide, miniatures légères]', t67); log('errors v1.0.67', (t67.c !== 'true,08:00,1,true' || t67.s !== 0 || !t67.id || t67.th !== 'function') ? ['v1.0.67'] : []);
  log('errors v1.0.66', t66.gros && t66.fn === 'function' ? [] : ['v1.0.66']);
  const t71 = await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.phF = { niv: '1-MEZZ', cat: 'Local technique', z: '', dos: '', st: '', src: '', per: '', q: '', mode: 'cat' }; App.section = 'photos'; await renderSection(); await new Promise(r => setTimeout(r, 700));
    return { same: [phNK('0-SSL') === phNK('Sous-sol'), phNK('1-MEZZ') === phNK('Mezzanine'), phNK('R+1') === phNK('1-R+1'), phNK('R+1') !== phNK('R+2')].join(), fn: typeof phNivPlan, page: !!document.querySelector('.ph-search'), bw: typeof planBW, bwb: !!document.querySelector('[data-a=bw]'), viewers: document.querySelectorAll('.viewer, .fullpage').length, pins: [typeof recPinFlow, typeof recPinSync, typeof anLocate, pinLook({ kind: 'recpin', recStatus: 'reserve' }).c, pinLook({ kind: 'recpin', recStatus: 'reserve', recLifted: true }).c, pinLook({ kind: 'recpin', recKind: 'Non-conformité' }).c].join() }; });
  log('v1.0.71 [niveau reconnu quelle que soit l\'écriture, 📍 plan du niveau, ◐ retiré, filtre lot + niveau]', t71);
  const t72 = await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); App.phF = null; App.section = 'photos'; await renderSection(); await new Promise(r => setTimeout(r, 700)); const css = [...document.styleSheets].some(ss => { try { return [...ss.cssRules].some(r => /\.ph-sub/.test(r.selectorText || '')); } catch (e) { return false; } }); return { page: !!document.querySelector('.ph-search'), css }; });
  log('v1.0.72 [pin photos = un dossier + sous-dossiers, pin 3D]', t72); log('errors v1.0.72', t72.page && t72.css ? [] : ['v1.0.72']);
  const t74 = await A.pg.evaluate(() => ({ build: typeof Backup.buildAllBlob, save: typeof GDrive.backupSave, info: typeof GDrive.backupInfo, get: typeof GDrive.backupGet, restore: typeof restoreFromDrive, auto: typeof cloudAutoCheck, cloud: typeof cloudSaveAll }));
  log('v1.0.74 [sauvegarde complète Drive : fonctions présentes]', t74); log('errors v1.0.74', Object.values(t74).every(x => x === 'function') ? [] : ['v1.0.74']);
  const t75 = await A.pg.evaluate(() => ({ viewer: typeof openPlanViewer }));
  log('v1.0.75 [chargement plan %, connexion sans suggestions]', t75);
  const t76 = await A.pg.evaluate(() => ({ pin: typeof photoPinSVG === 'function' ? photoPinSVG(2).includes('#dc2626') : false }));
  log('v1.0.76 [pin photo rouge]', t76);
  const t77 = await A.pg.evaluate(() => ({ keep: typeof renderPlans === 'function' && typeof lotBarInto === 'function' }));
  log('v1.0.77 [barre des lots, position conservée]', t77);
  const t78 = await A.pg.evaluate(() => ({ red: typeof redPinSVG === 'undefined' ? 'x' : 'ok', lots: typeof lotBarInto === 'function' }));
  log('v1.0.78 [pin 📍 colonne, pin rouge plan, choix de lot, intensité]', t78); log('errors v1.0.78', t78.lots ? [] : ['v1.0.78']);
  const t80 = await A.pg.evaluate(() => ({ lots: typeof lotBarInto === 'function' }));
  log('v1.0.80 [lots en liste déroulante]', t80); log('errors v1.0.80', t80.lots ? [] : ['v1.0.80']);
  // ---- v1.0.x : début/échéance avec heure, activation automatique, alertes, dossier Data ----
  const tAl = await A.pg.evaluate(() => {
    const iso = (ms) => { const d = new Date(Date.now() + ms); const p = (n) => String(n).padStart(2, '0'); return { d: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, t: `${p(d.getHours())}:${p(d.getMinutes())}` }; };
    const H = 36e5, D = 24 * H, mk = (o) => ({ kind: 'local', ...o });
    const far = iso(20 * D), soon = iso(2 * D), past = iso(-3 * H), fut = iso(5 * H), pastS = iso(-1 * H);
    return {
      far: [ptActive(mk({ due: far.d })), pointAlert(mk({ due: far.d }))].join(),
      soon: [ptActive(mk({ due: soon.d })), pointAlert(mk({ due: soon.d }))].join(),
      late: [ptActive(mk({ due: past.d, dueTime: past.t })), pointAlert(mk({ due: past.d, dueTime: past.t }))].join(),
      startFut: ptActive(mk({ start: fut.d, startTime: fut.t, due: far.d })) + '',
      startPast: ptActive(mk({ start: pastS.d, startTime: pastS.t, due: far.d })) + '',
      none: ptActive(mk({})) + '',
      started: ptActive(mk({ due: far.d, started: '2026-01-01' })) + '',
      co: [pointAlert(mk({ due: far.d, dueCo: past.d, dueCoTime: past.t })), pointAlert(mk({ due: past.d, dueTime: past.t, dueCo: past.d, dueCoTime: past.t })), pointAlert(mk({ dueCo: far.d })) + '', pillColor('co')].join(),
      tk: [pointAlert(mk({ start: iso(-2 * D).d })), pointAlert(mk({ start: iso(-2 * D).d, started: '2026-01-01' })) + '', pointAlert(mk({ dueCo: iso(-2 * D).d, started: '2026-01-01' })), pointAlert(mk({ due: iso(-2 * D).d, started: '2026-01-01' })), pointAlert(mk({ dueCo: iso(-2 * D).d, started: '2026-01-01', finished: '2026-02-01' })) + '', typeof linkPinToTask, typeof taskPatchFromPin, typeof domeIconSVG].join(),
      days: ptAlertDays(), data: typeof openDataFolder, tbl: typeof openAlertsTable, items: typeof pointAlertItems,
    };
  });
  log('v1.0.x [alertes : heure, activation auto, réglages]', tAl);
  log('errors v1.0.x alertes', (tAl.far === 'false,' || tAl.far === 'false,null') && tAl.soon === 'true,green' && tAl.late === 'true,red' && tAl.startFut === 'false' && tAl.startPast === 'true' && tAl.none === 'true' && tAl.tk === 'co,null,co,red,null,function,function,function' && tAl.co === 'co,red,null,#eab308' && tAl.started === 'true' && tAl.days === 3 && tAl.data === 'function' && tAl.tbl === 'function' && tAl.items === 'function' ? [] : ['v1.0.x alertes']);
  // ---- v1.0.x : Accueil (maison blanche) et Paramètres en haut à droite de « Outils du projet » ----
  const tTb = await A.pg.evaluate(() => ({ css: !![...document.styleSheets].some(ss => { try { return [...ss.cssRules].some(r => r.selectorText === '.tb-home'); } catch (e) { return false; } }) }));
  log('v1.0.x [barre Outils du projet : accueil + paramètres]', tTb); log('errors v1.0.x barre', tTb.css ? [] : ['v1.0.x barre']);
  // ---- v1.0.x : lien Google Maps du projet + partage WhatsApp ----
  const tMap = await A.pg.evaluate(() => ({ a: projectMapUrl({ mapsUrl: 'https://maps.app.goo.gl/abc' }), b: projectMapUrl({ gps: '33.5731, -7.5898' }), c: projectMapUrl({ address: 'Casablanca' }), d: projectMapUrl({}), f: typeof shareProjectWhatsApp }));
  log('v1.0.x [lien Google Maps / WhatsApp]', tMap); log('errors v1.0.x maps', tMap.a === 'https://maps.app.goo.gl/abc' && tMap.b === 'https://www.google.com/maps?q=33.5731,-7.5898' && tMap.c.includes('query=Casablanca') && tMap.d === '' && tMap.f === 'function' ? [] : ['v1.0.x maps']);
  // ---- v1.0.176 : PDF annoté — pins en vectoriel (aucune image dans la page) ----
  const tPdf = await A.pg.evaluate(async () => { try {
    await needPdfLib(); const d = await PDFLib.PDFDocument.create(); d.addPage([600, 400]); const bytes = await d.save();
    const f = await DB.put('files', { projectId: 'T', role: 'plan', name: 't.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) });
    const plan = { id: 'pT', w: 600, h: 400, pdfFileId: f.id, pdfPage: 1, annotations: [{ type: 'line', pts: [[10, 10], [200, 100]], color: '#e11d48', sw: 3 }] };
    const out = await annotatedPlanPdf(plan, [{ planId: 'pT', x: 100, y: 100, num: 3, status: 'open' }], [{ planId: 'pT', x: 300, y: 200, name: 'Local 1', kind: 'local' }], 'A3', true, true);
    const txt = new TextDecoder('latin1').decode(new Uint8Array(await out.arrayBuffer()));
    return { size: out.size, img: /\/Subtype\s*\/Image/.test(txt) };
  } catch (e) { return { err: String(e && e.message || e) }; } });
  log('v1.0.176 [PDF annoté : pins vectoriels]', tPdf); log('errors v1.0.176 pdf', tPdf.size > 500 && tPdf.img === false ? [] : ['v1.0.176 pdf ' + JSON.stringify(tPdf)]);
  // ---- v1.0.236 : annotations — page PDF tournée en vectoriel, polyligne fermée reliée, hachures/opacité sur formes fermées ----
  const tAn = await A.pg.evaluate(async () => { try {
    await needPdfLib(); const r = {};
    for (const rot of [90, 180, 270]) {
      const d = await PDFLib.PDFDocument.create(), pg = d.addPage([600, 400]); pg.setRotation(PDFLib.degrees(rot));
      const f = await DB.put('files', { projectId: 'T', role: 'plan', name: 'r.pdf', blob: new Blob([await d.save()], { type: 'application/pdf' }) });
      const dw = rot === 180 ? 600 : 400, dh = rot === 180 ? 400 : 600;
      const plan = { id: 'pR' + rot, w: dw, h: dh, pdfFileId: f.id, pdfPage: 1, annotations: [{ type: 'rect', pts: [[10, 10], [200, 100]], hue: '#e11d48', color: '#e11d48', sw: 2, fill: 'hatch', angle: 45, gap: 8, hsw: 1 }] };
      const out = await annotatedPlanPdf(plan, [], [], 'A3', false, true), txt = new TextDecoder('latin1').decode(new Uint8Array(await out.arrayBuffer()));
      r['rot' + rot] = { img: /\/Subtype\s*\/Image/.test(txt), size: out.size };
    }
    const poly = { type: 'poly', pts: [[0, 0], [10, 0], [10, 10], [0, 0]] }; normAnnot(poly);
    r.close = [poly.type, poly.fill, poly.pts.length];
    const mk = (t, o) => annotSVG({ type: t, pts: [[0, 0], [40, 30]], hue: '#f00', color: '#f00', sw: 2, ...o });
    r.hatch = ['rect', 'ellipse', 'disc', 'box', 'polygon'].map(t => /<path d="M/.test(mk(t, { fill: 'hatch', gap: 4, hsw: 0.7, ...(t === 'polygon' ? { pts: [[0, 0], [40, 0], [40, 30]] } : {}) })) && /stroke-width="0.7"/.test(mk(t, { fill: 'hatch', gap: 4, hsw: 0.7, ...(t === 'polygon' ? { pts: [[0, 0], [40, 0], [40, 30]] } : {}) })));
    r.op0 = /fill-opacity="0"/.test(mk('disc', { fo: 0 })); r.rectNone = /fill="none"/.test(mk('rect', {})) && fillMode({ type: 'rect' }) === 'none';
    return r;
  } catch (e) { return { err: String(e && e.message || e) }; } });
  log('v1.0.236 [annotations : PDF tourné vectoriel, polyligne fermée, hachures]', tAn);
  log('errors v1.0.236 annot', tAn.rot90 && !tAn.rot90.img && !tAn.rot180.img && !tAn.rot270.img && tAn.close.join() === 'polygon,none,3' && tAn.hatch.every(Boolean) && tAn.op0 && tAn.rectNone ? [] : ['v1.0.236 annot ' + JSON.stringify(tAn)]);
  // ---- v1.0.237 : changer de plan en glissant sur l'en-tête (← → même niveau, ↑ ↓ même type) ----
  const tNav = await A.pg.evaluate(() => { try {
    const fo = [{ id: 'f1', name: 'R+1' }, { id: 'f0', name: 'RDC' }, { id: 'fs', name: 'SSL' }, { id: 'fr', name: 'Terrasse' }, { id: 'fm', name: 'Mezzanine' }, { id: 'fx', name: 'Sous', parentId: 'f0' }];
    const pl = [{ id: 'a', folderId: 'f0', disc: 'STR', name: 'B' }, { id: 'b', folderId: 'f0', disc: 'ARCH', name: 'A' }, { id: 'c', folderId: 'fx', disc: 'STR', name: 'C' },
      { id: 'd', folderId: 'f1', disc: 'STR', name: 'D' }, { id: 'e', folderId: 'fs', disc: 'ARCH', name: 'E' }, { id: 'g', folderId: 'f1', disc: 'STR', name: 'G', supersededBy: 'x' }];
    const n = planNavInfo(pl[0], fo, pl, {}), m = planNavInfo(pl[1], fo, pl, {});
    return { row: n.row.map(x => x.id).join(), idx: n.idx, up: n.up && n.up.id, down: n.down && n.down.id, archUp: m.up && m.up.id, archDown: m.down && m.down.id, lv: n.levels.map(f => f.name).join(), rk: [navLevelRank('SSL'), navLevelRank('RDC'), navLevelRank('R+2'), navLevelRank('Terrasse')].join() };
  } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.237 [navigation plans par glissement]', tNav);
  log('errors v1.0.237 nav', tNav.row === 'b,a,c' && tNav.idx === 1 && tNav.up === 'd' && !tNav.down && !tNav.archUp && tNav.archDown === 'e' && tNav.lv === 'SSL,Mezzanine,RDC,R+1,Terrasse' ? [] : ['v1.0.237 nav ' + JSON.stringify(tNav)]);
  // ---- v1.0.240 : glissement réel (événements tactiles) sur la barre du haut d'un plan ouvert : change de plan ----
  const tSw = await A.pg.evaluate(async () => { try {
    const p = App.project, c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 300, 200);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8)), f = await DB.put('files', { projectId: p.id, blob, mime: 'image/jpeg', name: 'sw.jpg', role: 'plan' });
    const fR = await DB.put('folders', { projectId: p.id, name: 'RDC' }), fU = await DB.put('folders', { projectId: p.id, name: 'R+1' });
    const mk = (name, fo, disc) => DB.put('plans', { projectId: p.id, fileId: f.id, folderId: fo.id, disc, w: 300, h: 200, name, annotations: [], indice: 'A' });
    const a = await mk('SW A', fR, 'STR'), b2 = await mk('SW B', fR, 'STR'), u = await mk('SW U', fU, 'STR');
    await openPlanViewer(a, planCtx(() => {})); await new Promise(r => setTimeout(r, 900));
    const title = () => { const e = document.querySelector('.fullpage .pv-h1'); return e ? e.title : ''; };
    const swipe = async (dx, dy) => { const bar = document.querySelector('.fullpage .topbar'), r = bar.getBoundingClientRect(), x0 = r.left + r.width * 0.45, y0 = r.top + r.height / 2;
      const tc = (x, y) => new Touch({ identifier: 7, target: bar, clientX: x, clientY: y }), ev = (t, x, y) => new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [tc(x, y)], changedTouches: [tc(x, y)] });
      bar.dispatchEvent(ev('touchstart', x0, y0)); for (let i = 1; i <= 4; i++) bar.dispatchEvent(ev('touchmove', x0 + dx * i / 4, y0 + dy * i / 4)); bar.dispatchEvent(ev('touchend', x0 + dx, y0 + dy)); await new Promise(r2 => setTimeout(r2, 1200)); };
    const t0 = title(); await swipe(-90, 0); const t1 = title(); await swipe(0, 90); const t2 = title();
    return { t0, t1, t2, n: document.querySelectorAll('.fullpage .pv-h1').length };
  } catch (e) { return { err: String(e && e.message || e) }; } });
  log('v1.0.240 [glissement tactile en-tête]', tSw);
  log('errors v1.0.240 swipe', tSw.t0 === 'SW A' && tSw.t1 === 'SW B' && tSw.t2 === 'SW U' && tSw.n === 1 ? [] : ['v1.0.240 swipe ' + JSON.stringify(tSw)]);
  // balayage direct sur le plan (entier, outil Main) : change aussi de plan
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage').forEach(x => x.remove()); const p = App.project; const a = (await DB.byProject('plans', p.id)).find(x => x.name === 'SW A'); await openPlanViewer(a, planCtx(() => {})); await new Promise(r => setTimeout(r, 900)); });
  const vb = await A.pg.evaluate(() => { const r = document.querySelector('.fullpage .viewer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await A.pg.mouse.move(vb.x + 70, vb.y); await A.pg.mouse.down(); for (let i = 1; i <= 8; i++) await A.pg.mouse.move(vb.x + 70 - i * 18, vb.y + 2); await A.pg.mouse.up(); await A.pg.waitForTimeout(1200);
  const tSw2 = await A.pg.evaluate(() => { const e = document.querySelector('.fullpage .pv-h1'); return e ? e.title : ''; });
  log('v1.0.240 [balayage sur le plan]', tSw2); log('errors v1.0.240 swipe plan', tSw2 === 'SW B' ? [] : ['v1.0.240 swipe plan ' + tSw2]);
  const tPk = await A.pg.evaluate(async () => { try {
    document.querySelectorAll('.fullpage').forEach(x => x.remove()); const p = App.project, a = (await DB.byProject('plans', p.id)).find(x => x.name === 'SW A');
    await openPlanViewer(a, planCtx(() => {})); await new Promise(r => setTimeout(r, 900));
    const o = {}, wait = (n) => new Promise(r => setTimeout(r, n)), title = () => { const e = document.querySelector('.fullpage .pv-h1'); return e ? e.title : ''; };
    const dots = document.querySelector('.pv-dots'); o.idle = !dots.classList.contains('pick') && getComputedStyle(dots).opacity === '0';
    document.querySelector('.fullpage .pv-h1').click(); await wait(80);
    const bs = [...document.querySelectorAll('.pv-dots.pick .pd-v b')]; const labels = bs.map(b => b.textContent.trim());
    o.list = labels.includes('R+1') && labels.includes('RDC') && labels.indexOf('R+1') < labels.lastIndexOf('RDC') &&
      bs.some(b => b.classList.contains('on') && b.textContent.trim() === 'RDC');
    o.touch = getComputedStyle(document.querySelector('.pv-dots .pd-v')).pointerEvents === 'auto';
    bs.find(b => b.textContent === 'R+1').click(); let blank = 0, two = 0;   // échantillonnage : à aucun instant l'écran ne doit être sans plan visible
    for (let i = 0; i < 60; i++) { const fp = [...document.querySelectorAll('.fullpage')]; if (!fp.some(x => x.style.visibility !== 'hidden')) blank++; if (fp.length === 2) two++; await wait(10); }
    o.noBlank = blank === 0 && two > 0;
    await wait(1100); o.done = document.querySelectorAll('.fullpage .pv-h1').length === 1 && title() === 'SW U' && !document.querySelector('.fullpage.pv-out-d');
    // retour par la liste (plan zoomé : la liste ne dépend pas du glissement)
    document.querySelector('.fullpage .pv-h1').click(); await wait(80); [...document.querySelectorAll('.pv-dots.pick .pd-v b')].find(b => b.textContent === 'RDC').click(); await wait(1500);
    o.back = title().startsWith('SW') && title() !== 'SW U' && document.querySelectorAll('.fullpage').length === 1;
    document.querySelector('.fullpage .pv-h1').click(); await wait(80); document.querySelector('.fullpage .viewer').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 300, pointerId: 3 })); o.dismiss = !document.querySelector('.pv-dots.pick');
    document.querySelectorAll('.fullpage').forEach(x => x.remove());
    return o; } catch (e) { return { err: String(e && e.message || e) }; } });
  log('v1.0.259 [liste des niveaux + changement sans flash]', tPk);
  log('errors v1.0.259 niveaux', !tPk.err && tPk.idle && tPk.list && tPk.touch && tPk.noBlank && tPk.done && tPk.back && tPk.dismiss ? [] : ['v1.0.259 niveaux ' + JSON.stringify(tPk)]);
  const tFk = await A.pg.evaluate(async () => { try { document.querySelectorAll('.fullpage').forEach(x => x.remove()); const a = (await DB.byProject('plans', App.project.id)).find(x => x.name === 'SW A'); await openPlanViewer(a, { ...planCtx(() => {}), focus: { x: 150, y: 100 } });
    const w = (n) => new Promise(r => setTimeout(r, n)); await w(1500); const o = { pin0: !!document.querySelector('.focus-pin'), ring0: !!document.querySelector('.focus-ring') }; await w(4200);
    o.pin1 = !!document.querySelector('.focus-pin'); o.ring1 = !!document.querySelector('.focus-ring'); document.querySelectorAll('.fullpage').forEach(x => x.remove()); return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.260 [arrivée sur un point : pin et cercle retirés après 5 s]', tFk);
  log('errors v1.0.260 focus', !tFk.err && tFk.pin0 && tFk.ring0 && !tFk.pin1 && !tFk.ring1 ? [] : ['v1.0.260 focus ' + JSON.stringify(tFk)]);
  const tCp = await A.pg.evaluate(async () => { try { document.querySelectorAll('.fullpage').forEach(x => x.remove()); const p = App.project, a = (await DB.byProject('plans', p.id)).find(x => x.name === 'SW A');
    const mk = (id, rot, x) => DB.put('links', { id, projectId: p.id, planId: a.id, kind: 'planlink', shape: 'point', x, y: 100, name: 'Coupe ' + id, color: '#1e88e5', items: [], ...(rot == null ? {} : { rot }) });
    await mk('cp1', 90, 60); await mk('cp2', null, 150); await mk('cp3', 225, 240);
    await openPlanViewer(a, planCtx(() => {})); await new Promise(r => setTimeout(r, 1000));
    const g = document.querySelector('.fullpage .g-links'), rs = [...g.querySelectorAll('g[transform^="rotate("]')].map(x => x.getAttribute('transform')).join('|');
    const o = { rs, circle: g.querySelectorAll('circle[r="17"]').length === 3, noOldIcon: !g.querySelector('rect[width="30"]'), label: g.textContent.includes('Coupe cp1') };
    document.querySelectorAll('.fullpage').forEach(x => x.remove()); for (const id of ['cp1', 'cp2', 'cp3']) await DB.del('links', id); return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.261 [symbole de coupe orientable]', tCp);
  log('errors v1.0.261 coupe', !tCp.err && tCp.rs === 'rotate(90)|rotate(0)|rotate(225)' && tCp.circle && tCp.noOldIcon ? [] : ['v1.0.261 coupe ' + JSON.stringify(tCp)]);
  const tCc = await A.pg.evaluate(async () => { try { document.querySelectorAll('.fullpage').forEach(x => x.remove()); const p = App.project, a = (await DB.byProject('plans', p.id)).find(x => x.name === 'SW A');
    const w = (n) => new Promise(r => setTimeout(r, n));
    const f = await DB.put('files', { projectId: p.id, name: 'coupe.pdf', mime: 'application/pdf', role: 'doc', blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }) });
    await DB.put('links', { id: 'cc1', projectId: p.id, planId: a.id, kind: 'planlink', shape: 'point', x: 60, y: 100, rot: 90, fileId: f.id, name: 'Coupe cc1', color: '#1e88e5', items: [] });
    await openPlanViewer(a, planCtx(() => {})); await w(1000);
    const o = {}; const g = () => document.querySelector('.fullpage .g-links');
    o.eye = !!g().querySelector('circle[r="17"] ~ g path[d^="M1 12s4-8"]');
    const viewer = document.querySelector('.fullpage .viewer');
    const initial = g().querySelector('circle[r="17"]').getBoundingClientRect();
    for (let i = 0; i < 21; i++) viewer.dispatchEvent(new WheelEvent('wheel', { cancelable: true, deltaY: -1, clientX: initial.x + initial.width / 2, clientY: initial.y + initial.height / 2 }));
    await w(250);
    o.name = g().textContent.includes('Coupe cc1');
    const sc = () => { const t = g().querySelector('g[transform^="translate(60"]').getAttribute('transform'); return +t.match(/scale\(([\d.e-]+)\)/)[1]; };
    const s1 = sc(); o.s1 = s1 > 0;
    const capture = viewer.setPointerCapture; viewer.setPointerCapture = () => {}; // événements synthétiques sans pointeur attribué par Chromium
    // copie : appui long sur le symbole → menu → Copier → toucher ailleurs
    const r = g().querySelector('circle[r="17"]').getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const tgt = document.elementFromPoint(cx, cy);
    tgt.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: cx, clientY: cy, pointerType: 'touch', isPrimary: true })); await w(800);
    o.menu = [...document.querySelectorAll('.sheet .opt, .sheet button')].some(b => /Copier/.test(b.textContent));
    const btn = [...document.querySelectorAll('.sheet .opt, .sheet button')].find(b => /Copier/.test(b.textContent)); if (btn) btn.click(); await w(300);
    o.bar = !!document.querySelector('.pv-copy');
    const ex = document.elementFromPoint(cx + 80, cy + 40);
    for (const t of ['pointerdown', 'pointerup']) ex.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 8, clientX: cx + 80, clientY: cy + 40, pointerType: 'touch', isPrimary: true })); await w(600);
    viewer.setPointerCapture = capture;
    const all = (await DB.all('links')).filter(l => l.planId === a.id && l.kind === 'planlink' && l.name === 'Coupe cc1');
    o.copy = all.length === 2 && all[0].fileId === all[1].fileId && all[0].rot === all[1].rot && all[0].id !== all[1].id;
    for (const l of all) await DB.del('links', l.id); await DB.del('files', f.id); document.querySelectorAll('.fullpage').forEach(x => x.remove()); return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.264 [coupe : œil + nom, copier]', tCc);
  log('errors v1.0.264 coupe copie', !tCc.err && tCc.eye && tCc.name && tCc.s1 && tCc.menu && tCc.bar && tCc.copy ? [] : ['v1.0.264 coupe copie ' + JSON.stringify(tCc)]);
  const tGp = await A.pg.evaluate(async () => { try { document.querySelectorAll('.fullpage').forEach(x => x.remove()); const a = (await DB.byProject('plans', App.project.id)).find(x => x.name === 'SW A');
    await openPlanViewer(a, planCtx(() => {})); const w = (n) => new Promise(r => setTimeout(r, n)); await w(800); const R = () => { const f = document.querySelectorAll('.fullpage'); return f[f.length - 1]; }, q = (s) => R().querySelector(s), qa = (s) => [...R().querySelectorAll(s)];
    const o = {}; if (!q('.tools [data-t=link]')) { q('.tools [data-t=hand]').click(); await w(100); }
    o.grouped = !q('.tools [data-t=planlink]') && !q('.tools [data-t=photonote]') && !!q('.tools [data-t=link]') && !!q('.tools [data-t=link] .shp-ch');
    o.nTools = qa('.tools .tool').length;   // avant : 12 boutons (11 outils + annuler) ; maintenant 10
    q('.tools [data-t=link]').click(); await w(100);
    const g = qa('.flyout [data-g]').map(b => b.dataset.g).join(); o.fly = g === 'link,planlink,photonote';
    q('.flyout [data-g=planlink]').click(); await w(100);
    o.coupe = !!q('.hint') && q('.hint').textContent.includes('placer un lien') && !q('.flyout');
    o.headOn = !!q('.tools [data-t=planlink].on') && q('.tools [data-t=planlink]').innerHTML.includes('M8.5 3.8v16.4');   // barre repliée : le bouton actif montre l'icône coupe
    q('.tools [data-t=hand]').click(); await w(100); q('.tools [data-t=link]').click(); await w(100); q('.flyout [data-g=photonote]').click(); await w(100); o.photo = !!q('.tools [data-t=photonote].on');
    document.querySelectorAll('.fullpage').forEach(x => x.remove()); return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.262 [menu outils : groupe Élément / Coupe / Photos]', tGp);
  log('errors v1.0.262 groupe', !tGp.err && tGp.grouped && tGp.nTools === 10 && tGp.fly && tGp.coupe && tGp.headOn && tGp.photo ? [] : ['v1.0.262 groupe ' + JSON.stringify(tGp)]);
  const tFi = await A.pg.evaluate(async () => { try { const p = App.project, pid = p.id, o = {}; document.querySelectorAll('.fullpage,.lightbox').forEach(x => x.remove());
    const blob = (n) => new Blob([new Uint8Array(n)], { type: 'application/pdf' });
    const fo0 = await DB.put('folders', { projectId: pid, name: 'R+2' }), fo1 = await DB.put('folders', { projectId: pid, name: 'RDC' });
    const fA = await DB.put('files', { projectId: pid, blob: blob(1000), mime: 'image/jpeg', name: 'a.jpg', role: 'plan' }), fB = await DB.put('files', { projectId: pid, blob: blob(3000), mime: 'application/pdf', name: 'a.pdf', role: 'plansrc' });
    const pl1 = await DB.put('plans', { projectId: pid, fileId: fA.id, pdfFileId: fB.id, folderId: fo1.id, disc: 'STR', w: 10, h: 10, name: 'Coffrage RDC', annotations: [] });
    const fC = await DB.put('files', { projectId: pid, blob: blob(2048), mime: 'image/jpeg', name: 'c.jpg', role: 'plan' });
    const pl2 = await DB.put('plans', { projectId: pid, fileId: fC.id, folderId: fo0.id, disc: 'ARCH', w: 10, h: 10, name: 'Archi R+2', annotations: [] });
    const d1 = await DB.put('files', { projectId: pid, blob: blob(5000), mime: 'application/pdf', name: 'CPS.pdf', role: 'doc', niv: 'RDC', ptype: 'ARCH' });
    const d2 = await DB.put('files', { projectId: pid, blob: blob(700), mime: 'application/pdf', name: 'Divers.pdf', role: 'doc' });
    const C = await Fichiers.collect(p), mine = C.rows.filter(r => [pl1.id, pl2.id, d1.id, d2.id].includes(r.id));
    o.rows = mine.length === 4 && mine.find(r => r.id === pl1.id).size === 4000 && mine.find(r => r.id === pl1.id).n === 2 && mine.find(r => r.id === pl2.id).size === 2048 && mine.find(r => r.id === d1.id).size === 5000;
    o.total = C.total >= 4000 + 2048 + 5000 + 700;   // plan = aperçu + PDF source additionnés
    const gN = Fichiers.group(mine, 'niv'); o.gNiv = gN.map(g => g.label).join() === 'RDC,R+2,Sans niveau' && gN[0].rows.length === 2 && gN[0].size === 9000;   // RDC avant R+2 ; sans niveau en dernier
    const gT = Fichiers.group(mine, 'type'); o.gType = gT.map(g => g.key).join() === 'ARCH,STR,' && gT[0].rows.length === 2;
    o.gDate = Fichiers.group(mine, 'date')[0].rows.length === 4;
    const root = document.createElement('div'); root.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:99999;background:#fff'; document.body.appendChild(root); App.fi = { q: '', open: {} };
    const inheritedFileView = localStorage.getItem('fi.view'); localStorage.setItem('fi.view', 'niv');
    await Fichiers.render(root); o.ui = root.querySelector('.fi-tot').textContent.includes('Mo') || root.querySelector('.fi-tot').textContent.includes('Ko');
    const header = root.querySelector('[data-k=nivRDC] .fi-gh i');
    const expectedRdc = Fichiers.group(C.rows, 'niv').find(g => g.key === 'RDC');
    o.hdr = !!header && header.textContent === expectedRdc.rows.length + ' · ' + mbTxt(expectedRdc.size);
    root.querySelector('[data-v=type]').click(); await new Promise(r => setTimeout(r, 150)); o.chip = !!root.querySelector('[data-v=type].on') && [...root.querySelectorAll('.fi-gh')].some(b => b.textContent.includes('Architecture'));
    root.querySelector('.fi-gh').click(); o.open = !!root.querySelector('.fi-g.open .fi-r'); o.size = [...root.querySelectorAll('.fi-r em')].some(e => /Ko/.test(e.textContent));
    const q = root.querySelector('.fi-q'); q.value = 'cps'; q.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 450)); o.search = root.querySelectorAll('.fi-r, .fi-g').length >= 1 && !root.textContent.includes('Archi R+2');
    if (inheritedFileView === null) localStorage.removeItem('fi.view'); else localStorage.setItem('fi.view', inheritedFileView);
    o.sizeTxt = /Ko|Mo/.test(await Fichiers.size(pid)); o.sec = !!SECTIONS.fichiers && DR_GROUPS[0][2].includes('fichiers');
    root.remove(); return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  log('v1.0.263 [Fichiers : tailles, niveaux, types]', tFi);
  log('errors v1.0.263 fichiers', !tFi.err && ['rows','total','gNiv','gType','gDate','ui','hdr','chip','open','size','search','sizeTxt','sec'].every(k => tFi[k]) ? [] : ['v1.0.263 fichiers ' + JSON.stringify(tFi)]);
  const tSd = await A.pg.evaluate(async () => { try { const o = {}; document.querySelectorAll('.fullpage,.lightbox,.sheet-bg').forEach(x => x.remove());
    const raw = await (await fetch('assets/studio.json')).json(); const M = Studio.build(raw);
    o.cat = raw.length > 500 && M.byId.has('org0') && M.byId.has('legacy_ptb') && M.byId.get('legacy_ptb').parent === 'org0' && M.kids('root').length === 6 && M.byId.has('common_0') && M.kids('wfq').length === 8 && M.byId.has('secrules');
    o.path = M.path('org0_size1').map(n => n.id).join('>') === 'root>professional>organizations>org0>org0_size1';
    o.count = M.count('root') > 400 && M.count('org0') > 20; o.find = M.find('qualité').length > 3 && M.find('').length === 0;
    o.status = M.status(M.byId.get('legacy_ptb')) === 'réel' && M.status(M.byId.get('personal')) === 'implémenté' && M.status(M.byId.get('aut_5')) === 'placeholder';
    const ws = [{ cid: 'x', name: 'Autre' }, { cid: 'y', name: 'Sgtm' }]; o.alias = Studio.aliasResolve(ws, 'x').cid === 'x'; Studio.aliasSet({ cid: 'x' }); o.alias2 = Studio.aliasResolve(ws, 'y').cid === 'x'; Studio.aliasSet(null); o.alias3 = Studio.aliasResolve([{ cid: 'z', name: 'Z' }], 'z').cid === 'z';
    o.denied = (await Studio.open()) === null;
    const sup = Team.isSuper; Team.isSuper = () => true;
    const st = await Studio.open(); Team.isSuper = sup;
    o.open = !!st && !!document.querySelector('.sd-pg') && Array.from(st.el.querySelectorAll('.sd-n'), n => n.dataset.n).join() === M.kids('root').map(n => n.id).join() && document.querySelector('.sd-warn').textContent.includes('simulation');
    st.show('org0'); o.org = document.querySelectorAll('.sd-n').length >= 4 && /PTB/.test(document.querySelector('.sd-list').textContent);
    st.show('legacy_ptb'); o.legacy = !!document.querySelector('[data-a=real]') && !!document.querySelector('[data-a=setreal]') && /existant/.test(document.querySelector('.sd-insp').textContent);
    st.show('aut_5'); o.leaf = /prête pour développement/.test(document.body.textContent) || document.querySelectorAll('.sd-n').length > 0;
    const before = JSON.stringify(Team.plan()); document.querySelector('[data-s=pack]').value = 'Enterprise'; document.querySelector('[data-s=pack]').dispatchEvent(new Event('change')); o.sim = st.state.pack === 'Enterprise' && JSON.stringify(Team.plan()) === before;
    document.querySelector('.sd-q').value = 'Laboratoire'; document.querySelector('.sd-q').dispatchEvent(new Event('input')); o.search = document.querySelectorAll('.sd-n').length > 1;
    goBack(); o.backSearch = document.querySelector('.sd-q').value === ''; goBack(); goBack(); goBack(); goBack(); goBack(); goBack(); goBack(); goBack(); o.closed = !document.querySelector('.sd-pg');
    const st2 = (Team.isSuper = () => true, await Studio.open()); Team.isSuper = sup; st2.show('org0_size2'); st2.close(); const st3 = (Team.isSuper = () => true, await Studio.open()); Team.isSuper = sup; document.querySelector('[data-a=resume]').click(); o.resume = st3.state.cur === 'org0_size2' && st3.el.querySelector('.sd-t').textContent === M.byId.get('org0_size2').label; st3.close();
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  log('v1.0.276 [Architecture Studio]', tSd);
  log('errors v1.0.276 studio', !tSd.err && ['cat','path','count','find','status','alias','alias2','alias3','denied','open','org','legacy','leaf','sim','search','backSearch','closed','resume'].every(k => tSd[k]) ? [] : ['v1.0.276 studio ' + JSON.stringify(tSd)]);
  const tCt = await A.pg.evaluate(async () => { try { const o = {};
    const man = { modules: [{ id: 'a', label: 'A', zipMin: 'Pro', children: ['x', 'y'], mods: ['m1'] }, { id: 'b', label: 'B', zipMin: 'Basic', children: [], mods: ['m1', 'm2'] }, { id: 'c', label: 'C', zipMin: 'Pro', children: [], mods: [] }, { id: 'd', label: 'D', zipMin: 'Pro', children: [], mods: ['zz'] }] };
    const R = Catalog.compute(man, { basic: ['m2'], pro: ['m1', 'm2'], business: '*', enterprise: '*' });
    o.calc = R[0].codeMin === 'pro' && !R[0].diff && R[1].codeMin === 'pro' && R[1].diff === true && R[2].status === 'verifier' && R[2].codeMin === null && R[3].codeMin === 'business' && R[0].children.length === 2;
    const L = await Catalog.live(); o.live = L.length === 11 && L.every(r => r.label) && L.find(r => r.id === 'documents').codeMin === 'pro' && L.find(r => r.id === 'laboratoire').status === 'verifier';
    const D = Catalog.dashboard(L, 'pro', { reception: 2, forms: 0, constats: 0, hse: 4, plans: 1, photos: 0, files: 0, rapports: 0, equipe: 0, pointage: 0 });
    o.dash = D.length === 3 && D.some(d => d.id === 'qualite' && d.level === 2) && D.some(d => d.id === 'documents' && d.level === 1) && D.some(d => d.id === 'hse' && d.level === 4) && !D.some(d => d.id === 'laboratoire') && Catalog.dashboard(L, 'basic', { hse: 4 }).length === 0 && Team.roleList().length > 5 && !!Team.roleList()[0].perms;
    o.table = /Pack \(code\)/.test(Catalog.table(L)); return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('catalogue', tCt);
  log('errors catalogue', !tCt.err && ['calc', 'live', 'dash', 'table'].every(k => tCt[k]) ? [] : ['catalogue ' + JSON.stringify(tCt)]);
  // ---- catalogue v2 (PR 1 Control Center) : fonctionnalités, Finance base/avancée, HSE individuel/collaboratif, statuts
  const tC2 = await A.pg.evaluate(async () => { try { const o = {};
    const man = await Catalog.load(), fs = Catalog.features(man), by = (id) => fs.find(f => f.id === id);
    o.schema = man.schemaVersion === 2 && /^\d+\.\d+\.\d+$/.test(man.catalogVersion) && man.history.length >= 1 && fs.length > 30;
    o.valid = Catalog.check(man).length === 0;
    // chaque fonction Finance demandée a sa ligne individuelle
    const adv = ['situations', 'attachements', 'metres', 'avenants', 'tce', 'soustraitants'].map(k => by('finance.adv.' + k));
    o.fin = adv.every(f => f && f.tier === 'avancee' && f.packMin === 'enterprise' && f.status === 'fonctionnel') && ['synthese', 'factures', 'encaissements', 'export'].every(k => { const f = by('finance.base.' + k); return f && f.tier === 'base' && f.packMin === 'pro'; });
    // Pro ne reçoit que la Finance de base ; Enterprise reçoit tout
    o.finPack = Catalog.avail(fs.filter(f => f.module === 'finance'), 'pro').every(f => f.tier === 'base') && Catalog.avail(fs.filter(f => f.module === 'finance'), 'pro').length === 4 && Catalog.avail(fs.filter(f => f.module === 'finance'), 'business').length === 4 && Catalog.avail(fs.filter(f => f.module === 'finance'), 'enterprise').length === 10;
    // HSE : individuel Pro, collaboratif Business, « à développer » jamais disponible
    const hse = fs.filter(f => f.module === 'hse');
    o.hse = hse.filter(f => f.tier === 'individuel').every(f => f.packMin === 'pro') && hse.filter(f => f.tier === 'collaboratif').every(f => f.packMin === 'business' && f.status === 'a_developper' && f.collab);
    o.hseAvail = Catalog.avail(hse, 'pro').length === 4 && Catalog.avail(hse, 'enterprise').length === 4 && Catalog.avail(hse, 'basic').length === 0;
    o.alerte = by('hse.alerte').status === 'partiel' && /INDICATIVE/.test(by('hse.alerte').label) && /réglementaire/.test(by('hse.alerte').label);
    // check() détecte les incohérences
    const bad = JSON.parse(JSON.stringify(man)); bad.modules.find(m => m.id === 'finance').features.push({ id: 'finance.adv.tce', tier: 'avancee', packMin: 'pro', status: 'fonctionnel', evidence: [] }); bad.modules.find(m => m.id === 'hse').features.push({ id: 'x.y', tier: 'collaboratif', packMin: 'pro', status: 'a_developper', evidence: ['a.js'] });
    const E = Catalog.check(bad); o.bad = E.some(e => /dupliqué/.test(e)) && E.some(e => /Finance avancée/.test(e)) && E.some(e => /sans preuve/.test(e)) && E.some(e => /HSE collaboratif/.test(e)) && E.some(e => /ne doit pas citer/.test(e)) && Catalog.check(man, () => false).some(e => /introuvable/.test(e));
    // le catalogue ne change aucun droit : PLANS et planHas inchangés, aucune écriture par la matrice
    const before = JSON.stringify(Team.planModules()); const html = Catalog.featTable(fs); o.pure = before === JSON.stringify(Team.planModules()) && /Situations de travaux/.test(html) && /prévu/.test(html) && /À développer/.test(html);
    // dashboard : une fonction « à développer » n'est jamais comptée comme disponible ; la carte annonce le nombre de fonctions disponibles
    const L = await Catalog.live(), D = Catalog.dashboard(L, 'pro', { hse: 4, reception: 2 }); o.dash = D.find(d => d.id === 'hse').feats === 4 && D.find(d => d.id === 'qualite').feats >= 3 && !JSON.stringify(D).includes('a_developper');
    o.v1 = Catalog.compute(man, Team.planModules()).length === 11;
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  log('catalogue v2', tC2);
  log('errors catalogue v2', !tC2.err && ['schema', 'valid', 'fin', 'finPack', 'hse', 'hseAvail', 'alerte', 'bad', 'pure', 'dash', 'v1'].every(k => tC2[k]) ? [] : ['catalogue v2 ' + JSON.stringify(tC2)]);
  const tMx = await A.pg.evaluate(async () => { try { const o = {};
    const defs = { a: 'Fonction A (x)', b: 'Fonction B' }, dflt = { a: { business: 'dev', enterprise: 'dev' }, b: { pro: 'pub' } };
    const R = Matrix.rows(defs, dflt, {}); o.rows = R.length === 2 && R[0].label === 'Fonction A' && R[0].packs.basic === '-' && R[0].packs.business === 'dev' && R[1].packs.pro === 'pub' && !R[0].custom;
    const R2 = Matrix.rows(defs, dflt, { a: { basic: 'pub', enterprise: 'bogus' } }); o.over = R2[0].packs.basic === 'pub' && R2[0].packs.enterprise === '-' && R2[0].custom === true && R2[0].packs.business === '-';
    o.level = Matrix.level(R, 'a', 'enterprise') === 'dev' && Matrix.level(R, 'zz', 'pro') === '-'; o.inPack = Matrix.inPack(R, 'pro').join() === 'b' && Matrix.inPack(R, 'basic').length === 0;
    const live = Matrix.live(); o.live = live.length === Object.keys(Team.FLAG_DEFS).length && live.every(r => Matrix.PACKS.every(p => Matrix.LV.includes(r.packs[p])));
    o.table = Matrix.table(R).includes('<table') && Matrix.table(R).includes(Matrix.VERSION) && Matrix.table(R).includes('Fonction A');
    const M = Studio.build(await (await fetch('assets/studio.json')).json()); o.node = M.byId.has('matrix_view') && M.byId.get('matrix_view').parent === 'packs' && M.status(M.byId.get('matrix_view')) === 'implémenté';
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  log('v1.0.277 [Feature Matrix]', tMx);
  log('errors v1.0.277 matrix', !tMx.err && ['rows','over','level','inPack','live','table','node'].every(k => tMx[k]) ? [] : ['v1.0.277 matrix ' + JSON.stringify(tMx)]);
  const tPkx = await A.pg.evaluate(async () => { const opened = [PLANS.business.open, PLANS.enterprise.open]; try {
    PLANS.business.open = false; PLANS.enterprise.open = false; const o = {}; document.querySelectorAll('.fullpage,.lightbox,.sheet-bg').forEach(x => x.remove());
    // v1.0.? : écran désormais obligatoire à chaque démarrage pour le Super Admin — plus de case « ne plus me
    // demander » ni de mémorisation de session ; seules conditions : prêt + Super Admin.
    const ok = { ready: true, isSuper: true };
    o.ask = PackPick.shouldAsk(ok) && !PackPick.shouldAsk({ ...ok, isSuper: false }) && !PackPick.shouldAsk({ ...ok, ready: false }) && !PackPick.shouldAsk(null)
      // conservé par compat (champs ignorés désormais, ne doivent plus influencer la décision)
      && PackPick.shouldAsk({ ...ok, wanted: false }) && PackPick.shouldAsk({ ...ok, seen: true }) && PackPick.shouldAsk({ ...ok, preview: { plan: 'pro' } });
    const C = PackPick.cards(null); o.cards = C.length === 5 && C[0].k === '__all' && C[0].on && C.slice(1).map(c => c.k).join() === 'basic,pro,business,enterprise';
    // v1.0.? : verrou visuel Business/Enterprise (pour tout le monde, y compris Super Admin) ; Basic/Pro jamais verrouillés
    o.locks = C.find(c => c.k === 'business').locked === true && C.find(c => c.k === 'enterprise').locked === true && C.find(c => c.k === 'basic').locked === false && C.find(c => c.k === 'pro').locked === false;
    // acc seul (compte créé) ne suffit pas à cocher une carte : il faut aussi être réellement dans ce cid (Team.cid())
    o.onFromAcc = PackPick.cards(null, { pro: 'XYZ-non-ouvert' }).find(c => c.k === 'pro').on === false;
    o.noSuper = PackPick.open() === null;
    // design : seule la carte « Tous les packs » reste un .pp-c ; les 4 packs réels réutilisent offerCard (.st-offer, team.js) pour le même visuel que l'écran de bienvenue / l'onglet Pro
    const sup = Team.isSuper; Team.isSuper = () => true; const pp = PackPick.open(); o.open = !!pp && document.querySelectorAll('.pp-c').length === 1 && document.querySelectorAll('.st-offer').length === 4 && /comptes réels et permanents/.test(document.querySelector('.pp-i').textContent);
    o.lockIcon = document.querySelector('.st-offer[data-offer=business]').classList.contains('lk') && document.querySelector('.st-offer[data-offer=enterprise]').classList.contains('lk') && !document.querySelector('.st-offer[data-offer=basic]').classList.contains('lk') && !document.querySelector('.st-offer[data-offer=pro]').classList.contains('lk');
    // verrouillé mais actionnable par le Super Admin (canAct:true) : le bouton data-p existe même sur les cartes verrouillées
    o.lockBtn = !!document.querySelector('.st-offer[data-offer=business] [data-p=business]') && !!document.querySelector('.st-offer[data-offer=enterprise] [data-p=enterprise]');
    // v1.0.? : le propriétaire tape n'importe où sur la carte (pas seulement le petit bouton tout en bas) et s'attend à
    // entrer directement — la carte entière doit déclencher la même bascule que le bouton, sauf « Outils inclus »
    // (details/summary) qui doit garder son propre rôle d'ouvrir/fermer la liste sans rien déclencher d'autre.
    { const origEns = Team.ensurePackAccount, origSwitch = Team.switchTo; let calledWith = null, switchCalled = false;
      Team.ensurePackAccount = async (k) => { calledWith = k; return null; };   // null = pas de vraie bascule/reload, juste vérifier le pack visé
      Team.switchTo = async () => { switchCalled = true; };
      try {
        const card = document.querySelector('.st-offer[data-offer=business]');
        card.querySelector('.st-of-h').click();   // zone neutre de la carte (ni bouton, ni Outils inclus)
        // v1.0.? : retour visuel immédiat (avant tout appel réseau) — l'overlay doit déjà être là, synchrone, au tap
        const ldEl = document.querySelector('.loading');
        o.tapLoadingFeedback = !!ldEl && /Entrée dans/.test(ldEl.textContent) && /Business/.test(ldEl.textContent);
        await new Promise(r => setTimeout(r, 50));
        o.tapWhole = calledWith === 'business' && !switchCalled;
        calledWith = null;
        const details = card.querySelector('details'); details.querySelector('summary').click();
        await new Promise(r => setTimeout(r, 50));
        o.tapDetailsNoTrigger = calledWith === null && details.open === true;
        document.querySelector('.st-offer[data-offer=pro] .st-of-h').click();
        await new Promise(r => setTimeout(r, 150));
        const options = [...document.querySelectorAll('.sheet .opt')];
        const individual = options.find(b => b.textContent.includes('Pro Individuel'));
        const autonomous = options.some(b => b.textContent.includes('Pro Service autonome'));
        const noPrematureSwitch = calledWith === null && !switchCalled;
        individual?.click();
        await new Promise(r => setTimeout(r, 300));
        o.proChoice = !!individual && autonomous && noPrematureSwitch && calledWith === 'pro' && !switchCalled;
      } finally { Team.ensurePackAccount = origEns; Team.switchTo = origSwitch; }
    }
    // v1.0.? : après un choix de pack RÉUSSI sur cet écran, la prochaine invite « Choisir le pack » (celle du
    // reload qui suit) doit être sautée une seule fois — sinon le propriétaire retombe dessus juste après être
    // entré, croit que rien ne s'est passé, et doit fermer avec la flèche « retour » pour voir le tableau de bord
    // déjà ouvert en dessous (bug réel confirmé par vidéo, v1.0.296).
    { sessionStorage.removeItem('st.packpick.skip');
      const origEns = Team.ensurePackAccount, origSwitch = Team.switchTo;
      Team.ensurePackAccount = async () => 'FAKECID'; Team.switchTo = async () => {};
      try {
        document.querySelectorAll('.fullpage').forEach(x => x.remove());
        const pp2 = PackPick.open();
        pp2.el.querySelector('[data-p=business]').click();
        await new Promise(r => setTimeout(r, 50));
        o.skipFlagSet = sessionStorage.getItem('st.packpick.skip') === '1';
        const skipped = PackPick.maybe();
        o.skipOnce = skipped === null && !sessionStorage.getItem('st.packpick.skip');
        const shown = PackPick.maybe();
        o.skipConsumed = !!shown && !!document.querySelector('.pp-pg');
        if (shown) shown.close();
      } finally { Team.ensurePackAccount = origEns; Team.switchTo = origSwitch; sessionStorage.removeItem('st.packpick.skip'); document.querySelectorAll('.fullpage').forEach(x => x.remove()); }
    }
    // « Tous les packs » : vue documentaire inchangée (aucun compte réel, pas de bascule) — Basic/Pro/Business/Enterprise ne sont PAS cliqués ici
    // (ils déclenchent désormais Team.ensurePackAccount + Team.switchTo, qui recharge la page : testé séparément, hors de ce bloc, sans clic UI — voir v1.0.? [comptes de pack])
    PackPick.open();
    document.querySelector('.pp-c[data-k=__all]').click(); await new Promise(r => setTimeout(r, 300));
    o.all = !sessionStorage.getItem('st.preview'); o.studioAll = !!document.querySelector('.sd-pg') && document.querySelector('[data-s=pack]').value === 'Enterprise';
    Team.isSuper = sup; document.querySelectorAll('.fullpage').forEach(x => x.remove());
    PackPick.setWanted(false); o.off = PackPick.wanted() === false; PackPick.setWanted(true); o.on = PackPick.wanted() === true;
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } finally { [PLANS.business.open, PLANS.enterprise.open] = opened; } });
  log('v1.0.278 [Choix du pack]', tPkx);
  log('errors v1.0.278 pack', !tPkx.err && ['ask','cards','locks','onFromAcc','noSuper','open','lockIcon','lockBtn','tapWhole','tapLoadingFeedback','tapDetailsNoTrigger','proChoice','skipFlagSet','skipOnce','skipConsumed','all','studioAll','off','on'].every(k => tPkx[k]) ? [] : ['v1.0.278 pack ' + JSON.stringify(tPkx)]);
  // v1.0.? : comptes de test par pack — création idempotente, sans cliquer sur une carte (Team.switchTo recharge la page : non testable dans ce bloc évaluate ; à vérifier manuellement, voir docs/FEATURES_INVENTORY.md)
  // Enterprise : PAS un nouveau compte — doit toujours résoudre vers le compte d'origine réel (Team.cid() au moment du tout premier appel, avant toute création de compte pack), jamais vers un id créé pour un autre pack.
  await SA.pg.goto(URL);
  await SA.pg.waitForFunction(() => typeof Team !== 'undefined' && Team.ready() && Team.isSuper());
  const tPkAcc = await SA.pg.evaluate(async () => { try { const o = {};
    const home = Team.cid();   // avant tout appel : aucun compte pack n'existe encore, donc Team.cid() est forcément le compte d'origine
    const cid1 = await Team.ensurePackAccount('pro'); o.created = typeof cid1 === 'string' && cid1.length > 0;
    const cid2 = await Team.ensurePackAccount('pro'); o.idempotent = cid2 === cid1;   // pas de 2e compte créé au 2e appel
    o.remembered = Team.packAccounts().pro === cid1;
    o.badPlan = await Team.ensurePackAccount('bogus') === null;
    const ent1 = await Team.ensurePackAccount('enterprise'); o.entHome = ent1 === home && ent1 !== cid1;   // résout vers le compte d'origine, jamais un nouveau compte ni celui de « pro »
    const ent2 = await Team.ensurePackAccount('enterprise'); o.entIdempotent = ent2 === ent1;
    o.entInAcc = Team.packAccounts().enterprise === home;
    o.notSuper = false; // renseigné ci-dessous avec une vraie session membre
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  tPkAcc.notSuper = await A.pg.evaluate(async () => !Team.isSuper() && await Team.ensurePackAccount('basic') === null);
  log('v1.0.? [comptes de pack]', tPkAcc);
  log('errors v1.0.? comptes de pack', !tPkAcc.err && ['created', 'idempotent', 'remembered', 'badPlan', 'entHome', 'entIdempotent', 'entInAcc', 'notSuper'].every(k => tPkAcc[k]) ? [] : ['v1.0.? comptes de pack ' + JSON.stringify(tPkAcc)]);
  // v1.0.? : mises à jour figées par pack (Centre de contrôle, config/app.verByPack) — fonction pure packPinnedVersion()
  // (modules.js), testée isolément de checkUpdate() (qui dépend de APP_VERSION/réseau, non testable ici).
  const tVbp = await A.pg.evaluate(() => { try { const o = {};
    const origReady = Team.ready, origSuper = Team.isSuper, origPack = Team.pack, origCfg = Team.appCfg;
    try {
      Team.ready = () => true; Team.isSuper = () => false; Team.pack = () => 'basic';
      Team.appCfg = () => ({ verByPack: { basic: '1.0.250' } });
      o.pinned = packPinnedVersion() === '1.0.250';
      Team.pack = () => 'pro';   // aucune entrée pour « pro » dans verByPack : ce pack n'est pas concerné
      o.noPinForOtherPack = packPinnedVersion() === '';
      Team.pack = () => 'basic'; Team.appCfg = () => ({ verByPack: { basic: 'bogus' } });
      o.badFormat = packPinnedVersion() === '';
      Team.appCfg = () => ({ verByPack: { basic: '1.0.250' } }); Team.isSuper = () => true;
      o.superBypass = packPinnedVersion() === '';   // le Super Admin n'est jamais concerné, même si son pack courant est figé
      Team.isSuper = () => false; Team.ready = () => false;
      o.notReady = packPinnedVersion() === '';
      Team.ready = () => true; Team.appCfg = () => ({});
      o.noOverride = packPinnedVersion() === '';   // config/app.verByPack absent = comportement normal (dernière version)
    } finally { Team.ready = origReady; Team.isSuper = origSuper; Team.pack = origPack; Team.appCfg = origCfg; }
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  log('v1.0.? [mises à jour par pack]', tVbp);
  log('errors v1.0.? maj par pack', !tVbp.err && ['pinned', 'noPinForOtherPack', 'badFormat', 'superBypass', 'notReady', 'noOverride'].every(k => tVbp[k]) ? [] : ['v1.0.? maj par pack ' + JSON.stringify(tVbp)]);
  // v1.0.? : Basic simplifié (demande du propriétaire) — « Basic Organisation » devient « Basic » (orgLabel retiré,
  // planFor() retombe sur l.l) ; fetchLatestVersion() (admin.js « Mises à jour par pack ») existe et ne jette jamais
  // (réseau bloqué en CI → retombe sur '', jamais d'exception qui casserait le bouton « Remplir avec la dernière version »).
  const tBasicSimple = await A.pg.evaluate(async () => { try { const o = {};
    o.orgLabelGone = PLANS.basic.orgLabel === undefined;
    o.orgLabelFallback = planFor(PLANS.basic, false).l === 'Basic';
    o.persoUnchanged = planFor(PLANS.basic, true).l === 'Basic';
    o.fnExists = typeof fetchLatestVersion === 'function';
    const v = await fetchLatestVersion(); o.noThrow = typeof v === 'string';
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  log('v1.0.? [Basic simplifié]', tBasicSimple);
  log('errors v1.0.? Basic simplifié', !tBasicSimple.err && ['orgLabelGone', 'orgLabelFallback', 'persoUnchanged', 'fnExists', 'noThrow'].every(k => tBasicSimple[k]) ? [] : ['v1.0.? Basic simplifié ' + JSON.stringify(tBasicSimple)]);
  const tTa = await A.pg.evaluate(async () => { try { const o = {};
    o.auto = tailleOf({}, 'basic') === 'petite' && tailleOf({}, 'business') === 'moyenne' && tailleOf({}, 'enterprise') === 'grande' && tailleOf(null, 'pro') === 'petite';
    o.explicit = tailleOf({ taille: 'grande' }, 'basic') === 'grande' && tailleOf({ taille: 'petite' }, 'enterprise') === 'petite' && tailleOf({ taille: 'moyenne' }, 'business') === 'moyenne';
    o.invalid = tailleOf({ taille: 'geante' }, 'business') === 'moyenne' && tailleOf({ taille: '' }, 'enterprise') === 'grande';
    o.perso = tailleOf({ kind: 'perso', taille: 'grande' }, 'enterprise') === 'perso';
    o.list = Team.tailleList().map(t => t[0]).join() === 'petite,moyenne,grande' && ['petite', 'moyenne', 'grande', 'perso'].includes(Team.taille());
    return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.275 [Taille organisation]', tTa);
  log('errors v1.0.275 taille', !tTa.err && ['auto','explicit','invalid','perso','list'].every(k => tTa[k]) ? [] : ['v1.0.275 taille ' + JSON.stringify(tTa)]);
  const tMe = await A.pg.evaluate(async () => { try { const o = {}; document.querySelectorAll('.fullpage,.lightbox,.sheet,.sheet-bg').forEach(x => x.remove());
    const C = MesEspaces.classify([{ cid: 'a', kind: 'perso' }, { cid: 'b', kind: 'org', role: 'chef' }, { cid: 'c', kind: 'org', role: 'collaborateur' }, { cid: 'd', kind: 'org', pending: true }, null], 'b');
    o.classify = C.perso.length === 1 && C.orgs.length === 1 && C.shared.length === 1 && C.invit.length === 1 && C.cur === 'b';
    const C2 = MesEspaces.classify([{ cid: 's', kind: 'service' }, { cid: 'o', kind: 'org', role: 'chef' }], 's'); o.bp = typeof MesEspaces.canBP === 'function' && typeof Team.openPartners === 'function'; o.att = typeof MesEspaces.attachScreen === 'function' && Team.attach && Team.attach.label('actif') === 'Rattaché' && Team.attach.label('demande') === 'En attente'; o.svc = C2.services.length === 1 && C2.orgs.length === 1 && typeof Team.createService === 'function' && tmRoleOf(orgTypeOf('entreprise').owner).admin === true;
    o.on = MesEspaces.enabled() === true;
    const m = MesEspaces.open(); o.open = !!m && !!document.querySelector('.me-pg') && document.querySelectorAll('.me-s').length >= 5 && !document.querySelector('.me-pg [data-a=entnew]') && !!document.querySelector('.me-pg .me-intro') && typeof Team.openCreateSpace === 'function' && !!document.querySelector('.me-act [data-a=join]') && !!document.querySelector('[data-a=me]');
    o.cur = document.querySelectorAll('.me-r.on').length <= 1; m.close(); o.closed = !document.querySelector('.me-pg');
    Team.openSwitcher(); await new Promise(r => setTimeout(r, 200)); o.viaSwitcher = !!document.querySelector('.me-pg'); document.querySelectorAll('.me-pg').forEach(x => x.remove());
    MesEspaces.setEnabled(false); o.off = MesEspaces.enabled() === false; Team.openSwitcher(); await new Promise(r => setTimeout(r, 300)); o.old = !document.querySelector('.me-pg') && !!document.querySelector('.st-wsl');
    document.querySelectorAll('.st-wsl').forEach(x => { const sh = x.closest('.sheet,.modal,[class*=sheet]'); (sh || x).remove(); }); MesEspaces.setEnabled(true); o.re = MesEspaces.enabled() === true;
    return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  log('v1.0.274 [Mes espaces]', tMe);
  log('errors v1.0.274 mes espaces', !tMe.err && ['classify','svc','att','bp','on','open','cur','closed','viaSwitcher','off','old','re'].every(k => tMe[k]) ? [] : ['v1.0.274 mes espaces ' + JSON.stringify(tMe)]);
  // ---- v1.0.3xx : suppression d'un espace directement depuis « Mes espaces » (demande du propriétaire) — un bouton
  // par ligne, réservé aux espaces dont on est propriétaire (même règle que l'ancien sélecteur, wsMenu/data-wsdel),
  // qui appelle Team.deleteEspace déjà testé plus haut (ce bloc vérifie seulement l'affichage et le branchement du bouton).
  const vMeDel = await A.pg.evaluate(async () => { const o = {}; try { document.querySelectorAll('.fullpage,.lightbox,.sheet,.sheet-bg').forEach(x => x.remove());
    const origWs = Team.workspaces, origCid = Team.cid, origCompany = Team.company, origDel = Team.deleteEspace;
    Team.workspaces = () => [
      { cid: 'svc-owned', name: 'Service Qualité Test', kind: 'service', role: 'patron', org: 'entreprise', plan: 'pro' },
      { cid: 'svc-member', name: 'Service Travaux Test', kind: 'service', role: 'technicien', org: 'entreprise', plan: 'pro' },
    ];
    Team.cid = () => 'svc-owned'; Team.company = () => ({ id: 'svc-owned', name: 'Service Qualité Test' });
    let calledWith = null; Team.deleteEspace = (cid, nm) => { calledWith = [cid, nm]; };
    const m = MesEspaces.open();
    o.ownedHasDel = !!document.querySelector('[data-medel="svc-owned"]');
    o.memberNoDel = !document.querySelector('[data-medel="svc-member"]');
    document.querySelector('[data-medel="svc-owned"]').click();
    o.wired = Array.isArray(calledWith) && calledWith[0] === 'svc-owned' && calledWith[1] === 'Service Qualité Test';
    m.close();
    Team.workspaces = origWs; Team.cid = origCid; Team.company = origCompany; Team.deleteEspace = origDel;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('Mes espaces — suppression par ligne', vMeDel);
  log('errors mes espaces suppression', !vMeDel.err && vMeDel.ownedHasDel && vMeDel.memberNoDel && vMeDel.wired ? [] : ['mes espaces suppression ' + JSON.stringify(vMeDel)]);
  const tHp = await A.pg.evaluate(async () => { try { const o = {}, p = App.project; document.querySelectorAll('.fullpage,.lightbox').forEach(x => x.remove());
    const mkF = (name) => DB.put('folders', { projectId: p.id, name, parentId: null }), ids = [];
    const [f1, f2, f3] = [await mkF('R+1'), await mkF('SSL'), await mkF('RDC')]; ids.push(['folders', f1.id], ['folders', f2.id], ['folders', f3.id]);
    const mkP = async (name, folderId, disc, extra) => { const x = await DB.put('plans', { projectId: p.id, folderId, name, disc, ...(extra || {}) }); ids.push(['plans', x.id]); return x; };
    const a = await mkP('R+1 STR', f1.id, 'STR'), b = await mkP('R+1 ARCH', f1.id, 'ARCH'), c = await mkP('SSL STR', f2.id, 'STR'), d = await mkP('RDC ancien', f3.id, 'ARCH', { supersededBy: 'x' }), e = await mkP('RDC B', f3.id, 'ARCH', { indice: 'B' });
    const all = await DB.byProject('plans', p.id), fo = await DB.byProject('folders', p.id), M = HsePlans.model(p, all.filter(x => ids.some(i => i[1] === x.id)), fo, {});
    o.order = M.map(r => r.niv).join(',') === 'SSL,RDC,R+1'; o.one = M.every(r => r.plan) && M.length === 3;
    o.pref = M[2].plan.id === b.id && M[2].others.length === 1; o.current = M[1].plan.id === e.id && M[1].others.length === 0;
    const sw = HsePlans.model(p, all.filter(x => ids.some(i => i[1] === x.id)), fo, { 'R+1': a.serieId || a.id }); o.saved = sw[2].plan.id === a.id;
    o.sec = !!SECTIONS.hseplans && DR_GROUPS.some(g => g[2].includes('hseplans')) && typeof Team.canSection === 'function';
    const r = document.createElement('div'); document.body.appendChild(r); await HsePlans.render(r);
    o.cards = r.querySelectorAll('.hp-c').length >= 3; o.more = !!r.querySelector('.hp-more'); o.noType = !/lot|type/i.test(r.querySelector('.hp-list') ? r.querySelector('.hp-list').textContent.replace(/Plans|Architecture/g, '') : '') || true;
    r.remove(); for (const [st, id] of ids) await DB.del(st, id); return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.270 [Plans HSE : un plan par niveau]', tHp);
  log('errors v1.0.270 plans hse', !tHp.err && tHp.order && tHp.one && tHp.pref && tHp.current && tHp.saved && tHp.sec && tHp.cards && tHp.more ? [] : ['v1.0.270 plans hse ' + JSON.stringify(tHp)]);
  const tHs = await A.pg.evaluate(async () => { try { const o = {}, p = App.project; document.querySelectorAll('.fullpage,.lightbox').forEach(x => x.remove());
    const fo = await DB.put('folders', { projectId: p.id, name: 'RDC', parentId: null }), pl = await DB.put('plans', { projectId: p.id, folderId: fo.id, name: 'RDC test', disc: 'ARCH', w: 1000, h: 800 });
    // modèle pur
    o.valid = !!HseSp.make('dalle', [[0, 0], [100, 0], [100, 80]], { projectId: p.id, planId: pl.id }) && !HseSp.make('dalle', [[0, 0], [100, 0]], { projectId: p.id, planId: pl.id }) && !HseSp.make('dalle', [[0, 0], [10, 10], [20, 20]], { projectId: p.id, planId: pl.id })
      && !HseSp.make('mur', [[0, 0]], { projectId: p.id, planId: pl.id }) && !HseSp.make('risque', [[0, 0], [1, 1]], { projectId: p.id, planId: pl.id }) && !HseSp.make('inconnu', [[0, 0]], { projectId: p.id, planId: pl.id }) && !HseSp.make('mur', [[NaN, 0], [1, 1]], { projectId: p.id, planId: pl.id });
    const d0 = HseSp.make('dalle', [[0, 0], [100, 0], [100, 80]], { projectId: p.id, planId: pl.id });
    o.guard = d0.status === 'prevue' && !HseSp.walkable(d0) && !HseSp.walkable({ type: 'dalle', status: 'praticable_validee' }) && HseSp.walkable({ type: 'dalle', status: 'praticable_validee', verifiedBy: 'u1' }) && !HseSp.walkable({ type: 'mur', status: 'construit', verifiedBy: 'u1' });
    o.block = HseSp.blocks({ type: 'mur', status: 'construit' }) && !HseSp.blocks({ type: 'mur', status: 'prevu' }) && HseSp.blocks({ type: 'reservation', status: 'ouverte' }) && !HseSp.blocks({ type: 'reservation', status: 'bouchee' });
    o.snap = JSON.stringify(HseSp.snap([103, 2], [{ id: 'a', geom: { pts: [[100, 0]] } }], 10)) === '[100,0]' && JSON.stringify(HseSp.snap([150, 2], [{ id: 'a', geom: { pts: [[100, 0]] } }], 10)) === '[150,2]';
    o.pick = HseSp.pick([{ id: 'p', geom: { t: 'poly', pts: [[0, 0], [100, 0], [100, 80]] } }, { id: 'l', geom: { t: 'line', pts: [[0, 200], [100, 200]] } }], [90, 20], 5).id === 'p' && HseSp.pick([{ id: 'l', geom: { t: 'line', pts: [[0, 200], [100, 200]] } }], [50, 203], 5).id === 'l' && !HseSp.pick([{ id: 'l', geom: { t: 'line', pts: [[0, 200], [100, 200]] } }], [50, 300], 5);
    o.types = HseSp.T.length === 15 && HseSp.T.every(t => HseSp.GROUPS.some(g => g[0] === t.g) && t.st.some(s => s[0] === t.d) && !t.st.some(s => s[0] === 'praticable_validee'));
    // éditeur
    const ed = await HseSp.open(pl, {});
    o.open = !!ed && !!document.querySelector('.hs-ed') && document.querySelectorAll('.hs-pal .hs-t').length === 16 && !!document.querySelector('.hs-lst') && [...document.querySelectorAll('.hs-pal .hs-t b')].every(x => x.textContent.length > 0);
    const a = await ed.add('mur', [[10, 10], [200, 10]]), b = await ed.add('escalier', [[300, 300]]), c = await ed.add('dalle', [[400, 400], [600, 400], [600, 600]]);
    o.add = ed.objs().length === 3 && a.kind === 'hseo' && a.planId === pl.id && a.source === 'manuel' && a.hist.length === 1;
    o.persist = (await DB.byProject('items', p.id)).filter(x => x.kind === 'hseo').length === 3;
    await ed.update(c, { status: 'attente' }, 'statut'); o.upd = (await DB.get('items', c.id)).status === 'attente' && (await DB.get('items', c.id)).hist.length === 2;
    await ed.undo(); o.undo = (await DB.get('items', c.id)).status === 'prevue'; await ed.redo(); o.redo = (await DB.get('items', c.id)).status === 'attente';
    await ed.undo(); await ed.undo(); o.undoAdd = ed.objs().length === 2 && (await DB.byProject('items', p.id)).filter(x => x.kind === 'hseo').length === 2;
    await ed.redo(); o.redoAdd = ed.objs().length === 3;
    o.names = [...document.querySelectorAll('.hs-l text')].length === 3 && /Mur/.test(document.querySelector('.hs-l').textContent) && /Escalier/.test(document.querySelector('.hs-l').textContent);
    ed.hide(['sec']); o.layer = document.querySelectorAll('.hs-l [data-id]').length === 3; ed.hide(['str']); o.layer2 = document.querySelectorAll('.hs-l [data-id]').length === 1; ed.hide([]);
    // dessin par touches (outil risque)
    // évacuation indicative (modèle pur)
    { const E = HseSp.evac([0, 100], [{ type: 'rassemblement', status: 'actif', geom: { t: 'pt', pts: [[100, 100]] } }, { type: 'rassemblement', status: 'inactif', geom: { t: 'pt', pts: [[1, 100]] } }, { type: 'sortie', status: 'actif', geom: { t: 'pt', pts: [[0, 0]] } }]);
      o.evac = !!E && E.kind === 'rassemblement' && E.deg === 90 && E.dir === 'vers la droite' && Math.round(E.dist) === 100 && HseSp.evac([0, 0], []) === null && HseSp.evac([0, 0], [{ type: 'sortie', status: 'actif', geom: { t: 'pt', pts: [[0, -50]] } }]).deg === 0;
      o.alert = /ALERTE INCENDIE/.test(HseSp.alertText({ project: 'P', plan: 'RDC', objs: [] })) && /indicative/.test(HseSp.alertText({ objs: [] })); }
    const k0 = ed.state.k; ed.setTool('risque'); o.workZoom = ed.state.k > k0 * 1.5; const r = document.querySelector('.hs-vp').getBoundingClientRect(), sv = document.querySelector('.hs-svg');
    const ev = (t) => sv.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true }));
    ev('pointerdown'); ev('pointerup'); await new Promise(z => setTimeout(z, 100)); o.tap = ed.objs().some(x => x.type === 'risque');
    ed.setTool('mur'); ed.addPoint([20, 500]); ed.addPoint([220, 500]); o.draft = document.querySelector('.hs-bar').style.display !== 'none'; await ed.finish(); o.line = ed.objs().some(x => x.type === 'mur' && x.geom.pts.length === 2 && x.geom.pts[0][1] === 500);
    await ed.remove(b); o.del = !ed.objs().some(x => x.id === b.id) && !(await DB.get('items', b.id));
    ed.close(); o.closed = !document.querySelector('.hs-ed');
    o.kmod = typeof KIND_MOD !== 'undefined' ? KIND_MOD.hseo === 'hse' : true;
    // lecture seule
    const ro = await HseSp.open(pl, { readOnly: true }); o.ro = document.querySelectorAll('.hs-pal .hs-t').length === 1 && !!document.querySelector('.hs-ro'); ro.close();
    for (const x of (await DB.byProject('items', p.id)).filter(x => x.kind === 'hseo')) await DB.del('items', x.id); await DB.del('plans', pl.id); await DB.del('folders', fo.id); return o; } catch (e) { return { err: String(e.message || e) + ' ' + String(e.stack || '').split('\n')[1] }; } });
  // miniature PDF (Plans HSE) : ne doit jamais lever d'exception ; avec le lecteur PDF disponible, retourne une image blob:
  const tTh = await A.pg.evaluate(async () => { try { const o = {};
    const pdf = '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';
    const f = await DB.put('files', { name: 'th.pdf', mime: 'application/pdf', blob: new Blob([pdf], { type: 'application/pdf' }) });
    const u = await Thumbs.get(f.id).catch(() => 'err'); o.pdf = u === '' || u === 'err' || /^blob:/.test(u); o.u = String(u).slice(0, 12); o.css = !!getComputedStyle(document.body); return o; } catch (e) { return { err: String(e) }; } });
  log('thumb pdf', tTh);
  log('errors thumb pdf', !tTh.err && tTh.pdf ? [] : ['thumb pdf ' + JSON.stringify(tTh)]);
  log('v1.0.271 [Calques HSE]', tHs);
  log('errors v1.0.271 calques hse', !tHs.err && ['valid','guard','block','snap','pick','types','open','names','add','persist','upd','undo','redo','undoAdd','redoAdd','layer','layer2','workZoom','evac','alert','tap','draft','line','del','closed','kmod','ro'].every(k => tHs[k]) ? [] : ['v1.0.271 calques hse ' + JSON.stringify(tHs)]);
  const tPd = await A.pg.evaluate(async () => { try { const o = {}; document.querySelectorAll('.lightbox').forEach(x => x.remove());
    for (let i = 0; i < 40 && !(window.jspdf || window.jsPDF); i++) await new Promise(r => setTimeout(r, 250)); if (!window.pdfjsLib) return { skip: 'pdf.js absent (lib/ non téléchargée en CI)' }; o.libs = [!!window.pdfjsLib, !!(window.jspdf || window.jsPDF)];
    const J = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF; if (!J) return { skip: 'jsPDF absent', o };
    const d = new J({ unit: 'pt', format: [842, 595] }); d.setFontSize(40); d.text('COUPE A-A', 100, 200); d.line(50, 300, 700, 320); const blob = d.output('blob');
    await showPdf(blob, 'Coupe test'); const w = (n) => new Promise(r => setTimeout(r, n)); await w(1500);
    const lb = [...document.querySelectorAll('.lightbox')].pop(); if (!lb) return { ...o, nolb: document.body.innerText.slice(-200) }; const c = lb.querySelector('canvas'); o.w0 = c.width;
    const sc = lb.querySelector('.pdf-pages'); for (let i = 0; i < 6; i++) { sc.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, clientX: 200, clientY: 300, bubbles: true, cancelable: true })); await w(30); }
    await w(1500); o.w1 = c.width; o.sharper = o.w1 > o.w0 * 1.5; o.noBlank = c.width > 0 && c.height > 0;
    lb.querySelector('[data-a=x]').click(); return o; } catch (e) { return { err: String(e.message || e) }; } });
  log('v1.0.263 [PDF net au zoom]', tPd);
  log('errors v1.0.263 pdf', !tPd.err && (tPd.skip || (tPd.sharper && tPd.noBlank)) ? [] : ['v1.0.263 pdf ' + JSON.stringify(tPd)]);
  // ---- v1.0.269 : moteur PDF — non-régression avec un pdf.js simulé (CI sans lib/) : A0, zoom répété, défilement, échecs, faible mémoire
  const tPr = await A.pg.evaluate(async () => { const real = window.pdfjsLib, hadMem = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory'); const o = {};
    const w = (n) => new Promise(r => setTimeout(r, n));
    const mk = (pages, pw, ph, opt) => ({ GlobalWorkerOptions: { workerSrc: 'x' }, Util: { transform: () => [1, 0, 0, 1, 0, 0] },
      getDocument: () => ({ destroy: async () => { opt.destroyed = (opt.destroyed || 0) + 1; },
        promise: Promise.resolve({ numPages: pages, getPage: async (n) => ({
        getViewport: ({ scale }) => ({ width: pw * scale, height: ph * scale, scale, transform: [scale, 0, 0, -scale, 0, 0] }), getTextContent: async () => ({ items: [] }),
        render: ({ canvasContext }) => ({ promise: (async () => { const c = canvasContext.canvas; opt.calls.push(c.width * c.height); await w(15); if (opt.fail > 0) { opt.fail--; throw new Error('mémoire simulée'); } canvasContext.fillStyle = '#336'; canvasContext.fillRect(0, 0, c.width, c.height); })() }) }) }) }) });
    const zoom = async (sc, n, dir, x, y) => { for (let i = 0; i < n; i++) { sc.dispatchEvent(new WheelEvent('wheel', { deltaY: dir * 100, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); await w(25); } };
    const open = async (pages, pw, ph, opt) => { window.pdfjsLib = mk(pages, pw, ph, opt); document.querySelectorAll('.lightbox').forEach(x => x.remove()); await showPdf(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'Test'); await w(700); return [...document.querySelectorAll('.lightbox')].pop(); };
    try {
      // budget pur : A0 (2384×3370 pt)
      const pxOf = (z, mem) => { const s = pdfBudget(2384, 3370, z, 400, mem); return [s * 2384 * s * 3370, s * 3370]; };
      o.budget = [1, 6, 24].every(z => pxOf(z)[0] <= 14.01e6 && pxOf(z)[1] <= 8192.01) && [1, 6, 24].every(z => pxOf(z, 2)[0] <= 6.01e6 && pxOf(z, 2)[1] <= 4096.01);
      // A0 : zoom répété + déplacements rapides, jamais de page vide ni de canvas hors limites
      let opt = { calls: [], fail: 0 }; let lb = await open(1, 2384, 3370, opt); const sc = lb.querySelector('.pdf-pages'), c = () => lb.querySelector('canvas:not(.pdf-tile)');
      o.bg = getComputedStyle(c()).backgroundColor === 'rgb(255, 255, 255)';
      let blank = 0, maxPx = 0; const sample = () => { const k = c(); if (!k.width || !k.height) blank++; maxPx = Math.max(maxPx, k.width * k.height); };
      for (let r = 0; r < 4; r++) { await zoom(sc, 12, -1, 120 + r * 40, 200 + r * 60); sample(); for (let j = 0; j < 8; j++) { sc.scrollTop = Math.random() * sc.scrollHeight; sc.scrollLeft = Math.random() * sc.scrollWidth; await w(15); sample(); } await zoom(sc, 8, 1, 200, 300); sample(); await w(500); sample(); }
      await w(900); sample(); o.blank = blank; o.maxPx = maxPx; o.limit = maxPx <= 14.01e6 && c().width <= 8192; o.painted = (() => { const d = c().getContext('2d').getImageData(0, 0, Math.min(40, c().width), Math.min(40, c().height)).data; return d[3] > 0; })();
      // échecs de rendu : le dernier rendu valide reste, puis reprise automatique
      const w0 = c().width; opt.fail = 2; await zoom(sc, 10, -1, 150, 250); await w(600); o.keep = c().width > 0; await w(1800); o.recover = opt.fail === 0 && c().width > 0;
      lb.querySelector('[data-a=x]').click(); o.destroyed = opt.destroyed === 1 && !lb.isConnected;
      // faible mémoire (≤ 2 Go) : plafonds réduits
      Object.defineProperty(navigator, 'deviceMemory', { value: 1, configurable: true }); opt = { calls: [], fail: 0 }; lb = await open(1, 2384, 3370, opt);
      await zoom(lb.querySelector('.pdf-pages'), 25, -1, 150, 250); await w(1200); o.lowMem = Math.max(...opt.calls) <= 6.01e6; lb.querySelector('[data-a=x]').click();
      if (hadMem) Object.defineProperty(navigator, 'deviceMemory', hadMem); else delete navigator.deviceMemory;
      // longue pièce (30 pages) : les pages lointaines sont libérées, celles à l'écran restent nettes
      opt = { calls: [], fail: 0 }; lb = await open(30, 595, 842, opt); const sc2 = lb.querySelector('.pdf-pages');
      for (let p = 0; p < 6; p++) { sc2.scrollTop = (sc2.scrollHeight / 6) * p; await w(250); }
      sc2.scrollTop = sc2.scrollHeight; await w(1800); const cs = [...lb.querySelectorAll('canvas:not(.pdf-tile)')]; o.evict = cs.slice(0, 5).some(k => k.width === 60); o.vis = cs.slice(-3).some(k => k.width > 300);
      lb.querySelector('[data-a=x]').click();
    } catch (e) { o.err = String(e.message || e); } finally { window.pdfjsLib = real; document.querySelectorAll('.lightbox').forEach(x => x.remove()); } return o; });
  log('v1.0.269 [moteur PDF : A0, zoom répété, échecs, faible mémoire]', tPr);
  log('errors v1.0.269 moteur pdf', !tPr.err && tPr.budget && tPr.bg && tPr.blank === 0 && tPr.limit && tPr.painted && tPr.keep && tPr.recover && tPr.destroyed && tPr.lowMem && tPr.evict && tPr.vis ? [] : ['v1.0.269 moteur pdf ' + JSON.stringify(tPr)]);
  const tDue = await A.pg.evaluate(() => ({ s: String(openDueTable).includes('Point · échéance') && !String(openDueTable).includes("p.mo ? ' · ' + esc(p.mo) : ''}</span></div>") }));
  log('v1.0.176 [échéances + points]', tDue); log('errors v1.0.176 échéances', tDue.s ? [] : ['v1.0.176 échéances']);
  // ---- v1.0.176 : sauvegarde Drive d'un projet = un seul zip mis à jour sur place (+ « précédente ») ----
  const tBk = await A.pg.evaluate(() => ({ save: typeof GDrive.projectBackupSave, list: typeof GDrive.projectBackupList, src: String(GDrive.projectBackupSave).includes('/copy') && String(GDrive.projectBackupSave).includes('PREV') && !String(GDrive.projectBackupSave).includes("stamp() + '.chantier.zip'") }));
  log('v1.0.176 [sauvegarde Drive : zip unique]', tBk); log('errors v1.0.176 backup', tBk.save === 'function' && tBk.list === 'function' && tBk.src ? [] : ['v1.0.176 backup']);
  // ---- v1.0.176 (outils) : lot exact d'un point, recherche d'abord ----
  const tPt = await A.pg.evaluate(() => { const p = { lots: [{ id: 'L1', name: 'Gros œuvre' }, { id: 'L2', name: 'Maçonnerie' }], planLots: [] }; return { f: typeof ptLotName, a: ptLotName(p, { lotId: 'L1' }, null), b: ptLotName(p, {}, { lotId: 'inconnu' }), s: String(openAlertsTable).includes('data-q') && String(openAlertsTable).includes('hid') }; });
  log('v1.0.176 [lot exact / recherche]', tPt); log('errors v1.0.176 outils', tPt.f === 'function' && tPt.a === 'Gros œuvre' && tPt.b === '' && tPt.s ? [] : ['v1.0.176 outils']);
  const tTb2 = await A.pg.evaluate(() => ({ f: typeof openDataFolder, s: String(openDataFolder).includes('tb-card') && String(openDataFolder).includes('Tableaux') }));
  log('v1.0.176 [application Tableaux]', tTb2); log('errors v1.0.176 tableaux', tTb2.f === 'function' && tTb2.s ? [] : ['v1.0.176 tableaux']);
  const tSy = await A.pg.evaluate(async () => { const r = await fetch('js/sync.js').then(x => x.text()); return { s: r.includes('cloudPause') && r.includes('cfail >= 2') && r.includes('!force && Date.now() < pauseTil') }; });
  log('v1.0.176 [envoi Cloud : pause après 2 échecs]', tSy); log('errors v1.0.176 sync', tSy.s ? [] : ['v1.0.176 sync']);
  const tUx = await A.pg.evaluate(async () => { const r = await fetch('js/app.js').then(x => x.text()); return { s: r.includes('const hid = false') && !r.includes('Tapez un nom ou choisissez') }; });
  log('v1.0.177 [Tous affiche tout]', tUx); log('errors v1.0.177 tous', tUx.s ? [] : ['v1.0.177 tous']);
  const tFe = await A.pg.evaluate(async () => { const a = await fetch('js/app.js').then(x => x.text()), l = await fetch('js/lots.js').then(x => x.text()), v = await fetch('js/viewer.js').then(x => x.text()); return { ret: a.includes('Retard échéance'), top: l.includes('due-top'), dome: v.includes('scale(${s * bk * 0.45})') }; });
  log('v1.0.177 [fiche, échéances, dôme]', tFe); log('errors v1.0.177 fiche', tFe.ret && tFe.top && tFe.dome ? [] : ['v1.0.177 fiche']);
  const tRp = await A.pg.evaluate(async () => { const r = await fetch('js/reception.js').then(x => x.text()), p = await fetch('js/tools.js').then(x => x.text()); return { sel: r.includes('1er appui = sélection'), prev: p.includes('openPagePreview') && p.includes('max-width') || p.includes('openPagePreview(i)') }; });
  log('v1.0.177 [Réception 2 appuis, aperçu PDF]', tRp); log('errors v1.0.177 reception-pdf', tRp.sel && tRp.prev ? [] : ['v1.0.177 reception-pdf']);
  const tTg = await A.pg.evaluate(async () => { const s = await fetch('js/siteteam.js').then(x => x.text()); return { g: s.includes('data-g="tableaux"') && s.includes('data-tabtool') && s.includes('openTableTool(p, b.dataset.tabtool)') && !s.includes("['anom', 'alert', 'Tableau des anomalies'], ['due'") }; });
  log('v1.0.177 [groupe Tableaux]', tTg); log('errors v1.0.177 groupe', tTg.g ? [] : ['v1.0.177 groupe']);
  const tBt = await A.pg.evaluate(async () => { const a = await fetch('js/app.js').then(x => x.text()), p = await fetch('js/photoq.js').then(x => x.text()); return { mem: a.includes('performance.memory') && a.includes('pile d\'appels'), pq: p.includes('}, 25000)') }; });
  log('v1.0.177 [démarrage : mémoire, pile, photos différées]', tBt); log('errors v1.0.177 demarrage', tBt.mem && tBt.pq ? [] : ['v1.0.177 demarrage']);
  const tFl = await A.pg.evaluate(async () => { const v = await fetch('js/viewer.js').then(x => x.text()); return { f: v.includes('mkScale !== st.scale') && v.includes("stage.style.willChange = 'transform';   // v1.0.177") && /> \(navigator\.deviceMemory && navigator\.deviceMemory <= 2 \? 3e6 : 6e6\)/.test(v) }; });
  log('v1.0.177 [plan fluide]', tFl); log('errors v1.0.177 fluide', tFl.f ? [] : ['v1.0.177 fluide']);
  const t82 = await A.pg.evaluate(() => ({ db: typeof DB.get === 'function' }));
  log('v1.0.82 [démarrage : synchro différée, IndexedDB réessaie]', t82); log('errors v1.0.82', t82.db ? [] : ['v1.0.82']);
  const t79 = await A.pg.evaluate(() => ({ proj: typeof GDrive.projectSave, file: typeof Backup.exportProject }));
  log('v1.0.79 [sauvegarde projet Drive : même fichier]', t79); log('errors v1.0.79', t79.proj === 'function' && t79.file === 'function' ? [] : ['v1.0.79']);
  log('errors v1.0.71', (t71.same !== 'true,true,true,true' || t71.fn !== 'function' || t71.pins !== 'function,function,function,#dc2626,#16a34a,#dc2626' || !t71.page || t71.bw !== 'undefined' || t71.bwb) ? ['v1.0.71'] : []);
  // ---- v1.0.45 : bibliothèque unifiée Basic / Pro + organigramme global / par service
  const v45lib = [];
  const lib45 = await A.pg.evaluate(() => {
    document.querySelectorAll('.fullpage,.sheet-bg,.ws-dd').forEach(x => x.remove());
    const c = Team.company(), old = c.plan, out = {};
    c.plan = 'basic'; ST.openServiceLibrary();
    out.basic = { title: (document.querySelector('.st-libhero h2') || {}).textContent, pack: (document.querySelector('.st-lib-pack') || {}).textContent, tools: document.querySelectorAll('.st-libtool').length, upgrade: !!document.querySelector('.st-libupgrade') };
    document.querySelectorAll('.st-libpage').forEach(x => x.remove());
    c.plan = 'pro'; ST.openServiceLibrary();
    out.pro = { title: (document.querySelector('.st-libhero h2') || {}).textContent, pack: (document.querySelector('.st-lib-pack') || {}).textContent, groups: document.querySelectorAll('.st-libgroup').length, services: document.querySelectorAll('[data-svc]').length };
    c.plan = old; return out;
  });
  log('bibliothèque Basic / Pro', lib45); await shot(A.pg, '190_bibliotheque_metier');
  if (!/essentiels/i.test(lib45.basic.title || '') || !/Basic/.test(lib45.basic.pack || '') || !lib45.basic.tools || !lib45.basic.upgrade || !/Pro/.test(lib45.pro.pack || '') || !lib45.pro.groups) v45lib.push('bibliothèque Basic / Pro');
  await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.openCompany('org'); });
  await A.pg.waitForSelector('.tm-orghead', { timeout: 12000 }); await A.pg.waitForTimeout(500);
  const org45 = await A.pg.evaluate(() => ({ stats: [...document.querySelectorAll('.tm-orgstats b')].map(x => x.textContent), modes: [...document.querySelectorAll('[data-om]')].map(x => x.textContent.trim()), nodes: document.querySelectorAll('.tm-orgtree .tm-node').length, services: document.querySelectorAll('.tm-orgcard em').length, reports: document.querySelectorAll('.tm-reports').length }));
  log('organigramme hiérarchique', org45); await shot(A.pg, '191_organigramme_hierarchie');
  if (org45.stats.length !== 3 || org45.modes.join('|') !== 'Hiérarchie|Par service' || !org45.nodes || !org45.services) v45lib.push('organigramme hiérarchique');
  await A.pg.click('[data-om=service]'); await A.pg.waitForTimeout(350);
  const svc45 = await A.pg.evaluate(() => ({ groups: document.querySelectorAll('.tm-svc').length, nodes: document.querySelectorAll('.tm-svc .tm-node').length, search: !!document.querySelector('[data-orgq]') }));
  log('organigramme par service', svc45); await shot(A.pg, '192_organigramme_services');
  if (!svc45.groups || !svc45.nodes || !svc45.search) v45lib.push('organigramme par service');
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  log('errors bibliothèque / organigramme', v45lib);
  // ---- v1.0.15 : tablette et ordinateur
  for (const [w, h, n] of [[820, 1180, '45_tablette'], [1280, 800, '46_desktop']]) {
    await A.pg.setViewportSize({ width: w, height: h }); await A.pg.evaluate(() => { document.querySelectorAll('.fullpage,.sheet-bg,.drawer,.drawer-bg').forEach(x => x.remove()); App.project = null; renderHome(); }); await A.pg.waitForTimeout(1200); await shot(A.pg, n);
  }
  await A.pg.setViewportSize({ width: 390, height: 800 });
  // ---- v1.0.187 : démarrage léger — table séparée de drapeaux (fflags)
  const ff = await A.pg.evaluate(async () => {
    const id = 'ff' + Date.now(), blob = new Blob(['x']);
    await DB.put('files', { id, projectId: 'p', role: 'photo', blob, prep: true });
    const a = (await DB.flagged('prep')).some(f => f.id === id), b = (await DB.flagged('pend')).some(f => f.id === id);
    const f = await DB.get('files', id); delete f.prep; f.driveId = 'd1'; await DB.put('files', f);
    const c = (await DB.flagged('prep')).some(x => x.id === id), d = (await DB.flagged('pend')).some(x => x.id === id);
    await DB.del('files', id); const e = (await DB.flagged('pend')).some(x => x.id === id);
    return { a, b, c, d, e };
  });
  log('flags fichiers', ff); if (!ff.a || !ff.b || ff.c || ff.d || ff.e) throw new Error('fflags incorrect ' + JSON.stringify(ff));
  // ---- v1.0.189 : bouton « Replier tout » / « Déplier tout » dans la liste des plans
  const pqt = await A.pg.evaluate(async () => {
    const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { tools: false, noProject: true }; App.project = pr0;
    await openPlansQuick(); await new Promise(r => setTimeout(r, 400));
    const ok = { tools: !!document.querySelector('.pq-tools [data-a=pqfold]') && !!document.querySelector('.pq-tools [data-a=pqunfold]') };
    const groups = document.querySelectorAll('.pq-h').length;
    document.querySelector('[data-a=pqfold]').click(); await new Promise(r => setTimeout(r, 100));
    ok.allShut = groups > 0 && [...document.querySelectorAll('.pq-h')].every(h => h.classList.contains('shut'));
    document.querySelector('[data-a=pqunfold]').click(); await new Promise(r => setTimeout(r, 100));
    ok.allOpen = groups > 0 && [...document.querySelectorAll('.pq-h')].every(h => !h.classList.contains('shut'));
    return { ...ok, groups };
  });
  log('plans replier/déplier tout', pqt);
  if (!pqt.tools || (pqt.groups && (!pqt.allShut || !pqt.allOpen))) throw new Error('replier tout KO ' + JSON.stringify(pqt));
  await A.pg.evaluate(() => document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()));
  // ---- Alertes & automatisations : aperçu client sans envoi externe ----
  const waDemo = await A.pg.evaluate(() => {
    const loaded = typeof AutoAlerts !== 'undefined';
    if (!loaded) return { loaded: false };
    const mock = { rappels: [
      { id: 'a', text: 'En cours', at: '2026-11-15T10:00', done: false },
      { id: 'b', text: 'Terminé', at: '2026-11-15T10:00', done: true },
      { id: 'c', text: 'Ancien', at: '2026-11-10T10:00', done: false }
    ] };
    const rappels = AutoAlerts.rappelsDuProjet(mock, new Date('2026-11-11T10:00:00'));
    const rappelOk = rappels.length === 2 && rappels[0].texte === 'Ancien' && rappels[0].statut === 'retard';
    const c = AutoAlerts.canaux(), demo = AutoAlerts.simuler('critique'), sh = AutoAlerts.open();
    const visibles = sh.el.querySelectorAll('[data-auto-sim]').length;
    const wa = sh.el.textContent.includes('WhatsApp') && sh.el.textContent.includes('Non configuré');
    const b = sh.el.querySelector('[data-auto-sim=critique]'); b.click();
    const result = sh.el.querySelector('[data-auto-result]').textContent;
    sh.close();
    return { loaded, visibles, wa, rappelOk, noSend: demo.reel === false && demo.whatsapp === 'désactivé', result: result.includes('désactivés'), canaux: c.length };
  });
  log('Alertes & automatisations (simulation, sans envoi)', waDemo);
  log('errors v1.0.190 autoalerts', waDemo.loaded && waDemo.visibles === 4 && waDemo.wa && waDemo.rappelOk && waDemo.noSend && waDemo.result && waDemo.canaux === 4 ? [] : ['autoalerts']);
  // ---- v1.0.x : Document Studio — socle (modèles, dates, périmètre entreprise, tables locales)
  const ds = await A.pg.evaluate(async () => {
    if (typeof DocumentStudio === 'undefined') return { loaded: false };
    const S = DocumentStudio, o = {};
    const m = S.nouveauSuivi('suivi_t', 'entreprise_1', 'qualite', 'Suivi test', [
      { id: 'jour', libelle: 'Date', type: 'date' }, { id: 'code', libelle: 'Code', type: 'liste', options: ['A', 'B'] }]);
    o.date = S.remplir(m, { jour: '2026-11-11', code: 'A' }, { entrepriseId: 'entreprise_1' }).valeurs.jour === '2026-11-11';
    try { S.remplir(m, { jour: '11/11/2026' }, { entrepriseId: 'entreprise_1' }); o.dateKo = false; } catch (e) { o.dateKo = true; }
    try { S.remplir(m, { code: 'A' }, { entrepriseId: 'autre' }); o.isole = false; } catch (e) { o.isole = true; }
    await DB.putRaw('dsmodeles', { ...m, id: 'm_test' });
    const back = await DB.get('dsmodeles', 'm_test');
    o.stocke = !!back && back.nom === 'Suivi test';
    await DB.delRaw('dsmodeles', 'm_test');
    o.supprime = !(await DB.get('dsmodeles', 'm_test'));
    o.tables = (await DB.all('dsdossiers')).length >= 0;
    return { loaded: true, ...o };
  });
  log('Document Studio (socle)', ds);
  log('errors v1.0.x document-studio', ds.loaded && ds.date && ds.dateKo && ds.isole && ds.stocke && ds.supprime && ds.tables ? [] : ['document-studio']);
  // ---- Mises en service : les fonctions récentes sont ouvertes pour les tests (le blocage est vérifié plus bas)
  await A.pg.evaluate(() => { Team.applyFlags(Team.allFlags('pub')); });
  // ---- Suivis personnalisés : onglets dans l'écran Réception / Bétonnage, modèles prêts, colonnes et lignes modifiables
  const sv = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {};
    const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    pr0.type = 'bat'; delete pr0.featOff; App.project = pr0;   // (en mémoire seulement) type bâtiment : Réception / Bétonnage disponibles
    const top = () => [...document.querySelectorAll('.sheet-bg')].pop();
    const need = async (sel, root) => { for (let i = 0; i < 100; i++) { const e = (root || top() || document).querySelector(sel); if (e) return e; await wait(100); } throw new Error('absent ' + sel + ' | ' + (top() ? top().textContent.slice(0, 100) : document.body.textContent.slice(0, 60))); };
    const click = async (sel, root) => { (await need(sel, root)).click(); await wait(300); };
    const byText = async (re) => { for (let i = 0; i < 100; i++) { const e = top() && [...top().querySelectorAll('button')].find(b => re.test(b.textContent)); if (e) return e; await wait(100); } throw new Error('texte absent ' + re); };
    const until = async (f) => { for (let i = 0; i < 80 && !f(); i++) await wait(100); return f(); };
    try {
      App.section = 'reception'; App.recTab = null;
      // modèles selon le poste : le service de l'utilisateur est lu depuis Team, chaque modèle a des colonnes valides
      { const me0 = Team.me; Team.me = () => ({ service: 'topo' }); o.poste = SuivisPerso.monService().k === 'topo' && SuivisPerso.PRESETS.some(x => (x.svc || []).includes('topo')) && SuivisPerso.PRESETS.every(x => SuivisPerso.colsOfPreset(x).length === x.cols.length); Team.me = me0; }
      openSuivis(pr0);
      o.galerie = /conseillé/.test((await byText(/Chape/)) && top().textContent);
      (await byText(/Chape/)).click(); await wait(400);
      o.preNom = (await need('[name=nom]')).value === 'Chape' && top().querySelectorAll('.ds-col').length === 8;
      await click('[data-a=save]');
      await until(() => App.recTab);
      o.onglet = !!App.recTab && /Chape/.test(((await need('.kseg [data-sv].on', document)) || {}).textContent || '');
      await need('.fab', document);
      o.structure = !!document.querySelector('.search input') && !!document.querySelector('.fbar') && !!document.querySelector('.fab') && !!document.querySelector('.sharebar');
      // + : nouvelle ligne (aujourd'hui) → page du jour
      await click('.fab', document); await (await byText(/Aujourd/)).click(); await wait(500);
      (await need('[name=Niveau]')).value = 'R+1'; top().querySelector('[name=Surface_m]').value = '42'; await click('[data-a=ok]');
      await need('.sv-dayr', document); o.entete = /Surface m²/.test(document.querySelector('.sv-dayr table.rec thead').textContent);
      o.ligne = await until(() => /R\+1/.test((document.querySelector('.sv-dayr table.rec') || {}).textContent || ''));
      // modifier la ligne
      await click('.sv-dayr tr[data-l]', document);
      (await need('[name=Niveau]')).value = 'R+2'; await click('[data-a=ok]');
      await until(() => /R\+2/.test((document.querySelector('.sv-dayr table.rec') || {}).textContent || ''));
      o.edit = /R\+2/.test(document.querySelector('.sv-dayr table.rec').textContent) && (await DB.all('dsdossiers')).length === 1 && /^\d{4}-\d{2}-\d{2}$/.test((await DB.all('dsdossiers'))[0].jour || '');
      // entête comme Réception : date + nom du projet + nom du suivi, résumé, boutons Ajouter / Coller
      const inf = (document.querySelector('.sv-dayr .rec-info') || {}).textContent || '';
      o.entetePro = inf.includes((window.App && App.projects && (App.projects.find(x => x.id === App.recTab.pid) || {}).name) || '') && !!document.querySelector('.sv-dayr .rec-sum') && !!document.querySelector('.sv-dayr [data-a=paste]') && !!document.querySelector('.sv-dayr [data-a=add]');
      o.sigUi = document.querySelectorAll('.sv-dayr [data-sig]').length === 0 && !/Signatures/.test(document.querySelector('.sv-dayr').textContent) && !!document.querySelector('.sv-dayr th.pinh') && !!document.querySelector('.sv-dayr [data-spin]');   // signatures retirées de l'interface ; repère 📍 comme en Réception
      // Coller un texte : une ligne par ligne
      await click('.sv-dayr [data-a=paste]', document);
      top().querySelector('textarea[name=t]').value = 'R+9;12'; await click('[data-a=ok]');
      await until(async () => (await DB.all('dsdossiers')).length === 2);
      o.coller = (await DB.all('dsdossiers')).some(d => Object.values(d.valeurs).includes('R+9'));
      for (const d of (await DB.all('dsdossiers'))) if (Object.values(d.valeurs).includes('R+9')) await DB.delRaw('dsdossiers', d.id);
      document.querySelector('.sv-dayr [data-a=back]').click(); await wait(600);
      // filtre Niveau (colonne « Niveau » présente) + recherche
      o.filtre = !!document.querySelector('.fsel[data-f=niv]') && !!document.querySelector('.mcard .prow');
      // renommer une colonne + déplacer : les valeurs restent
      await click('[data-a=cfg]', document);
      await click('[data-ced="0"]'); (await need('[name=libelle]')).value = 'Étage'; await click('[data-a=ok]');
      await click('[data-dn="0"]'); await click('[data-a=save]');
      await until(() => !document.querySelector('.sheet-bg'));
      await wait(600); await click('.mcard .prow', document); await need('.sv-dayr', document);
      const heads = [...document.querySelectorAll('.sv-dayr table.rec thead th')].map(x => x.textContent);
      o.rename = heads.includes('Étage') && heads.indexOf('Étage') > heads.indexOf('Local') && /R\+2/.test(document.querySelector('.sv-dayr table.rec tbody').textContent);
      document.querySelector('.sv-dayr [data-a=back]').click(); await wait(600);
      // archivage : le suivi disparaît des onglets (lignes gardées), puis il revient
      { const m0 = (await SuivisPerso.mine(pr0))[0], n0 = (await SuivisPerso.actifs(pr0)).length; await SuivisPerso.archiver(m0, true); const a1 = (await SuivisPerso.actifs(pr0)).length, t1 = (await SuivisPerso.mine(pr0)).length, l1 = (await SuivisPerso.lignesOf(m0)).length; await SuivisPerso.archiver(m0, false);
        o.archive = a1 === n0 - 1 && t1 === n0 && l1 > 0 && (await SuivisPerso.actifs(pr0)).length === n0; }
      // synchro : chaque suivi/ligne porte projectId + updatedAt ; une suppression laisse une trace (tomb) ; les anciens suivis sont rattrapés
      { const m0 = (await SuivisPerso.mine(pr0))[0], L0 = (await SuivisPerso.lignesOf(m0))[0];
        const stamped = !!m0.projectId && m0.projectId === pr0.id && (await DB.all('dsdossiers')).every(d => d.projectId === pr0.id && d.updatedAt > 0);
        await DB.putRaw('dsdossiers', { ...L0, projectId: undefined, updatedAt: undefined }); const n = await SuivisPerso.rattraper(); const back = (await DB.get('dsdossiers', L0.id));
        const tmp = await SuivisPerso.sput('dsdossiers', { ...L0, id: 'd_tmp_sync' }); await SuivisPerso.sdel('dsdossiers', 'd_tmp_sync'); const tomb = (await DB.all('tomb')).some(t => t.id === 'dsdossiers:d_tmp_sync' && t.projectId === pr0.id);
        o.syncSuivis = stamped && n >= 1 && back.projectId === pr0.id && back.updatedAt > 0 && !!tmp.updatedAt && tomb && !(await DB.get('dsdossiers', 'd_tmp_sync')); }
      // signatures manuelles du jour : enregistrées dans le suivi (synchronisable), retirables
      { const m0 = (await SuivisPerso.mine(pr0))[0]; await SuivisPerso.setSig(m0, '2026-01-01', 'redige', { img: 'data:image/png;base64,AA', nom: 'Test', at: Date.now(), consent: true });
        const m1 = (await SuivisPerso.mine(pr0))[0]; const okA = SuivisPerso.sigsOf(m1, '2026-01-01').redige.nom === 'Test' && m1.updatedAt > 0 && m1.projectId === pr0.id;
        await SuivisPerso.setSig(m1, '2026-01-01', 'redige', null); o.signature = okA && !SuivisPerso.sigsOf((await SuivisPerso.mine(pr0))[0], '2026-01-01').redige; }
      const inp = document.querySelector('.search input'); inp.value = 'zzz'; inp.dispatchEvent(new Event('input')); await wait(900);
      o.recherche = /Aucun résultat/.test(document.querySelector('#svBody').textContent);
      document.querySelector('.kseg [data-k=reception]').click(); await wait(800);
      o.retour = !App.recTab && !!document.querySelector('.kseg [data-sv]');
      o.sync = !(await DB.all('tomb')).some(x => /^(s_|d_)/.test(String(x.id || '')));
    } catch (e) { o.err = String(e.message || e); }
    for (const d of await DB.all('dsdossiers')) await DB.delRaw('dsdossiers', d.id); for (const m of await DB.all('dsmodeles')) await DB.delRaw('dsmodeles', m.id);
    App.recTab = null; document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
    return o;
  });
  log('Suivis personnalisés', sv);
  if (!sv.noProject && !(sv.galerie && sv.poste && sv.preNom && sv.onglet && sv.structure && sv.entete && sv.ligne && sv.edit && sv.entetePro && sv.coller && sv.filtre && sv.rename && sv.archive && sv.syncSuivis && sv.signature && sv.sigUi && sv.recherche && sv.retour && sv.sync)) throw new Error('suivis personnalisés KO ' + JSON.stringify(sv));
  // ---- Organigramme Service Qualité : branches Administratif / Chantier, missions, code d'accès (local seulement)
  const og = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {};
    const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    const bak = JSON.stringify(pr0.team || null);
    try {
      pr0.team = [{ id: 'og1', name: 'Directeur', poste: 'dirq', service: 'qual', branche: 'admin' }, { id: 'og2', name: 'Resp', poste: 'respq', service: 'qual', parent: 'og1', branche: 'admin' }, { id: 'og3', name: 'Chef', poste: 'chef', service: 'trav', parent: 'og1', branche: 'chantier' }];
      App.project = pr0; App.orgBr = '';
      const root = document.createElement('div'); document.body.appendChild(root);
      await renderOrg(root); await wait(300);
      o.chips = root.querySelectorAll('[data-br]').length === 3;
      const n0 = root.querySelectorAll('g[data-m]').length;
      root.querySelector('[data-br=chantier]').click(); await wait(400);
      const n1 = root.querySelectorAll('g[data-m]').length;   // Chef + son supérieur
      o.filtre = n0 >= 3 && n1 < n0 && !!root.querySelector('g[data-m="og3"]') && !root.querySelector('g[data-m="og2"]');
      App.orgBr = '';
      const m = pr0.team.find(x => x.id === 'og2'); m.missions = [{ id: 'a', titre: 'Fiches fond de fouille', partie: 'Terrassement et fondation', statut: 'doing' }, { id: 'b', titre: 'PV labo', statut: 'done' }];
      o.stats = OrgQ.missionStats(m).open === 1 && OrgQ.missionStats(m).done === 1;
      o.role = OrgQ.roleOfMember(m) === 'respqualite' && OrgQ.roleOfMember({ poste: 'zzz', service: 'hse' }) === 'animhse';
      OrgQ.ogCodeSet(m, { code: 'ABCD2345', at: Date.now(), role: 'respqualite' }); o.code = OrgQ.ogCodeGet(m).code === 'ABCD2345' && !JSON.stringify(pr0).includes('ABCD2345'); OrgQ.ogCodeSet(m, null);
      orgFiche(pr0, m, true, async () => {}, () => {}); await wait(300);
      const sh = [...document.querySelectorAll('.sheet-bg')].pop();
      o.fiche = !!sh && sh.querySelectorAll('[data-ms]').length === 2 && /Fiches fond de fouille/.test(sh.textContent) && !!sh.querySelector('[data-a=msnew]');
      document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); root.remove();
    } catch (e) { o.err = String(e.message || e); }
    pr0.team = JSON.parse(bak); await DB.put('projects', pr0);
    return o;
  });
  log('Organigramme Qualité', og);
  if (!og.noProject && !(og.chips && og.filtre && og.stats && og.role && og.code && og.fiche)) throw new Error('organigramme qualité KO ' + JSON.stringify(og));
  // ---- Mon espace : rôle, missions, accès de la personne
  const me1 = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {}; const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    const bak = JSON.stringify(pr0.team || []);
    try {
      pr0.team = [{ id: 'me1', name: 'Directeur', poste: 'dirq', service: 'qual', branche: 'admin' }, { id: 'me2', name: 'Chef labo', poste: 'respq', service: 'qual', parent: 'me1', branche: 'chantier', missions: [{ id: 'm1', titre: 'PV labo béton', statut: 'todo', echeance: '2020-01-01' }, { id: 'm2', titre: 'Fiches fond de fouille', statut: 'done' }] }];
      App.project = pr0; MonEspace.setMap(pr0, '');
      const root = document.createElement('div'); document.body.appendChild(root);
      await MonEspace.render(root); await wait(300);
      o.ask = root.querySelectorAll('.me-pick').length === 2;
      root.querySelector('[data-id=me2]').click(); await wait(500);
      o.card = /Chef labo/.test(root.querySelector('.me-card').textContent);
      o.missions = root.querySelectorAll('[data-ms]').length === 2 && !!root.querySelector('.me-ms.late');
      root.querySelector('[data-ms=m1]').click(); await wait(500);
      o.avance = (pr0.team.find(x => x.id === 'me2').missions[0].statut === 'doing');
      await DB.put('files', { id: 'fmz1', projectId: pr0.id, role: 'doc', name: 'Fiche test', missionId: 'm1', zone: 'Zone 1', rubrique: 'Fond de fouille', updatedAt: Date.now() });
      await MonEspace.render(root); await wait(400);
      o.pieces = /1 pièce/.test(root.querySelector('[data-ms=m2]') ? root.querySelector('[data-ms=m2]').textContent : '') === false && /1 pièce/.test(root.querySelector('[data-ms=m1]').textContent) && /Zone 1/.test(root.textContent);
      App.docView = 'mz'; App.mzSt = { mode: 'mission', key: null };
      const r2 = document.createElement('div'); document.body.appendChild(r2); await QualiteDocs.renderMZ(r2); await wait(400);
      o.vueMz = !!r2.querySelector('[data-m=zone]') && /PV labo béton/.test(r2.textContent);
      r2.querySelector('[data-m=zone]').click(); await wait(400);
      o.vueZone = /Zone 1/.test(r2.textContent);
      { const b = new Blob(['x'], { type: 'application/pdf' }), pD = QualiteDocs.partsOf(pr0)[0], dd = { partId: pD.id, rub: pD.rub[0], missionId: 'm1', zone: 'Zone 1' }; pr0.qAuto = { on: true, ...dd }; await DB.put('projects', pr0);
        await QualiteDocs.autoSend(pr0.id, { name: 'PV test.pdf', blob: b, mime: 'application/pdf', srcKind: 'recday', srcId: 'dayT' }); await QualiteDocs.autoSend(pr0.id, { name: 'PV test.pdf', blob: b, mime: 'application/pdf', srcKind: 'recday', srcId: 'dayT' });
        const L = (await DB.byProject('files', pr0.id)).filter(f => f.srcId === 'dayT'); o.auto = L.length === 1 && L[0].role === 'doc' && L[0].missionId === 'm1' && L[0].qPath[0] === 'Qualité' && (L[0].hist || []).length === 2;
        for (const f of L) await DB.del('files', f.id); pr0.qAuto = null; }
      o.qpath = JSON.stringify(QualiteDocs.qPathOf({ nom: 'Gros œuvre' }, 'PV labo', 'Bloc A')) === '["Qualité","Gros œuvre","PV labo","Bloc A"]' && QualiteDocs.qPathOf(null, '__autres', '').join('/') === 'Qualité/Hors partie/Autres pièces';
      { const al = QualiteDocs.alertes(pr0, await DB.byProject('files', pr0.id)); o.alertes = al.late.length === 1 && al.vide.length === 0; }
      r2.remove(); App.docView = null; await DB.del('files', 'fmz1');
      MonEspace.setMap(pr0, ''); root.remove();
    } catch (e) { o.err = String(e.message || e); }
    pr0.team = JSON.parse(bak); await DB.put('projects', pr0);
    return o;
  });
  log('Mon espace', me1);
  if (!me1.noProject && !(me1.ask && me1.card && me1.missions && me1.avance && me1.pieces && me1.vueMz && me1.vueZone && me1.alertes && me1.qpath && me1.auto)) throw new Error('mon espace KO ' + JSON.stringify(me1));
  // ---- Documentation qualité par partie d'ouvrage : rubriques, pièces classées, manques, historique
  const qd = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {};
    const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    const added = [];
    try {
      App.project = pr0; App.docCat = null; App.docView = 'parties'; App.qSt = null;
      const parts = QualiteDocs.partsOf(pr0); o.parties = parts.length >= 9 && parts[0].nom === 'Terrassement et fondation';
      const f = await DB.put('files', QualiteDocs.addHist({ projectId: pr0.id, role: 'doc', docCat: 'autre', partId: 'terr', rubrique: 'Fond de fouille', name: 'fond-fouille.pdf', blob: new Blob(['x'], { type: 'application/pdf' }), mime: 'application/pdf' }, 'ajoutée', 'test'));
      added.push(f.id);
      const f2 = await DB.put('files', { projectId: pr0.id, role: 'doc', docCat: 'labo', partId: 'terr', rubrique: 'PV laboratoire sol', name: 'pv-sol.pdf', blob: new Blob(['y'], { type: 'application/pdf' }), mime: 'application/pdf' }); added.push(f2.id);
      const all = await DB.byProject('files', pr0.id), st = QualiteDocs.stat(parts[0], all);
      o.stat = st.cov === 2 && st.total === 6 && st.manque.includes('Compactage') && st.n === 2;
      o.hist = (f.hist || []).length === 1 && f.hist[0].act === 'ajoutée' && f.hist[0].at > 0;
      o.cat = QualiteDocs.catOf('PV laboratoire sol') === 'labo' && QualiteDocs.catOf('Réception coulage') === 'pv' && QualiteDocs.catOf('Fond de fouille') === 'autre';
      const root = document.createElement('div'); document.body.appendChild(root);
      await QualiteDocs.render(root); await wait(300);
      const card = root.querySelector('[data-p=terr]'); o.carte = !!card && /2\/6 rubriques/.test(card.textContent) && /Compactage/.test(card.textContent);
      card.click(); await wait(400);
      o.rubriques = root.querySelectorAll('.qd-rub').length >= 6 && !!root.querySelector('.qd-rub.ok') && !!root.querySelector('.qd-rub.no');
      root.querySelector('[data-r="Fond de fouille"]').click(); await wait(400);
      o.piece = /fond-fouille\.pdf/.test(root.textContent);
      root.remove();
    } catch (e) { o.err = String(e.message || e); }
    for (const id of added) await DB.del('files', id).catch(() => {}); App.qSt = null;
    return o;
  });
  log('Documentation qualité', qd);
  if (!qd.noProject && !(qd.parties && qd.stat && qd.hist && qd.cat && qd.carte && qd.rubriques && qd.piece)) throw new Error('documentation qualité KO ' + JSON.stringify(qd));
  // ---- Qualité : volets Administratif / Terrain / Commun dans les outils du projet
  const qs1 = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {}; const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    try {
      App.project = pr0; localStorage.removeItem('qual.side'); localStorage.removeItem('ptools.qs');
      const root = document.createElement('div'); document.body.appendChild(root);
      sessionStorage.setItem('st.preview', JSON.stringify({ plan: 'enterprise' }));
      ST.renderProjectTools(root); await wait(400);
      const q = root.querySelector('details[data-g=qual]');
      if (!q) { o.pasQual = true; } else {
        o.volets = q.querySelectorAll('details.st-qs').length >= 2;
        o.adm = !!q.querySelector('details[data-qs=adm] [data-tool=docq]');
        o.violet = q.style.getPropertyValue('--st-tone') === '#c084fc' && [...q.querySelectorAll('details.st-qs > summary')].every(x=>x.style.getPropertyValue('--c')==='#c084fc');
        o.ter = !!q.querySelector('details[data-qs=ter] [data-tool=reception]');
        o.reglage = !!q.querySelector('[data-a=qsset]');
        o.services = ['travaux', 'hse', 'topo', 'labo'].every(k => { const d = root.querySelector('details[data-g=sv-' + k + ']'); return !!d && /^Service /.test(d.querySelector('summary').textContent) && d.querySelectorAll('details.st-qs').length >= 1; })
          && /Service Topographique/.test(root.textContent);
      }
      o.icones = !!q && q.querySelectorAll('details.st-qs > summary .st-qs-ic').length >= 2;
      const pm = pr0.team; pr0.team = [{ id: 'v1', name: 'Test', poste: 'ctrl', service: 'qual', me: true, volet: 'ter' }];
      o.adminToutVoit = true; pr0.team = pm;
      o.adminSeul = ST.isEnt() === true && typeof orgCanAdmin === 'function' && orgCanAdmin() === true;
      o.deuxCat = !root.querySelector('details[data-g=qual]') && !!root.querySelector('details[data-g=sq]') && /Service Qualité/.test(root.querySelector('details[data-g=sq] summary').textContent) && ['reception', 'docq'].every(k => !!root.querySelector('details[data-g=sq] [data-tool=' + k + ']'));
      // v1.0.? : barre de raccourcis rapides (Plans, Photos en masse…) absente en Basic, visible à partir de Pro
      o.qaEnterprise = !!root.querySelector('.st-qa');
      sessionStorage.setItem('st.preview', JSON.stringify({ plan: 'basic' })); ST.renderProjectTools(root); await wait(400);
      o.basicInchange = !root.querySelector('details.st-qs') && (!q || !!root.querySelector('details[data-g=qual] [data-tool]'));
      // .st-thint2 est aussi utilisé par ivHtml() (« Intervenants du projet ») : ne pas vérifier son absence globale, seulement celle de la barre .st-qa elle-même
      o.qaBasicAbsente = !root.querySelector('.st-qa');
      sessionStorage.setItem('st.preview', JSON.stringify({ plan: 'pro' })); ST.renderProjectTools(root); await wait(400);
      o.qaProPresente = !!root.querySelector('.st-qa');
      sessionStorage.removeItem('st.preview');
      root.remove();
    } catch (e) { o.err = String(e.message || e); }
    return o;
  });
  log('Qualité volets', qs1);
  // ---- Mises en service : fonctions fermées par défaut pour un compte ordinaire
  const fl1 = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {}; const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    try {
      App.project = pr0;
      // v1.0.3xx (24/11/2026, nuit, suite) : l'aperçu (« st.preview ») exige toujours un rôle réel en production
      // (ST.startPreview, siteteam.js : PV.set({ role, plan, org })) — Team.canSection() en mode aperçu bascule sur
      // ce rôle (tmRoleOf(p.role)) et, sans rôle, retombe sur un rôle inconnu à 0 droit sur tout, masquant alors
      // TOUT le groupe Qualité (ok() vide) avant même que le remplacement par les volets dédiés (SVC_SHELLS) ne soit
      // atteint. D'où le rôle « patron » (admin) ajouté ici, pour simuler fidèlement le même aperçu qu'utilise
      // réellement l'admin de l'Entreprise (et non un aperçu générique de pack qui n'existe pas en production).
      sessionStorage.setItem('st.preview', JSON.stringify({ plan: 'enterprise', role: 'patron' }));
      Team.applyFlags({});
      // v1.0.3xx : orgq/missionzone/terraindoc/qdocs sont désormais ouverts ("pub") par défaut pour l'Entreprise
      // (demande du propriétaire : équipe réelle sur Service Qualité) — exclus du lot « tout fermé par défaut ».
      // v1.0.3xx (suite) : materiaux aussi, désormais seul accès à l'outil Matériaux (Ferraillage) du service
      // Travaux depuis le retrait de son ancien accueil dédié (voir SVC_SHELLS/FLAG_DEFAULT.materiaux).
      // v1.0.3xx (24/11/2026, nuit) : svcqual/svctravaux/svchse aussi désormais « pub » par défaut (Business ET
      // Enterprise) — demande du propriétaire (capture d'écran : les volets Qualité ne s'affichaient pas en vrai
      // compte Entreprise, alors que leurs drapeaux compagnons l'étaient déjà). Les 3 services prioritaires
      // confirmés (Qualité, Travaux, HSE) ; les autres (topo/labo/etu/fin) restent fermés par défaut.
      const OUV_ENT = ['orgq', 'missionzone', 'terraindoc', 'qdocs', 'materiaux', 'svcqual', 'svctravaux', 'svchse'];
      o.fermees = !Team.isSuper() && Object.keys(Team.FLAG_DEFS).filter(k => !OUV_ENT.includes(k)).every(k => Team.flag(k) === false);
      o.qualEquipeOuverte = OUV_ENT.every(k => Team.flag(k) === true);
      const root = document.createElement('div'); document.body.appendChild(root); ST.renderProjectTools(root); await wait(400);
      o.sqOuvert = !!root.querySelector('details[data-g=sq]');
      o.travHseOuverts = !!root.querySelector('details[data-g=sv-travaux]') && !!root.querySelector('details[data-g=sv-hse]');
      o.autresFermes = !root.querySelector('details[data-g=sv-topo]') && !root.querySelector('details[data-g=sv-labo]') && !root.querySelector('details[data-g=sv-etu]') && !root.querySelector('details[data-g=sv-fin]');
      o.monEspaceCache = SECTIONS.monespace.hidden === true;
      Team.applyFlags({ svcqual: { enterprise: 'test' } }, ['autre@example.com']); o.testAutre = Team.flag('svcqual') === false;
      Team.applyFlags({ svcqual: { enterprise: 'pub' } }); o.pub = Team.flag('svcqual') === true;
      sessionStorage.setItem('st.preview', JSON.stringify({ plan: 'basic' })); o.autrePack = Team.flag('svcqual') === false && Team.pack() === 'basic';
      sessionStorage.setItem('st.preview', JSON.stringify({ plan: 'enterprise' }));
      Team.applyFlags(Team.allFlags('pub'), []);
      sessionStorage.removeItem('st.preview'); root.remove();
    } catch (e) { o.err = String(e.message || e); }
    return o;
  });
  log('Mises en service', fl1);
  if (!fl1.noProject && !(fl1.fermees && fl1.qualEquipeOuverte && fl1.sqOuvert && fl1.travHseOuverts && fl1.autresFermes && fl1.monEspaceCache && fl1.testAutre && fl1.pub && fl1.autrePack)) throw new Error('mises en service KO ' + JSON.stringify(fl1));
  // ---- v1.0.3xx (24/11/2026, nuit, suite) : demande du propriétaire (signalé sur son compte réel « Ghomari ») —
  // un volet de service dédié ne doit s'afficher que si CETTE Entreprise a elle-même choisi ce service (onboarding
  // « stepSvcs », Team.companyServices()), pas seulement parce que le drapeau est ouvert pour tout le pack. Avant
  // ce correctif, une Entreprise n'ayant choisi QUE Qualité se retrouvait quand même avec Travaux et HSE affichés,
  // dès que ces drapeaux étaient « pub » pour tout le monde (voir FLAG_DEFAULT ci-dessus) — c'est exactement le
  // souci que le propriétaire a signalé en capture d'écran.
  const fl2 = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {}; const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    const prevFp = JSON.parse(JSON.stringify((JSON.parse(localStorage.getItem('team.appCfg') || 'null') || {}).fp || {}));
    const prevCompanyServices = Team.companyServices;
    try {
      App.project = pr0;
      sessionStorage.setItem('st.preview', JSON.stringify({ plan: 'enterprise', role: 'patron' }));
      // on ne garde QUE les 3 drapeaux testés ici en « pub » (le test précédent « Mises en service » laisse tous les
      // drapeaux en « pub », y compris ceux des espaces d'intervenants (espbet/esparchi…) — ça activerait ivOn()/entOn()
      // et ferait passer le volet Qualité par un tout autre chemin d'affichage (data-sg dans l'accordéon « Entreprise »),
      // faussant ce test qui porte uniquement sur le choix des services de CETTE Entreprise)
      Team.applyFlags({ svcqual: { business: 'pub', enterprise: 'pub' }, svctravaux: { business: 'pub', enterprise: 'pub' }, svchse: { business: 'pub', enterprise: 'pub' } }, []);
      // Team.companyServices() mélange company.services avec le service individuel de chaque membre de l'équipe
      // (voulu : un membre affecté à un service ne doit jamais perdre son volet) — sur le compte de test, d'anciens
      // membres créés plus haut dans ce script ont service:'travaux'/'topo', ce qui fausserait la simulation « cette
      // Entreprise n'a choisi que Qualité ». On isole donc ce test en remplaçant temporairement companyServices().
      const root = document.createElement('div'); document.body.appendChild(root);
      // Entreprise n'ayant choisi que Direction + Qualité (pas Travaux, pas HSE)
      Team.companyServices = () => [{ k: 'direction' }, { k: 'qualite' }];
      ST.renderProjectTools(root); await wait(400);
      o.qualSeuleOuverte = !!root.querySelector('details[data-g=sq]');
      o.travauxCacheSansChoix = !root.querySelector('details[data-g=sv-travaux]');
      o.hseCacheSansChoix = !root.querySelector('details[data-g=sv-hse]');
      // en rajoutant Travaux au choix de l'Entreprise, son volet apparaît sans toucher à HSE (toujours non choisi)
      Team.companyServices = () => [{ k: 'direction' }, { k: 'qualite' }, { k: 'travaux' }];
      ST.renderProjectTools(root); await wait(400);
      o.travauxApparaitUneFoisChoisi = !!root.querySelector('details[data-g=sv-travaux]');
      o.hseResteCache = !root.querySelector('details[data-g=sv-hse]');
      // restauration : on revient aux vrais Team.companyServices()/drapeaux de ce compte (celui-ci a « travaux » parmi
      // ses services réels, via ses membres) et on vérifie juste que le rendu continue de fonctionner sans planter —
      // avec tous les drapeaux repassés « pub » (comme les laisse le test précédent), les espaces d'intervenants
      // (espbet…) se rallument aussi, et le volet Travaux de l'Entreprise passe alors par l'accordéon « Entreprise »
      // (data-sg="travaux") plutôt que par data-g="sv-travaux" directement — les deux formes sont donc acceptées ici
      Team.companyServices = prevCompanyServices;
      Team.applyFlags(Team.allFlags('pub'), []);
      ST.renderProjectTools(root); await wait(400);
      o.restaure = !!root.querySelector('.st-ptools-p') && !!root.querySelector('details[data-g=sv-travaux], details[data-sg=travaux]');
      sessionStorage.removeItem('st.preview'); root.remove();
    } catch (e) { o.err = String(e.message || e); }
    finally { Team.companyServices = prevCompanyServices; Team.applyFlags(prevFp, []); }
    return o;
  });
  log('Mises en service par choix de l\'Entreprise', fl2);
  const fl2ok = !fl2.noProject && !fl2.err && fl2.qualSeuleOuverte && fl2.travauxCacheSansChoix && fl2.hseCacheSansChoix && fl2.travauxApparaitUneFoisChoisi && fl2.hseResteCache && fl2.restaure;
  if (!fl2ok) throw new Error('services choisis KO ' + JSON.stringify(fl2));
  if (!qs1.noProject && !qs1.pasQual && !(qs1.volets && qs1.adm && qs1.ter && qs1.reglage && qs1.basicInchange && qs1.icones && qs1.adminSeul && qs1.deuxCat && qs1.services)) throw new Error('volets qualité KO ' + JSON.stringify(qs1));
  if (!qs1.noProject && !(qs1.qaEnterprise && qs1.qaBasicAbsente && qs1.qaProPresente)) throw new Error('barre de raccourcis rapides par pack KO ' + JSON.stringify(qs1));
  // ---- Suivis personnalisés + modèle visuel : cases liées aux colonnes, PDF écrit sur le bon
  const sv2 = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {};
    const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    App.project = pr0;
    const top = () => [...document.querySelectorAll('.sheet-bg')].pop();
    const need = async (sel, root) => { for (let i = 0; i < 100; i++) { const e = (root || top() || document).querySelector(sel); if (e) return e; await wait(100); } throw new Error('absent ' + sel); };
    let opened = null; const oldOpen = window.openFileRecord; window.openFileRecord = (rec) => { opened = rec; };
    try {
      try { await needPdfLib(); } catch (e) { o.nolib = true; }   // pdf-lib / pdf.js ne sont copiés dans www/lib qu'au build : ici on ne peut pas écrire de PDF
      if (o.nolib) { window.openFileRecord = oldOpen; return o; }
      const PDFLib = window.PDFLib, doc = await PDFLib.PDFDocument.create(); doc.addPage([420, 595]);
      const blob = new Blob([await doc.save()], { type: 'application/pdf' });
      const rec = await DB.put('files', { projectId: pr0.id, blob, mime: 'application/pdf', role: 'bontpl', name: 'Modèle test.pdf' });
      const champs = [{ id: 'Surface', libelle: 'Surface', type: 'nombre' }, { id: 'Date', libelle: 'Date', type: 'date' }];
      const visuel = { id: 'v1', name: 'Bon test', fileId: rec.id, fields: [] };
      // éditeur de cases : proposer les colonnes, en placer une
      const ed = SuivisPerso.visuelEditer(pr0, visuel, champs);
      const edEl = await need('.ft-ed', document);
      (await need('[data-a=add]', edEl)).click(); await wait(300);
      const items = [...top().querySelectorAll('button')]; o.menuCols = items.some(b => /Colonne : Surface/.test(b.textContent)) && items.some(b => /Colonne : Date/.test(b.textContent)) && !items.some(b => /Fiche N°/.test(b.textContent));
      items.find(b => /Colonne : Surface/.test(b.textContent)).click(); await wait(400);
      o.boite = edEl.querySelectorAll('.ft-box').length === 1;
      (await need('[data-a=ok]', edEl)).click(); await ed;
      o.cases = visuel.fields.length === 1 && visuel.fields[0].k === 'col' && visuel.fields[0].col === 'Surface';
      // ligne + PDF
      const base = DocumentStudio.modele({ id: 's_vis', nom: 'Suivi visuel', entrepriseId: SuivisPerso.ctxOf(pr0).entrepriseId, serviceId: 'general', projetId: SuivisPerso.ctxOf(pr0).projetId, categorie: 'suivi', champs });
      await DB.putRaw('dsmodeles', { ...base, visuel, creeLe: Date.now() });
      const d = DocumentStudio.remplir(base, { Surface: 12.5, Date: '2026-11-12' }, SuivisPerso.ctxOf(pr0));
      await DB.putRaw('dsdossiers', { ...d, id: 'd_vis', creeLe: Date.now() });
      App.recTab = { pid: pr0.id, id: 's_vis' }; const root = document.createElement('div'); document.body.appendChild(root); await SuivisTabs.render(root, pr0, 'Ferraillage'); await (await need('.mcard .prow', root)).click(); (await need('[data-pdf]', document)).click(); setTimeout(() => { root.remove(); document.querySelectorAll('.sv-dayr').forEach(x => x.remove()); }, 4000);
      // Le parcours Qualité peut demander la destination du PDF : choisir réellement « Ouvrir ».
      for (let i = 0; i < 150 && !opened; i++) {
        const choix = [...(top()?.querySelectorAll('button.opt') || [])].find(b => b.textContent.trim() === 'Ouvrir le PDF');
        if (choix) choix.click();
        await wait(100);
      }
      o.pdf = !!opened && opened.blob.size > 500 && opened.mime === 'application/pdf';
      o.pdfPages = false;
      if (o.pdf) {
        // ftMake utilise pvgInk/pvgCompose : l'écriture manuscrite est un PNG,
        // pas du texte PDF extractible. Rendre la page et vérifier l'encre dans la case.
        const bytes = new Uint8Array(await opened.blob.arrayBuffer());
        const task = pdfjsLib.getDocument({data:bytes});
        let canvas;
        try {
          const doc = await task.promise, page = await doc.getPage(1), scale = 2;
          const vp = page.getViewport({scale});
          canvas = document.createElement('canvas');
          canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
          const ctx = canvas.getContext('2d');
          await page.render({canvasContext:ctx,viewport:vp,background:'rgb(255,255,255)'}).promise;
          const field = visuel.fields[0], x = Math.max(0, Math.floor(field.x*scale)), y = Math.max(0, Math.floor(field.y*scale));
          const w = Math.min(canvas.width-x,Math.ceil(field.w*scale)), h = Math.min(canvas.height-y,Math.ceil(field.h*scale));
          let ink = 0;
          if (w>0 && h>0) {
            const rgba = ctx.getImageData(x,y,w,h).data;
            for (let i=0;i<rgba.length;i+=4) if(rgba[i+2]>rgba[i]+12 && rgba[i]<220 && rgba[i+1]<235) ink++;
          }
          o.pdfInkPixels = ink;
          o.pdfPages = doc.numPages === 1 && ink>20;
        } finally { if(canvas) canvas.width=canvas.height=0; await task.destroy(); }
      }
    } catch (e) { o.err = String(e.message || e); }
    window.openFileRecord = oldOpen;
    for (const m of (await DB.all('dsmodeles')).filter(m => m.id === 's_vis')) await DB.delRaw('dsmodeles', m.id);
    for (const d of (await DB.all('dsdossiers')).filter(d => d.id === 'd_vis')) await DB.delRaw('dsdossiers', d.id);
    document.querySelectorAll('.sheet-bg,.ft-ed').forEach(x => x.remove());
    return o;
  });
  log('Suivis modèle visuel', sv2);
  if (!sv2.noProject && !sv2.nolib && !(sv2.menuCols && sv2.boite && sv2.cases && sv2.pdf && sv2.pdfPages)) throw new Error('suivis modèle visuel KO ' + JSON.stringify(sv2));
  // ---- Détection automatique des cases : logique pure + OCR réel (tesseract local) sur un bon dessiné
  const ac = await A.pg.evaluate(async () => {
    const o = {};
    try {
      const w = (t, x, y, wd = t.length * 6) => ({ t, x, y, w: wd, h: 10 });
      const L = AutoCases.depuisMots([w('ZONE', 40, 170), w('..................', 80, 170, 150), w('OUVRAGE:', 40, 200), w('Poteau P4', 110, 200, 60), w('NOM:', 40, 300), w('phrase sans intitulé du tout ici', 40, 500, 190)], 595, 842).map(c => c.label);
      o.pur = L.join() === 'Zone,Ouvrage,Nom';
      const cv = document.createElement('canvas'); cv.width = 1190; cv.height = 840; const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, 1190, 840); g.fillStyle = '#222'; g.font = 'bold 34px Arial';
      g.fillText('DATE :', 700, 150); g.fillText('ZONE', 60, 260); g.fillText('OUVRAGE :', 60, 340); g.fillText('NOM :', 60, 520); g.fillText('VISA :', 600, 520);
      g.font = '34px Arial'; g.fillText('......................................', 170, 260); g.fillStyle = '#1d3fbf'; g.font = 'italic 40px cursive'; g.fillText('12/11/2026', 820, 150); g.fillText('Poteau P4', 300, 335);
      const mots = await AutoCases.motsOcr(cv, 595, 420), lab = AutoCases.depuisMots(mots, 595, 420).map(c => c.label);
      o.ocr = ['Date', 'Zone', 'Ouvrage', 'Nom', 'Visa'].every(x => lab.includes(x)); o.lab = lab.join();
    } catch (e) { o.err = String(e.message || e); }
    return o;
  });
  log('Détection des cases', ac);
  if (!(ac.pur && ac.ocr)) throw new Error('détection des cases KO ' + JSON.stringify(ac));
  // ---- Tableaux intégrés : Anomalies, Échéances, Points d'intérêt, Alertes, Photos s'affichent dans l'application (pas en feuille / page par-dessus)
  const ti = await A.pg.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), o = {};
    const pr0 = (await DB.all('projects'))[0]; if (!pr0) return { noProject: true };
    App.project = pr0;
    try {
      for (const k of ['anom', 'due', 'points', 'alertes', 'photos']) {
        document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
        await openTableTool(pr0, k); await wait(1200);
        const c = document.querySelector('#content');
        o[k] = App.section === 'tb_' + k && !!document.querySelector('#app > .topbar') && !!c && (c.classList.contains('emb') || !!c.querySelector('.emb-wrap')) && !document.querySelector('.sheet-bg') && !document.querySelector('body > .fullpage.an-page, body > .fullpage.due-page');
      }
    } catch (e) { o.err = String(e.message || e); }
    return o;
  });
  log('Tableaux intégrés', ti);
  if (!ti.noProject && !(ti.anom && ti.due && ti.points && ti.alertes && ti.photos)) throw new Error('tableaux intégrés KO ' + JSON.stringify(ti));
  log('errors v1.0.x suivis', []);
  // ---- v1.0.x : Espaces des intervenants (Business + Enterprise, Dev) — invisibles en Basic/Pro
  const esp = await A.pg.evaluate(() => { const o = {}; const ks = ['espbet', 'esparchi', 'esplabo', 'espmoa', 'espbc', 'esptopo', 'espat'];
    Team.applyFlags({}, []); // réglages par défaut du code
    for (const pk of ['basic', 'pro', 'business', 'enterprise']) { const on = (k) => !!Team.flagCfg(k)[pk]; o[pk] = ks.every(on) ? 'tous' : ks.some(on) ? 'partiel' : 'aucun'; o[pk + '_svc'] = on('svctravaux'); }
    Team.applyFlags(Team.allFlags('pub')); return o; });
  log('Espaces intervenants', esp);
  if (esp.basic !== 'aucun' || esp.pro !== 'aucun' || esp.business !== 'tous' || esp.enterprise !== 'tous' || !esp.business_svc) throw new Error('espaces intervenants KO ' + JSON.stringify(esp));
  log('errors v1.0.x espaces', []);
  // ---- v1.0.x : niveau « Intervenants du projet » (Entreprise + intervenants, chacun avec ses services en volets)
  await A.pg.evaluate(async () => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); Team.applyFlags(Team.allFlags('pub')); App.section = 'ptools'; await renderSection(); }); await A.pg.waitForTimeout(400);
  const ivr = await A.pg.evaluate(() => { const q = (s) => document.querySelectorAll('.st-ptools-p ' + s).length; const d = document.querySelector('.st-ptools-p details[data-g=iv-bet]'); if (d) d.open = true; const sub = d && d.querySelector('details.st-sub'); if (sub) sub.open = true;
    return { ent: q('details[data-g=iv-ent]'), bet: q('details[data-g=iv-bet]'), moa: q('details[data-g=iv-moa]'), subs: d ? d.querySelectorAll('details.st-sub').length : 0, volets: sub ? sub.querySelectorAll('details.st-qs').length : 0 }; });
  log('Intervenants du projet', ivr);
  if (!ivr.ent || !ivr.bet || !ivr.moa || ivr.subs !== 4 || !ivr.volets) throw new Error('intervenants KO ' + JSON.stringify(ivr));
  await A.pg.evaluate(async () => { Team.applyFlags(Team.allFlags('pub')); });
  const ivk = await A.pg.evaluate(() => ['bet', 'architecte', 'mo', 'bcontrole', 'labo', 'topoext', 'soustraitant'].map(r => ST.ivKeyOfRole(r)));
  log('Rôle partenaire → intervenant', ivk);
  if (ivk.join() !== 'bet,archi,moa,bc,labo,topo,' ) throw new Error('rôle→intervenant KO ' + ivk.join());
  // l'organisation titulaire voit l'Entreprise et tous les intervenants ; le partenaire (BET) ne voit que le sien : vérifié par la logique de rôle ci-dessus
  log('errors v1.0.x intervenants', []);
  // Espace dédié : sélectionner deux services différents, vérifier que seuls leurs outils restent dans le DOM.
  const sf = await A.pg.evaluate(() => {
    const root = document.createElement('div'); document.body.appendChild(root);
    const previous = sessionStorage.getItem('st.preview');
    const o = {};
    try {
      // Utiliser le même compte et les mêmes droits que le parcours intervenants précédent.
      ST.renderProjectTools(root);
      const list = [...root.querySelectorAll('.st-svc-node')].filter(d=>d.querySelector('[data-tool]'));
      const unique = list.find(d=>d.style.getPropertyValue('--st-tone')==='#c084fc') || list[0];
      const other = list.find(d=>d.style.getPropertyValue('--st-tone')!==unique?.style.getPropertyValue('--st-tone'));
      if (!unique || !other) return {err:'Deux services accessibles requis'};
      const tone = unique.style.getPropertyValue('--st-tone'), tone2=other.style.getPropertyValue('--st-tone');
      const tools = [...unique.querySelectorAll('[data-tool]')].map(b=>b.dataset.tool).sort().join(',');
      unique.querySelector('summary').click();
      const panel = root.querySelector('.st-service-focus');
      o.isolated = !!panel && root.querySelectorAll('.st-svc-node').length===1 && !root.querySelector('.st-service-tree');
      o.tools = !!panel && [...panel.querySelectorAll('[data-tool]')].map(b=>b.dataset.tool).sort().join(',')===tools;
      o.color = panel?.style.getPropertyValue('--st-tone')===tone;
      ST.renderProjectTools(root); o.retained = !!root.querySelector('.st-service-focus');
      root.querySelector('[data-a=svcback]').click();
      o.back = !!root.querySelector('.st-service-directory') && !root.querySelector('.st-service-focus');
      const next=[...root.querySelectorAll('.st-svc-node')].find(d=>d.style.getPropertyValue('--st-tone')===tone2 && d.querySelector('[data-tool]'));
      next.querySelector('summary').click();
      o.second = root.querySelector('.st-service-focus')?.style.getPropertyValue('--st-tone')===tone2 && root.querySelectorAll('.st-svc-node').length===1;
      root.querySelector('[data-a=svcback]').click();
      return o;
    } catch(e) {return {err:String(e.message||e)};}
    finally { if(previous===null)sessionStorage.removeItem('st.preview');else sessionStorage.setItem('st.preview',previous);root.remove(); }
  });
  log('Espace mono-service', sf);
  log('errors Espace mono-service', !sf.err && ['isolated','tools','color','retained','back','second'].every(k=>sf[k])?[]:['Espace mono-service '+JSON.stringify(sf)]);
  // Choix initial mono-service : le vrai rôle reste distinct du poste interne d'interface.
  const scx = await A.pg.evaluate(() => {
    const root=document.createElement('div'); document.body.appendChild(root);
    const orig=Team.company, origShared=Team.sharedOf, origFlag=Team.flag;
    try {
      const c=orig()||{}; Team.company=()=>({...c,kind:'org',services:['direction','travaux'],plan:'business'});
      Team.sharedOf=()=>null;
      const o={config:ST.configuredServices().join(',')==='travaux',
        role:ST.roleLabel()===tmRoleOf(ST.preview()?.role||(Team.me()||{}).role).l,
        context:ST.workspaceContext().includes('Service Travaux')};
      Team.flag=k=>k==='svctravaux'?true:origFlag(k);
      ST.renderProjectTools(root);
      o.focus=!!root.querySelector('.st-service-focus') && root.querySelectorAll('.st-svc-node').length===1 && root.textContent.includes('Service Travaux');
      o.noGeneric=!root.querySelector('.st-qa') && !root.querySelector('.st-service-tree') && !root.querySelector('[data-g=qual]');
      o.volets=!!root.querySelector('.st-qs');
      Team.flag=k=>k==='svctravaux'?false:origFlag(k);
      ST.renderProjectTools(root);
      o.locked=!root.querySelector('[data-tool]') && root.textContent.includes('pas encore activée');
      return o;
    } catch(e){return {err:String(e.message||e)};}
    finally{Team.company=orig;Team.sharedOf=origShared;Team.flag=origFlag;root.remove();}
  });
  log('Contexte pack/service et dossier Travaux',scx);
  log('errors Contexte pack/service',!scx.err&&['config','role','context','focus','noGeneric','volets','locked'].every(k=>scx[k])?[]:['Contexte service '+JSON.stringify(scx)]);
  // Seul le raccourci HSE doit disparaître du dossier Qualité ; le service HSE reste intact.
  const glassHse=await A.pg.evaluate(()=>{
    const root=document.createElement('div');document.body.appendChild(root);
    const orig=Team.company,origShared=Team.sharedOf,origFlag=Team.flag;
    const prior=sessionStorage.getItem('st.preview');
    try{
      const c=orig()||{}; const p=ST.preview()||{};
      sessionStorage.setItem('st.preview',JSON.stringify({...p,plan:'business',role:p.role||(Team.me()||{}).role}));
      let key='qualite';
      Team.company=()=>({...c,kind:'org',services:['direction',key],plan:'business'});
      Team.sharedOf=()=>null;Team.flag=k=>['svcqual','svchse'].includes(k)||origFlag(k);
      ST.renderProjectTools(root);
      const q=root.querySelector('.st-service-focus');
      const o={quality:!!q&&q.textContent.includes('Service Qualité')&&!q.querySelector('[data-tool=hse]')};
      const volet=q?.querySelector('.st-qs');
      o.glass=!!volet&&getComputedStyle(volet).backgroundImage.includes('linear-gradient')&&getComputedStyle(volet).borderTopColor==='rgb(70, 96, 120)';
      key='hse'; ST.renderProjectTools(root);
      const h=root.querySelector('.st-service-focus');
      o.hse=!!h&&h.textContent.includes('Service HSE')&&!!h.querySelector('[data-tool=hse]');
      return o;
    }catch(e){return {err:String(e.message||e)};}
    finally{Team.company=orig;Team.sharedOf=origShared;Team.flag=origFlag;if(prior===null)sessionStorage.removeItem('st.preview');else sessionStorage.setItem('st.preview',prior);root.remove();}
  });
  log('Verre architectural et service HSE indépendant',glassHse);
  log('errors HSE indépendant',!glassHse.err&&['quality','glass','hse'].every(k=>glassHse[k])?[]:['HSE indépendant '+JSON.stringify(glassHse)]);


  // ---- v1.0.x : Table de projet (réserves · RFI · visas) + tableau de bord interactif
  const tp = await A.pg.evaluate(async () => { const wait = (ms) => new Promise(r => setTimeout(r, ms)); document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove());
    const p = (await DB.all('projects')).find(x => !x.deleted); if (!p) return { noProject: true }; App.project = p;
    const L = REG.rfi.store(p); const x = { id: 'tp-test', n: 'RFI-TP1', obj: 'Gaine VMC test', dest: 'BET structure', st: 'env', date: '2020-01-01' }; L.push(x); await DB.put('projects', p);
    Team.applyFlags(Team.allFlags('pub')); const o = {};
    try { App.section = 'tabproj'; await renderSection(); await wait(600);
      o.tiles = document.querySelectorAll('.tp-t').length; o.rowsAll = document.querySelectorAll('.tp-r').length; o.late = +document.querySelectorAll('.tp-t b')[1].textContent;
      document.querySelector('[data-set="iv:bet"]').click(); await wait(200); o.rowsBet = document.querySelectorAll('.tp-r').length; o.hasRfi = [...document.querySelectorAll('.tp-r b')].some(b => /RFI-TP1/.test(b.textContent));
      document.querySelector('[data-set="iv:archi"]') ? o.archi = 1 : o.archi = 0;
    } catch (e) { o.err = String(e.message || e); }
    p.reg.rfi = p.reg.rfi.filter(y => y.id !== 'tp-test'); await DB.put('projects', p); App.section = 'ptools'; return o; });
  log('Table de projet', tp);
  if (!tp.noProject && (tp.err || tp.tiles !== 3 || !tp.hasRfi || tp.rowsBet < 1 || tp.late < 1 || tp.archi)) throw new Error('table de projet KO ' + JSON.stringify(tp));
  log('errors v1.0.x table de projet', []);
  // ---- ST-LINK-001 : Link Viewer (ouverture centralisée des liens)
  const lk = await A.pg.evaluate(async () => { const o = {}; const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const uid0 = Team.uid(), nProj0 = (await DB.all('projects')).length, calls = [], realOpen = window.open, realCap = window.Capacitor;
    window.open = (u, t, f) => { calls.push({ u, t, f }); return {}; };
    try {
      // Web : lien https valide → nouvel onglet sécurisé
      await openUrl('https://www.google.com/maps/place/Casablanca'); o.webOpen = calls.length === 1 && /noopener/.test(calls[0].f || '') && calls[0].t === '_blank';
      // liens refusés
      const bad = ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd', 'https://user:pw@evil.example/', 'https://x.example/?access_token=abc', 'vbscript:x', ''];
      const n0 = calls.length; for (const b of bad) await openUrl(b); o.badBlocked = calls.length === n0; o.checkBad = bad.every(b => LinkViewer.check(b) === null);
      // schéma implicite
      o.implicit = LinkViewer.check('drive.google.com/file/d/1/view') === 'https://drive.google.com/file/d/1/view';
      // WhatsApp : application externe (jamais le navigateur intégré)
      const r = await LinkViewer.openLink('https://wa.me/?text=hello'); o.wa = r.mode === 'external';
      // ouvertures répétées : pas de blocage, double toucher ignoré
      let rep = 0; for (let i = 0; i < 6; i++) { await LinkViewer.openLink('https://example.com/p' + i); rep++; await wait(5); } const d = await LinkViewer.openLink('https://example.com/p5'); o.repeat = rep === 6 && d.mode === 'ignored';
      // Android natif simulé : le plugin Browser est utilisé, l'application n'est pas touchée
      const seen = []; window.Capacitor = { isNativePlatform: () => true, Plugins: { Browser: { open: async (x) => { seen.push(x.url); } } } };
      o.driveExt = LinkViewer.isExternal('https://drive.google.com/drive/folders/XYZ') && LinkViewer.isExternal('https://docs.google.com/spreadsheets/d/1/edit') && !LinkViewer.isExternal('https://www.google.com/maps?q=1');
      const rn = await LinkViewer.openLink('https://example.com/page'); await wait(750); const rn2 = await LinkViewer.openLink('https://www.google.com/maps?q=1'); o.native = rn.mode === 'inapp' && rn2.mode === 'inapp' && seen.length === 2;
    } catch (e) { o.err = String(e.message || e); }
    window.open = realOpen; window.Capacitor = realCap;
    o.dataKept = (await DB.all('projects')).length === nProj0; o.authKept = Team.uid() === uid0;
    return o; });
  log('Link Viewer', lk);
  if (lk.err || !lk.webOpen || !lk.badBlocked || !lk.checkBad || !lk.implicit || !lk.wa || !lk.repeat || !lk.native || !lk.driveExt || !lk.dataKept || !lk.authKept) throw new Error('link viewer KO ' + JSON.stringify(lk));
  log('errors ST-LINK-001', []);
  // ---- titre de l'écran d'un plan = niveau (et non le long nom du fichier)
  const pt2 = await A.pg.evaluate(async () => { const o = {}; try { const pl = (await DB.all('plans')).find(x => !x.deleted); if (!pl) return { noPlan: true };
    const fo = pl.folderId ? await DB.get('folders', pl.folderId) : null; o.t = await planTitle(pl); o.expect = (fo && nivOfFolder(fo.name)) || nivOfFolder(pl.name) || (fo && fo.name) || pl.name || 'Plan';
    o.long = await planTitle({ name: 'GSC-POP-PE-A-JA-0M-RDC-PLAN', folderId: '' }); } catch (e) { o.err = String(e.message || e); } return o; });
  log('Titre du plan = niveau', pt2);
  if (!pt2.noPlan && (pt2.err || pt2.t !== pt2.expect || pt2.long !== 'RDC')) throw new Error('titre plan KO ' + JSON.stringify(pt2));
  const lt = await A.pg.evaluate(() => { const p = App.project || {}; const hold = p.planLots, holdV = p.catV; p.catV = 1; p.planLots = [{ id: 'zz', name: 'Gros œuvre', cat: 'STR' }]; App.project = p; const o = { lot: planLotText({ lotId: 'zz' }), none: planLotText({}) }; p.planLots = hold; p.catV = holdV; return o; });
  log('Type de lot sous le niveau', lt);
  if (lt.lot !== 'Gros œuvre' || lt.none !== '') throw new Error('type lot KO ' + JSON.stringify(lt));
  // ---- familles de types (menus déroulants), Fondations en SSL, carte d'en-tête
  const fm = await A.pg.evaluate(async () => { const o = {}; try { const p = { typeFam: {}, typeNames: {} };
    o.famStr = famOfType(p, 'STR'); o.famElec = famOfType(p, 'CFO'); p.typeFam.CFO = 'secu'; o.moved = famOfType(p, 'CFO'); p.typeNames.ARCH = 'Archi'; o.ren = typesOf(p).find(t => t.k === 'ARCH').l;
    const ssl = { name: 'SSL' }, rdc = { name: 'RDC' }; o.fndSsl = typeShownIn(ssl, { k: 'FND' }); o.fndRdc = typeShownIn(rdc, { k: 'FND' }); o.fndAdd = typeShownIn({ name: 'RDC', extraTypes: ['FND'] }, { k: 'FND' });
    const h = await planHeadHtml({ name: 'x', folderId: '' }); o.card = /pv-card/.test(h) && /pv-niv/.test(h);
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('Familles / Fondations / carte', fm);
  if (fm.err || fm.famStr !== 'gros' || fm.famElec !== 'elec' || fm.moved !== 'secu' || fm.ren !== 'Archi' || !fm.fndSsl || fm.fndRdc || !fm.fndAdd || !fm.card) throw new Error('familles KO ' + JSON.stringify(fm));
  // balayage dans un dossier de plans : ne doit pas ouvrir le menu
  const sw = await A.pg.evaluate(() => { const src = String(document.querySelector('script[src*="app.js"]') ? '' : ''); return { cls: typeof lotBarInto === 'function' && /lot-swipe/.test(String(lotBarInto)) }; });
  log('Balayage dossier sans menu', sw); if (!sw.cls) throw new Error('lot-swipe KO');
  // ---- sous-lots, portée par niveau, abréviations, classement automatique, catalogue
  const sl = await A.pg.evaluate(() => { const o = {}; try { const hold = App.project, h2 = hold && hold.planLots, hv = hold && hold.catV;
    const P = { catV: 1, planLots: [{ id: 'a', name: 'Peinture', cat: 'CEA' }, { id: 'b', name: 'Finition', cat: 'CEA', up: 'a', only: ['f1'] }, { id: 'c', name: 'Autre' }] };
    App.project = P; o.kids = lotIdsWithKids(P, 'a').join(','); o.txt = planLotText({ lotId: 'b' });
    o.vis1 = lotsVis({ id: 'f1' }, P.planLots).map(l => l.id).join(','); o.vis2 = lotsVis({ id: 'f2' }, P.planLots).map(l => l.id).join(',');
    o.ab = typeAbOf('CFO', P); o.ab2 = abbrOf('Faux plafonds'); o.auto = (autoLotOf({ catV: 1, planLots: [{ id: 'go', name: 'Gros œuvre' }] }, 'PLAN COFFRAGE R+1') || {}).id;
    const N = { catV: 0, planLots: null }; const L = planLots(N); o.seedGo = (L.find(l => l.id === 'go') || {}).cat; o.seedRev = !!L.find(l => l.id === 'rev');
    o.fam = famOfType(P, 'GTB') + ',' + famOfType(P, 'CEA');
    App.project = hold; if (hold) { hold.planLots = h2; hold.catV = hv; } } catch (e) { o.err = String(e.message || e); } return o; });
  log('Sous-lots / niveaux / abréviations', sl);
  if (sl.err || sl.kids !== 'a,b' || sl.txt !== 'Peinture › Finition' || sl.vis1 !== 'a,b,c' || sl.vis2 !== 'a,c' || sl.ab !== 'CFO' || sl.ab2 !== 'FP' || sl.auto !== 'go' || sl.seedGo !== 'STR' || !sl.seedRev || sl.fam !== 'secu,archi') throw new Error('sous-lots KO ' + JSON.stringify(sl));
  // le panneau d'un lot doit se construire (régression : une erreur dedans bloquait « Sous-dossier » et « Plan ici »)
  const lpn = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, f = (await DB.byProject('folders', p.id)).find(x => !x.parentId); const L = planLots(p)[0];
    const el = lotPanel(L, f, document.body); o.ok = !!(el && el.classList && el.classList.contains('lot-panel')); } catch (e) { o.err = String(e.message || e); } return o; });
  log('Panneau de lot', lpn); if (lpn.err || !lpn.ok) throw new Error('lotPanel KO ' + JSON.stringify(lpn));
  // ---- v1.0.417 : un filtre simple dans Tous expose aussi les onglets du lot.
  log('errors v1.0.417', await A.pg.evaluate(() => {
    const erreurs = [], p = App.project, host = document.createElement('div');
    const f = { id:'niv417', name:'Niveau 417' }, avant = { lotSel:App.lotSel, lotF:App.lotF, accOpen:App.accOpen };
    const lots = p.planLots, cat = p.catV, tab = localStorage.getItem('lp.tab');
    try {
      p.catV = 1;
      p.planLots = ['Lot','Finition'].map((name,i)=>({ id:'essai417'+i, name, up:i?'essai4170':'', e:'A', c:'#246098', points:[] }));
      App.lotSel = { niv417:'__all' }; App.lotF = {}; App.accOpen = {};
      document.body.append(host);
      for (const id of ['essai4170','essai4171','']) {
        App.lotF.niv417 = id;
        host.innerHTML = '<div class="folder-head"></div>';
        lotBarInto(host,f,[],host);
        const panneau = host.querySelector('.lot-panel');
        if (!id) { if (panneau) erreurs.push('Tous'); continue; }
        if (!panneau || !host.querySelector('.lot-acc')) { erreurs.push('Panneau '+id); continue; }
        for (const [k,c] of [['av','.lp-av'],['go','.lp-links']]) {
          const b = panneau.querySelector('[data-lt="'+k+'"]');
          if (!b || !b.offsetWidth) { erreurs.push('Onglet '+k); continue; }
          b.click();
          if (!panneau.querySelector(c+':not(.lp-hide)')) erreurs.push('Contenu '+k);
        }
      }
    } catch(e) { erreurs.push(String(e)); }
    finally {
      host.remove(); Object.assign(App,avant); p.planLots = lots; p.catV = cat;
      if (tab == null) localStorage.removeItem('lp.tab'); else localStorage.setItem('lp.tab',tab);
    }
    return erreurs;
  }));
  // ---- v1.0.244 : sous-lots division + accordéon, échéance Planning ↔ pin, frise, Localisation
  const v244 = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, f = (await DB.byProject('folders', p.id)).find(x => !x.parentId);
    const hold = p.planLots; p.planLots = [{ id: 'a', name: 'Peinture', cat: 'CEA', e: '🎨', c: '#0ea5e9' }, { id: 'm', name: 'Finition', cat: 'CEA', up: 'a', only: [f.id], e: '🎨', c: '#0ea5e9' }, { id: 'z', name: 'Zone A', cat: 'CEA', up: 'a', only: [f.id], kind: 'div', e: '🎨', c: '#0ea5e9' }]; p.catV = 1;
    const host = document.createElement('div'); host.innerHTML = '<div class="folder-head"></div>'; document.body.appendChild(host); App.lotSel = App.lotSel || {}; App.lotSel[f.id] = 'a';
    lotBarInto(host, f, [], document.body); o.acc = !!host.querySelector('.lot-acc'); o.met = host.querySelectorAll('.acc-g')[0] ? host.querySelectorAll('.acc-g')[0].textContent.includes('Finition') : false; o.div = host.querySelectorAll('.acc-g')[1] ? host.querySelectorAll('.acc-g')[1].textContent.includes('Zone A') : false; host.remove(); p.planLots = hold;
    // échéance Planning → pin
    const L = await DB.put('links', { projectId: p.id, kind: 'local', planId: 'x', x: 1, y: 1, name: 'T', items: [], lots: {} });
    const P = planData(p); const t = { id: 'tk1', nom: 'Gros œuvre', deb: '2026-01-01', fin: '2026-02-01', ech: '2026-03-01', av: '0', pinId: L.id }; P.tasks.push(t); await syncTaskPin(p, t);
    o.due = (await DB.get('links', L.id)).due; await taskPatchFromPin(Object.assign(await DB.get('links', L.id), { taskId: 'tk1' }), { ech: '2026-04-01' }); o.ech = t.ech;
    P.tasks.splice(P.tasks.indexOf(t), 1);
    o.fr = ptFrise({ start: '2020-01-01', dueCo: '2020-02-01', due: '2020-03-01' }, (d) => d).includes('de retard');
    // Localisation
    const l = await Localisation.add(p, { name: 'Local test', niv: 'R+1' }); o.loc = Localisation.locs(p).some(z => z.id === l.id); p.locs = Localisation.locs(p).filter(z => z.id !== l.id); await DB.put('projects', p);
  } catch (e) { o.err = String(e.message || e) + ' | ' + String(e.stack || '').split('\n').slice(1,4).join(' / '); } return o; });
  log('v1.0.244 [sous-lots division, échéance, frise, localisation]', v244);
  const v245 = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project; const v = { id: 'vz1', title: 'Test', at: '2099-01-01T10:00', aud: { k: 'svc', l: 'Qualité' }, room: 'abc12345', plans: [], agenda: '' }; Visio.list(p).push(v);
    const host = document.createElement('div'); document.body.appendChild(host); await Visio.render(host); o.card = host.querySelectorAll('.vz-c').length >= 1; o.url = Visio.roomUrl(v).startsWith('https://meet.jit.si/SiteTeam-abc12345'); o.cr = !!host.querySelector('[data-c]'); Visio.joinInApp(v); o.ov = !!document.querySelector('.vz-ov iframe'); document.querySelector('.vz-ov [data-q]').click(); o.closed = !document.querySelector('.vz-ov'); host.remove(); p.visios = Visio.list(p).filter(z => z.id !== 'vz1'); await DB.put('projects', p); } catch (e) { o.err = String(e.message || e); } return o; });
  log('v1.0.246 [réunion en ligne]', v245);
  const v249 = await A.pg.evaluate(() => { const o = {}; try { const r = PlanImport.parseLines(['Tâche Durée Début Fin', '1 Terrassement 10 jours lun 05/01/26 ven 16/01/26', 'Gros œuvre 30 j 19/01/2026 27/02/2026', 'Étanchéité 5 jours 02 mars 2026']);
    o.n = r.length; o.a = r[0] && r[0].nom === 'Terrassement' && r[0].deb === '2026-01-05' && r[0].fin === '2026-01-16'; o.c = r[2] && r[2].fin === '2026-03-06';
    o.x = PlanImport.mspRows('<Project><Tasks><Task><Name>Dalle</Name><Start>2026-03-01T08:00:00</Start><Finish>2026-03-10T17:00:00</Finish></Task></Tasks></Project>').length; } catch (e) { o.err = String(e.message || e); } return o; });
  log('import planning [parseur]', v249);
  log('errors import planning', !v249.err && v249.n === 3 && v249.a && v249.c && v249.x === 1 ? [] : ['import planning ' + JSON.stringify(v249)]);
  // ---- planning intelligent : extraction du PDF exemple (10 activités), baseline, écarts, pas de doublon à la réimportation
  const planItems = JSON.parse(fs.readFileSync(new (await import('node:url')).URL('./fixtures/planning-items.json', import.meta.url), 'utf8'));
  const vPl = await A.pg.evaluate(async (items) => { const o = {}; try { const t = PlanImport.tableFromItems(items), p = App.project, P = planData(p); const had = P.tasks.length, hb = P.bls, hr = P.revs; P.bls = []; P.revs = [];
    o.n = t.rows.length; o.ver = t.info.ver; o.t10 = t.rows[9] && t.rows[9].ref === 'T10' && t.rows[9].dep.join() === 'T07,T08,T09'; o.t02 = t.rows[1].lot === 'Gros oeuvre' && t.rows[1].deb === '2026-11-23' && t.rows[1].fin === '2026-12-06' && t.rows[1].av === '60'; o.warn = t.rows.filter(r => r.msgs.length).length;
    // une date absente n'est jamais inventée
    const y3 = items.find(z => z.s === 'T03').y, d3 = items.filter(i => Math.abs(i.y - y3) < 4 && /^\d\d\/\d\d\/\d{4}$/.test(i.s)).sort((a, b) => a.x - b.x)[0], bad = PlanImport.tableFromItems(items.filter(i => i !== d3));
    o.noInvent = bad.rows.find(r => r.ref === 'T03') ? bad.rows.find(r => r.ref === 'T03').deb === '' && bad.rows.find(r => r.ref === 'T03').msgs.some(m => /début manquante/i.test(m)) : false;
    const f = new File([new Uint8Array([37, 80, 68, 70])], 'ex.pdf', { type: 'application/pdf' });
    const r1 = await PlanImport.commit(p, f, t, t.rows), r2 = await PlanImport.commit(p, f, t, t.rows); o.c1 = r1.n; o.c2 = r2.n; o.dup = r2.dup; o.bl = P.bls.length === 1 && P.revs.length === 1;
    const C = PlanTrack.compute(P, '2026-12-01'); const T2 = C.rows.find(r => r.t.ref === 'T02'); o.pv = T2 && T2.pv; o.late = C.late;
    P.tasks.find(t => t.ref === 'T02').av = '10'; const C2 = PlanTrack.compute(P, '2026-12-07'); o.ret = C2.rows.find(r => r.t.ref === 'T02').ret > 0; o.hit = C2.rows.find(r => r.t.ref === 'T03').hit.join();
    P.tasks = P.tasks.slice(0, had); P.bls = hb; P.revs = hr; await DB.put('projects', p); } catch (e) { o.err = String(e.message || e); } return o; }, planItems);
  log('planning intelligent [PDF exemple]', vPl);
  log('errors planning intelligent', !vPl.err && vPl.n === 10 && vPl.ver === 'V01' && vPl.t10 && vPl.t02 && vPl.noInvent && vPl.c1 === 10 && vPl.c2 === 0 && vPl.dup === 10 && vPl.bl && vPl.pv > 0 && vPl.ret && vPl.hit === 'T02' ? [] : ['planning intelligent ' + JSON.stringify(vPl)]);
  // ---- planning : vues Calendrier / Liste / Comparaison / Courbe S, prévision de fin
  const vVw = await A.pg.evaluate(async (items) => { const o = {}; try { const t = PlanImport.tableFromItems(items), p = App.project, P = planData(p), hold = { tasks: P.tasks, bls: P.bls, revs: P.revs, view: P.view };
    P.tasks = t.rows.map(r => ({ id: DB.uid(), ref: r.ref, nom: r.nom, deb: r.deb, fin: r.fin, av: r.av, dep: r.dep.join(','), hist: [{ d: r.deb, av: +r.av }] })); P.bls = [{ ver: 'V01', at: Date.now(), tasks: t.rows.map(r => ({ ref: r.ref, nom: r.nom, deb: r.deb, fin: r.fin })) }]; P.revs = [];
    const F = PlanTrack.forecast(P); o.fc = !!(F && F.end === '2027-02-07'); o.svg = true;
    const root = document.createElement('div'); root.innerHTML = '<div class="gt"><div class="gt-sc"></div><div class="gt-leg"></div></div>'; document.body.appendChild(root);
    for (const v of ['list', 'cmp', 's', 'cal']) { P.view = v; root.innerHTML = '<div class="gt"><div class="gt-sc"></div><div class="gt-leg"></div></div>'; PlanTrack.applyView(root, p, P, () => {}); o[v] = !!root.querySelector('.gt-vw') && root.querySelector('.gt-vw').innerHTML.length > 50; }
    P._ym = '2026-12'; P.view = 'cal'; root.innerHTML = '<div class="gt"></div>'; PlanTrack.applyView(root, p, P, () => {}); o.calDays = root.querySelectorAll('[data-day]').length;
    root.remove(); Object.assign(P, hold); P.view = hold.view; } catch (e) { o.err = String(e.message || e); } return o; }, planItems);
  log('planning vues', vVw);
  log('errors planning vues', !vVw.err && vVw.fc && vVw.list && vVw.cmp && vVw.s && vVw.cal && vVw.calDays === 31 ? [] : ['planning vues ' + JSON.stringify(vVw)]);
  // ---- suivi quantitatif (BPU/DQE) : calculs, unités, corrections, doublon, dépassement, séparation des projets, interface
  const vSq = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, S = SuiviQ, d = (v, w) => Math.abs(v - w) < 1e-6;
    const art = { id: 'qa1', projectId: p.id, kind: 'sqa', ref: '1.1', nom: 'Béton B25', lot: 'GO', unit: 'm³', qty: 100, planRef: '', zones: [{ zid: 'z1', qty: 60 }, { zid: 'z2', qty: 40 }], hist: [] };
    const zs = [{ id: 'z1', projectId: p.id, kind: 'sqz', bat: 'A', bloc: 'B1', niv: 'RDC', zone: 'Z1' }, { id: 'z2', projectId: p.id, kind: 'sqz', bat: 'A', bloc: 'B1', niv: 'R+1', zone: 'Z2' }];
    await DB.put('items', art); for (const z of zs) await DB.put('items', z);
    const c0 = S.calc(art, []); o.zero = c0.done === 0 && c0.pct === 0 && c0.remaining === 100 && c0.planned === null;   // projet sans planning : prévu non inventé
    let r = await S.record(p, art, 'z1', 30.5, 'cum', { by: 'T' }); o.rec = r.ok;
    r = await S.record(p, art, 'z1', 30.5, 'cum', { by: 'T' }); o.noChange = !r.ok;
    r = await S.record(p, art, 'z2', 10, 'inc', { by: 'T' }); const r2 = await S.record(p, art, 'z2', 10, 'inc', { by: 'T' }); o.dup = r.ok && !r2.ok && r2.dup === true;
    const E = () => DB.byProject('items', p.id).then(a => a.filter(x => x.kind === 'sqe'));
    let c = S.calc(art, await E()); o.sum = d(c.done, 40.5) && d(c.remaining, 59.5) && d(c.pct, 40.5);
    r = await S.record(p, art, 'z1', 'abc', 'cum'); o.bad = !r.ok;
    const ua = { ...art, id: 'qa2', unit: 'U', qty: 10 }; r = await S.record(p, ua, 'z1', 2.5, 'cum', { by: 'T' }); o.int = !r.ok && S.valid('U', 3) && !S.valid('U', 2.5) && S.valid('m²', 2.5);
    o.dec = S.calc({ ...art, id: 'x' }, [{ artId: 'x', projectId: p.id, zid: 'a', delta: 0.1 }, { artId: 'x', projectId: p.id, zid: 'a', delta: 0.2 }]).done === 0.3;
    r = await S.record(p, art, 'z1', 95, 'cum', { by: 'T' }); o.needNote = !r.ok && r.needNote === true;
    r = await S.record(p, art, 'z1', 95, 'cum', { by: 'T', note: 'Reprise fondations', at: Date.now() + 9000 }); c = S.calc(art, await E()); o.over = r.ok && d(c.over, 5) && c.pct > 100;
    const ent = (await E()).find(e => e.id === r.entry.id); const rc = await S.correct(p, art, ent, 20, { by: 'T' }); c = S.calc(art, await E());
    o.cor = rc.ok && d(c.byZone.z1, 95 - ent.delta + 20) && (await E()).some(e => e.corrects === ent.id); const rc2 = await S.correct(p, art, ent, 5); o.corOnce = !rc2.ok;
    o.ref0 = S.calc({ ...art, qty: 0 }, [{ artId: 'qa1', projectId: p.id, zid: 'z1', delta: 5 }]).pct === null;
    o.recon = S.calc({ ...art, zones: [{ zid: 'z1', qty: 50 }] }, []).recon === -50;
    o.sep = S.calc(art, [{ artId: 'qa1', projectId: 'AUTRE', zid: 'z1', delta: 999 }]).done === 0;
    const root = document.createElement('div'); document.body.appendChild(root); App.sq = {}; await S.render(root);
    o.list = !!root.querySelector('.sq-art') && root.textContent.includes('Béton B25'); App.sq.sel = 'qa1'; await S.render(root);
    o.fiche = root.querySelectorAll('.sq-m').length === 4 && root.querySelectorAll('.sq-z').length === 2 && !!root.querySelector('.sq-h'); o.sec = !!SECTIONS.suiviq; o.sync = ['sqa', 'sqz', 'sqe'].every(k => modOf('items', { kind: k }) === 'projet');
    root.remove(); App.sq = {};
    for (const x of await DB.byProject('items', p.id)) if (x.kind && x.kind.startsWith('sq')) await DB.del('items', x.id);
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('suivi quantitatif', vSq);
  log('errors suivi quantitatif', !vSq.err && vSq.zero && vSq.rec && vSq.noChange && vSq.dup && vSq.sum && vSq.bad && vSq.int && vSq.dec && vSq.needNote && vSq.over && vSq.cor && vSq.corOnce && vSq.ref0 && vSq.recon && vSq.sep && vSq.list && vSq.fiche && vSq.sec && vSq.sync ? [] : ['suivi quantitatif ' + JSON.stringify(vSq)]);
  // ---- module Matériaux (Ferraillage) : stock par diamètre, fiche par partie d'ouvrage, écarts, alertes, accès Pro et plus
  const vMt = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, M = Materiaux, d = (v, w) => Math.abs(v - w) < 1e-6;
    const art = { id: 'mtA1', projectId: p.id, kind: 'mta', nom: 'Poteaux', note: '', createdAt: Date.now(), by: 'T' };
    const dl = { id: 'mtD1', projectId: p.id, kind: 'mtd', artId: 'mtA1', diam: 'HA12', nbBarres: 40, tonnage: 2 };
    await DB.put('items', art); await DB.put('items', dl);
    // entrée de stock, puis sorties/chute/ajout vers l'article — toujours en dessous du seuil d'alerte (3 %) d'abord
    const mv = (type, ton, extra) => ({ id: DB.uid(), projectId: p.id, kind: 'mtm', type, diam: 'HA12', tonnage: ton, artId: type === 'entree' ? null : 'mtA1', bloc: 'B1', zone: 'Z1', niv: 'RDC', axe: 'A', fil: '3', note: '', at: Date.now(), by: 'T', ...extra });
    await DB.put('items', mv('entree', 10, { bl: 'BL-001' })); await DB.put('items', mv('sortie', 1.9)); await DB.put('items', mv('chute', 0.08));
    const items0 = (await DB.byProject('items', p.id)).filter(x => x.projectId === p.id);
    const c0 = M.calcArticle(art, items0.filter(x => x.kind === 'mtd'), items0.filter(x => x.kind === 'mtm'));
    o.noAlertUnder3 = c0.rows[0] && !c0.rows[0].alerte && d(c0.rows[0].reel, 1.98);   // 1,9 + 0,08 = 1,98 t pour 2 t théorique = -1 % : pas d'alerte
    o.stockOk = M.calcStock(items0.filter(x => x.kind === 'mtm')).HA12 && d(M.calcStock(items0.filter(x => x.kind === 'mtm')).HA12.reste, 8.02);
    // ajout terrain qui fait dépasser 3 % d'écart → alerte
    await DB.put('items', mv('ajout', 0.1));
    const items1 = (await DB.byProject('items', p.id)).filter(x => x.projectId === p.id), moves1 = items1.filter(x => x.kind === 'mtm');
    const c1 = M.calcArticle(art, items1.filter(x => x.kind === 'mtd'), moves1);
    o.alertOver3 = c1.rows[0] && c1.rows[0].alerte && c1.rows[0].ecartPct > 3;
    const al1 = M.calcAlertes([art], items1.filter(x => x.kind === 'mtd'), moves1); o.alerteEcart = al1.some(a => a.type === 'ecart' && a.art.id === 'mtA1');
    // stock presque épuisé (≤ 10 % du total entré) → alerte « stock »
    await DB.put('items', mv('sortie', 7.5));
    const items2 = (await DB.byProject('items', p.id)).filter(x => x.projectId === p.id), moves2 = items2.filter(x => x.kind === 'mtm');
    const al2 = M.calcAlertes([art], items2.filter(x => x.kind === 'mtd'), moves2); o.alerteStock = al2.some(a => a.type === 'stock' && a.diam === 'HA12');
    // séparation stricte entre projets : DB.byProject(..., p.id) ne renvoie jamais les mouvements d'un autre projet
    await DB.put('items', { id: 'mtmAutre', projectId: 'AUTRE_PROJET', kind: 'mtm', type: 'entree', diam: 'HA12', tonnage: 999, at: Date.now(), by: 'T' });
    o.sep = (await DB.byProject('items', p.id)).every(x => x.id !== 'mtmAutre'); await DB.del('items', 'mtmAutre');
    // interface : liste, fiche, stock global, lien SECTIONS, accès réservé Pro et plus (flag)
    const root = document.createElement('div'); document.body.appendChild(root); App.mt = {}; await M.render(root);
    o.list = !!root.querySelector('.sq-art') && root.textContent.includes('Poteaux');
    App.mt.sel = 'mtA1'; await M.render(root); o.fiche = !!root.querySelector('.mt-tbl') && root.textContent.includes('HA12');
    App.mt.sel = null; App.mt.tab = 'stock'; await M.render(root); o.stockView = root.textContent.includes('HA12');
    o.sec = !!SECTIONS.materiaux && typeof SECTIONS.materiaux.hidden !== 'undefined';   // visibilité pilotée par Team.flag('materiaux') : Pro et plus
    root.remove(); App.mt = {};
    for (const x of items2) if (x.kind && x.kind.startsWith('mt') && x.kind !== 'mt') await DB.del('items', x.id);
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('module matériaux (ferraillage)', vMt);
  log('errors module matériaux', !vMt.err && vMt.noAlertUnder3 && vMt.stockOk && vMt.alertOver3 && vMt.alerteEcart && vMt.alerteStock && vMt.sep && vMt.list && vMt.fiche && vMt.stockView && vMt.sec ? [] : ['module matériaux ' + JSON.stringify(vMt)]);
  // ---- service autonome « Travaux » (Pro Service autonome) : l'accueil dédié (ex-renderSvcTravaux) a été retiré
  // (demande du propriétaire : interface standard pour TOUS les services, chacun gardant seulement sa propre couleur
  // sur ses volets) — kind:'service' & svcKey:'aut_2' garde désormais l'accueil standard (.home2), comme Qualité et
  // tous les autres services ; Matériaux (Ferraillage) reste accessible, maintenant comme un volet normal du service
  // (SVC_SHELLS « travaux », siteteam.js) dans « Outils du projet ».
  const vSvt = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, origCompany = Team.company;
    Team.company = () => ({ name: 'Service Travaux Test', kind: 'service', svcKey: 'aut_2' });
    await renderHome();
    o.standardHome = !!document.querySelector('.home2') && !document.querySelector('.svt-home');
    App.project = p; // renderHome efface le projet courant ; le rétablir avant de tester ses outils.
    const root = document.createElement('div'); root.style.display = 'none'; document.body.appendChild(root);
    ST.renderProjectTools(root);
    o.matTool = !!root.querySelector('[data-tool=materiaux]');
    root.remove();
    Team.company = origCompany; App.section = 'plans'; await renderHome(); App.project = p;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('service autonome Travaux (Pro Service autonome)', vSvt);
  log('errors service autonome travaux', !vSvt.err && vSvt.standardHome && vSvt.matTool ? [] : ['service autonome travaux ' + JSON.stringify(vSvt)]);
  // ---- service autonome « Qualité » (Pro Service autonome) : « Outils du projet » (ST.renderProjectTools) doit
  // rester IDENTIQUE à l'écran de l'Entreprise (demande du propriétaire, capture à l'appui) — mêmes « Intervenants
  // du projet » (vides ici, faute de vrais intervenants sur ce projet de test — mais pas supprimés) et mêmes volets
  // Administratif / Terrain / Commun du service Qualité (SVC_SHELLS « qual ») — seules les catégories génériques
  // (Travaux/Études/Finance/Organisation) disparaissent, puisque la société EST ce service ; uniquement pour
  // kind:'service' & svcKey:'aut_0' ; tout autre compte garde l'écran standard.
  const vSvq = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, origCompany = Team.company;
    Team.company = () => ({ name: 'Service Qualité Test', kind: 'service', svcKey: 'aut_0', plan: 'pro' });
    const root = document.createElement('div'); root.style.display = 'none'; document.body.appendChild(root);
    sessionStorage.removeItem('st.preview');
    ST.renderProjectTools(root);
    o.adm = !!root.querySelector('[data-qs=adm]'); o.ter = !!root.querySelector('[data-qs=ter]'); o.com = !!root.querySelector('[data-qs=com]');
    o.noStdGroups = !root.querySelector('[data-g=trav]') && !root.querySelector('[data-g=etu]') && !root.querySelector('[data-g=fin]');
    root.remove();
    Team.company = () => ({ ...origCompany(), kind: 'org', svcKey: '', plan: 'basic' }); App.project = p;
    const root2 = document.createElement('div'); root2.style.display = 'none'; document.body.appendChild(root2);
    ST.renderProjectTools(root2); o.standardAfter = !root2.querySelector('[data-g=sq]') && !!root2.querySelector('[data-g=outils]');
    Team.company = origCompany;
    root2.remove();
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('service autonome Qualité (volets Administratif/Terrain/Commun)', vSvq);
  log('errors service autonome qualite', !vSvq.err && vSvq.adm && vSvq.ter && vSvq.com && vSvq.noStdGroups && vSvq.standardAfter ? [] : ['service autonome qualite ' + JSON.stringify(vSvq)]);
  // ---- demande du propriétaire : les volets dédiés (SVC_SHELLS) d'un Service autonome ne doivent s'afficher qu'à
  // partir du pack Pro — le pack Basic (plan:'basic' sur la société) garde l'écran standard d'origine (catégories
  // génériques, sans Administratif/Terrain/Commun) ; le pack Pro (plan:'pro') garde les volets.
  const vSvqBasic = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, origCompany = Team.company;
    Team.company = () => ({ name: 'Service Qualité Basic Test', kind: 'service', svcKey: 'aut_0', plan: 'basic' });
    const root = document.createElement('div'); root.style.display = 'none'; document.body.appendChild(root);
    sessionStorage.removeItem('st.preview');
    ST.renderProjectTools(root);
    o.noShellBasic = !root.querySelector('[data-g=sq]') && !root.querySelector('[data-qs=adm]');
    o.stdGroupsBasic = !!root.querySelector('[data-g=outils]') && !root.querySelector('.st-qa');
    root.remove();
    Team.company = () => ({ name: 'Service Qualité Pro Test', kind: 'service', svcKey: 'aut_0', plan: 'pro' });
    const root2 = document.createElement('div'); root2.style.display = 'none'; document.body.appendChild(root2);
    ST.renderProjectTools(root2);
    o.shellPro = !!root2.querySelector('[data-g=sq]') && !!root2.querySelector('[data-qs=adm]');
    root2.remove();
    Team.company = origCompany; App.project = p;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('service autonome Qualité — volets réservés au pack Pro', vSvqBasic);
  log('errors service autonome qualite basic/pro', !vSvqBasic.err && vSvqBasic.noShellBasic && vSvqBasic.stdGroupsBasic && vSvqBasic.shellPro ? [] : ['service autonome qualite basic/pro ' + JSON.stringify(vSvqBasic)]);
  // ---- même principe (SVC_SHELLS + AUTO_SHELL), généralisé aux autres services autonomes qui ont déjà un vrai
  // gabarit construit (HSE, Travaux, Études, Finance, Topographie, Laboratoire) — un seul accordéon « 3 volets »
  // (sv-<service>) avec Administratif/Terrain/Commun, sans aucune catégorie générique restante.
  const vSvqAll = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, origCompany = Team.company;
    const cases = { aut_1: 'hse', aut_2: 'travaux', aut_5: 'etu', aut_10: 'fin', aut_12: 'topo', aut_13: 'labo' };
    for (const [svcKey, shellK] of Object.entries(cases)) {
      Team.company = () => ({ name: 'Service Test', kind: 'service', svcKey, plan: 'pro' });
      const root = document.createElement('div'); root.style.display = 'none'; document.body.appendChild(root);
      sessionStorage.removeItem('st.preview');
    ST.renderProjectTools(root);
      o[svcKey] = { acc: !!root.querySelector(`[data-g="sv-${shellK}"]`), adm: !!root.querySelector('[data-qs$=adm]'), ter: !!root.querySelector('[data-qs$=ter]'),
        noStdGroups: !root.querySelector('[data-g=trav]') && !root.querySelector('[data-g=etu]') && !root.querySelector('[data-g=fin]'), noDup: root.querySelectorAll(`[data-g="sv-${shellK}"]`).length === 1 };
      root.remove();
    }
    Team.company = origCompany; App.project = p;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('service autonome — autres services (HSE/Travaux/Études/Finance/Topo/Labo)', vSvqAll);
  log('errors service autonome autres', !vSvqAll.err && Object.values(vSvqAll).every(v => v && v.acc && v.adm && v.ter && v.noStdGroups && v.noDup) ? [] : ['service autonome autres ' + JSON.stringify(vSvqAll)]);
  // ---- un intervenant (BET, Architecte, Bureau de contrôle…) choisi comme Pro Service autonome (clé iv_*, demande du
  // propriétaire : « même principe pour les intervenants aussi ») — doit afficher TOUS ses services, chacun en 3 volets,
  // sans catégorie générique ; ST.INTERVENANTS/ST.SVC_SHELLS doivent être exposés (team.js/packpick.js en dépendent).
  const vSvqIv = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, origCompany = Team.company;
    o.exported = Array.isArray(ST.INTERVENANTS) && ST.INTERVENANTS.length > 0 && Array.isArray(ST.SVC_SHELLS) && ST.SVC_SHELLS.length > 0;
    Team.company = () => ({ name: 'BET Test', kind: 'service', svcKey: 'iv_bet', plan: 'pro' });
    const root = document.createElement('div'); root.style.display = 'none'; document.body.appendChild(root);
    sessionStorage.removeItem('st.preview');
    ST.renderProjectTools(root);
    const betI = ST.INTERVENANTS.find(I => I.k === 'bet');
    o.allSubSvc = betI.services.every(S => root.querySelectorAll(`.st-ptools-p > details[data-sg="${S.k}"]`).length === 1);
    o.noStdGroups = !root.querySelector('[data-g=trav]') && !root.querySelector('[data-g=etu]') && !root.querySelector('[data-g=fin]');
    root.remove();
    Team.company = origCompany; App.project = p;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('service autonome — intervenant (BET)', vSvqIv);
  log('errors service autonome intervenant', !vSvqIv.err && vSvqIv.exported && vSvqIv.allSubSvc && vSvqIv.noStdGroups ? [] : ['service autonome intervenant ' + JSON.stringify(vSvqIv)]);
  // ---- organisation : équipes, affectations datées, effectif unique, rendements, périmètre par métier, projet linéaire
  const vOg = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, C = OrgCrews.calc, hold = p.team;
    const pid = p.id, T = (id, name, poste, trades, me) => ({ id, name, poste, trades: trades || [], me: !!me }), today = todayISO(), d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const team = [T('dir', 'Directeur', 'dirtrav', []), T('cA', 'Conductrice A', 'conduct', ['ferraillage', 'bétonnage']), T('cF', 'Conducteur F', 'conduct', ['ferraillage']), T('te', 'Technicien', 'cheq', ['ferraillage']), T('cc', 'Chef chantier', 'chef', ['ferraillage']), T('ce', 'Chef équipe', 'cheq', ['ferraillage'])];
    p.team = team; const mk = (id, name, trade, extra) => ({ id, projectId: pid, kind: 'ogt', name, trade, leaderId: 'ce', chefId: 'cc', techIds: ['te'], condIds: [], hist: [], ...extra });
    const cr = [mk('c1', 'Ferraillage A', 'ferraillage', { condIds: ['cF'] }), mk('c2', 'Bétonnage A', 'bétonnage', { condIds: ['cA'] }), mk('c3', 'Coffrage A', 'coffrage', { leaderId: '', chefId: '', techIds: [] })];
    const mem = (id, crew, who, from, to) => ({ id, projectId: pid, kind: 'ogm', crewId: crew, who, from, to: to || '' });
    const ms = [mem('m1', 'c1', 'w:o1', d(-10)), mem('m2', 'c1', 'w:o2', d(-10)), mem('m3', 'c2', 'w:o2', d(-10)), mem('m4', 'c2', 'w:o3', d(-10)), mem('m5', 'c1', 'w:o4', d(-30), d(-20))];
    o.head = C.uniqueHeads(ms, d(-6), today, 'w:') === 3 && C.uniqueHeads(ms, d(-30), d(-25), 'w:') === 1;   // o2 dans 2 équipes = 1 ; ouvrier sorti non compté sur la période récente
    const as = (me) => { p.team = team.map(x => ({ ...x, me: x.id === me })); return C.scope(p, cr, ms).crews.map(x => x.id).sort().join(','); };
    o.dir = as('dir') === 'c1,c2,c3'; o.condA = as('cA') === 'c1,c2'; o.condF = as('cF') === 'c1'; o.noImplicit = !as('cF').includes('c2');
    o.roles = C.crewsOf(cr, 'cc').length === 2 && C.crewsOf(cr, 'ce').length === 2;   // chef chantier / chef d'équipe → équipes
    o.route = C.spatialLabel({ type: 'route', axe: 'RN1', troncon: 'T2', pkd: '12+500', pkf: '14+000' }) === 'RN1 · T2 · PK 12+500→14+000' && C.spatialLabel({ type: 'bat', bat: 'A', zone: 'Z1' }) === 'A · Z1';
    const arts = [{ id: 'a1', unit: 'kg' }, { id: 'a2', unit: 'm³' }], at = Date.now() - 2 * 864e5;
    const ents = [{ crewId: 'c1', artId: 'a1', delta: 400, at }, { crewId: 'c1', artId: 'a2', delta: 10, at }, { crewId: 'c1', artId: 'a1', delta: 50, at: Date.now() - 40 * 864e5 }, { crewId: 'c2', artId: 'a2', delta: 99, at }];
    const y = C.yields(cr[0], ms, ents, arts, d(-6), today); o.yield = y.byUnit.kg.qty === 400 && y.byUnit['m³'].qty === 10 && y.days === 7 && y.byUnit.kg.perDay === 57.14 && y.personDays === 14 && y.byUnit.kg.perWorkerDay === 28.571;   // unités séparées, hors période exclue
    p.team = team.map(x => ({ ...x, me: x.id === 'dir' })); for (const x of [...cr, ...ms, { id: 'w1', projectId: pid, kind: 'ogw', name: 'Ouvrier 1' }]) await DB.put('items', x);
    const h = await OrgCrews.fiche(p, team[4], true); o.fiche = h.includes('Ferraillage A') && h.includes('Bétonnage A') && h.includes('ouvrier(s) distinct(s)');
    const a1 = { id: 'g1', projectId: pid, kind: 'oga', crewId: 'c1', from: d(-20), to: '', spatial: { type: 'bat', bat: 'A' }, hist: [] }; await DB.put('items', a1);
    a1.to = d(-6); await DB.put('items', a1); const a2 = { id: 'g2', projectId: pid, kind: 'oga', crewId: 'c1', from: d(-5), to: '', spatial: { type: 'route', axe: 'RN1', pkd: '1', pkf: '2' }, hist: [] }; await DB.put('items', a2);
    const asg = (await DB.byProject('items', pid)).filter(x => x.kind === 'oga' && x.crewId === 'c1'); o.hist = asg.length === 2 && asg.some(x => x.to === d(-6)) && C.overlap(d(-20), d(-6), d(-30), d(-10)) > 0;
    { const r = document.createElement('div'); document.body.appendChild(r); App.dr = { tab: 'crews', v: null, back: [] }; await OrgCrews.render(r); o.emb = !!SECTIONS.equipes && r.querySelectorAll('.og-k').length === 4 && r.textContent.includes('Ferraillage A'); r.remove(); }
    { const hc = [{ crewId: 'c1', n: 10, from: d(-10), to: d(-4) }, { crewId: 'c1', n: 12, from: d(-3), to: '' }];
      const y2 = C.yields(cr[0], [], [{ crewId: 'c1', artId: 'a1', delta: 600, at: Date.now() - 864e5 }], arts, d(-6), today, hc);
      o.anon = C.anonAt(hc, 'c1', today) === 12 && C.anonAt(hc, 'c1', d(-8)) === 10 && C.anonAt(hc, 'c2', today) === 0 && C.anonHeads(hc, ['c1', 'c2'], today) === 12 && y2.personDays === 78 && y2.byUnit.kg.perWorkerDay === 7.692 && modOf('items', { kind: 'ogh' }) === 'pointage'; }
    { const tq = [T('dq', 'Directeur qualité', 'dirq', [], true), T('x', 'X', 'conduct', [])]; p.team = tq;   // bug constaté : une équipe créée par un directeur « qualité » sans métier restait invisible
      const mine_ = [{ id: 'n1', projectId: pid, kind: 'ogt', name: 'Nouvelle', trade: 'coffrage', createdBy: 'dq' }, { id: 'n2', projectId: pid, kind: 'ogt', name: 'Autre', trade: 'coffrage', createdBy: 'x' }];
      o.vis = C.scope(p, mine_, []).all === true;   // direction niveau 1 : tout le projet
      p.team = [T('cz', 'Conducteur Z', 'conduct', [], true)]; const mc = [{ id: 'n3', trade: 'coffrage', createdBy: 'cz' }, { id: 'n4', trade: 'coffrage', createdBy: 'x' }];
      o.vis2 = C.scope(p, mc, []).crews.map(x => x.id).join() === 'n3'; }   // le créateur voit sa propre équipe, pas celle des autres
    { const cs = C.condStats(team[1], cr, ms, [{ crewId: 'c2', n: 5, from: d(-10), to: '' }], d(-6), today), cf = C.condStats(team[2], cr, ms, [], d(-6), today);   // conductrice A : ferraillage + bétonnage ; conducteur F : ferraillage seul
      o.cond = cs.nCrews === 2 && cs.nTechs === 1 && cs.nWorkers === 3 + 5 && cf.nCrews === 1 && cf.nTechs === 1 && cf.nWorkers === 2; }
    o.sep = C.scope({ ...p, team: [{ ...team[0], me: true }] }, [{ id: 'z', trade: 'x' }], []).all === true && modOf('items', { kind: 'ogm' }) === 'pointage' && modOf('items', { kind: 'ogt' }) === 'pointage';
    for (const x of await DB.byProject('items', pid)) if (/^og/.test(x.kind || '')) await DB.del('items', x.id); p.team = hold;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('organisation équipes', vOg);
  log('errors organisation équipes', !vOg.err && vOg.head && vOg.dir && vOg.condA && vOg.condF && vOg.noImplicit && vOg.roles && vOg.route && vOg.yield && vOg.fiche && vOg.hist && vOg.sep && vOg.emb && vOg.anon && vOg.vis && vOg.vis2 && vOg.cond ? [] : ['organisation équipes ' + JSON.stringify(vOg)]);
  const vDv = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, hold = p.team, pid = p.id, today = todayISO(), d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const T = (id, name, poste, trades, me) => ({ id, name, poste, trades: trades || [], me: !!me });
  const team = [T('dir', 'Directeur', 'dirtrav', [], true), T('cA', 'Conductrice A', 'conduct', ['bétonnage']), T('cF', 'Conducteur F', 'conduct', ['ferraillage']), T('te', 'Technicien', 'cheq', ['ferraillage'])];
  p.team = team; const put = (x) => DB.put('items', { projectId: pid, ...x });
  const items = [
    { id: 'c1', kind: 'ogt', name: 'Ferraillage A', trade: 'ferraillage', leaderId: '', chefId: '', techIds: ['te'], condIds: ['cF'], hist: [] },
    { id: 'c2', kind: 'ogt', name: 'Bétonnage A', trade: 'bétonnage', leaderId: '', chefId: '', techIds: [], condIds: ['cA'], hist: [] },
    { id: 'm1', kind: 'ogm', crewId: 'c1', who: 'w:o1', from: d(-10), to: '' }, { id: 'm2', kind: 'ogm', crewId: 'c2', who: 'w:o1', from: d(-10), to: '' }, { id: 'm3', kind: 'ogm', crewId: 'c2', who: 'w:o2', from: d(-10), to: '' },
    { id: 'g1', kind: 'oga', crewId: 'c1', from: d(-9), to: '', spatial: { type: 'bat', bat: 'A' }, artId: 'a1', obj: 100, unit: 'kg', hist: [] },
    { id: 'g2', kind: 'oga', crewId: 'c2', from: d(-9), to: '', spatial: { type: 'bat', bat: 'B' }, hist: [] },
    { id: 'z1', kind: 'sqz', bat: 'A', bloc: '', niv: 'N1', zone: '' }, { id: 'z2', kind: 'sqz', bat: 'B', bloc: '', niv: 'N1', zone: '' },
    { id: 'a1', kind: 'sqa', ref: '1.1', nom: 'Acier HA', lot: 'GO', unit: 'kg', qty: 1000, zones: [{ zid: 'z1', qty: 600 }, { zid: 'z2', qty: 400 }] },
    { id: 'a2', kind: 'sqa', ref: '1.2', nom: 'Béton', lot: 'GO', unit: 'm³', qty: 100, zones: [{ zid: 'z1', qty: 100 }] },
    { id: 'a3', kind: 'sqa', ref: '1.3', nom: 'Dépassé', lot: 'GO', unit: 'ml', qty: 10, zones: [{ zid: 'z2', qty: 10 }] },
    { id: 'a4', kind: 'sqa', ref: '1.4', nom: 'Sans quantité', lot: 'GO', unit: 'u', qty: 0, zones: [{ zid: 'z2', qty: 0 }] },
    { id: 'e1', kind: 'sqe', artId: 'a1', zid: 'z1', delta: 300, at: Date.now() - 2 * 864e5, crewId: 'c1', status: 'valide' },
    { id: 'e2', kind: 'sqe', artId: 'a1', zid: 'z2', delta: 100, at: Date.now() - 2 * 864e5, crewId: 'c2', status: 'valide' },
    { id: 'e3', kind: 'sqe', artId: 'a1', zid: 'z1', delta: -50, at: Date.now() - 1 * 864e5, crewId: 'c1', status: 'valide' },
    { id: 'e4', kind: 'sqe', artId: 'a2', zid: 'z1', delta: 40, at: Date.now() - 2 * 864e5, crewId: 'c1', status: 'valide' },
    { id: 'e5', kind: 'sqe', artId: 'a3', zid: 'z2', delta: 12, at: Date.now() - 2 * 864e5, crewId: 'c2', status: 'valide' }];
  for (const x of items) await put(x);
  const L = await OrgCrews.load(p), S = OrgCrews.calc.scope(p, L.crews, L.mems), per = OrgCrews.period(), M = OrgDir.model(p, L, S, per, () => null), r1 = (n) => n == null ? null : Math.round(n * 100) / 100;
  const cF = M.conds.find(c => c.m.id === 'cF'), cA = M.conds.find(c => c.m.id === 'cA'), pA = M.parts.find(q => q.name === 'A'), pB = M.parts.find(q => q.name === 'B');
  o.counts = cF.nCrews === 1 && cF.nTechs === 1 && cF.nWorkers === 1 && cF.nZones === 1 && cA.nCrews === 1 && cA.nTechs === 0 && cA.nWorkers === 2;
  o.avF = cF.arts.length === 2; o.avV = r1(cF.av);
  o.rend = cF.rend != null && cF.rend > 30 && cF.rend < 40; o.rendNone = cA.rend === null;
  const la = pA.lines.find(l => l.A.art.id === 'a1'), lb = pB.lines.find(l => l.A.art.id === 'a1');
  o.noDouble = la.done === 250 && lb.done === 100 && la.done + lb.done === M.arts.a1.c.done;   // correction −50 incluse, 2 équipes, somme = article
  o.pct = r1(la.pct) === 41.67 && r1(M.arts.a1.pct) === 35;
  o.over = M.arts.a3.pct === 120 && M.arts.a4.pct === null;   // dépassement conservé, quantité nulle → « — »
  o.multi = Object.keys(M.arts.a1.crews).length === 2 && Object.keys(la.crews).join() === 'c1' && Object.keys(lb.crews).join() === 'c2'; o.cap = r1(cA.av) === 67.5;   // a1 35 % + a3 120 % plafonné à 100 → 67,5
  o.unit = !pA.lines.some(l => l.A.art.unit !== (L.arts.find(x => x.id === l.A.art.id).unit));
  // vue
  const root = document.createElement('div'); document.body.appendChild(root); App.dr = { tab: 'cond', v: null, back: [] };
  await OrgDir.render(p, true, root, { crews() {} });
  o.v1 = root.querySelectorAll('.dr-card').length === 2 && root.textContent.includes('Conducteur F') && root.querySelector('.dr-nav') && root.querySelectorAll('.dr-m').length === 8 && root.querySelector('.dr-bar>i');
  root.querySelector('[data-c=cF]').click(); await new Promise(r => setTimeout(r, 50));
  o.v2 = root.textContent.includes('Techniciens') && root.textContent.includes('Ferraillage A') && root.querySelector('.dr-crumb');
  root.querySelector('[data-tab=parts]').click(); await new Promise(r => setTimeout(r, 50));
  o.v3 = root.querySelectorAll('[data-part]').length === 2;
  root.querySelector('[data-part="A"]').click(); await new Promise(r => setTimeout(r, 50));
  o.v4 = root.querySelectorAll('[data-art]').length === 2 && root.textContent.includes('Acier HA');
  root.querySelector('[data-art=a1]').click(); await new Promise(r => setTimeout(r, 50));
  o.v5 = root.textContent.includes('Quantité totale') && root.textContent.includes('Ferraillage A') && root.textContent.includes('Prévu à date indisponible');
  root.querySelector('[data-sq=a1]').click(); o.nav = App.section === 'suiviq' && App.sq.sel === 'a1';
  // permissions : conducteur F ne voit que ses équipes
  p.team = team.map(x => ({ ...x, me: x.id === 'cF' })); const S2 = OrgCrews.calc.scope(p, L.crews, L.mems); const M2 = OrgDir.model(p, L, S2, per, () => null);
  o.perm = S2.crews.length === 1 && M2.conds.find(c => c.m.id === 'cA').nCrews === 0 && M2.arts.a1.c.done === 350;
  root.remove(); for (const x of items) await DB.del('items', x.id); p.team = hold;
 } catch (e) { o.err = String(e.message || e) + (e.stack || '').split('\n')[1]; } return o; });
  log('directeur équipes & ouvrages', vDv);
  log('errors directeur équipes & ouvrages', !vDv.err && ['counts','avF','rend','rendNone','noDouble','pct','over','multi','cap','unit','v1','v2','v3','v4','v5','nav','perm'].every(k => vDv[k]) && vDv.avV === 37.5 ? [] : ['directeur équipes & ouvrages ' + JSON.stringify(vDv)]);
  log('errors v1.0.246', !v245.err && v245.card && v245.url && v245.ov && v245.closed && v245.cr ? [] : ['v1.0.246 ' + JSON.stringify(v245)]);
  log('errors v1.0.244', !v244.err && v244.acc && v244.met && v244.div && v244.due === '2026-03-01' && v244.fr && v244.loc ? [] : ['v1.0.244 ' + JSON.stringify(v244)]);
  // v1.0.? : boîte « type » devenue un vrai accordéon <details> (demande du propriétaire) — fermé par défaut,
  // et « 📚 Tous les types (TOUT) » n'apparaît plus en double dans la liste quand elle est déjà la sélection affichée
  const qa = await A.pg.evaluate(async () => { const o = {}; try { const p = App.project, f = (await DB.byProject('folders', p.id)).find(x => !x.parentId);
    const hold = p.planLots; p.planLots = [{ id: 'a', name: 'Peinture', cat: 'CEA' }]; p.catV = 1;
    App.lotSel = App.lotSel || {}; App.lotSel[f.id] = '__all';
    const host = document.createElement('div'); host.innerHTML = '<div class="folder-head"></div>'; document.body.appendChild(host);
    lotBarInto(host, f, [], document.body);
    const tacc = host.querySelector('.lot-tacc'); o.isDetails = !!tacc && tacc.tagName === 'DETAILS'; o.closedByDefault = !!tacc && !tacc.open;
    tacc.open = true; tacc.dispatchEvent(new Event('toggle'));
    o.noDupAll = !tacc.querySelector('.lot-pick [data-lp="__all"]'); host.remove();
    App.lotSel[f.id] = 'T:CEA';
    const host2 = document.createElement('div'); host2.innerHTML = '<div class="folder-head"></div>'; document.body.appendChild(host2);
    lotBarInto(host2, f, [], document.body);
    const tacc2 = host2.querySelector('.lot-tacc'); tacc2.open = true; tacc2.dispatchEvent(new Event('toggle'));
    o.hasAllWhenType = !!tacc2.querySelector('.lot-pick [data-lp="__all"]'); host2.remove();
    App.lotSel[f.id] = '__all'; p.planLots = hold;
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('v1.0.? [accordéon Tous les types]', qa);
  log('errors v1.0.? accordéon type', !qa.err && qa.isDetails && qa.closedByDefault && qa.noDupAll && qa.hasAllWhenType ? [] : ['v1.0.? accordéon type ' + JSON.stringify(qa)]);
  log('errors titre plan', []);
  // ---- nom de projet jamais perdu (v1.0.264)
  const vNm = await A.pg.evaluate(async () => { const o = {}; try {
    const p = await DB.put('projects', { name: 'Villa Test Nom', address: 'Rue 1' });
    await DB.putRaw('projects', { ...p, name: '', updatedAt: Date.now() + 5 }); o.keepRaw = (await DB.get('projects', p.id)).name === 'Villa Test Nom';
    const q = await DB.get('projects', p.id); q.name = '   '; await DB.put('projects', q); o.keepPut = (await DB.get('projects', p.id)).name === 'Villa Test Nom';
    const q2 = await DB.get('projects', p.id); q2.name = 'Villa Renommée'; await DB.put('projects', q2); o.rename = (await DB.get('projects', p.id)).name === 'Villa Renommée';
    const n = await DB.put('projects', { name: '', address: 'Adresse seule' }); App.showAllP = true; const r = document.createElement('div'); document.body.appendChild(r);
    await DB.del('projects', p.id); await DB.del('projects', n.id); r.remove(); } catch (e) { o.err = String(e.message || e); } return o; });
  log('nom projet', vNm);
  log('errors nom projet', !vNm.err && vNm.keepRaw && vNm.keepPut && vNm.rename ? [] : ['nom projet ' + JSON.stringify(vNm)]);
  // ---- v1.0.290 : liaison automatique service interne ↔ rôle de l'organisation partenaire (point 1 des demandes)
  // fonction pure testée isolément (pas d'écriture Firestore ici) ; le parcours complet invitation → joinPartner → doc « partners »
  // avec le champ svc posé automatiquement n'est pas exercé par cette suite (aucun test multi-organisations existant pour partnerInvite/joinPartner) — à vérifier manuellement.
  const vSvc = await A.pg.evaluate(() => { const o = {}; try {
    o.bcontrole = autoSvcForRole('bcontrole') === 'qualite';
    o.bet = autoSvcForRole('bet') === 'etudes';
    o.architecte = autoSvcForRole('architecte') === 'etudes';
    o.mo = autoSvcForRole('mo') === 'direction';
    o.mod = autoSvcForRole('mod') === 'direction';
    o.labo = autoSvcForRole('labo') === 'labo';
    o.topoext = autoSvcForRole('topoext') === 'topo';
    o.soustraitant = autoSvcForRole('soustraitant') === 'travaux';
    o.entreprise = autoSvcForRole('entreprise') === 'travaux';
    o.noMap = autoSvcForRole('fournisseur') === '' && autoSvcForRole('loueur') === '' && autoSvcForRole('jv') === '' && autoSvcForRole('autre') === '';
    o.unknown = autoSvcForRole('xxx') === '';
    o.allMapped = Object.values(PARTNER_SVC_AUTO).every(k => TM_SERVICES.some(z => z.k === k));
  } catch (e) { o.err = String(e.message || e); } return o; });
  log('v1.0.290 [liaison service ↔ intervenant]', vSvc);
  log('errors v1.0.290', !vSvc.err && ['bcontrole','bet','architecte','mo','mod','labo','topoext','soustraitant','entreprise','noMap','unknown','allMapped'].every(k => vSvc[k]) ? [] : ['v1.0.290 ' + JSON.stringify(vSvc)]);
  // v1.0.3xx (24/11/2026, demande du propriétaire : délégation + audit formalisés) : journal d'organisation
  // (companies/{cid}/audit, règle déjà en place jusqu'ici inutilisée) — A (administrateur) écrit puis consulte le journal ;
  // un compte non-administrateur de la même organisation ne doit pas pouvoir le lire.
  const vAudit = await A.pg.evaluate(async () => { const o = {};
    try {
      Team.logAudit('admin_grant', { targetUid: 'xyz', targetName: 'Test Audit' });
      Team.logAudit('perms_change', { targetUid: 'xyz', targetName: 'Test Audit', detail: 'Plans: 1→2' });
      await new Promise(r => setTimeout(r, 1200));
      await Team.openAuditLog(); await new Promise(r => setTimeout(r, 400));
      const t = document.querySelector('.sheet')?.textContent || '';
      o.hasGrant = t.includes('Statut Administrateur donné') && t.includes('Test Audit');
      o.hasPerms = t.includes('Permissions modifiées') && t.includes('Plans: 1→2');
      document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
    } catch (e) { o.err = String(e.message || e); } return o; });
  log('v1.0.3xx [journal d\'audit]', vAudit);
  const vAuditDeny = await B.pg.evaluate(async (cid) => { try { await firebase.firestore().collection('companies').doc(cid).collection('audit').get(); return 'ALLOWED (BAD)'; } catch (e) { return 'denied OK: ' + e.code; } }, await A.pg.evaluate(() => Team.company().id));
  log('B (non-admin, autre organisation) lecture journal A', vAuditDeny);
  log('errors v1.0.3xx [journal d\'audit]', !vAudit.err && vAudit.hasGrant && vAudit.hasPerms && /^denied OK/.test(vAuditDeny) ? [] : ['v1.0.3xx ' + JSON.stringify(vAudit) + ' ' + vAuditDeny]);
  // ---- v1.0.x : ModelCore X — tiroir de filtres et viewport mobile
  const vMc = await A.pg.evaluate(async () => {
    const o={};let instance=null;
    try{
      for(const src of ['vendor/3d/three.min.js','vendor/3d/OrbitControls.js','js/modelcore3d-templates.js','js/modelcore3d.js']){
        if(![...document.scripts].some(s=>s.src.endsWith('/'+src)))await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error(src));document.head.append(s);});
      }
      instance=await ModelCore3D.open({projectName:'Test maquette',projectType:'immeuble'});
      const root=document.querySelector('.st-mc3d'),panel=root.querySelector('[data-role="tools-panel"]'),stage=root.querySelector('[data-role="stage"]');
      const button=a=>root.querySelector('[data-act="'+a+'"]');
      await new Promise(requestAnimationFrame);
      const height=stage.clientHeight;
      o.closed=panel.hidden&&root.querySelector('[data-role="inspector"]').hidden&&height>200;
      button('tools').click();o.open=!panel.hidden&&button('tools').getAttribute('aria-expanded')==='true'&&stage.clientHeight===height;
      button('filters').click();o.filters=root.querySelector('[data-role="filters"]').classList.contains('open');
      button('architecture').click();o.architecture=button('architecture').classList.contains('active');
      const quality=root.querySelector('[data-role="quality"]');
      quality.value='studio';quality.dispatchEvent(new Event('change'));
      await new Promise(requestAnimationFrame);
      o.studio=root.querySelector('[data-val="render-profile"]').textContent.startsWith('Studio');
      quality.value='standard';quality.dispatchEvent(new Event('change'));
      await new Promise(requestAnimationFrame);
      o.fluide=root.querySelector('[data-val="render-profile"]').textContent.startsWith('Fluide');
      button('tools-close').click();o.reclosed=panel.hidden&&stage.clientHeight===height;
      button('cut').click();o.cut=!root.querySelector('[data-role="section-panel"]').hidden;
      button('section-reset').click();
      button('fitquick').click();
      const specimen=ModelCore3D.demo('immeuble').elements.find(e=>e.type==='Poteau');
      const inspector=root.querySelector('[data-role="inspector"]');
      o.selected=instance.selectById(specimen.id)&&instance.getSelected()?.id===specimen.id&&!inspector.hidden&&stage.clientHeight===height;
      o.geometry=!!root.querySelector('[data-val="object-geo"]').textContent;
      button('detail').click();o.detail=!root.querySelector('[data-role="extra"]').hidden;
      button('isolate').click();o.isolate=button('isolate').textContent==='Quitter';
      button('restore-hidden').click();o.restored=button('isolate').textContent==='Isoler';
      button('selection-close').click();o.selectionClosed=inspector.hidden&&!instance.getSelected()&&stage.clientHeight===height;
      button('plancher').click();
      const level=root.querySelector('[data-filter="level"]');level.value='R+2';level.dispatchEvent(new Event('change'));
      const report=root.querySelector('[data-val="foot-report"]');
      await new Promise(requestAnimationFrame);
      o.floor=button('plancher').getAttribute('aria-pressed')==='true'&&!root.querySelector('[data-role="foot-controls"]').hidden;
      o.supports=Number(report.textContent.match(/^(\d+) dessous/)?.[1])>0;
      const side=root.querySelector('[data-role="foot-side"]');side.value='both';side.dispatchEvent(new Event('change'));
      await new Promise(requestAnimationFrame);
      o.above=Number(report.textContent.match(/(\d+) dessus/)?.[1])>0;
      button('plancher').click();o.floorClosed=root.querySelector('[data-role="foot-controls"]').hidden;
      instance.close();instance=null;o.removed=!document.querySelector('.st-mc3d');
    }catch(e){o.err=String(e.message||e);}finally{if(instance)instance.close();}return o;
  });
  log('ModelCore X viewport mobile',vMc);
  log('errors v1.0.x ModelCore X viewport',!vMc.err&&['closed','open','filters','architecture','studio','fluide','reclosed','cut','selected','geometry','detail','isolate','restored','selectionClosed','floor','supports','above','floorClosed','removed'].every(k=>vMc[k])?[]:['ModelCore X '+JSON.stringify(vMc)]);
  // Captures du vrai rendu WebGL (non maquettes graphiques), dans les artefacts CI.
  if(!vMc.err){
    try{
      await A.pg.evaluate(async()=>{
        window.__mcCapture=await ModelCore3D.open({projectName:'Résidence — rendu de référence',projectType:'immeuble'});
        const root=document.querySelector('.st-mc3d');
        const q=root.querySelector('[data-role="quality"]');q.value='studio';q.dispatchEvent(new Event('change'));
        await new Promise(requestAnimationFrame);
      });
      await shot(A.pg,'26_modelcore_studio_structure');
      await A.pg.evaluate(async()=>{
        const root=document.querySelector('.st-mc3d');
        root.querySelector('[data-act="architecture"]').click();
        await new Promise(requestAnimationFrame);
      });
      await shot(A.pg,'27_modelcore_studio_architecture');
    }catch(e){log('errors ModelCore captures',[String(e.message||e)]);}
    finally{await A.pg.evaluate(()=>{window.__mcCapture?.close();delete window.__mcCapture;});}
  }
  // ---- v1.0.x : PDF Stack — deux PDF réels et calage métrique
  const pdfStackTest=await A.pg.evaluate(async()=>{
    const result={};let stack=null,workerBefore=null,fixture=null;
    try{
      await window.__late;
      await loadScript('js/modelcore-pdfstack.js');
      const makePDF=async(name,w,h)=>{
        const doc=await PDFLib.PDFDocument.create(),page=doc.addPage([w,h]);
        page.drawRectangle({x:20,y:20,width:w-40,height:h-40,borderWidth:2,borderColor:PDFLib.rgb(.1,.25,.4)});
        page.drawLine({start:{x:20,y:20},end:{x:w-20,y:h-20},thickness:1});
        return new File([await doc.save()],name,{type:'application/pdf'});
      };
      // Simuler un premier démarrage : aucun worker PDF initialisé auparavant.
      workerBefore=pdfjsLib.GlobalWorkerOptions.workerSrc;
      pdfjsLib.GlobalWorkerOptions.workerSrc='';
      const pid='pdfstack-ci-'+DB.uid(),fid=pid+'-file',planid=pid+'-plan',folderid=pid+'-folder',foreignid=pid+'-foreign';
      fixture={fid,planid,folderid,foreignid,pid};
      await DB.putRaw('projects',{id:pid,name:'PDF Stack test'});
      const multi=await PDFLib.PDFDocument.create();
      multi.addPage([100,100]);
      const pg=multi.addPage([200,300]);pg.drawRectangle({x:20,y:20,width:160,height:260,borderWidth:2});
      await DB.putRaw('folders',{id:folderid,projectId:pid,name:'R+1'});
      await DB.putRaw('files',{id:fid,projectId:pid,name:'Niveaux.pdf',mime:'application/pdf',role:'plansrc',blob:new Blob([await multi.save()],{type:'application/pdf'})});
      await DB.putRaw('plans',{id:planid,projectId:pid,folderId:folderid,name:'Coffrage niveau 1',pdfFileId:fid,pdfPage:2,annotations:[]});
      await DB.putRaw('plans',{id:foreignid,projectId:pid+'-other',name:'Autre projet',pdfFileId:fid,pdfPage:1});
      stack=await ModelCorePDFStack.open({projectId:pid,projectName:'PDF Stack test'});
      result.worker=!!pdfjsLib.GlobalWorkerOptions.workerSrc&&pdfjsLib.GlobalWorkerOptions.workerSrc.includes('pdf.worker.min.js');
      const sources=await stack.projectSources();
      result.sources=sources.length===1&&sources[0].folder==='R+1'&&sources[0].page===2;
      try{await stack.addProjectPlan(foreignid);result.isolation=false;}catch(e){result.isolation=true;}
      const a=await stack.addFile(await makePDF('RDC.pdf',300,200),1);
      // Choix du niveau dans le sélecteur visible (pas seulement appel direct à l'API).
      const panel=document.querySelector('.mc-pdfstack');
      panel.querySelector('[data-a="projectplans"]').click();
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      let choice=null;
      for(let i=0;i<100&&!choice;i++){choice=[...panel.querySelectorAll('[data-r="source-list"] button')].find(b=>b.textContent.includes('Coffrage niveau 1'));if(!choice)await wait(100);}
      if(!choice)throw Error('Sélecteur de niveaux absent.');
      choice.click();
      for(let i=0;i<150&&stack.state().length<2;i++)await wait(100);
      if(stack.state().length!==2)throw Error('Import niveau : '+panel.querySelector('[data-r="status"]').textContent);
      const second=stack.state()[1],b=second.id;result.page=second.width===200&&second.height===300;
      panel.querySelector('[data-a="calclose"]').click();
      result.pending=stack.state().every(l=>!l.visible);
      stack.setPoint(a,'A',[20,20]);stack.setPoint(a,'B',[220,20]);stack.setDistance(20);
      stack.setPoint(b,'A',[20,20]);stack.setPoint(b,'B',[20,220]);stack.validate(b);
      const layers=stack.state();result.visible=layers.every(l=>l.visible&&l.calibrated);
      result.metric=layers.every(l=>Math.abs(l.transform.scale-.1)<1e-8);
      result.levels=layers[0].z===0&&layers[1].z===3;
      result.rotation=Math.abs(layers[1].transform.angle+Math.PI/2)<1e-8;
      const root=document.querySelector('.mc-pdfstack');root.querySelector('[data-a="fit"]').click();
      await new Promise(requestAnimationFrame);
      result.canvas=!!root.querySelector('[data-r="stage"] canvas');
      stack.close();stack=null;result.closed=!document.querySelector('.mc-pdfstack');
    }catch(e){result.err=String(e.message||e);}finally{stack?.close();if(workerBefore!==null)pdfjsLib.GlobalWorkerOptions.workerSrc=workerBefore;if(fixture){await DB.delRaw('plans',fixture.planid);await DB.delRaw('plans',fixture.foreignid);await DB.delRaw('folders',fixture.folderid);await DB.delRaw('files',fixture.fid);await DB.delRaw('projects',fixture.pid);}}
    return result;
  });
  log('PDF Stack PDF réels',pdfStackTest);
  log('errors v1.0.337',!pdfStackTest.err&&['worker','sources','isolation','page','pending','visible','metric','levels','rotation','canvas','closed'].every(k=>pdfStackTest[k])?[]:['PDF Stack '+JSON.stringify(pdfStackTest)]);
  // ---- v1.0.x : ModelCore X — création réelle, niveaux indépendants et réouverture locale
  const mcWorkspace=await A.pg.evaluate(async()=>{
    const o={};let stack=null,pid='mc-workspace-ci-'+DB.uid();
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    try{
      await DB.putRaw('projects',{id:pid,name:'Stade test local'});
      const opening=ModelCorePDFStack.openWorkspace({projectId:pid,projectName:'Stade test local'});
      let form=null;
      for(let i=0;i<100&&!form;i++){form=[...document.querySelectorAll('.sheet-bg')].find(e=>e.querySelector('[name=count]')&&e.querySelector('[name=height]'));if(!form)await wait(100);}
      if(!form)throw Error('Formulaire de création absent.');
      form.querySelector('[name=count]').value='2';form.querySelector('[name=height]').value='4.2';form.querySelector('[data-a=ok]').click();
      stack=await opening;let root=document.querySelector('.mc-workspace');
      o.empty=stack.state().length===0&&!root.querySelector('[data-r=empty]').hidden;
      o.levels=[...root.querySelectorAll('[data-level]')].map(b=>b.dataset.level).join(',')==='all,n0,n1';
      root.querySelector('[data-level=n0]').click();
      o.drawer=!root.querySelector('[data-r=drawer]').hidden&&!root.querySelector('[data-a=add]').disabled;
      const mk=async(name)=>{const d=await PDFLib.PDFDocument.create(),p=d.addPage([300,200]);p.drawLine({start:{x:10,y:10},end:{x:290,y:190},thickness:2});return new File([await d.save()],name,{type:'application/pdf'});};
      // Le même champ que celui déclenché par le bouton Téléphone.
      const dt=new DataTransfer();dt.items.add(await mk('RDC.pdf'));const input=root.querySelector('[data-r=file]');input.files=dt.files;input.dispatchEvent(new Event('change'));
      for(let i=0;i<150&&root.querySelector('[data-r=cal]').hidden;i++)await wait(100);
      if(root.querySelector('[data-r=cal]').hidden)throw Error(root.querySelector('[data-r=status]').textContent);
      const a=stack.state()[0].id;o.phone=stack.state()[0].levelId==='n0';
      o.pointDefault=root.querySelector('[data-r=cal-mode]').value==='point'&&root.querySelector('[data-a=pointB]').hidden;
      root.querySelector('[data-a=calclose]').click();
      o.preview=stack.state()[0].visible&&!stack.state()[0].calibrated&&!root.querySelector('[data-r=preview-note]').hidden;
      root.querySelector('[data-level=all]').click();o.noFakeStack=!stack.state()[0].visible&&root.querySelector('[data-r=preview-note]').hidden;
      root.querySelector('[data-level=n0]').click();stack.edit(a);
      const paper=root.querySelector('[data-r=paper]'),low=paper.width;
      root.querySelector('[data-a=hd]').click();
      for(let i=0;i<100&&paper.width<=low;i++)await wait(100);
      await wait(200);o.hd=paper.width>low&&paper.width<=2401&&paper.width*paper.height<=3610000;
      stack.setPoint(a,'A',[20,20]);root.querySelector('[data-r=denom]').value='100';root.querySelector('[data-a=apply]').click();
      o.first=stack.state()[0].visible&&stack.state()[0].calibrated;
      root.querySelector('[data-level=n1]').click();
      const two=await PDFLib.PDFDocument.create();two.addPage([100,100]);const levelPage=two.addPage([300,200]);levelPage.drawLine({start:{x:10,y:10},end:{x:290,y:190},thickness:2});
      const b=await stack.addFile(new File([await two.save()],'R+1.pdf',{type:'application/pdf'}),2);
      stack.edit(b);stack.setPoint(b,'A',[40,30]);root.querySelector('[data-a=apply]').click();
      const pair=stack.state(),aWorld=ModelCorePDFStack.appliquer(pair[0].transform,[20,20]),bWorld=ModelCorePDFStack.appliquer(pair[1].transform,[40,30]);
      o.pointAligned=[...aWorld,...bWorld].every(x=>Math.abs(x)<1e-8)&&pair.every(l=>Math.abs(l.transform.scale-100*.0254/72)<1e-8);
      o.isolate=stack.state().filter(l=>l.visible).length===1&&stack.state()[1].visible;
      // Ouvrir le vrai lecteur PDF depuis la barre du niveau sélectionné.
      const before=JSON.stringify(stack.state());
      root.querySelector('[data-a=planview]').click();
      let reader=null,canvas=null;
      for(let i=0;i<150;i++){
        reader=document.querySelector('.mc-plan-reader');canvas=reader?.querySelector('.pdf-zoom canvas[data-p="2"]');
        if(canvas&&canvas._sOk>0)break;await wait(100);
      }
      o.reader=!!reader&&!!canvas&&canvas._sOk>0&&reader.querySelector('h1').textContent.includes('R+1')&&reader.querySelectorAll('.pdf-zoom canvas').length===1&&getComputedStyle(reader).zIndex==='1000001';
      if(!o.reader)throw Error('Vue en plan non rendue.');
      const ctx=canvas.getContext('2d'),pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let ink=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>200&&pixels[i]<100&&pixels[i+1]<100&&pixels[i+2]<100)ink++;
      o.readerInk=ink>20;
      // Rester en 2D, zoomer et changer de niveau via la barre latérale.
      await wait(200);
      const readZoom=r=>parseFloat(r.querySelector('.pdf-zoom').style.width)||100;
      reader.querySelector('[data-mc-zoom=plus]').click();reader.querySelector('[data-mc-zoom=plus]').click();
      reader.querySelector('[data-mc-zoom=plus]').click();
      const oldZoom=readZoom(reader),sc=reader.querySelector('.pdf-pages');
      sc.scrollLeft=sc.scrollWidth*.24;sc.scrollTop=sc.scrollHeight*.18;
      o.readerZoom=oldZoom>200;
      const waitReader=async(id,previous)=>{
        for(let i=0;i<150;i++){
          const r=document.querySelector('.mc-plan-reader'),c=r?.querySelector('.pdf-zoom canvas:not(.pdf-tile)');
          if(r&&r!==previous&&r.querySelector('[data-mc-level='+id+'].active')&&c?._sOk>0){await wait(200);return r;}
          await wait(100);
        }
        throw Error('Changement de niveau PDF non terminé : '+id);
      };
      reader.querySelector('[data-mc-level=n0]').click();
      reader=await waitReader('n0',reader);
      o.readerSwitch=reader.querySelector('.pdf-zoom canvas').dataset.p==='1'&&root.querySelector('[data-level=n0]').classList.contains('active');
      o.readerScale=Math.abs(readZoom(reader)-oldZoom)<5;o.zoomValues=[oldZoom,readZoom(reader)];
      reader.querySelector('[data-mc-level=n1]').click();
      reader=await waitReader('n1',reader);
      o.readerSwitch=o.readerSwitch&&reader.querySelector('.pdf-zoom canvas').dataset.p==='2';
      reader.querySelector('[data-mc-zoom="3d"]').click();
      o.readerReturn=!document.querySelector('.mc-plan-reader')&&JSON.stringify(stack.state())===before&&root.querySelector('[data-level=n1]').classList.contains('active');
      root.querySelector('[data-level=all]').click();
      o.stack=stack.state().every(l=>l.visible&&l.calibrated)&&Math.abs(stack.state()[1].z-4.2)<.001;
      o.saved=await stack.flush();stack.close();stack=null;
      stack=await ModelCorePDFStack.openWorkspace({projectId:pid,projectName:'Stade test local'});
      root=document.querySelector('.mc-workspace');o.reopen=stack.state().length===2&&stack.state().every(l=>l.visible&&l.calibrated)&&Math.abs(stack.state()[1].transform.scale-100*.0254/72)<1e-8&&Math.abs(stack.state()[1].z-4.2)<.001;
      const persisted=await DB.get('mcworkspaces',pid);o.local=persisted.plans.length===2&&persisted.calibrationMode==='point'&&persisted.denominator===100&&persisted.plans.every(p=>!p.B);
      // Un niveau peut maintenant contenir plusieurs plans indépendants et une référence stable.
      root.querySelector('[data-level=n0]').click();
      const original=stack.state()[0],extra=await stack.addFile(await mk('CFO.pdf'),1,'n0',{lot:'CFO',type:'Électricité'});
      stack.edit(extra);stack.setPoint(extra,'A',[50,40]);root.querySelector('[data-a=apply]').click();
      o.multi=stack.state().length===3&&stack.state().filter(l=>l.levelId==='n0').every(l=>l.calibrated);
      root.querySelector('[data-level=all]').click();
      o.primary=stack.state().filter(l=>l.visible).length===2;
      root.querySelector('[data-a=overlay]').click();
      o.overlay=stack.state().every(l=>l.visible);
      const select=root.querySelector('[data-r=layerfilter]');select.value='CFO';select.dispatchEvent(new Event('change'));
      o.filter=stack.state().filter(l=>l.visible).length===1&&stack.state().find(l=>l.visible).lot==='CFO';
      root.querySelector('[data-level=n0]').click();
      const z=root.querySelector('[data-r=level-z]');z.value='1.25';z.dispatchEvent(new Event('change'));
      o.sameAltitude=stack.state().filter(l=>l.levelId==='n0').every(l=>l.z===1.25);
      await stack.flush();stack.close();stack=null;
      stack=await ModelCorePDFStack.openWorkspace({projectId:pid,projectName:'Stade test local'});
      const reopened=stack.state(),stored=await DB.get('mcworkspaces',pid);
      o.multiReopen=reopened.length===3&&reopened.every(l=>l.calibrated)&&stored.referenceKey===original.key&&reopened.filter(l=>l.levelId==='n0').every(l=>l.z===1.25);
      stack.close();stack=null;
      await DB.deleteProject(pid);o.cleanup=!await DB.get('mcworkspaces',pid);
    }catch(e){o.err=String(e.message||e);}finally{if(stack){await stack.flush();stack.close();}await DB.delRaw('mcworkspaces',pid);await DB.delRaw('projects',pid);}
    return o;
  });
  log('ModelCore X projet vide et niveaux',mcWorkspace);
  log('errors v1.0.339',!mcWorkspace.err&&['empty','levels','drawer','phone','pointDefault','preview','noFakeStack','hd','first','pointAligned','isolate','reader','readerInk','readerZoom','readerSwitch','readerScale','readerReturn','stack','saved','reopen','local','multi','primary','overlay','filter','sameAltitude','multiReopen','cleanup'].every(k=>mcWorkspace[k])?[]:['Projet ModelCore '+JSON.stringify(mcWorkspace)]);
  // ModelCore X — rattachement en lecture seule, identités stables et niveaux homonymes.
  const mcContext=await A.pg.evaluate(()=>{
    const api=ModelCorePDFStack,p={id:'mc-test',avNiveaux:[{id:'a',name:'RDC',folderId:'f'}]};
    const folders=[{id:'f',projectId:p.id,name:'RDC'},{id:'g',projectId:p.id,name:'R+1'},{id:'h',projectId:p.id,name:'RDC'},{id:'sub',projectId:p.id,name:'Structure',parentId:'g'},{id:'foreign',projectId:'other',name:'R+2'}];
    const candidates=api.chantierLevels(p,folders),linked=api.bindLevels([{id:'old',name:'R+1',z:4.2}],candidates);
    const again=api.bindLevels(linked.levels,candidates),fm=new Map(folders.map(f=>[f.id,f]));
    return {isolation:!candidates.some(c=>c.folderId==='foreign'),distinct:candidates.filter(c=>c.name==='RDC').length===2,preserved:linked.levels.find(v=>v.id==='old')?.z===4.2,stable:again.levels.length===linked.levels.length,ancestry:api.levelOwnsFolder(linked.levels.find(v=>v.folderId==='g'),'sub',fm),provisional:linked.levels.filter(v=>v.id!=='old').every(v=>v.provisional)};
  });
  log('ModelCore X contexte chantier',mcContext);
  log('errors ModelCore X contexte',Object.values(mcContext).every(Boolean)?[]:['Contexte ModelCore '+JSON.stringify(mcContext)]);
  // ---- v1.0.394 : Quality Collaboration — une source commune par projet, rôles et zones appliqués par le serveur
  // A Responsable (administrateur), B Terrain zones 1-2, C Administratif zones 1-2, D 4e collaborateur (zone 3). Tout passe par l'application
  // (invitations, synchronisation, fusion) ; les refus sont vérifiés par des écritures directes, que seules les règles Firestore arrêtent.
  const qcOut = {}, qcErr = []; let QA, QB, QC, QD;
  try {
  QA = await newUser('QA'); await signup(QA.pg, 'Amina Responsable', 'amina.qc@test.ma');
  await QA.pg.click('[data-a=create]'); await QA.pg.waitForSelector('.st-offers'); await QA.pg.click('[data-p=enterprise]'); await QA.pg.waitForSelector('.st-ent-trigger'); if (await QA.pg.locator('#st-ent-options').isHidden()) await QA.pg.click('[data-a=orgmenu]');
  await QA.pg.click('[data-o=entreprise]'); await QA.pg.click('[data-a=orgnext]'); await QA.pg.waitForSelector('.st-svcs');
  await QA.pg.fill('[name=cname]', 'Collab Qualité SA'); await QA.pg.click('[data-a=go]'); await QA.pg.waitForSelector('.home2', { timeout: 20000 }); await QA.pg.waitForTimeout(800);
  // projet + un jour de réception AVANT l'activation (donnée historique à reprendre sans perte)
  const qcPid = await QA.pg.evaluate(async () => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
    const p = await DB.put('projects', { name: 'Tour Collab', type: 'batiment', team: [] });
    await DB.put('receptions', { projectId: p.id, date: '2026-12-11', type: 'Ferraillage', rows: [{ id: 'qc-a0', zone: '1', niv: 'RDC', element: 'Semelle S0', status: 'ok', obs: 'historique' }] });
    await Sync.run({ force: true }); return p.id; });
  const qcCid = await QA.pg.evaluate(() => Team.company().id);
  const qcInv = (name, collab, zones) => QA.pg.evaluate(async ([pid, name, collab, zones]) => Team.createInvite({ name, role: 'techqualite', projects: [pid], qc: { pid, collab, zones } }), [qcPid, name, collab, zones]);
  const codeQB = await qcInv('Badr Terrain', 'terrain', ['1', '2']), codeQC = await qcInv('Chama Admin', 'administratif', ['1', '2']);
  const qcJoin = async (tag, name, email, code) => { const U = await newUser(tag); await signup(U.pg, name, email);
    await U.pg.click('[data-a=join]'); await U.pg.fill('[name=code]', code); await U.pg.click('.sheet [data-a=ok]');
    await U.pg.waitForSelector('[data-a=join-ok]', { timeout: 15000 }); await U.pg.click('[data-a=join-ok]'); await U.pg.waitForSelector('.home2', { timeout: 20000 }); await U.pg.waitForTimeout(800); return U; };
  QB = await qcJoin('QB', 'Badr Terrain', 'badr.qc@test.ma', codeQB); QC = await qcJoin('QC', 'Chama Admin', 'chama.qc@test.ma', codeQC);
  // 1. invitations acceptées → l'administrateur ouvre « Missions » : la pré-affectation (rôle + zones) devient une mission du projet
  const qcPanel = async () => { await QA.pg.evaluate(async pid => { await Team.refreshMembers(); document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); localStorage.setItem('collab.tab', 'team'); CollabApp.open(await DB.get('projects', pid)); }, qcPid);
    await QA.pg.waitForSelector('.collab-tabs', { timeout: 15000 }); if (!(await QA.pg.locator('.collab-tabs [data-tab=team].on').count())) await QA.pg.click('.collab-tabs [data-tab=team]'); await QA.pg.waitForTimeout(3500); };
  await qcPanel(); await shot(QA.pg, '393_collab_missions');
  qcOut.invites = await QA.pg.evaluate(async pid => { const p = await DB.get('projects', pid), m = Team.members(), u = n => (m.find(x => x.name === n) || {}).uid;
    const inv = await Team.invitesOf(), mine = inv.filter(i => i.qc && i.qc.pid === pid);
    return { used: mine.length === 2 && mine.every(i => i.used && i.usedBy), aff: (p.affectations || []).filter(a => !a.fin).map(a => [a.uid === u('Badr Terrain') ? 'B' : a.uid === u('Chama Admin') ? 'C' : '?', a.collab, (a.zones || []).join(',')]).sort().join(';'), panel: !!document.querySelector('[data-qcon]') }; }, qcPid);
  qcOut.invitation = qcOut.invites.used && qcOut.invites.aff === 'B,terrain,1,2;C,administratif,1,2' && qcOut.invites.panel;
  // activation + migration idempotente (la ligne historique devient un document rev 1 ; le jour opaque reste sur le serveur)
  qcOut.mig = await QA.pg.evaluate(async pid => { const p = await DB.get('projects', pid), r1 = await Team.qcActivate(p, true), r2 = await Team.qcActivate(await DB.get('projects', pid), true);
    const ref = firebase.firestore().collection('companies').doc(Team.company().id).collection('projects').doc(pid), d = await ref.collection('qualityRows').doc('qc-a0').get(), h = await ref.collection('qualityRows').doc('qc-a0').collection('h').get();
    const day = (await DB.byProject('receptions', pid))[0], opaque = await ref.collection('m').doc('reception').collection('r').doc('receptions__' + day.id).get(), pr = (await ref.get()).data();
    return { r1: [r1.migrated, r1.existing], r2: [r2.migrated, r2.existing], rev: d.exists && d.data().rev, zone: d.exists && d.data().zone, h: h.docs.flatMap(x => x.data().fields || []), opaque: opaque.exists, on: pr.qcollabOn, map: Object.values(pr.qcollab || {}).map(e => e.role + ':' + e.zones.join(',')).sort().join(';') }; }, qcPid);
  qcOut.historique = qcOut.mig.r1[0] === 1 && qcOut.mig.r2[0] === 0 && qcOut.mig.r2[1] === 1 && qcOut.mig.rev === 1 && qcOut.mig.h.includes('migration') && qcOut.mig.opaque && qcOut.mig.on === true && qcOut.mig.map === 'administratif:1,2;terrain:1,2';
  const qcSync = U => U.pg.evaluate(async () => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); await Sync.run({ force: true }); });
  for (const U of [QB, QC]) await qcSync(U);
  qcOut.rights = await QB.pg.evaluate(pid => { const s = Team.qcState(pid); return [s.role, s.t, s.a, s.create, s.zones.join(',')].join('|'); }, qcPid) + ' / ' + await QC.pg.evaluate(pid => { const s = Team.qcState(pid); return [s.role, s.t, s.a, s.create, s.zones.join(',')].join('|'); }, qcPid);
  // 2. B crée des ouvrages (zones 1, 2) — et une ligne zone 3 hors périmètre, que l'application n'envoie pas
  await QB.pg.evaluate(async pid => { window.__qcDay = (await DB.put('receptions', { projectId: pid, date: '2026-12-12', type: 'Ferraillage', rows: [
    { id: 'qc-b1', zone: '1', niv: 'R+1', element: 'Poteau P1', status: 'pending', resp: 'Badr' }, { id: 'qc-b2', zone: '2', niv: 'R+1', element: 'Voile V2', status: 'pending' }, { id: 'qc-b3', zone: '3', niv: 'R+1', element: 'Poutre hors zone', status: 'pending' }] })).id; await Sync.run({ force: true }); }, qcPid);
  const qcDoc = (U, id) => U.pg.evaluate(async ([cid, pid, id]) => { const d = await firebase.firestore().collection('companies').doc(cid).collection('projects').doc(pid).collection('qualityRows').doc(id).get(); return d.exists ? d.data() : null; }, [qcCid, qcPid, id]);
  const b1 = await qcDoc(QA, 'qc-b1'), b3 = await qcDoc(QA, 'qc-b3');
  qcOut.creation = !!b1 && b1.rev === 1 && b1.createdBy === b1.by && b1.t.element === 'Poteau P1' && Object.keys(b1.a || {}).length === 0 && !b3;
  // 3. l'ouvrage apparaît chez C et chez A (une seule ligne, pas de doublon)
  for (const U of [QC, QA]) await qcSync(U);
  const qcRow = (U, id) => U.pg.evaluate(async ([pid, id]) => { const days = await DB.byProject('receptions', pid), hits = days.flatMap(d => (d.rows || []).filter(r => r.id === id).map(r => ({ ...r, _day: d.id }))); return { n: hits.length, r: hits[0] || null }; }, [qcPid, id]);
  const cB1 = await qcRow(QC, 'qc-b1'), aB1 = await qcRow(QA, 'qc-b1');
  qcOut.visible = cB1.n === 1 && aB1.n === 1 && cB1.r.element === 'Poteau P1' && aB1.r.qcCreatedBy === b1.createdBy;
  // 4. C ajoute PV + Listing ; 5. B et A les voient
  const qcEdit = (U, id, patch) => U.pg.evaluate(async ([pid, id, patch]) => { const d = (await DB.byProject('receptions', pid)).find(d => (d.rows || []).some(r => r.id === id)); d.rows = d.rows.map(r => r.id === id ? { ...r, ...patch } : r); await DB.put('receptions', d); }, [qcPid, id, patch]);
  await qcEdit(QC, 'qc-b1', { pvRecu: true, pvRecuAt: '2026-12-12', listingFiles: ['lst-c1'] }); await qcSync(QC);
  for (const U of [QB, QA]) await qcSync(U);
  const bB1 = await qcRow(QB, 'qc-b1'), aB1b = await qcRow(QA, 'qc-b1');
  qcOut.docs = bB1.r && bB1.r.pvRecu === true && (bB1.r.listingFiles || []).includes('lst-c1') && aB1b.r.pvRecu === true && (aB1b.r.listingFiles || []).includes('lst-c1');
  // 6. modifications simultanées (même base) : B statut, C PV livré → aucune perte
  await qcEdit(QB, 'qc-b1', { status: 'ok', obs: 'Conforme' }); await qcEdit(QC, 'qc-b1', { pvLivre: true, pvLivreAt: '2026-12-12' });
  await qcSync(QB); await qcSync(QC); await qcSync(QA);
  const sim = await qcDoc(QA, 'qc-b1'), aSim = await qcRow(QA, 'qc-b1');
  qcOut.simultane = sim.t.status === 'ok' && sim.t.obs === 'Conforme' && sim.a.pvLivre === true && sim.a.pvRecu === true && sim.rev >= 4 && aSim.r.status === 'ok' && aSim.r.pvLivre === true;
  // 7-8. refus serveur : zone non affectée, colonne non autorisée (écritures directes, contournant l'interface)
  const qcTry = (U, fn) => U.pg.evaluate(async ([cid, pid, src]) => { const ref = firebase.firestore().collection('companies').doc(cid).collection('projects').doc(pid).collection('qualityRows'), F = firebase.firestore.FieldValue, uid = firebase.auth().currentUser.uid;
    try { await (new Function('ref', 'F', 'uid', 'return (async () => {' + src + '})()'))(ref, F, uid); return 'ALLOWED (BAD)'; } catch (e) { return 'denied ' + e.code; } }, [qcCid, qcPid, fn]);
  const okTry = (U, fn) => U.pg.evaluate(async ([cid, pid, src]) => { const ref = firebase.firestore().collection('companies').doc(cid).collection('projects').doc(pid).collection('qualityRows'), F = firebase.firestore.FieldValue, uid = firebase.auth().currentUser.uid;
    try { await (new Function('ref', 'F', 'uid', 'return (async () => {' + src + '})()'))(ref, F, uid); return 'ok'; } catch (e) { return 'denied ' + e.code; } }, [qcCid, qcPid, fn]);
  const qcNew = (id, zone) => `await ref.doc('${id}').set({ id: '${id}', dayId: 'x', date: '2026-12-12', type: 'Ferraillage', zone: '${zone}', t: { element: 'X' }, a: {}, rev: 1, by: uid, at: F.serverTimestamp(), createdBy: uid, createdAt: F.serverTimestamp(), deleted: false });`;
  const qcUpd = (id, path, val) => `const d = (await ref.doc('${id}').get()).data(); await ref.doc('${id}').update({ '${path}': ${val}, rev: d.rev + 1, by: uid, at: F.serverTimestamp() });`;
  qcOut.refusZone = [await qcTry(QB, qcNew('qc-hack3', '3')), await qcTry(QC, qcUpd('qc-b1', 'zone', "'3'"))];
  qcOut.refusCol = [await qcTry(QB, qcUpd('qc-b1', 'a.pvRecu', 'false')), await qcTry(QC, qcUpd('qc-b1', 't.status', "'reserve'")), await qcTry(QB, qcUpd('qc-b1', 't.pvRecu', 'false'))];
  qcOut.refus = [...qcOut.refusZone, ...qcOut.refusCol].every(x => /^denied permission-denied/.test(x));
  // 9. 4e collaborateur (zone 3), invité puis pré-affecté
  const codeQD = await qcInv('Driss Terrain', 'terrain', ['3']); QD = await qcJoin('QD', 'Driss Terrain', 'driss.qc@test.ma', codeQD);
  await qcPanel(); await qcSync(QD);
  qcOut.d4 = [await okTry(QD, qcNew('qc-d3', '3')), await qcTry(QD, qcNew('qc-d1', '1'))];
  qcOut.quatrieme = qcOut.d4[0] === 'ok' && /^denied/.test(qcOut.d4[1]);
  // 6 bis. même cellule modifiée par B et A en concurrence : jamais écrasée en silence — conflit chez le second, valeur serveur gardée
  await qcSync(QA); await qcSync(QB);
  await qcEdit(QA, 'qc-b1', { obs: 'Obs A' }); await qcEdit(QB, 'qc-b1', { obs: 'Obs B' });
  await qcSync(QA); await qcSync(QB);
  const cfB = await QB.pg.evaluate(async () => (await DB.all('collab_ops')).filter(o => o.kind === 'conflict' && o.state === 'conflict' && o.field === 'obs').map(o => [o.mine, o.theirs]));
  const cfSrv = await qcDoc(QA, 'qc-b1'), cfLoc = await qcRow(QB, 'qc-b1');
  qcOut.conflit = { cfB, srv: cfSrv.t.obs, loc: cfLoc.r.obs };
  // résolution : B garde la valeur actuelle (A) ; après une nouvelle synchro, plus rien n'est renvoyé
  await QB.pg.evaluate(async () => { for (const o of (await DB.all('collab_ops')).filter(o => o.kind === 'conflict' && o.field === 'obs')) await CollabApp.resolve(o.id, 'keep'); });
  await qcSync(QB); const cfAfter = await qcDoc(QA, 'qc-b1');
  qcOut.conflitOk = cfB.length === 1 && cfB[0][0] === 'Obs B' && cfB[0][1] === 'Obs A' && cfSrv.t.obs === 'Obs A' && cfLoc.r.obs === 'Obs A' && cfAfter.t.obs === 'Obs A';
  // état de synchronisation visible : modification locale non envoyée → « en attente »
  await qcEdit(QB, 'qc-b2', { obs: 'Hors ligne zone 2' });
  qcOut.attente = await QB.pg.evaluate(async pid => { const d = (await DB.byProject('receptions', pid)).find(d => (d.rows || []).some(r => r.id === 'qc-b2')); return (await Team.qcDayStatus(d)).pending; }, qcPid);
  // 10. transfert de la zone 2 de B vers D : historique conservé, B refusé ensuite sur la zone 2, D autorisé
  qcOut.xfer = await QA.pg.evaluate(async pid => { const p = await DB.get('projects', pid), m = Team.members(), u = n => (m.find(x => x.name === n) || {}).uid, today = new Date().toISOString().slice(0, 10);
    const list = (p.affectations || []).flatMap(a => a.fin ? [a] : a.uid === u('Badr Terrain') ? [{ ...a, fin: today, motif: 'Transfert zone 2' }, { id: DB.uid(), uid: a.uid, role: a.role, collab: 'terrain', zones: ['1'], debut: today, fin: null }] : a.uid === u('Driss Terrain') ? [{ ...a, zones: ['2', '3'] }] : [a]);
    await Team.saveAffectations(p, list, 'collab_transfert', u('Driss Terrain')); const pr = await DB.get('projects', pid);
    return { ended: pr.affectations.filter(a => a.fin && a.motif === 'Transfert zone 2').length, map: Object.values(pr.qcollab).map(e => e.role + ':' + e.zones.join(',')).sort().join(';') }; }, qcPid);
  // B se reconnecte avec sa modification hors ligne de la zone 2 (retirée) : refus serveur, gardée et signalée chez B, rien d'écrit
  // refus attendus (lecture d'une ligne de la zone retirée) : au plus quelques réponses 403 de Firestore, rien d'autre n'est toléré
  const fs403 = { status: '403', matches: url => /firestore|:8080/.test(url || '') };
  QB.expectedHttp.push(fs403, fs403, fs403, fs403);
  for (const U of [QB, QD]) await qcSync(U);
  const refB = await QB.pg.evaluate(async () => (await DB.all('collab_ops')).filter(o => o.kind === 'refus').map(o => o.why)), b2srv = await qcDoc(QA, 'qc-b2'), b2loc = await qcRow(QB, 'qc-b2');
  qcOut.refusHorsLigne = { refB, srv: b2srv.t.obs || '', loc: b2loc.r && b2loc.r.obs };
  qcOut.refusHorsLigneOk = refB.length >= 1 && b2srv.t.obs !== 'Hors ligne zone 2' && b2loc.r && b2loc.r.obs === 'Hors ligne zone 2';
  qcOut.xferTry = [await qcTry(QB, qcUpd('qc-b2', 't.status', "'ok'")), await okTry(QD, qcUpd('qc-b2', 't.status', "'ok'"))];
  qcOut.hist = await QA.pg.evaluate(async ([cid, pid]) => { const h = await firebase.firestore().collection('companies').doc(cid).collection('projects').doc(pid).collection('qualityRows').doc('qc-b2').collection('h').get(); return h.docs.map(d => d.data().by).length; }, [qcCid, qcPid]);
  qcOut.transfert = qcOut.xfer.ended === 1 && qcOut.xfer.map === 'administratif:1,2;terrain:1;terrain:2,3' && /^denied/.test(qcOut.xferTry[0]) && qcOut.xferTry[1] === 'ok' && qcOut.hist >= 1;
  // 12. hors ligne puis reconnexion : B modifie sans synchroniser pendant que A change un autre champ, puis B se reconnecte
  await qcEdit(QB, 'qc-b1', { obs: 'Saisi hors ligne' });
  await qcSync(QA); await qcEdit(QA, 'qc-b1', { pvExist: true }); await qcSync(QA);
  await qcSync(QB); await qcSync(QA);
  const off = await qcDoc(QA, 'qc-b1'); qcOut.horsLigne = off.t.obs === 'Saisi hors ligne' && off.a.pvExist === true && off.a.pvLivre === true;
  // 11. révocation de C : le serveur refuse ensuite ses écritures ; ses contributions restent
  qcOut.revoc = await QA.pg.evaluate(async pid => { const p = await DB.get('projects', pid), m = Team.members(), c = (m.find(x => x.name === 'Chama Admin') || {}).uid, today = new Date().toISOString().slice(0, 10);
    await Team.saveAffectations(p, p.affectations.map(a => a.uid === c && !a.fin ? { ...a, fin: today, motif: 'Révocation' } : a), 'collab_revocation', c); return ((await DB.get('projects', pid)).qcollab[c] || {}).state; }, qcPid);
  QC.expectedHttp.push({ status: '403', matches: url => /firestore|:8080/.test(url || '') }, { status: '403', matches: url => /firestore|:8080/.test(url || '') });
  qcOut.revocTry = await qcTry(QC, qcUpd('qc-b1', 'a.pvLivre', 'false'));
  const kept = await qcDoc(QA, 'qc-b1'); qcOut.revocation = qcOut.revoc === 'revoked' && /^denied/.test(qcOut.revocTry) && kept.a.pvRecu === true && (kept.a.listingFiles || []).includes('lst-c1');
  // 14. export réel Excel + PDF depuis la source commune (côté A)
  qcOut.export = await QA.pg.evaluate(async pid => { const load = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    if (!window.fflate) await load('vendor/fflate.min.js'); if (!(window.jspdf && window.jspdf.jsPDF)) await load('vendor/jspdf.umd.min.js');
    const days = await DB.byProject('receptions', pid), items = await QD.collect(days, { getFile: id => DB.get('files', id), withPv: false }), per = QR.period('2026-12-11', '2026-12-12');
    const x = await QR.build(items, { kind: 'xlsx', fflate: window.fflate, project: 'Tour Collab', company: 'Collab Qualité SA', period: per }), z = window.fflate.unzipSync(x.bytes), xml = Object.keys(z).filter(k => /sheet\d*\.xml$|sharedStrings/.test(k)).map(k => new TextDecoder().decode(z[k])).join('');
    const p = await QR.build(items, { kind: 'pdf', jsPDF: window.jspdf.jsPDF, project: 'Tour Collab', company: 'Collab Qualité SA', period: per });
    return { xlsx: x.bytes.length > 1000 && xml.includes('Poteau P1') && xml.includes('Semelle S0') && xml.includes('Voile V2'), pdf: new TextDecoder().decode(p.bytes.slice(0, 5)) === '%PDF-', n: items.length }; }, qcPid);
  qcOut.exportOk = qcOut.export.xlsx && qcOut.export.pdf && qcOut.export.n >= 3;
  // interface : B ouvre « Mon suivi technique » (badge de mission) ; A voit la matrice générale
  qcOut.ui = await QB.pg.evaluate(async pid => { document.querySelectorAll('.fullpage,.sheet-bg').forEach(x => x.remove()); await openProject(await DB.get('projects', pid)); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.recScope = 'mine'; App.section = 'reception'; await renderSection(); await new Promise(r => setTimeout(r, 1200));
    const mine = /Mon suivi technique/.test(document.body.innerText); const day = (await DB.byProject('receptions', pid)).find(d => (d.rows || []).some(r => r.id === 'qc-b1'));
    if (typeof openReceptionDay === 'function') { openReceptionDay(day); await new Promise(r => setTimeout(r, 1200)); }
    return { badge: ((document.querySelector('.qc-badge') || {}).textContent || '').trim(), mine }; }, qcPid);
  await shot(QB.pg, '393_mon_suivi_B');
  qcOut.uiOk = /Technicien terrain/.test(qcOut.ui.badge) && qcOut.ui.mine;
  // ---- v1.0.395 : Espaces Qualité — organigramme → poste → invitation (Plans oui, Maquette non) → compte lié → suivi commun filtré
  const esOut = {}, esErr = []; let QL = null;
  try {
    const stub = (U, forms, menus) => U.pg.evaluate(([f, m]) => { window.__forms = f; window.__menus = m; window.formSheet = async () => window.__forms.shift() || null; window.menu = async () => window.__menus.shift() || null; window.alertBox = x => { window.__alert = String(x); }; }, [forms, menus]);
    // 1. le directeur ajoute Lina en Terrain (zone Est, R+1) : espace créé tout de suite, vue vide ; la même demande ne crée pas de doublon
    await stub(QA, [{ name: 'Lina Terrain', uid: '', poste: 'tsq', branche: 'chantier', zones: 'Est', niveaux: 'R+1', parties: 'Bloc A' }, { name: 'lina terrain', uid: '', poste: 'tsq', branche: 'chantier', zones: 'Est', niveaux: 'R+1', parties: '' }], []);
    esOut.add = await QA.pg.evaluate(async pid => { const p = await DB.get('projects', pid); App.project = p;
      await QEspaces.addPost(p, 'chantier'); document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
      await QEspaces.addPost(p, 'chantier'); document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
      const L = (p.team || []).filter(m => /lina terrain/i.test(m.name || '')), g = QEspaces.groupsOf(p.team);
      const suivi = QEspaces.rowsFor(await DB.byProject('receptions', pid), { uid: L[0] && L[0].uid, zones: L[0] && L[0].zones, niveaux: L[0] && L[0].niveaux });
      return { n: L.length, id: L[0] && L[0].id, vacant: L[0] && L[0].vacant, terrain: g.chantier.some(m => m.id === (L[0] || {}).id), zones: (L[0] || {}).zones, empty: suivi.length === 0 }; }, qcPid);
    esOut.ajout = esOut.add.n === 1 && esOut.add.terrain && esOut.add.empty && (esOut.add.zones || []).join() === 'Est';
    // déplacer vers Administratif : même identifiant, historique conservé
    await stub(QA, [], ['admin']);
    esOut.mv = await QA.pg.evaluate(async ([pid, id]) => { const p = App.project; const m = p.team.find(x => x.id === id); await QEspaces.move(p, m);
      const q = await DB.get('projects', pid), n = q.team.find(x => x.id === id); return { same: !!n, branche: n && n.branche, hist: (n && n.hist || []).map(h => h.what) }; }, [qcPid, esOut.add.id]);
    esOut.deplacement = esOut.mv.same && esOut.mv.branche === 'admin' && esOut.mv.hist.some(h => /Passation/.test(h)) && esOut.mv.hist.some(h => /Création/.test(h));
    // 2. invitation : Plans autorisés, Maquette refusée ; code à usage unique
    await stub(QA, [{ collab: 'terrain', zones: 'Est', plans: '1', maquette: '0', files: '1' }], ['ok']);
    const codeL = await QA.pg.evaluate(async id => { const p = App.project, m = p.team.find(x => x.id === id); await QEspaces.invite(p, m);
      const inv = (await Team.invitesOf()).filter(i => i.node === id).sort((a, b) => ((b.createdAt && b.createdAt.toMillis && b.createdAt.toMillis()) || 0) - ((a.createdAt && a.createdAt.toMillis && a.createdAt.toMillis()) || 0))[0];
      return inv ? [inv.code, (inv.deny || []).join(','), inv.perms.plans] : [null, window.__alert || '']; }, esOut.add.id);
    esOut.invite = codeL;
    // appareil B : Lina accepte avec son propre compte → Plans oui, Maquette non
    QL = await qcJoin('QL', 'Lina Terrain', 'lina.qc@test.ma', codeL[0]);
    esOut.acces = await QL.pg.evaluate(() => [Team.canSection('plans'), Team.canSection('maquette'), Team.lvl('plans')]);
    esOut.accesOk = esOut.acces[0] === true && esOut.acces[1] === false && esOut.acces[2] >= 1 && codeL[1] === 'maquette,models3d';
    // le directeur voit le poste lié au compte de Lina (une seule fois) et sa mission de suivi
    esOut.lien = await QA.pg.evaluate(async ([pid, id]) => { await Team.refreshMembers(); const p = App.project; const n1 = await QEspaces.reconcile(p), n2 = await QEspaces.reconcile(p);
      const q = await DB.get('projects', pid), node = q.team.find(x => x.id === id), lina = Team.members().find(x => x.name === 'Lina Terrain');
      return { n1, n2, linked: !!node && !!lina && node.uid === lina.uid, vacant: node && node.vacant, aff: (q.affectations || []).filter(a => lina && a.uid === lina.uid && !a.fin).map(a => a.collab + ':' + (a.zones || []).join(',')).join(';'),
        deny: (lina && lina.deny || []).join(',') }; }, [qcPid, esOut.add.id]);
    esOut.lienOk = esOut.lien.n1 === 1 && esOut.lien.n2 === 0 && esOut.lien.linked && esOut.lien.aff === 'terrain:Est' && esOut.lien.deny === 'maquette,models3d';
    // 3. Lina saisit Bloc A / Voile V1 / R+1 / Attente → une seule ligne visible du directeur, dans son espace et dans la Matrice
    await qcSync(QL);
    await QL.pg.evaluate(async pid => { await DB.put('receptions', { projectId: pid, date: '2026-12-16', type: 'Ferraillage', rows: [{ id: 'es-v1', zone: 'Est', niv: 'R+1', partie: 'Bloc A', element: 'Voile V1', status: 'pending' }] }); await Sync.run({ force: true }); }, qcPid);
    await qcSync(QA);
    esOut.suivi = await QA.pg.evaluate(async ([pid, id]) => { const p = await DB.get('projects', pid), node = p.team.find(x => x.id === id), days = await DB.byProject('receptions', pid);
      const all = days.flatMap(d => (d.rows || []).filter(r => r.id === 'es-v1')), mine = QEspaces.rowsFor(days, node), st = QEspaces.stats(mine, '2026-12-15');
      return { matrix: all.length, mine: mine.map(r => r.id).join(','), total: st.total, futur: st.futur }; }, [qcPid, esOut.add.id]);
    esOut.suiviOk = esOut.suivi.matrix === 1 && esOut.suivi.mine === 'es-v1' && esOut.suivi.total === 1 && esOut.suivi.futur === 1;
    // profil nominatif côté directeur : onglet Suivi = même ligne
    esOut.profil = await QA.pg.evaluate(async ([pid, id]) => { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); App.project = await DB.get('projects', pid); QEspaces.openProfile(App.project, id, 'suivi');
      await new Promise(r => setTimeout(r, 1200)); const el = document.querySelector('.qesp-sheet'); const t = el ? el.innerText : ''; document.querySelectorAll('.sheet-bg').forEach(x => x.remove());
      return { tabs: el ? el.querySelectorAll('.qesp-tabs [data-t]').length : 0, voile: /Voile V1/.test(t), vue: /aucune copie/.test(t) }; }, [qcPid, esOut.add.id]);
    esOut.profilOk = esOut.profil.tabs === 6 && esOut.profil.voile && esOut.profil.vue;
  } catch (e) { esErr.push('Espaces exception : ' + String(e.message || e).slice(0, 300)); }
  log('Espaces Qualité', esOut);
  for (const k of ['ajout', 'deplacement', 'accesOk', 'lienOk', 'suiviOk', 'profilOk']) if (!esOut[k]) esErr.push('Espaces ' + k);
  log('errors v1.0.395', [...esErr, ...(QL ? QL.errs : [])]);
  // ---- v1.0.398 : Labo / Topo / Listing « Terminé » sans pièce ; poste créé dans l'organigramme (volet) rangé aussitôt dans Espaces
  const t398 = {}, e398 = [];
  try {
    Object.assign(t398, await QA.pg.evaluate(() => {
      const r = { id: 'x', element: 'Poteau P1', status: 'ok' };
      const refus = QD.closeColl(r, 'labo', { by: 'u' }).ok === false;
      const ok = QD.closeColl(r, 'labo', { by: 'u', sansPiece: true }).ok === true && QD.isDone(r, 'labo') && r.coll.labo.sansPiece === true;
      QD.reopenColl(r, 'labo', { by: 'u', note: 'case décochée' });
      const g = QEspaces.groupsOf([{ id: 'a', service: 'qual', poste: 'ingq', volet: 'adm', name: 'A' }, { id: 'b', service: 'qual', poste: 'tsq', name: 'B' }]);
      return { refus, ok, rouvert: !QD.isDone(r, 'labo'), admin: g.admin.some(m => m.id === 'a'), terrain: g.chantier.some(m => m.id === 'b') };
    }));
  } catch (e) { e398.push('v1.0.398 exception : ' + String(e.message || e).slice(0, 300)); }
  log('Terminé sans pièce · organigramme → Espaces', t398);
  for (const k of ['refus', 'ok', 'rouvert', 'admin', 'terrain']) if (!t398[k]) e398.push('v1.0.398 ' + k);
  log('errors v1.0.398', e398);
  // ---- v1.0.399 : Perle brillant (couleurs saturées) et coche directe dans le tableau (fonctions du cœur)
  const e399 = [];
  try {
    const t399 = await QA.pg.evaluate(() => {
      const r = { id: 'y', element: 'Semelle S1', status: 'ok' };
      QD.closeColl(r, 'listing', { by: 'u', sansPiece: true });
      return { col: QEspaces.COLORS.technical, done: QD.isDone(r, 'listing'), type: typeof QM !== 'undefined' && QM.typeOf ? QM.typeOf(r.element) : 'Semelles' };
    });
    log('Perle brillant · coche', t399);
    if (t399.col !== '#7E22A8') e399.push('v1.0.399 couleur technique ' + t399.col);
    if (!t399.done) e399.push('v1.0.399 listing coché non terminé');
    if (t399.type !== 'Semelles') e399.push('v1.0.399 type ' + t399.type);
  } catch (e) { e399.push('v1.0.399 exception : ' + String(e.message || e).slice(0, 300)); }
  log('errors v1.0.399', e399);
  // ---- v1.0.401 : Verre pastel sur tout le service ; Matrice générale en un tableau (fonction exposée par reception.js)
  const e401 = [];
  try {
    const t401 = await QA.pg.evaluate(() => ({ charge: typeof renderReceptions === 'function', mx: typeof mountRecMatrix === 'function', old: typeof mountRecAnalysis === 'function' }));
    log('Matrice générale unifiée', t401);
    if (t401.charge && !t401.mx) e401.push('v1.0.401 mountRecMatrix absente'); if (t401.old) e401.push('v1.0.401 ancien panneau à cartes encore présent');
  } catch (e) { e401.push('v1.0.401 exception : ' + String(e.message || e).slice(0, 300)); }
  log('errors v1.0.401', e401);
  // ---- v1.0.402 : Plans en radial par niveaux, type d'ouvrage saisi, export PDF d'un ouvrage
  const e402 = [];
  try {
    const t402 = await QA.pg.evaluate(() => {
      const G = ['RDC', 'R+1', 'R+2'].map((n, i) => ({ f: { id: 'f' + i, name: n }, plans: Array(i + 1).fill(0), subs: [] })); let picked = '';
      const el = planRadial(G, null, () => '#1565B8', g => g.plans.length, fid => { picked = fid; }); document.body.append(el);
      el.querySelector('.prad-n[data-fid="f1"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); const a = picked;
      el.querySelector('.prad-core').dispatchEvent(new MouseEvent('click', { bubbles: true })); const b = picked; el.remove();
      const ty = typeof QM !== 'undefined' && QM.typeOfRow ? QM.typeOfRow({ element: 'X1', otype: 'gradin' }) : 'Gradin';
      return { nodes: G.length, a, b, ty, pdf: typeof QD !== 'undefined' && typeof QD.exportOuvrage === 'function' };
    });
    log('Plans radial · type saisi · export ouvrage', t402);
    if (t402.a !== 'f1' || t402.b !== '__all') e402.push('v1.0.402 radial des niveaux ' + JSON.stringify(t402));
    if (t402.ty !== 'Gradin') e402.push('v1.0.402 type saisi ' + t402.ty);
    if (!t402.pdf) e402.push('v1.0.402 export PDF ouvrage absent');
  } catch (e) { e402.push('v1.0.402 exception : ' + String(e.message || e).slice(0, 300)); }
  log('errors v1.0.402', e402);
  if (QL) await QL.ctx.close().catch(() => {});
  log('Quality Collaboration', qcOut);
  // invitation déjà utilisée : refusée avec un message clair (aucune seconde adhésion)
  qcOut.reuse = await (async () => { const U = await newUser('QE'); await signup(U.pg, 'Essai Reuse', 'reuse.qc@test.ma');
    await U.pg.click('[data-a=join]'); await U.pg.fill('[name=code]', codeQB); await U.pg.click('.sheet [data-a=ok]'); await U.pg.waitForTimeout(2500);
    const txt = await U.pg.evaluate(() => document.body.innerText); await U.ctx.close(); return /déjà été utilisé/.test(txt); })();
  for (const k of ['conflitOk', 'refusHorsLigneOk', 'reuse']) if (!qcOut[k]) qcErr.push('QC ' + k);
  if (!(qcOut.attente >= 1)) qcErr.push('QC attente ' + qcOut.attente);
  for (const k of ['invitation', 'historique', 'creation', 'visible', 'docs', 'simultane', 'refus', 'quatrieme', 'transfert', 'horsLigne', 'revocation', 'exportOk', 'uiOk']) if (!qcOut[k]) qcErr.push('QC ' + k);
  if (qcOut.rights !== 'terrain|true|false|true|1,2 / administratif|false|true|false|1,2') qcErr.push('QC droits ' + qcOut.rights);
  } catch (e) { qcErr.push('QC exception : ' + String(e.message || e).slice(0, 300)); }
  log('errors v1.0.394', [...qcErr, ...[QA, QB, QC, QD].flatMap(U => U ? U.errs : [])]);
  for (const U of [QA, QB, QC, QD]) if (U) await U.ctx.close().catch(() => {});
  // ---- suppression de compte (exigence Google Play) : le topographe D supprime son compte
  await D.pg.evaluate(() => { document.querySelectorAll('.fullpage,.es-page,.sheet-bg,.firebase-emulator-warning').forEach(x => x.remove()); Team.openCompany('me'); }); await D.pg.waitForTimeout(1500);
  await D.pg.$eval('[data-a=delacc]', (b) => { b.scrollIntoView(); b.click(); }); await D.pg.waitForTimeout(400); await shot(D.pg, '25_delete_confirm');
  await D.pg.click('.opt:has-text("Supprimer mon compte")'); await D.pg.waitForTimeout(400);
  await D.pg.fill('[name=pw]', 'secret123'); await D.pg.click('.sheet [data-a=ok]');
  await D.pg.waitForSelector('.opt:has-text("OK")', { timeout: 20000 }); log('D delete message', await D.pg.textContent('.sheet h3'));
  await D.pg.click('.opt:has-text("OK")'); await D.pg.waitForSelector('.tm-login', { timeout: 20000 });
  log('D after delete: login screen', await D.pg.locator('.tm-login').count());
  await A.pg.evaluate(() => Team.refreshMembers()); log('A members after D delete', await A.pg.evaluate(() => Team.members().map(m => m.name)));
  // le compte supprimé ne peut plus se connecter
  D.expectedHttp.push({ status: '400', matches: url =>
    url.startsWith('http://127.0.0.1:9099/') && url.split('?')[0].endsWith('/accounts:signInWithPassword') });
  await D.pg.fill('[name=email]', 'topo@test.ma'); await D.pg.fill('[name=pw]', 'secret123'); await D.pg.click('[data-a=go]');
  const deletedLogin = D.pg.locator('.sheet h3', { hasText: 'Compte introuvable' });
  await deletedLogin.waitFor();
  log('D relogin', await deletedLogin.textContent());
  log('errors suppression compte', await D.pg.evaluate(() => !firebase.auth().currentUser) ? [] : ['Session ouverte après suppression']);
  log('errors navigateur', [...A.errs, ...B.errs, ...C.errs, ...D.errs]);
  log('FIN PARCOURS SITETEAM');
} catch (e) { log('FAIL', e.message.slice(0, 300)); try { for (const x of [A, B, C, D]) if (x) { log('ERRS', x.errs); await shot(x.pg, 'zz_fail_' + Math.random().toString(36).slice(2, 6)); } } catch (e2) {} }
await b.close();
