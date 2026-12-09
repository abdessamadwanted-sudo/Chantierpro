/*
 * SiteTeam AI — interface de l'agent v2 dans la conversation : aperçu de plan (diff) avec confirmation explicite, choix de clarification,
 * annulation, affichage riche (Generative UI) et exports. Tout le rendu passe par du DOM (createElement/textContent) ; le texte d'un
 * message, d'un document ou d'un modèle n'est JAMAIS interprété comme du HTML.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamAgentUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const NAV_ACTIONS = new Set(['nav.section', 'resource.open', 'reception.open_day']);
  const safeName = s => String(s || 'SiteTeam').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._ -]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50) || 'SiteTeam';

  function loadScript(src) {
    return new Promise((resolve, reject) => { const d = root.document; if (!d) return reject(new Error('no document')); const e = d.createElement('script'); e.src = src; e.onload = () => resolve(); e.onerror = () => reject(new Error('chargement impossible : ' + src)); d.body.appendChild(e); });
  }

  /**
   * @param o { host (hôte historique), doc, el, list, addMsg, close, storage, mods:{Agent,Host,NLU,GenUI}, llmBridge? }
   * @returns null si les modules ou l'hôte applicatif ne sont pas disponibles (le chatbot garde alors son comportement historique)
   */
  function create(o) {
    const M = o.mods || {};
    const Agent = M.Agent || root.SiteTeamAgent, Host = M.Host || root.SiteTeamAgentHost, NLU = M.NLU || root.SiteTeamAgentNLU, GenUI = M.GenUI || root.SiteTeamGenUI;
    if (!Agent || !Host || !NLU || (!o.agentHost && (!o.host || typeof o.host.g !== 'function'))) return null;
    const doc = o.doc || root.document, el = o.el;
    const agentHost = o.agentHost || Host.createAgentHost(o.host, o.env);
    const storage = o.storage || (() => { try { return root.localStorage; } catch (e) { return null; } })();
    const scope = () => { const c = agentHost.context(); return `${c.tenantId || 'x'}.${c.userId || 'x'}`; };
    const memory = new NLU.Memory(storage, scope);
    const llm = Agent.createLocalLLMProvider({ bridge: o.llmBridge || null });
    const llmConsent = () => { try { return storage && storage.getItem('siteteam.ai.llm.consent.' + scope()) === '1'; } catch (e) { return false; } };
    const agent = Agent.createAgent(agentHost, { memory, llm, llmConsent });
    agentHost.onChange(() => agent.reindex());
    let pendingFree = null; const live = [];
    const say = (text, status) => o.addMsg('a', text, { status: status || 'success' });
    const lastLang = t => (/[؀-ۿ]/.test(t) ? 'ar' : 'fr');

    // ---- routage : l'agent d'abord pour les demandes de présentation / création, sinon l'assistant historique puis l'agent en repli
    function agentFirst(text) {
      if (GenUI && GenUI.detectView(text)) return true;
      for (const tk of NLU.tokenize(text)) if (NLU.verbsOf(tk).includes('create')) return true;
      return false;
    }
    async function route(text, assistant) {
      if (pendingFree) { const p = pendingFree; pendingFree = null; return fromResult(await agent.proposeStructured(p.action, Object.assign({}, p.args, { [p.ask]: String(text).trim().slice(0, 60) }), { lang: lastLang(text) }), text); }
      if (agentFirst(text)) { const r = await agent.propose(text, { lang: lastLang(text) }); if (r.status !== 'none') return fromResult(r, text); }
      const a = await assistant.ask(text);
      if (a && (a.intent === 'unknown' || (a.reason === 'mutation_blocked_mvp') || (a.status === 'clarify' && a.intent === 'unknown'))) { const r = await agent.propose(text, { lang: a.lang || lastLang(text) }); if (r.status !== 'none') return fromResult(r, text); }
      return { assistant: a };
    }

    function fromResult(r, text) {
      const lang = r.lang || lastLang(text || '');
      const out = { agent: true, status: r.status, text: r.text || '', lang, source: 'agent' };
      render(r);
      if (r.status === 'verified' && r.steps && r.steps.some(s => NAV_ACTIONS.has(s.action)) && !r.ui) out.closeAfter = true;
      return out;
    }

    function btn(label, cls, fn) { const b = el('button', cls || 'ai-btn', label); b.type = 'button'; if (fn) b.onclick = fn; return b; }
    function row(...c) { const d = el('div', 'ai-agrow'); c.forEach(x => d.append(x)); return d; }
    const L = (lang, fr, ar) => (lang === 'ar' ? ar : fr);

    function choiceButtons(r) {
      if (!r.choices || !r.choices.length) return;
      const box = el('div', 'ai-agchoices');
      r.choices.slice(0, 8).forEach(c => { const b = btn(c.label, 'ai-chip', async () => { box.remove(); fromResult(await agent.proposeStructured(c.args.action, c.args.args || {}, { lang: r.lang, learn: c.learn, resourceId: c.resourceId }), ''); }); box.append(b); });
      o.list.append(box); o.list.scrollTop = o.list.scrollHeight;
    }

    function planCard(r) {
      const lang = r.lang || 'fr', card = el('div', 'ai-msg bot ai-plan');
      card.append(el('div', 'ai-plan-h', L(lang, 'Aperçu avant exécution', 'معاينة قبل التنفيذ')));
      for (const s of r.steps) {
        const st = el('div', 'ai-plan-step'); st.append(el('strong', '', s.title), el('div', 'ai-plan-t', s.text));
        const d = s.diff;
        if (d) {
          const pick = x => (x && (x[lang] || x.fr)) || '';
          if (d.before) st.append(el('div', 'ai-plan-b', pick(d.before)));
          (d.add || []).forEach(a => st.append(el('div', 'ai-plan-add', '+ ' + [a.niv, a.element || a.name, a.zone ? '(zone ' + a.zone + ')' : '', a.status ? '· ' + a.status : ''].filter(Boolean).join(' '))));
          (d.remove || []).forEach(a => st.append(el('div', 'ai-plan-del', '− ' + [a.niv, a.element || a.name, a.zone ? '(zone ' + a.zone + ')' : '', a.status ? '· ' + a.status : ''].filter(Boolean).join(' '))));
          if (d.after) st.append(el('div', 'ai-plan-add', '→ ' + pick(d.after)));
          (d.skip || []).forEach(a => st.append(el('div', 'ai-plan-skip', '= ' + (a.why ? L(lang, 'non retiré (' + a.why + ') : ', 'ما تحيدش (' + a.why + ') : ') : L(lang, 'déjà présent / introuvable : ', 'كاين ديجا / ما تلقاش : ')) + [a.niv, a.element || a.name].filter(Boolean).join(' '))));
          if (d.note) st.append(el('div', 'ai-plan-n', pick(d.note)));
        }
        card.append(st);
      }
      const ok = btn(L(lang, 'Confirmer', 'تأكيد'), 'ai-btn ai-ok'), no = btn(L(lang, 'Annuler', 'إلغاء'), 'ai-btn');
      ok.onclick = async () => { ok.disabled = no.disabled = true; const res = await agent.execute(r.id, { confirmed: true }); card.classList.add('done'); fromResult(Object.assign({ lang }, res), ''); if (res.status === 'verified' && res.steps && res.steps.some(x => NAV_ACTIONS.has(x.action) || x.action === 'reception.add_row')) setTimeout(() => o.close && o.close(), 700); };
      no.onclick = () => { agent.cancel(r.id); ok.disabled = no.disabled = true; card.classList.add('done'); say(L(lang, 'Annulé : rien n’a été modifié.', 'تلغا: ما تبدل والو.')); };
      card.append(row(ok, no)); o.list.append(card); o.list.scrollTop = o.list.scrollHeight;
      if (o.speak) o.speak(r.text);
    }

    function undoButton(r) {
      const lang = r.lang || 'fr'; const id = r.planId; if (!id) return;
      const b = btn(L(lang, 'Annuler cette action', 'تراجع على هاد العملية'), 'ai-btn ai-undo', async () => { b.disabled = true; const u = await agent.undo(id); say(u.status === 'undone' ? L(lang, 'Action annulée.', 'تراجعنا على العملية.') : L(lang, 'Annulation impossible (' + u.status + ').', 'ما قدرناش نتراجعو (' + u.status + ').'), u.status === 'undone' ? 'success' : 'unsupported'); });
      o.list.append(row(b));
    }

    function render(r) {
      const lang = r.lang || 'fr';
      switch (r.status) {
        case 'preview': return planCard(r);
        case 'clarify': say(r.text, 'clarify'); if (r.free && r.partial) pendingFree = { action: r.partial.action, args: r.partial.args, ask: r.partial.ask }; return choiceButtons(r);
        case 'unsupported': say(r.text, 'unsupported'); return choiceButtons(r);
        case 'verified': {
          if (r.text) say(r.text, 'success');
          if (r.ui && GenUI) richBlock(r.ui, lang);
          if (r.undoAvailable) undoButton(r);
          return;
        }
        case 'partial_or_failed': say(r.text || L(lang, 'Échec partiel.', 'فشل جزئي.'), 'unsupported'); if (r.undoAvailable) undoButton(r); return;
        case 'denied': return say(r.text || L(lang, 'Action refusée.', 'العملية تراففضات.'), 'denied');
        case 'cancelled': case 'expired': return say(r.text || L(lang, 'Plan annulé ou expiré : redemande.', 'الخطة تلغات أو سالات: عاود الطلب.'), 'cancelled');
        case 'confirmation_required': return say(L(lang, 'Confirmation requise.', 'خاصك تأكد.'), 'clarify');
        default: return say(r.text || '', 'clarify');
      }
    }

    // ---- affichage riche (Generative UI)
    function richBlock(spec, lang) {
      while (live.length >= 3) live.shift().destroy();
      const box = el('div', 'ai-msg bot ai-gu'); o.list.append(box);
      const env = {
        doc, lang,
        onAction: async a => { fromResult(await agent.proposeStructured(a.id, a.args, { lang }), ''); },
        onOpen: async ref => { const r = await agent.proposeStructured('resource.open', { kind: ref.kind, rid: ref.rid, projectId: ref.projectId }, { lang }); fromResult(r, ''); if (r.status === 'verified') setTimeout(() => o.close && o.close(), 500); },
        onExport: (fmt, sp) => exportSpec(fmt, sp, lang),
        getFileUrl: async res => agentHost.present.fileUrl(res, agentHost.context()),
        canAct: () => true,
        exports: spec.exports,
      };
      const rr = GenUI.createRenderer(env).render(spec, box); live.push(rr); o.list.scrollTop = o.list.scrollHeight;
    }

    async function exportSpec(fmt, spec, lang) {
      try {
        const ctx = agentHost.context(), date = new Date().toISOString().slice(0, 10), base = `${safeName(spec.title)}-${date}`;
        const sheets = GenUI.sheetsOf(spec); if (!sheets.length) return say(L(lang, 'Rien à exporter.', 'ما كاين والو للتصدير.'), 'unsupported');
        let bytes, mime, name;
        if (fmt === 'csv') { bytes = new TextEncoder().encode(GenUI.toCSV(sheets[0])); mime = 'text/csv'; name = base + '.csv'; }
        else if (fmt === 'xlsx') { if (!root.fflate) await loadScript('vendor/fflate.min.js'); bytes = GenUI.toXlsx(sheets, root.fflate); mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; name = base + '.xlsx'; }
        else { if (!(root.jspdf && root.jspdf.jsPDF)) { if (root.__late) await root.__late; if (!(root.jspdf && root.jspdf.jsPDF)) await loadScript('vendor/jspdf.umd.min.js'); } bytes = new Uint8Array(GenUI.toPdf(spec, root.jspdf.jsPDF, { project: ctx.projectName, date })); mime = 'application/pdf'; name = base + '.pdf'; }
        await save(bytes, name, mime); say(L(lang, `Export prêt : ${name}`, `التصدير واجد: ${name}`), 'success');
      } catch (e) { say(L(lang, 'Export impossible : ', 'التصدير ما خدامش: ') + String(e && e.message || e).slice(0, 100), 'unsupported'); }
    }
    async function save(bytes, name, mime) {
      const P = (root.Capacitor && root.Capacitor.Plugins) || {};
      if (P.Filesystem && root.Capacitor.isPluginAvailable && root.Capacitor.isPluginAvailable('Filesystem')) {
        let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        await P.Filesystem.writeFile({ path: name, data: root.btoa(bin), directory: 'CACHE' });
        const { uri } = await P.Filesystem.getUri({ path: name, directory: 'CACHE' });
        if (P.FileOpener) { try { await P.FileOpener.open({ filePath: uri, contentType: mime, openWithDefault: false }); return; } catch (e) { /* repli */ } }
        if (P.Share) { await P.Share.share({ title: name, files: [uri], dialogTitle: name }); return; }
        throw new Error('aucune application pour ouvrir le fichier');
      }
      const url = root.URL.createObjectURL(new root.Blob([bytes], { type: mime })), a = doc.createElement('a'); a.href = url; a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => root.URL.revokeObjectURL(url), 8000);
    }

    return {
      route, agent, memory, agentHost, llm, exportSpec, richBlock, render, destroyLive() { live.splice(0).forEach(x => x.destroy()); },
      reset() { pendingFree = null; agent.context.reset(); },
      llmConsent, setLlmConsent(v) { try { storage.setItem('siteteam.ai.llm.consent.' + scope(), v ? '1' : '0'); } catch (e) { /* ignore */ } },
      async status() { const s = agent.stats(), l = await agent.llmStatus(); return { indexed: s.indexed, proposals: s.proposals, executed: s.executed, llm: l, memory: memory.enabled, audit: agentHost.readAudit(agentHost.context().userId).length }; },
      exportAudit() { return JSON.stringify(agentHost.readAudit(agentHost.context().userId), null, 2); },
    };
  }
  return { create, safeName };
});
