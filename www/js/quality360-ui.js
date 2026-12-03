/* Quality 360 UI — DTO v1, aucune persistance ni mutation métier. */
(() => {
'use strict';
const modules=[
['▥','Direction Qualité','direction','direction'],['♟','Équipe administrative','teams','teams'],['♟','Équipe terrain','teams','terrain'],['▣','Mon bureau','workspaces','office'],['▤','Suivi technique','historical','technical'],['▧','Gestion documentaire','myDocuments','documents'],['▦','Dossiers ouvrages','ouvrageFolders','ouvrage'],['⌖','Organisation spatiale','spatialData','spatial'],['▦','Mes tableaux','myTables','tables'],['✓','Mes tâches','myTasks','tasks'],['◷','Planning','planningData','planning'],['▱','Plans & études','links','drawings'],['◇','Maquette 3D & avancement','projectModelsData','models'],['▤','CPS & Normes','links','documents'],['▤','Agréments & Visas','links','documents'],['▤','PAQ & Procédures','links','documents'],['⚗','Laboratoire & Topographie','none','future'],['⚠','FNC & Réserves','none','future'],['▤','Matériaux & Étalonnage','none','future'],['▧','Archives & DOE','links','documents'],['◉','Communication & IA','none','future']];
const messages={denied:'Accès non autorisé',offline:'Hors connexion — données masquées',stale:'Session expirée',unavailable:'Fonction indisponible dans ce contrat',empty:'Aucune donnée disponible'};
function mount({root,signal,project,sections,openSection,adapters:a}){
let generation=0, page='home', query='', category='Tous', caps=null, directionPage=0;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n};
const add=(parent,tag,cls,text)=>{const n=el(tag,cls,text);parent.append(n);return n};
const btn=(parent,label,fn,cls='',disabled=false)=>{const b=add(parent,'button',cls,label);b.type='button';b.disabled=disabled;b.addEventListener('click',fn,{signal});return b};
const live=()=>!signal.aborted&&!document.hidden&&navigator.onLine!==false;
const open=s=>{if(live()&&s&&sections.includes(s))return a ? a.open(s) : openSection(s);return false};
const link=(p,label,key,fallback)=>{const s=caps?.links?.[key]||fallback;btn(p,label,()=>open(s),'',!s||!sections.includes(s))};
const panel=(p,title)=>{const n=add(p,'section','q-panel');add(n,'h3','',title);return n};
const status=(p,s)=>add(p,'p','q-status',messages[s]||'Chargement…');
const row=(p,title,detail)=>{const r=add(p,'div','q-row');const t=add(r,'div','q-label');add(t,'div','q-card-title',title);if(detail)add(t,'div','q-muted',detail);return r};
const go=p=>{page=p;query='';directionPage=0;render()};
async function read(p,method,fn,...args){const g=generation;if(!a||typeof a[method]!=='function'){status(p,'unavailable');return}const wait=status(p,'loading');try{const r=await a[method](...args);if(g!==generation||!live())return;wait.remove();if(!r||!['ready','empty'].includes(r.status)||r.data==null){status(p,r?.status||'unavailable');return}fn(r.data)}catch(e){if(g===generation&&live()){wait.remove();status(p,'unavailable')}}}
function render(){
generation++;caps=null;root.replaceChildren();if(signal.aborted)return;
const h=add(root,'header','q-header');const title=add(h,'div');add(title,'div','q-muted','SITETEAM  /  ENTERPRISE');add(title,'h2','','Quality 360°');btn(h,'↻ Actualiser',()=>render());
add(root,'div','q-breadcrumb',project.name+' › Service Qualité'+(page==='home'?'':' › '+(modules.find(m=>m[3]===page)?.[1]||page)));
if(!live()){status(root,'offline');return}
const nav=add(root,'nav','q-nav');btn(nav,'⌂ Accueil',()=>go('home'));btn(nav,'▤ Suivi technique',()=>go('technical'));btn(nav,'▣ Mon bureau',()=>go('office'));btn(nav,'♟ Équipes',()=>go('teams'));btn(nav,'▧ Documents',()=>go('documents'));
const host=add(root,'main','q-section');
if(!a||a.version!==1){status(host,'unavailable');return}
read(host,'capabilities',c=>{caps=c;draw(host)});
}
function draw(host){
const toolbar=add(host,'div','q-nav');link(toolbar,'Plans','drawings','plans');link(toolbar,'Suivi technique','historical','reception');link(toolbar,'Organigramme','teams','org');link(toolbar,'Planning','planning');link(toolbar,'Mon espace','workspaces','monespace');
if(page==='home'){
const hero=panel(host,'Centre de contrôle Qualité');hero.classList.add('q-hero');add(hero,'p','q-muted','Direction · Administratif · Terrain · Données du projet autorisées');direction(hero);
const search=add(host,'input');search.type='search';search.placeholder='Rechercher un module…';search.setAttribute('aria-label','Rechercher un module');search.value=query;
const categories={'Management':['direction','teams','terrain','office','tasks','planning'],'Technique':['technical','spatial','drawings','models','tables','future'],'Documents':['documents','ouvrage']};
const filters=add(host,'div','q-category');const grid=add(host,'div','q-module-groups');
function tiles(){grid.replaceChildren();for(const [group,targets] of Object.entries(categories)){if(category!=='Tous'&&category!==group)continue;const selected=modules.filter(m=>targets.includes(m[3])&&m[1].toLowerCase().includes(query.toLowerCase()));if(!selected.length)continue;const section=add(grid,'section','q-group');add(section,'h3','',group);const tiles=add(section,'div','q-grid');for(const [symbol,label,cap,target] of selected){const b=btn(tiles,'',()=>go(target),'q-tile');add(b,'span','q-icon',symbol);add(b,'span','q-card-title',label);add(b,'span','q-tag',cap==='none'||caps[cap]==='unavailable'?'À connecter':caps[cap]==='denied'?'Accès limité':'Ouvrir le module')}}}
for(const name of ['Tous',...Object.keys(categories)]){const b=btn(filters,name,()=>{category=name;for(const child of filters.children)child.setAttribute('aria-pressed',String(child.textContent===category));tiles()});b.setAttribute('aria-pressed',String(name===category))}
tiles();search.addEventListener('input',()=>{query=search.value;tiles()},{signal});return}
const p=panel(host,modules.find(m=>m[3]===page)?.[1]||'Espace Qualité');
switch(page){
case 'direction':direction(p);break;
case 'teams':case 'terrain':read(p,'readTeams',data=>{for(const pole of ['admin','chantier',null]){if(page==='terrain'&&pole!=='chantier')continue;const group=data.filter(x=>x.pole===pole);if(!group.length)continue;add(p,'h3','q-section',pole==='admin'?'Administratif':pole==='chantier'?'Terrain':'Direction / autres postes');for(const x of group){const parent=data.find(y=>y.id===x.parentId);row(p,x.name,x.position+(parent?' · N+1 : '+parent.name:''))}}});link(p,'Gérer les équipes','teams','org');break;
case 'office':read(p,'readWorkspaces',data=>{for(const x of data)row(p,x.self?'Mon espace':'Espace délégué',x.zones.join(' · ')||'Aucune zone');});for(const [label,target] of [['Mes tableaux','tables'],['Mes dossiers','documents'],['Mes tâches','tasks'],['Planning','planning']])btn(p,label,()=>go(target));link(p,'Ouvrir le bureau complet','workspaces','monespace');break;
case 'technical':for(const [label,key,route] of [['Réception ferraillage','ferraillage','reception'],['Suivi bétonnage','beton','beton'],['Suivi décoffrage','decoffrage','beton']]){const r=row(p,label,'Moteur historique conservé');btn(r,'Ouvrir',()=>open(route),'',caps.historical?.[key]!=='available'||!sections.includes(route))}for(const [label,target] of [['Tableaux personnalisables','tables'],['Organisation spatiale','spatial'],['Dossiers ouvrages','ouvrage']])btn(p,label,()=>go(target));break;
case 'tables':read(p,'readMyTables',d=>{for(const x of d.entries)row(p,x.title,x.columns.join(' · '));if(d.hasMore)add(p,'p','q-muted','Liste partielle')});link(p,'Créer / modifier dans Mon espace','workspaces','monespace');link(p,'Suivis historiques personnalisés','historical','reception');break;
case 'documents':read(p,'readMyDocuments',d=>{for(const x of d.entries)row(p,x.title,x.folders.join(' › '));if(d.hasMore)add(p,'p','q-muted','Liste partielle')});link(p,'Ouvrir la GED','documents','docq');link(p,'Gérer mes dossiers','workspaces','monespace');break;
case 'ouvrage':read(p,'readOuvrageFolders',d=>{for(const x of d){const box=add(p,'details','q-tree');add(box,'summary','',x.name);btn(box,'Ouvrir le dossier',()=>openPart(x.id,null));for(const f of x.folders)btn(box,'▧ '+f,()=>openPart(x.id,f))}});break;
case 'tasks':read(p,'readMyTasks',d=>{for(const x of d.entries)row(p,x.title,[x.due,x.state==='overdue'?'En retard':x.state==='closed'?'Terminée':'Ouverte'].filter(Boolean).join(' · '));if(d.hasMore)add(p,'p','q-muted','Liste partielle')});link(p,'Gérer mes tâches','workspaces','monespace');break;
case 'spatial':read(p,'readSpatial',d=>{for(const z of d.zones)row(p,z,'Zone');for(const x of d.rooms)row(p,x.name,x.level)});link(p,'Localisation','spatial');link(p,'Plans et repères','drawings','plans');break;
case 'planning':read(p,'readPlanning',d=>{for(const x of d)row(p,x.title,x.start+' → '+x.end)});link(p,'Planning complet','planning');break;
case 'drawings':link(p,'Plans et repères','drawings','plans');break;
case 'models':status(p,'unavailable');link(p,'Écrans projet disponibles','drawings','plans');break;
default:status(p,'unavailable');
}}
async function openPart(id,folder){if(!live())return;try{if(!await a.openOuvrage(id,folder)&&live())render()}catch(e){if(live())render()}}
function direction(p){read(p,'readDirection',d=>{const grid=add(p,'div','q-grid');for(const [label,key] of [['Journées soumises','submittedDays'],['Documents référencés','referencedDocuments'],['Tâches en retard','overdueTasks']]){const c=add(grid,'div','q-panel q-metric');add(c,'div','q-value',d.metrics?.[key]??'—');add(c,'div','q-muted',label)}const v=d.coverage;add(p,'p','q-muted',v?'Page '+(d.page+1)+' · périmètre limité : '+v.membersPerPage+' membres, '+v.zonesPerMember+' zones/membre, '+v.daysPerZone+' jours/zone, '+v.referencesPerModule+' références/module. Non cumulable.':'Périmètre non disponible');if(page==='direction'){if(directionPage>0)btn(p,'Précédent',()=>{directionPage--;render()});if(d.hasMore)btn(p,'Suivant',()=>{directionPage++;render()})}else btn(p,'Supervision détaillée',()=>go('direction'))},directionPage)}
function refresh(){caps=null;render()}
document.addEventListener('visibilitychange',refresh,{signal});window.addEventListener('offline',refresh,{signal});window.addEventListener('online',refresh,{signal});const timer=setInterval(refresh,60000);render();return()=>{clearInterval(timer);generation++;caps=null;root.replaceChildren()};
}
Quality360Route.register(mount);
})();