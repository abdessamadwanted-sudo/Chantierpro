// F1 / #350 : Sync et switchTo réels, horloge et services fictifs, aucun réseau.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return {promise,resolve,reject}; };
const tick = () => new Promise(setImmediate);
function fixture() {
  const transfer=deferred(), write=deferred(), timeouts=[], timers=new Map(), events={};
  const n={push:0,writes:0,reloads:0,opens:0,closes:0,alerts:[],handoffs:0}; let seq=0;
  const pill={style:{},classList:{remove(){},add(){}}}, storage=new Map();
  const c={console:{warn(){},error(){}},Date,JSON,Promise,Map,Set,Blob,
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    document:{visibilityState:'visible',getElementById:()=>pill,querySelectorAll:()=>[],querySelector:()=>true,addEventListener:(e,fn)=>events[e]=fn},
    window:{__v2chk:1,addEventListener:(e,fn)=>events[e]=fn},navigator:{onLine:true},performance:{now:()=>200000},
    setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),setInterval:()=>++seq,clearInterval(){},
    DB:{get:async()=>undefined,byProject:async()=>[],all:async()=>[],fileMetadata:async()=>[],fileSyncRecords:async()=>[]},
    Team:{ready:()=>true,cloudOn:()=>false,push:async()=>{n.push++;await transfer.promise},pull:async()=>({records:[],now:0})},
    BgUp:{available:()=>false,on:()=>true,handPending:async()=>{n.handoffs++},last:()=>({pending:0})},
    esc:x=>x,toast(){},S:{cid:'old',user:{uid:'fictif'}},
    loading:()=>{n.opens++;return{close(){n.closes++}}},
    withTimeout:(p,ms,msg)=>{const timeout=deferred();timeouts.push({ms,expire:()=>timeout.reject(new Error(msg))});return Promise.race([p,timeout.promise])},
    fs:{collection:()=>({doc:()=>({set:()=>{n.writes++;return write.promise}})})},
    location:{reload(){n.reloads++}},sessionStorage:{removeItem(){}},errMsg:e=>e.message,alertBox:m=>n.alerts.push(m)};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync('www/js/sync.js','utf8')+'\nglobalThis.Sync=Sync;',c);
  const src=fs.readFileSync('www/js/team.js','utf8');
  vm.runInContext(src.slice(src.indexOf('  let switchingSpace = false;'),src.indexOf('  async function openCreateSpace() {'))+'\nglobalThis.switchSpace=switchTo;',c);
  return {c,n,transfer,write,timeouts,timers,events};
}

