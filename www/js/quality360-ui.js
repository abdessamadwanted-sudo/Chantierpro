/* Quality 360 — bureau modulaire et accès aux moteurs du projet. */
(() => {
'use strict';
const modules=[
['▥','Direction Qualité','direction','direction'],['♟','Équipe administrative','teams','teams'],['♟','Équipe terrain','teams','terrain'],['▣','Mon bureau','workspaces','office'],['▤','Suivi technique','historical','technical'],['▧','Gestion documentaire','myDocuments','documents'],['▦','Dossiers ouvrages','ouvrageFolders','ouvrage'],['⌖','Organisation spatiale','spatialData','spatial'],['▦','Mes tableaux','myTables','tables'],['✓','Mes tâches','myTasks','tasks'],['◷','Planning','planningData','planning'],['▱','Plans & études','links','drawings'],['◇','Maquette 3D & avancement','projectModelsData','models'],['▤','CPS & Normes','links','documents'],['▤','Agréments & Visas','links','documents'],['▤','PAQ & Procédures','links','documents'],['⚗','Laboratoire & Topographie','none','future'],['⚠','FNC & Réserves','none','future'],['▤','Matériaux & Étalonnage','none','future'],['▧','Archives & DOE','links','documents'],['◉','Communication & IA','none','future']];
const moduleIcons = {
  direction: 'dashboard', teams: 'team', terrain: 'org', office: 'user', technical: 'layers',
  documents: 'folder', ouvrage: 'folder', spatial: 'pin', tables: 'grid', tasks: 'tasks',
  planning: 'calendar', drawings: 'plans', models: 'cube', future: 'lock',
};
const messages={denied:'Accès non autorisé',offline:'Hors connexion — données masquées',stale:'Session expirée',unavailable:'Fonction indisponible dans ce contrat',empty:'Aucune donnée disponible'};
function mount({root,signal,project,sections,openSection,adapters:a}){
let generation=0, page='home', query='', category='Tous', caps=null, directionPage=0, editorOpen=false;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n};
const add=(parent,tag,cls,text)=>{const n=el(tag,cls,text);parent.append(n);return n};
const btn=(parent,label,fn,cls='',disabled=false)=>{const b=add(parent,'button',cls,label);b.type='button';b.disabled=disabled;b.addEventListener('click',fn);return b};
const live=()=>!signal.aborted&&!document.hidden&&navigator.onLine!==false;
const open=s=>{if(live()&&s&&sections.includes(s))return a ? a.open(s) : openSection(s);return false};
const link=(p,label,key,fallback)=>{const links=caps?.links?.[key]||[];const s=fallback ? links.find(route=>route===fallback) : links[0];btn(p,label,()=>open(s),'',!s||!sections.includes(s))};
const panel=(p,title)=>{const n=add(p,'section','q-panel');add(n,'h3','',title);return n};
const status=(p,s)=>add(p,'p','q-status',messages[s]||'Chargement…');
const row=(p,title,detail)=>{const r=add(p,'div','q-row');const t=add(r,'div','q-label');add(t,'div','q-card-title',title);if(detail)add(t,'div','q-muted',detail);return r};
const go=p=>{page=p;query='';directionPage=0;render()};
async function read(p,method,fn,...args){const g=generation;if(!a||typeof a[method]!=='function'){status(p,'unavailable');return}const wait=status(p,'loading');try{const r=await a[method](...args);if(g!==generation||!live())return;wait.remove();if(!r||r.status!=='ready'||r.data==null){status(p,r?.status||'unavailable');return}fn(r.data)}catch(e){if(g===generation&&live()){wait.remove();status(p,'unavailable')}}}
function render(){
generation++;caps=null;root.replaceChildren();if(signal.aborted)return;
const h=add(root,'header','q-header');const title=add(h,'div');add(title,'div','q-muted','SITETEAM  /  ENTERPRISE');add(title,'h2','','Quality 360°');btn(h,'↻ Actualiser',()=>render());
add(root,'div','q-breadcrumb',project.name+' › Service Qualité'+(page==='home'?'':' › '+(modules.find(m=>m[3]===page)?.[1]||page)));
if(!live()){status(root,'offline');return}
const nav=add(root,'nav','q-nav');btn(nav,'Accueil Qualité',()=>go('home'));btn(nav,'Suivi technique',()=>go('technical'));btn(nav,'Mon bureau',()=>go('office'));btn(nav,'Équipes',()=>go('teams'));btn(nav,'Documents',()=>go('documents'));
const host=add(root,'main','q-section');
if(!a||a.version!==1){status(host,'unavailable');return}
read(host,'capabilities',c=>{caps=c;draw(host)});
}
function draw(host){
const toolbar=add(host,'div','q-nav');
toolbar.setAttribute('aria-label','Référentiel commun du projet');
link(toolbar,'Plans 2D','reference','plans');
link(toolbar,'Maquette 3D','reference','maquette');
link(toolbar,'CPS','reference','clauses');
if(page==='home'){
const hero=panel(host,'Centre de contrôle Qualité');hero.classList.add('q-hero');add(hero,'p','q-muted','Direction · Administratif · Terrain · Données du projet autorisées');direction(hero);
const search=add(host,'input');search.type='search';search.placeholder='Rechercher un module…';search.setAttribute('aria-label','Rechercher un module');search.value=query;
const categories={'Management':['direction','teams','terrain','office','tasks','planning'],'Technique':['technical','spatial','drawings','models','tables','future'],'Documents':['documents','ouvrage']};
const filters=add(host,'div','q-category');const grid=add(host,'div','q-module-groups');
function tiles(){grid.replaceChildren();for(const [group,targets] of Object.entries(categories)){if(category!=='Tous'&&category!==group)continue;const selected=modules.filter(m=>targets.includes(m[3])&&m[1].toLowerCase().includes(query.toLowerCase()));if(!selected.length)continue;const section=add(grid,'section','q-group');add(section,'h3','',group);const tiles=add(section,'div','q-grid');for(const [,label,cap,target] of selected){const b=btn(tiles,'',()=>go(target),'q-tile');add(b,'span','q-icon').innerHTML=icon(moduleIcons[target]);add(b,'span','q-card-title',label);add(b,'span','q-tag',cap==='none'||caps[cap]==='unavailable'?'À connecter':caps[cap]==='denied'?'Accès limité':'Ouvrir le module')}}}
for(const name of ['Tous',...Object.keys(categories)]){const b=btn(filters,name,()=>{category=name;for(const child of filters.children)child.setAttribute('aria-pressed',String(child.textContent===category));tiles()});b.setAttribute('aria-pressed',String(name===category))}
tiles();search.addEventListener('input',()=>{query=search.value;tiles()},{signal});return}
const p=panel(host,modules.find(m=>m[3]===page)?.[1]||'Espace Qualité');
switch(page){
case 'direction':direction(p);break;
case 'teams':case 'terrain':teamTree(p);break;
case 'office':workspace(p);break;
case 'technical':for(const [label,key,route] of [['Réception ferraillage','ferraillage','reception'],['Suivi bétonnage','beton','beton'],['Suivi décoffrage','decoffrage','beton']]){const r=row(p,label,'Moteur historique conservé');btn(r,'Ouvrir',()=>open(route),'',caps.historical?.[key]!=='available'||!sections.includes(route))}for(const [label,target] of [['Tableaux personnalisables','tables'],['Organisation spatiale','spatial'],['Dossiers ouvrages','ouvrage']])btn(p,label,()=>go(target));break;
case 'tables':read(p,'readMyTables',d=>{for(const x of d.entries)row(p,x.title,x.columns.join(' · '));if(d.hasMore)add(p,'p','q-muted','Liste partielle')});link(p,'Créer / modifier dans Mon espace','workspaces','monespace');link(p,'Suivis historiques personnalisés','historical','reception');break;
case 'documents':documents(p);break;
case 'ouvrage':read(p,'readOuvrageFolders',d=>{for(const x of d){const box=add(p,'details','q-tree');add(box,'summary','',x.name);btn(box,'Ouvrir le dossier',()=>openPart(x.id,null));for(const f of x.folders)btn(box,'▧ '+f,()=>openPart(x.id,f))}});break;
case 'tasks':read(p,'readMyTasks',d=>{for(const x of d.entries)row(p,x.title,[x.due,x.state==='overdue'?'En retard':x.state==='closed'?'Terminée':'Ouverte'].filter(Boolean).join(' · '));if(d.hasMore)add(p,'p','q-muted','Liste partielle')});link(p,'Gérer mes tâches','workspaces','monespace');break;
case 'spatial':read(p,'readSpatial',d=>{for(const z of d.zones)row(p,z,'Zone');for(const x of d.rooms)row(p,x.name,x.level)});link(p,'Localisation','spatial');link(p,'Plans et repères','drawings','plans');break;
case 'planning':read(p,'readPlanning',d=>{for(const x of d)row(p,x.title,x.start+' → '+x.end)});link(p,'Planning complet','planning');break;
case 'drawings':link(p,'Plans et repères','drawings','plans');break;
case 'models':for(const [label,route] of [['Maquette 3D','maquette'],['Modèles 3D','models3d'],['Avancement','avancement']])link(p,label,'drawings',route);break;
default:status(p,'unavailable');
}}
function teamTree(p) {
  link(p,'Gérer les postes et affectations','teams','org');
  read(p,'readTeams',people=>{
    const labels={admin:'Pôle administratif',chantier:'Pôle terrain'};
    const director=people.find(person=>person.position==='dirq'&&!person.vacant);
    function card(host,person){
      const parent=people.find(item=>item.id===person.parentId);
      const position=memPoste({poste:person.position})?.n||person.position;
      const entry=row(host,person.name,[position,person.vacant?'Poste vacant':'',parent?'N+1 : '+parent.name:''].filter(Boolean).join(' · '));
      btn(entry,'Ouvrir la fiche de '+person.name,async()=>{
        const view=generation;
        if(!await a.openTeamMember(person.id)&&live()&&view===generation)status(entry,'unavailable');
      });
    }
    if(director&&page==='teams')card(p,director);
    const org=add(p,'div','q-org');
    for(const pole of page==='terrain'?['chantier']:['admin','chantier',null]){
      const members=people.filter(person=>person.pole===pole&&person!==director);
      if(!members.length&&pole===null)continue;
      const branch=add(org,'details','q-tree');branch.open=true;
      add(branch,'summary','',labels[pole]||'Postes non classés');
      if(!members.length)status(branch,'empty');
      for(const person of members)card(branch,person);
    }
  });
}

function workspace(p){
  link(p,'Ouvrir le bureau complet','workspaces','monespace');
  const layout=a.workspaceLayout();
  if(layout.status!=='ready'){status(p,layout.status);return}
  const {allowed,order}=layout.data;
  const label=id=>modules.find(module=>module[3]===id)?.[1]||id;
  const shortcuts=add(p,'div','q-nav');shortcuts.setAttribute('aria-label','Mes raccourcis');
  for(const id of order)btn(shortcuts,label(id),()=>go(id));
  const editor=add(p,'details','q-tree');add(editor,'summary','','Personnaliser mon bureau');
  function save(next){
    if(a.saveWorkspaceLayout(next)){editorOpen=true;render()}
    else status(editor,'unavailable');
  }
  editor.open=editorOpen;
  editor.addEventListener('toggle',()=>{if(editor.isConnected)editorOpen=editor.open});
  for(const [index,id] of order.entries()){
    const entry=row(editor,label(id));
    const shift=delta=>{const next=order.slice();[next[index],next[index+delta]]=[next[index+delta],next[index]];save(next)};
    btn(entry,'Monter '+label(id),()=>shift(-1),'',index===0);
    btn(entry,'Descendre '+label(id),()=>shift(1),'',index===order.length-1);
    btn(entry,'Masquer '+label(id),()=>save(order.filter(item=>item!==id)));
  }
  for(const id of allowed.filter(item=>!order.includes(item)))btn(editor,'Ajouter '+label(id),()=>save([...order,id]));
  btn(editor,'Restaurer les raccourcis',()=>{
    if(a.resetWorkspaceLayout()){editorOpen=true;render()}
    else status(editor,'unavailable');
  });
  read(p,'readWorkspaces',data=>{
    for(const space of data) {
      const entry=row(p,space.self?'Mon espace nominatif':'Espace délégué',space.zones.join(' · ')||'Aucune zone terrain');
      if(!space.self&&space.nodeId)btn(entry,'Consulter la fiche',()=>a.openTeamMember(space.nodeId));
    }
  });
}

function documents(p){
  link(p,'Ouvrir la GED du projet','documents','docq');
  link(p,'Gérer mes références','workspaces','monespace');
  read(p,'readMyDocuments',data=>{
    const selected=new Set(), folders=new Map();
    const exportButton=btn(p,'Exporter le bordereau Excel',async()=>{
      const view=generation;
      const fresh=await a.readMyDocuments();
      if(!live()||generation!==view)return;
      const entries=fresh.data?.entries.filter(item=>selected.has(item.id))||[];
      if(!entries.length||entries.length!==selected.size){status(p,'unavailable');return}
      const rows=[['Document','Dossier'],...entries.map(item=>[item.title,item.folders.join(' / ')])];
      try{
        const blob=await xlsxBlob([{name:'Bordereau',rows,head:1,widths:[45,65]}]);
        if(live()&&generation===view)await shareBlob(blob,'Bordereau_Qualite.xlsx');
      }catch{if(live()&&generation===view)status(p,'unavailable')}
    },'q-primary',true);
    for(const item of data.entries){
      let host=p, prefix=[];
      for(const name of item.folders){
        prefix=[...prefix,name];const key=JSON.stringify(prefix);
        if(!folders.has(key)){
          const folder=add(host,'details','q-tree');folder.open=true;add(folder,'summary','',name);folders.set(key,folder);
        }
        host=folders.get(key);
      }
      const label=add(host,'label','q-doc-check');const box=add(label,'input');box.type='checkbox';
      add(label,'span','',item.title||'Document');
      box.addEventListener('change',()=>{
        if(box.checked)selected.add(item.id);else selected.delete(item.id);
        exportButton.disabled=!selected.size;
      });
    }
    if(data.hasMore)add(p,'p','q-muted','Bordereau limité aux références affichées.');
  });
}

async function openPart(id,folder){if(!live())return;try{if(!await a.openOuvrage(id,folder)&&live())render()}catch(e){if(live())render()}}
function direction(p){read(p,'readDirection',d=>{const grid=add(p,'div','q-grid');for(const [label,key] of [['Journées soumises','submittedDays'],['Documents référencés','referencedDocuments'],['Tâches en retard','overdueTasks']]){const c=add(grid,'div','q-panel q-metric');add(c,'div','q-value',d.metrics?.[key]??'—');add(c,'div','q-muted',label)}const v=d.coverage;add(p,'p','q-muted',v?'Page '+(d.page+1)+' · périmètre limité : '+v.membersPerPage+' membres, '+v.zonesPerMember+' zones/membre, '+v.daysPerZone+' jours/zone, '+v.referencesPerModule+' références/module. Non cumulable.':'Périmètre non disponible');if(page==='direction'){if(directionPage>0)btn(p,'Précédent',()=>{directionPage--;render()});if(d.hasMore)btn(p,'Suivant',()=>{directionPage++;render()})}else btn(p,'Supervision détaillée',()=>go('direction'))},directionPage)}
function refresh(){caps=null;render()}
document.addEventListener('visibilitychange',refresh,{signal});window.addEventListener('offline',refresh,{signal});window.addEventListener('online',refresh,{signal});const timer=setInterval(refresh,60000);render();return()=>{clearInterval(timer);generation++;caps=null;root.replaceChildren()};
}
Quality360Route.register(mount);
})();