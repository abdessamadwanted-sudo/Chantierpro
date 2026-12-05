import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../www/js/wizard.js',import.meta.url),'utf8');
// Le module expose aussi une entrée navigateur ; fournir un contexte minimal sans simuler les fonctions métier.
const W=vm.runInNewContext(src+'\nWizard;', { window: {} });
const json=v=>JSON.parse(JSON.stringify(v));
test('modèles métier par type historique et sous-type choisi',()=>{
 const cases=[['route',null,'route','PK début / fin'],['equip','stade','stade','Secteur'],['equip','hopital','hopital','Service hospitalier'],['hydro','barrage','barrage','Plot'],['pont','dalot','dalot','Cellule'],['ga','tunnel','tunnel','Tube'],['hydro','port','port','Quai'],['route','ferroviaire','ferroviaire','PK'],['indus',null,'industrie','Système'],['vrd',null,'vrd','PK / Regard']];
 for(const [type,scopeProfile,id,field] of cases){
  const model=W.scopeModel({type,carac:{scopeProfile}});
  assert.equal(model.id,id);assert.ok(model.path.includes(field));assert.ok(model.documents.length);
 }
});
test('repli sûr et compatibilité des anciens projets',()=>{
 assert.equal(W.scopeModel({type:'bat',carac:{scopeProfile:'barrage'}}).id,'batiment');
 for(const type of ['inconnu','constructor','__proto__',undefined])assert.equal(W.scopeModel({type}).id,'libre');
 assert.deepEqual(json(W.zonesOf({type:'bat',carac:{niv:2,ss:1,blocs:'A'}})),['Bloc A · SS1','Bloc A · RDC','Bloc A · R+1','Bloc A · R+2','Bloc A · Terrasse']);
});
test('les périmètres non bâtiment conservent les libellés saisis, sans zone fictive',()=>{
 assert.deepEqual(json(W.zonesOf({type:'route',carac:{blocs:'PK 0+000 – PK 2+500; PK 2+500 – PK 5+000'}})),['PK 0+000 – PK 2+500','PK 2+500 – PK 5+000']);
 assert.deepEqual(json(W.zonesOf({type:'hydro',carac:{blocs:'Plot P01, Plot P02'}})),['Plot P01','Plot P02']);
 assert.deepEqual(json(W.zonesOf({type:'pont',carac:{}})),[]);
});
test('chaque appel retourne des copies indépendantes',()=>{
 const a=W.scopeModel({type:'route'});a.path.push('faux');a.documents.length=0;
 const b=W.scopeModel({type:'route'});assert.ok(!b.path.includes('faux'));assert.ok(b.documents.length);
});