export async function verifySpaceSwitch() {
  const passed=[];
  async function check(name,fn) { await fn(); passed.push(name); }
  await check('les appels concurrents attendent le même run',async()=>{
    const {c,n,transfer}=fixture();const first=c.Sync.run({force:true});await tick();
    const second=c.Sync.run({force:true});assert.equal(first,second);assert.equal(n.push,1);
    let finished=false;second.then(()=>finished=true);await tick();assert.equal(finished,false);
    transfer.resolve();await second;assert.equal(finished,true);
  });
  await check('run actif : attente, doubles clics et blocage pendant écriture',async()=>{
    const {c,n,transfer,write,timers,events}=fixture();c.Sync.start();
    const active=c.Sync.run({force:true});await tick();
    c.Sync.schedule();const switching=c.switchSpace('new');await c.switchSpace('other');
    await tick();assert.equal(n.writes,0);assert.equal(n.opens,1);
    assert.equal(c.Sync.run({force:true}),active);c.Sync.schedule();
    c.document.visibilityState='hidden';events.visibilitychange();assert.equal(n.handoffs,0);
    transfer.resolve();await active;await tick();assert.equal(n.writes,1);assert.equal(n.reloads,0);
    await c.Sync.run({force:true});await c.switchSpace('other');assert.equal(n.push,1);assert.equal(n.writes,1);
    // Même une minuterie de démarrage déjà enregistrée ne contourne pas la pause.
    for(const t of [...timers.values()])t.fn();await tick();assert.equal(n.push,1);
    write.resolve();await switching;assert.equal(n.reloads,1);assert.equal(n.closes,1);
    await c.Sync.run({force:true});await c.switchSpace('other');assert.equal(n.push,1);assert.equal(n.writes,1);
  });
  await check('sans run actif : dernier passage attendu avant bascule',async()=>{
    const {c,n,transfer,write}=fixture();const switching=c.switchSpace('new');await tick();
    assert.equal(n.push,1);assert.equal(n.writes,0);transfer.resolve();await tick();
    assert.equal(n.writes,1);write.resolve();await switching;assert.equal(n.reloads,1);
  });
  await check('timeout synchronisation : espace conservé, reprise et réponse tardive',async()=>{
    const {c,n,transfer,write,timeouts}=fixture();const active=c.Sync.run({force:true});await tick();
    const switching=c.switchSpace('new');timeouts[0].expire();await switching;
    assert.equal(n.writes,0);assert.equal(n.reloads,0);assert.equal(c.S.cid,'old');assert.equal(n.closes,1);
    assert.match(n.alerts[0],/Synchronisation trop longue/);
    transfer.resolve();await active;await tick();assert.equal(n.writes,0);assert.equal(n.reloads,0);
    const retry=c.switchSpace('new');await tick();write.resolve();await retry;assert.equal(n.reloads,1);
  });
  await check('refus écriture : déverrouillage et nouvelle tentative',async()=>{
    const {c,n,transfer,write}=fixture();transfer.resolve();const switching=c.switchSpace('new');await tick();
    write.reject(new Error('permission-denied'));await switching;assert.equal(n.reloads,0);assert.equal(n.closes,1);
    await c.Sync.run({force:true});assert.equal(n.push,2);
    await c.switchSpace('new');assert.equal(n.writes,2);assert.equal(n.closes,2);
  });
  await check('timeout écriture : aucun reload tardif et espace UI conservé',async()=>{
    const {c,n,transfer,write,timeouts}=fixture();transfer.resolve();const switching=c.switchSpace('new');await tick();
    assert.equal(n.writes,1);assert.equal(timeouts[1].ms,15000);timeouts[1].expire();await switching;
    assert.equal(c.S.cid,'old');assert.equal(n.reloads,0);
    await c.switchSpace('other');await c.Sync.run({force:true});assert.equal(n.writes,1);assert.equal(n.push,1);
    write.resolve();await tick();assert.equal(n.reloads,0);
    await c.Sync.run({force:true});assert.equal(n.push,2);
  });
  await check('espace courant : aucune opération',async()=>{
    const {c,n}=fixture();await c.switchSpace('old');assert.equal(n.opens,0);assert.equal(n.writes,0);
  });
  await check('hors ligne : aucune synchro, pause reste prioritaire au retour réseau',async()=>{
    const {c,n,write}=fixture();c.navigator.onLine=false;
    const switching=c.switchSpace('new');await tick();assert.equal(n.push,0);
    c.navigator.onLine=true;await c.Sync.run({force:true});assert.equal(n.push,0);
    write.resolve();await switching;assert.equal(n.reloads,1);
  });
  await check('pause libérable une seule fois, reprise normale après abandon',async()=>{
    const {c,n,transfer}=fixture();transfer.resolve();const pause=c.Sync.pauseForSpaceChange();
    await pause.done;await c.Sync.run({force:true});assert.equal(n.push,1);
    pause.release();pause.release();await c.Sync.run({force:true});assert.equal(n.push,2);
  });
  await check('garde quota et mode secours conservés',async()=>{
    const {c,n}=fixture();c.window.__safe=true;await c.Sync.run();assert.equal(n.push,0);
    c.window.__safe=false;c.localStorage.setItem('st.firestoreBackoff',JSON.stringify({until:Date.now()+60000,lastTry:Date.now()}));
    await c.Sync.run({force:true});assert.equal(n.push,0);assert.match(c.Sync.state().msg,/Quota Firestore/);
  });
  return passed;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const passed=await verifySpaceSwitch();for(const name of passed)console.log('OK '+name);
  console.log(`TOUT OK — ${passed.length} scénarios F1`);
}
