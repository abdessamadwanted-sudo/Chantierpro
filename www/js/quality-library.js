// Les rayons sont une vue du projet. Les pièces restent dans la GED.
const QualityLibrary = (() => {
  const catalog = {
    'Bibliothèque': [
      'Projet et organisation|Fiche projet|Équipe|Intervenants',
      'Marchés et référentiels|Contrats & CPS|Dossier qualité|Procédures',
      'Études et conception|Plans|Maquette 3D|Bureau technique',
      'Suivi des travaux|Suivi technique|Administration|Planning',
      'Contrôles techniques|Topographie|Laboratoire|Matériaux',
      'Qualité et conformité|Réserves|Non-conformités|Photos & croquis',
      'Pilotage|Rapports|Statistiques|Alertes',
      'Clôture et archivage|Attachements|Récolement|Archives'],
    'Dossier qualité': [
      'Documents contractuels|CPS|CCAG|CCTP','Cahiers et prescriptions|Cahier des clauses|Avenants|Autres cahiers',
      'Organisation qualité|PAQ|Procédures|Plan de contrôle','Documents techniques|Fiches techniques|Agrément|Échantillons',
      'Réceptions|Fiches de contrôle|PV réception|Listing','Contrôles|Topographie|Laboratoire|Compactage',
      'Matériaux|Certificats aciers|Préfabrication|Étanchéité','Gestion des écarts|Réserves|Non-conformités|Actions correctives',
      'Transmission|Bordereaux|Attachements|Récolement','Archivage|Audits|Divers|Archives'],
    'Contrats & CPS':['Marchés|CPS|CCAG|CCTP','Pièces contractuelles|Cahier des clauses|Avenants|Autres cahiers'],
    'Équipe':['Organisation|Direction|Encadrement|Responsables','Collaborateurs|Terrain|Administratif|Bureaux individuels','Gestion|Affectations|Remplacements|Passation'],
    'Bureaux individuels':['Espaces|Mon bureau|Responsable qualité|Collaboration'],
    'Plans':['Zones|Zone 01|Zone 11|Zone 12','Classement|Plans architecturaux|Plans de structure|Plans VRD','Versions|Plans approuvés|Révisions|Anciens plans'],
    'Maquette 3D':['Modèles BIM|Structure|Architecture|Réseaux','Gestion BIM|Maquettes IFC|Calques|Phasage 4D'],
    'Bureau technique':['Études|Notes de calcul|Visas|Fiches techniques'],
    'Suivi technique':['Suivi général|Ouvrages|Réceptions|Statistiques','Documents|PV réception|Laboratoire|Topographie','Contrôle|Listing|Manquants|Historique'],
    Administration:['Documents|PV réception|Listing|Bordereaux','Contrôles|Laboratoire|Topographie|Manquants','Classement|Dossiers complets|À vérifier|Archives'],
    Planning:['Gestion|Tâches|Affectations|Échéances','Périodes|Aujourd’hui|Cette semaine|Ce mois','Ressources|Équipes|Matériel|Effectifs'],
    Topographie:['Contrôles|Implantations|Levés|Fiches topo','Documents|PV topo|Plans topo|Archives topo'],
    Laboratoire:['Essais|Essais 7j|Essais 28j|Compactage','Matériaux|Aciers|Granulats|Certificats','Gestion|Prélèvements|PV laboratoire|Échéances'],
    Matériaux:['Contrôles|Aciers|Préfabrication|Étanchéité','Justificatifs|Certificats|Agrément|Fiches techniques'],
    Réserves:['Traitement|Ouvertes|En traitement|Levées','Justificatifs|Photos|Croquis|Retours'],
    'Non-conformités':['Suivi NC|Fiches NC|Actions correctives|Clôturées'],
    'Photos & croquis':['Terrain|Photos|Croquis|Retours'],
    Rapports:['Périodes|Journalier|Hebdomadaire|Mensuel','Synthèse|Statistiques|Avancement|Historique'],
    Alertes:['Priorités|Échéances|Points d’arrêt|Manquants'],
    Attachements:['Dossiers|Attachement N°10|Pièces justificatives|Bordereaux'],
    Récolement:['Classement|Par zone|Par niveau|Par ouvrage','Livraison|Plans de récolement|PV signés|Dossier final'],
    Archives:['Dossiers|Récolement|PV signés|Historique','Classement|2025|2026|Autres dossiers'],
    'Fiche projet':['Projet|Informations|Zones|Niveaux'], Zones:['Zones du projet|Zone 01|Zone 11|Zone 12'],
    Niveaux:['Infrastructure|Fondations|Sous-sol|Mezzanine','Superstructure|RDC|R+1|R+2','Étages|R+3|R+4|R+5','Étages supérieurs|R+6|R+7|R+8','Dernier niveau|R+9']
  };
  const categories = new Map(Object.entries({Audits:'audit',Divers:'autre',PAQ:'paq',Procédures:'proc','Plan de contrôle':'pc','Fiches techniques':'ft','PV réception':'pv',Laboratoire:'labo',Visas:'visa','Non-conformités':'nc',Archives:'archive'}));
  const palette = ['#008c58','#1766cc','#873bcc','#c65332','#b47b1d','#087e92','#3168ae','#973d7b','#258750'];
  const icons = ['shield','grid','file','flask','pin','folder','alert','sheet','box'];
  function elHost(host) {
    const shell = document.createElement("div");
    shell.style.minWidth="0"; host.append(shell);
    const shadow = shell.attachShadow({mode:"open"});
    const css = document.createElement("link"); css.rel="stylesheet"; css.href="css/quality-library.css"; shadow.append(css);
    return shadow;
  }
  function mount(host, ctx) {
    const root = document.createElement('div');
    root.className = 'st-books sl-slate';
    const wrapper = elHost(host); wrapper.append(root);
    const state = ctx.state;
    const safe = () => root.isConnected && ctx.live();
    const el = (p,tag,cls,text) => {
      const e = document.createElement(tag); e.className = cls;
      if (text != null) e.textContent = text;
      p.append(e); return e;
    };
    const btn = (p,cls,label,fn) => {
      const b = el(p,'button',cls,label); b.type='button';
      b.onclick = () => { if(safe()) fn(); }; return b;
    };
    const glyph = (p,id) => { el(p,'span','sl-glyph').innerHTML = icon(id); };
    const path = state.path;
    const readLayout = () => {
      try { const a = JSON.parse(localStorage.getItem(ctx.key)); return Array.isArray(a) ? a : []; } catch { return []; }
    };
    let files = [], busy = false;
    const typesLevel = t => /^Zone /i.test(t)||t==='Niveaux';
    function layout() {
      const name = path[path.length - 1];
      const types = Object.prototype.hasOwnProperty.call(catalog,name) ? catalog[name] :
        typesLevel(name) ? catalog.Niveaux : /^(Fondations|Sous-sol|Mezzanine|RDC|R\+\d+)$/.test(name) ? ['Lots et plans|Architecture|Gros œuvre|VRD'] : [];
      const rows = types.map(v => v.split('|'));
      const add = (s,n) => {
        if(n && rows.some(r=>r.slice(1).includes(n))) return;
        let row = rows.find(r=>r[0]===s);
        if(!row) rows.push(row=[s]);
        if(n) row.push(n);
      };
      for(const x of readLayout()) if(x?.key===JSON.stringify(path) && typeof x.s==='string') add(x.s,x.n);
      for(const f of files) {
        const a=f.qualityPath;
        if(Array.isArray(a) && path.every((v,i)=>a[i]===v) && typeof a[path.length]==='string') add('Autres dossiers',a[path.length]);
      }
      return rows;
    }
    function navigate(next) {
      state.find=false; path.splice(0,path.length,...next); state.active=0; state.selected=null; state.query=''; render();
      const stage=host.closest?.('.qg-stage');
      if(stage){stage.scrollTop=0;host.scrollTop=0;}else root.scrollIntoView({block:'start'});
    }
    async function create(s, label) {
      const a=await formSheet(label,[{name:'name',label:'Nom'}],{quality:true});
      const n=a?.name?.trim();
      if(!safe() || !n) return;
      const rows=layout();
      if(n.length>60 || rows.some(r=>r.includes(n)) || path.includes(n)) return toast('Nom déjà utilisé ou trop long');
      const log=readLayout();
      log.push({key:JSON.stringify(path),s:s||n,n:s?n:null});
      try {localStorage.setItem(ctx.key,JSON.stringify(log));} catch {return toast('Enregistrement local impossible');}
      state.active=layout().findIndex(r=>r[0]===(s||n)); state.query='';render();
      root.querySelectorAll('.sl-bay')[state.active]?.scrollIntoView({block:'nearest'});
    }
    function selectBook(name) {
      state.selected=name;
      for(const b of root.querySelectorAll('.sl-book')) {
        const selected=name===b.getAttribute('aria-label');
        b.classList.toggle('sl-selected',selected);
        b.setAttribute('aria-pressed',String(selected));
        b.querySelector('.sl-open-label').textContent=selected?'Ouvrir':'Choisir';
      }
    }
    function render() {
      root.replaceChildren();
      const title=path[path.length - 1],rows=layout(), cat=categories.get(title);
      const head=el(root,'div','sl-head'),top=el(head,'div','sl-top'),nav=el(top,'div','sl-nav');
      path.forEach((name,i)=>btn(nav,'',name,()=>navigate(path.slice(0,i+1))));
      nav.scrollLeft=nav.scrollWidth;
      top.hidden=path.length===1;
      const line=el(head,'div','sl-row');line.hidden=path.length===1;el(line,'div','sl-title',title);
      // Le sélecteur Android peut masquer puis remonter la vue pendant le choix.
      const upload=async accept=>{
        if(busy||state.importing||!ctx.write()) return;
        const destination=path.slice();
        state.importing=true;
        try {
          const selected=await pickFiles({accept,multiple:true});
          for(const f of selected||[]) {
            if(!ctx.live()||!ctx.write()) return;
            await ctx.store(f,destination,cat && cat!=='archive'?cat:'autre');
          }
          if(selected?.length && ctx.live()) { await state.reload?.(); toast(selected.length+' document(s) ajouté(s)'); }
        } catch {if(ctx.live())toast('Import incomplet. Vérifiez la GED.');}
        finally {state.importing=false;}
      };
      const add=async()=>{
        const options=[['s','Nouvelle étagère locale'],['d','Nouveau dossier local']];
        if(action)options.unshift(['a',action[0]]);
        if(ctx.write()) options.push(['p','Ajouter un PDF'],['i','Ajouter une image ou un croquis'],['x','Ajouter un fichier Excel'],['f','Autre fichier']);
        if(ctx.shared) options.push(['g','Gérer les dossiers partagés']);
        const v=await menu('Ajouter dans '+title,options.map(([value,label])=>({value,label,icon:'plus'})),{quality:true});
        if(!safe()||!v)return;
        if(v==='a')return action[1]();
        if(v==='g')return ctx.shared();
        if(v==='s'||v==='d')return create(v==='s'?null:rows[state.active]?.[0]||'Mes dossiers',v==='s'?'Nouvelle étagère locale':'Nouveau dossier local');
        return upload(({p:'.pdf,application/pdf',i:'image/*',x:'.xls,.xlsx,.csv',f:'*/*'})[v]);
      };
      const search=el(head,'input','sl-search');search.type='search';search.placeholder='Rechercher un ouvrage, un dossier…';search.value=state.query;
      const toggleFind = on => {
        state.find=on;
        search.hidden=!on;
        ctx.findButton?.setAttribute('aria-expanded',String(on));
        head.hidden=path.length===1&&!on; if(on){host.scrollTop=0;search.focus();}
        else if(state.query){search.value='';search.oninput();}
      };
      search.setAttribute('aria-label','Rechercher un ouvrage ou un dossier');
      search.hidden=!!ctx.findButton&&!state.find;
      search.onkeydown=e=>{if(e.key==='Escape'&&ctx.findButton)toggleFind(false);};
      if(ctx.findButton)ctx.findButton.setAttribute('aria-expanded',String(!search.hidden));
      ctx.controls && Object.assign(ctx.controls,{
        find:()=>toggleFind(search.hidden), add,
        open:name=>navigate(name?['Bibliothèque',name]:['Bibliothèque'])
      });
      head.hidden=path.length===1&&search.hidden;
      const action=ctx.action(title);
      if(action) btn(head,'sl-action',action[0],action[1]);
      const rack=el(root,'div','sl-rack'),docs=el(root,'div','sl-docs');
      function draw(){
        docs.replaceChildren();rack.replaceChildren();
        const norm=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        const match=t=>norm(t).includes(norm(state.query.trim()));
        rows.forEach(([s,...names],i)=>{
          const selected=names.filter(n=>match(n)||match(s));
          if(!selected.length&&!match(s))return;
          const bay=el(rack,'div','sl-bay');bay.dataset.index=i;
          const bar=el(bay,'div','sl-bar'), plate=el(bar,'div','sl-label');
          el(plate,'span','sl-index',String(i+1).padStart(2,'0'));
          el(plate,'strong','sl-caption',s);
          const kind=/^Zones/.test(s)?'Nouvelle zone':s==='Lots et plans'?'Nouveau lot':rows.length&&typesLevel(title)?'Nouveau niveau':title==='Attachements'?'Nouvel attachement':'Nouveau dossier';
          const plus=btn(bar,'sl-small','',()=>create(s,kind+' · classement local'));
          plus.setAttribute('aria-label','Ajouter dans '+s);
          glyph(plus,'plus');
          const books=el(bay,'div','sl-grid');
          for(const n of selected) {
            const k=(i*3+names.indexOf(n))%9;
            const b=btn(books,'sl-book',null,()=>{
              if(busy)return;
              state.active=i;
              if(state.selected!==n) return selectBook(n);
              busy=true;b.classList.add('sl-open');
              setTimeout(()=>{busy=false;if(safe()&&b.isConnected&&state.selected===n)navigate([...path,n]);},matchMedia('(prefers-reduced-motion: reduce)').matches?0:520);
            });
            b.style.setProperty('--sl-book',palette[k]);
            b.setAttribute('aria-label',n);const cover=el(b,'span','sl-cover');
            const rank=rows.slice(0,i).reduce((a,r)=>a+r.length-1,0)+names.indexOf(n)+1;
            el(cover,'span','sl-no',rank<40?'X'.repeat(Math.floor(rank/10))+['','I','II','III','IV','V','VI','VII','VIII','IX'][rank%10]:String(rank));
            glyph(cover,icons[k]);el(cover,'span','sl-name',n);el(cover,'span','sl-open-label','Ouvrir');
          }
        });
        rack.hidden=!rack.children.length;
        selectBook(state.selected);
        const visible=files.filter(f=>match(f.name) && (state.query.trim() && path.length===1 || cat==='archive'&&f.archived || !f.archived &&
          (JSON.stringify(f.qualityPath)===JSON.stringify(path)||!f.qualityPath&&cat&&cat===f.docCat)));
        for(const f of visible)btn(docs,'sl-doc',f.name||'Document',()=>ctx.open(f));
        if(!visible.length&&rack.hidden)el(docs,'div','',state.query?'Aucun résultat':'Aucun document dans ce dossier');
        if(ctx.write())btn(docs,'sl-action','＋ Ajouter un PDF',()=>upload('.pdf,application/pdf'));
        btn(docs,'sl-action','Ajouter et organiser',add);
        btn(docs,'sl-action','＋ Nouvelle étagère',()=>create(null,'Nouvelle étagère locale'));
        if(path.length>1)btn(docs,'sl-action','Retour au dossier parent',()=>navigate(path.slice(0,-1)));
      }
      search.oninput=()=>{state.query=search.value;state.selected=null;draw();};draw();
    }
    async function refresh(){
      try { const data=await ctx.load();if(safe()){files=data;render();} }
      catch {if(safe())el(root,'p','','Lecture GED indisponible');}
    }
    state.reload=()=>safe() && refresh();
    render();refresh();
  }
  // Le service standard et Qualité 360 ont deux points d'entrée différents.
  function home(box, access, config) {
    const hub=box.querySelector('.qg'), content=hub?.querySelector('.qg-stage > .qg-content');
    if(!content) return;
    const stage=content.parentNode, books=document.createElement('div'), state=config.state;
    const controls={}, nav=stage.querySelector('.qg-navrow') || document.createElement('div');
    if(!nav.parentNode){nav.className='qg-navrow';stage.prepend(nav);}
    books.className='st-quality-books';
    content.before(books);
    const button=(parent,label,id,run)=>{
      const b=document.createElement('button');
      b.type='button';b.className='qg-pill sl-control';b.setAttribute('aria-label',label);
      b.innerHTML=icon(id);b.onclick=run;parent.append(b);return b;
    };
    const caption=document.createElement('strong');
    caption.className='sl-service';caption.textContent='Service Qualité';nav.prepend(caption);
    const list=button(nav,'Menu du service','grid',()=>show(!state.tools));
    list.dataset.qualityView='tools';
    const findButton=button(nav,'Rechercher un ouvrage','search',()=>controls.find());
    const add=button(nav,'Ajouter au dossier','plus',()=>controls.add());
    function show(tools) {
      state.tools=tools;
      stage.classList.toggle('sl-cabinet',!tools);
      const toggle=(node,hide)=>{if(!node)return;if(hide)node.style.setProperty('display','none','important');else node.style.removeProperty('display');};
      toggle(content,!tools);toggle(books,tools);
      // La barre des modules revient seulement dans le menu du service.
      nav.querySelectorAll('.qg-tools,.qg-navgap,.qg-back,.qg-fwd,.qg-find-toggle').forEach(n=>toggle(n,!tools));
      toggle(stage.querySelector('.qg-count'),!tools);
      toggle(stage.querySelector('.qg-find'),!tools);
      for(const n of [caption,findButton,add])toggle(n,tools);
      list.setAttribute('aria-label',tools?'Retour aux livres':'Menu du service');
      list.setAttribute('aria-pressed',String(tools));
      list.innerHTML=icon(tools?'back':'grid');
      list.style.setProperty('background',tools?'#eeeae1':'#263237','important');
      list.style.setProperty('color',tools?'#554027':'#f6f0e3','important');
      stage.scrollTop=0;
    }
    hub.addEventListener('st-open-tools',()=>show(true));
    nav.addEventListener('click',e=>{
      if(e.target.closest('.qg-home')){show(false);controls.open();}
    },true);
    show(!!state.tools);
    mount(books,{...access,...config,controls,findButton,company:typeof Team!=='undefined'&&Team.company()?.name, live:config.current || access.live,
      load:async()=>{await Promise.resolve();return access.live()?access.load():[];}});
    // Le bandeau peut être monté après le service. Les actions gardent les droits de la vue source.
    queueMicrotask(()=>{
      if(!box.isConnected)return;
      const bar=box.closest('#app')?.querySelector('.st-qa') || document.createElement('div');
      if(!bar.parentNode){bar.className='sl-fallback';stage.before(bar);}
      bar.querySelectorAll('[data-sl-link]').forEach(b=>b.remove());
      const anchor=bar.querySelector('[data-a=reception]')?.nextSibling || bar.querySelector('[data-a=plansqa]')?.nextSibling || null;
      const entries=[['Matrice','grid','#2865af','matrix'],['Manquants','alert','#c77a23','missing'],['Archives','box','#754ab4','archives'],['Rapports','file','#385789','report']];
      for(const [title,id,color,mode] of entries){
        if(mode!=='archives'&&!config.registry)continue;
        const b=document.createElement('button');b.type='button';b.className='st-qa-b';
        b.dataset.slLink=mode;b.style.setProperty('--c',color);
        b.innerHTML='<i>'+icon(id)+'</i><span>'+title+'</span>';
        b.onclick=()=>{
          if(!box.isConnected||!(config.current||access.live)())return;
          if(mode==='archives'){show(false);controls.open('Archives');return;}
          const request={project:App.project.id,mode};
          App.qualityRequest=request;
          config.registry();
          setTimeout(()=>{if(App.qualityRequest===request)App.qualityRequest=null;},4000);
        };
        bar.insertBefore(b,anchor);
      }
    });
  }
  function serviceHome(box,groups) {
    if(typeof App==='undefined'||!App.project||typeof Quality360Adapters==='undefined')return;
    const project=App.project, uid=Team.uid(), cid=Team.cid();
    const tools=new Map(groups.flatMap(g=>g.tools.map(b=>[b.dataset.tool,b])));
    const current=()=>box.isConnected && App.project?.id===project.id && Team.uid()===uid && Team.cid()===cid;
    const permitted=k=>tools.has(k)&&!tools.get(k).disabled&&sectionOn(k)&&Team.canSection(k);
    const access=Quality360Adapters.create({project,current,permitted}).libraryBooks();
    const targets={'Suivi technique':'reception',Réceptions:'reception',Ouvrages:'reception',Statistiques:'reception',
      Manquants:'reception',Laboratoire:'labo',Administration:'docq',Archives:'docq','Dossier qualité':'docq',
      CPS:'clauses','Contrats & CPS':'clauses','Cahier des clauses':'clauses',Équipe:'team',Direction:'org',
      Encadrement:'org',Affectations:'org','Mon bureau':'monespace',Historique:'histo',Zones:'localisation',
      Niveaux:'localisation',Planning:'planning',Visas:'visa',Réserves:'constat','Non-conformités':'constat'};
    home(box,access,{state:{path:['Bibliothèque'],active:0,power:87,query:''},current,
      registry:permitted('reception')?()=>{if(current()&&permitted('reception'))tools.get('reception').click();}:null,
      action:title=>{
        const k=targets[title], b=tools.get(k);
        if(!b||!permitted(k))return null;
        return ['Ouvrir · '+b.textContent.trim(),()=>{if(current()&&permitted(k))b.click();}];
      }});
  }
  return {mount,home,serviceHome};
})();
