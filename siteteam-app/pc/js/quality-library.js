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
  const palette = ['#29805f','#3d74b0','#8156b2','#bd614e','#a97d3f','#478792','#9a5965','#658965','#60748e'];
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
    root.className = 'st-books';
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
      const name = path.at(-1);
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
      path.splice(0,path.length,...next); state.active=0; state.selected=null; state.query=''; render();
      const stage=host.closest?.('.qg-stage');
      if(stage)stage.scrollTop=0;else root.scrollIntoView({block:'start'});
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
      root.querySelector('.sl-on')?.scrollIntoView({block:'nearest'});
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
    function light(i) {
      if(state.active!==i) selectBook(null);
      state.active=i;
      for(const b of root.querySelectorAll('.sl-bay')) {
        const on=Number(b.dataset.index)===i;
        b.classList.toggle('sl-on',on); b.querySelector('.sl-switch').setAttribute('aria-pressed',String(on));
      }
      root.querySelector('.sl-lamp').textContent=i<0?'Éteint':'Étagère '+String(i+1).padStart(2,'0');
    }
    function render() {
      root.replaceChildren();
      const title=path.at(-1),rows=layout(), cat=categories.get(title);
      const head=el(root,'div','sl-head'),top=el(head,'div','sl-top'),nav=el(top,'div','sl-nav');
      path.forEach((name,i)=>btn(nav,'',name,()=>navigate(path.slice(0,i+1))));
      nav.scrollLeft=nav.scrollWidth;
      el(head,'div','sl-kicker',(ctx.company||ctx.name)+'   /   SERVICE QUALITÉ');
      const line=el(head,'div','sl-row');el(line,'div','sl-title',title);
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
      btn(top,'sl-plus','＋',add).setAttribute('aria-label','Ajouter dans '+title);
      nav.scrollLeft=nav.scrollWidth;
      const colors=el(line,'div','sl-colors');
      const themeKey=ctx.key+'.theme';
      function theme(name) {
        root.className='st-books sl-'+name;
        for(const b of colors.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.tone===name));
      }
      for(const [id,label] of [['walnut','Noyer'],['ivory','Ivoire'],['slate','Graphite']]){
        const swatch=btn(colors,'sl-tone','',()=>{theme(id);try{localStorage.setItem(themeKey,id);}catch{}});
        swatch.dataset.tone=id;swatch.setAttribute('aria-label',label);
      }
      let tone='ivory';
      try {tone=localStorage.getItem(themeKey)||tone;}catch{}
      theme(['walnut','slate'].includes(tone)?tone:'ivory');
      const search=el(head,'input','sl-search');search.type='search';search.placeholder='Rechercher un ouvrage, un dossier…';search.value=state.query;
      const controls=el(head,'div','sl-row');
      btn(controls,'sl-lamp','',()=>light(state.active<0?0:-1));
      el(controls,'span','','Lumière');
      const range=el(controls,'input','sl-range');range.type='range';range.value=state.power;range.setAttribute('aria-label','Lumière');
      const value=el(controls,'span','');
      range.oninput=()=>{state.power=range.value;value.textContent=state.power+'%';root.style.setProperty('--sl-power',state.power/100);};range.oninput();
      const shortcuts=el(head,'div','sl-quick');shortcuts.hidden=path.length>1;
      for(const [label,id,name] of [['Suivi','grid','Suivi technique'],['Statistiques','sheet','Statistiques'],['Manquants','alert','Manquants'],['Archives','box','Archives']]){
        const b=btn(shortcuts,'',null,()=>navigate(['Bibliothèque',name]));glyph(b,id);el(b,'span','',label);
      }
      const action=ctx.action(title);
      if(action) btn(head,'sl-action',action[0],action[1]);
      if(rows.length)el(head,'div','sl-help',path.length===1?'Un toucher pour agrandir, un second pour ouvrir.':'Sélectionnez une étagère pour l’éclairer.');
      const rack=el(root,'div','sl-rack'),docs=el(root,'div','sl-docs');
      function draw(){
        docs.replaceChildren();rack.replaceChildren();
        const norm=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        const match=t=>norm(t).includes(norm(state.query.trim()));
        rows.forEach(([s,...names],i)=>{
          const selected=names.filter(n=>match(n)||match(s));
          if(!selected.length&&!match(s))return;
          const bay=el(rack,'div','sl-bay');bay.dataset.index=i;
          const bar=el(bay,'div','sl-bar'),toggle=()=>light(state.active===i?-1:i);
          btn(bar,'sl-label',String(i+1).padStart(2,'0')+'   '+s,toggle);
          const kind=/^Zones/.test(s)?'Nouvelle zone':s==='Lots et plans'?'Nouveau lot':rows.length&&typesLevel(title)?'Nouveau niveau':title==='Attachements'?'Nouvel attachement':'Nouveau dossier';
          btn(bar,'sl-small','＋',()=>create(s,kind+' · classement local')).setAttribute('aria-label','Ajouter dans '+s);
          btn(bar,'sl-switch','',toggle).setAttribute('aria-label','Éclairer '+s);
          const books=el(bay,'div','sl-grid');
          for(const n of selected) {
            const k=(i*3+names.indexOf(n))%9;
            const b=btn(books,'sl-book',null,()=>{
              if(busy)return;
              if(state.active!==i) light(i);
              if(state.selected!==n) return selectBook(n);
              busy=true;b.classList.add('sl-open');
              setTimeout(()=>{busy=false;if(safe())navigate([...path,n]);},matchMedia('(prefers-reduced-motion: reduce)').matches?0:520);
            });
            b.style.setProperty('--sl-book',palette[k]);
            b.setAttribute('aria-label',n);const cover=el(b,'span','sl-cover');
            const rank=rows.slice(0,i).reduce((a,r)=>a+r.length-1,0)+names.indexOf(n)+1;
            el(cover,'span','sl-no',rank<40?'X'.repeat(Math.floor(rank/10))+['','I','II','III','IV','V','VI','VII','VIII','IX'][rank%10]:String(rank));
            glyph(cover,icons[k]);el(cover,'span','sl-name',n);el(cover,'span','sl-open-label','Ouvrir');
          }
        });
        rack.hidden=!rack.children.length;controls.hidden=rack.hidden;
        const first=rack.firstElementChild;
        light(first&&state.active>=0&&!rack.querySelector('[data-index="'+state.active+'"]')?Number(first.dataset.index):state.active);
        selectBook(state.selected);
        const visible=files.filter(f=>match(f.name) && (state.query.trim() && path.length===1 || cat==='archive'&&f.archived || !f.archived &&
          (JSON.stringify(f.qualityPath)===JSON.stringify(path)||!f.qualityPath&&cat&&cat===f.docCat)));
        for(const f of visible)btn(docs,'sl-doc',f.name||'Document',()=>ctx.open(f));
        if(!visible.length&&rack.hidden)el(docs,'div','',state.query?'Aucun résultat':'Aucun document dans ce dossier');
        if(ctx.write())btn(docs,'sl-action','＋ Ajouter un PDF',()=>upload('.pdf,application/pdf'));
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
    const stage=content.parentNode, tabs=document.createElement('div'), books=document.createElement('div');
    stage.style.setProperty('background','#182024','important');
    stage.style.setProperty('height','auto','important');
    stage.style.setProperty('justify-content','flex-start','important');
    tabs.className='st-quality-views';
    tabs.style.cssText='display:flex;gap:5px;background:#263237;padding:4px;border-radius:15px;margin:6px 0;flex:none';
    books.className='st-quality-books';
    books.style.cssText='min-width:0;width:100%;flex:none';
    content.before(tabs,books);
    const state=config.state;
    const buttons=['Bibliothèque','Outils'].map((label,i)=>{
      const b=document.createElement('button');
      b.type='button'; b.textContent=label; b.dataset.qualityView=i?'tools':'books';
      b.style.cssText='min-height:40px;border:0;border-radius:11px;flex:1;min-width:0;font:600 13px system-ui;cursor:pointer';
      b.onclick=()=>show(i===1);
      tabs.append(b); return b;
    });
    function show(tools) {
      state.tools=tools;
      const toggle=(node,hide)=>{if(!node)return;if(hide)node.style.setProperty('display','none','important');else node.style.removeProperty('display');};
      toggle(content,!tools); toggle(books,tools);
      toggle(stage.querySelector('.qg-count'),!tools);
      toggle(stage.querySelector('.qg-find'),!tools);
      buttons.forEach((b,i)=>{
        const on=Boolean(i)===tools;
        b.setAttribute('aria-pressed',String(on));
        b.style.setProperty('background',on?'#eeeae1':'#263237','important');
        b.style.setProperty('color',on?'#554027':'#f6f0e3','important');
        b.style.setProperty('-webkit-text-fill-color','currentColor','important');
      });
    }
    hub.addEventListener('st-open-tools',()=>show(true));
    stage.querySelector('.qg-navrow')?.addEventListener('click',e=>{
      if(e.target.closest('.qg-tools,.qg-find-toggle,.qg-back,.qg-fwd')) show(true);
      if(e.target.closest('.qg-home')) {
        state.path.splice(1); state.selected=null; state.active=0; state.query='';
        show(false); state.reload?.();
      }
    },true);
    show(!!state.tools);
    mount(books,{...access,...config,company:typeof Team!=='undefined'&&Team.company()?.name, live:config.current || access.live,
      load:async()=>{await Promise.resolve();return access.live()?access.load():[];}});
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
      action:title=>{
        const k=targets[title], b=tools.get(k);
        if(!b||!permitted(k))return null;
        return ['Ouvrir · '+b.textContent.trim(),()=>{if(current()&&permitted(k))b.click();}];
      }});
  }
  return {mount,home,serviceHome};
})();
