// Gestion centrale des couches (overlays) — SiteTeam.
// - Pile unique : on ferme toujours la couche du dessus (Échap, bouton Retour Android, glisser de retour).
// - Racine dédiée #overlay-root (hors tableaux / conteneurs scrollables / sticky / transform) pour les menus ancrés.
// - Restauration du focus et du défilement à la fermeture.
// - Menus ancrés repositionnés au défilement / redimensionnement / clavier virtuel, avec détection de collision.
// - Jetons de couche : voir :root --z-* dans styles.css (docs/OVERLAYS.md).
// Module pur (place, createStack) testable sous Node ; la partie DOM n'est active que dans un navigateur.
(function (root, factory) {
  const m = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.Overlay = m;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  // ---------- calcul de placement (pur) ----------
  // anchor/vp : {left,top,right,bottom} ; size : {w,h}. Retourne {left,top,maxH,placement}
  function place(anchor, size, vp, o = {}) {
    const gap = o.gap == null ? 6 : o.gap, margin = o.margin == null ? 8 : o.margin;
    const vw = vp.right - vp.left, vh = vp.bottom - vp.top;
    const w = Math.min(size.w, vw - 2 * margin);
    const below = vp.bottom - anchor.bottom - gap - margin;
    const above = anchor.top - vp.top - gap - margin;
    let placement = o.prefer === 'top' ? 'top' : 'bottom';
    if (placement === 'bottom' && size.h > below && above > below) placement = 'top';
    else if (placement === 'top' && size.h > above && below > above) placement = 'bottom';
    const room = placement === 'bottom' ? below : above;
    const maxH = Math.max(80, Math.min(size.h, room));
    const h = Math.min(size.h, maxH);
    let left = o.align === 'end' ? anchor.right - w : anchor.left;
    left = Math.min(Math.max(left, vp.left + margin), vp.right - margin - w);
    let top = placement === 'bottom' ? anchor.bottom + gap : anchor.top - gap - h;
    top = Math.min(Math.max(top, vp.top + margin), Math.max(vp.top + margin, vp.bottom - margin - h));
    return { left: Math.round(left), top: Math.round(top), width: Math.round(w), maxH: Math.round(maxH), placement };
  }

  // ---------- pile de couches (pure : testable sans DOM) ----------
  function createStack() {
    const items = []; let seq = 0;
    return {
      push(entry) { const e = Object.assign({ id: ++seq, kind: 'sheet' }, entry); items.push(e); return e; },
      remove(e) { const i = items.indexOf(e); if (i >= 0) items.splice(i, 1); return i >= 0; },
      top() { return items[items.length - 1] || null; },
      size() { return items.length; },
      list() { return items.slice(); },
      // ferme la couche du dessus uniquement
      closeTop() { const e = items[items.length - 1]; if (!e) return false; try { e.close && e.close(); } finally { this.remove(e); } return true; },
      closeAll(reason) { let n = 0; while (items.length) { const e = items.pop(); n++; try { e.close && e.close(reason); } catch (er) {} } return n; },
    };
  }

  const stack = createStack();
  const doc = root.document;
  const hasDOM = !!(doc && doc.createElement && doc.body !== undefined);

  function scrollables(el) {
    const out = [];
    for (let n = el && el.parentElement; n && n !== doc.body; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1) out.push([n, n.scrollTop, n.scrollLeft]);
    }
    if (doc.scrollingElement) out.push([doc.scrollingElement, doc.scrollingElement.scrollTop, doc.scrollingElement.scrollLeft]);
    return out;
  }

  function overlayRoot() {
    if (!hasDOM) return null;
    let r = doc.getElementById('overlay-root');
    if (!r) { r = doc.createElement('div'); r.id = 'overlay-root'; doc.body.appendChild(r); }
    return r;
  }

  // Enregistre une couche : mémorise l'élément déclencheur + les positions de défilement, restaure à la fermeture.
  function register(opts) {
    const o = opts || {};
    const trigger = hasDOM ? (o.trigger || doc.activeElement) : null;
    const saved = hasDOM && trigger && trigger !== doc.body ? scrollables(trigger) : [];
    const entry = stack.push({ kind: o.kind || 'sheet', close: o.close, el: o.el || null });
    return {
      entry,
      release() {
        if (!stack.remove(entry)) return;
        if (!hasDOM) return;
        // restaurer défilement puis focus (si le déclencheur existe encore)
        try { for (const [n, t, l] of saved) { if (n.scrollTop !== t) n.scrollTop = t; if (n.scrollLeft !== l) n.scrollLeft = l; } } catch (e) {}
        // jamais de focus sur un champ texte (ouvrirait le clavier virtuel Android)
        try { if (trigger && trigger.isConnected && trigger.focus && !(trigger.matches && trigger.matches('input,textarea,select,[contenteditable]'))) trigger.focus({ preventScroll: true }); } catch (e) {}
        try { for (const [n, t, l] of saved) { if (n.scrollTop !== t) n.scrollTop = t; if (n.scrollLeft !== l) n.scrollLeft = l; } } catch (e) {}
      },
    };
  }

  // ---------- popover ancré ----------
  // anchor : élément ; content : HTML (string) ou Node ; opts : {align:'start'|'end', prefer, onClose, className, role}
  function popover(anchor, content, opts) {
    const o = opts || {};
    const host = overlayRoot();
    const el = doc.createElement('div');
    el.className = 'ov-pop ' + (o.className || ''); el.setAttribute('role', o.role || 'menu');
    if (typeof content === 'string') el.innerHTML = content; else el.appendChild(content);
    host.appendChild(el);
    let closed = false, raf = 0;
    const zOf = () => { // au-dessus de la couche qui contient l'ancre
      let z = 0; for (let n = anchor; n && n.nodeType === 1; n = n.parentElement) { const v = parseInt(root.getComputedStyle(n).zIndex, 10); if (v > z) z = v; }
      return Math.max(z + 1, parseInt(root.getComputedStyle(doc.documentElement).getPropertyValue('--z-popover'), 10) || 65);
    };
    const reposition = () => {
      if (closed) return; raf = 0;
      if (!anchor.isConnected) { api.close(); return; }
      const a = anchor.getBoundingClientRect();
      const vv = root.visualViewport;
      const vp = vv ? { left: vv.offsetLeft, top: vv.offsetTop, right: vv.offsetLeft + vv.width, bottom: vv.offsetTop + vv.height } : { left: 0, top: 0, right: root.innerWidth, bottom: root.innerHeight };
      el.style.maxHeight = ''; el.style.width = '';
      const natural = { w: Math.max(el.offsetWidth, o.minWidth || 0), h: el.scrollHeight || el.offsetHeight };
      const p = place(a, natural, vp, { align: o.align, prefer: o.prefer, gap: o.gap });
      el.style.left = p.left + 'px'; el.style.top = p.top + 'px'; el.style.maxHeight = p.maxH + 'px'; el.dataset.placement = p.placement;
    };
    const sched = () => { if (!raf && !closed) raf = (root.requestAnimationFrame || setTimeout)(reposition, 0); };
    const onOutside = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) api.close(); };
    el.style.zIndex = String(zOf());
    const reg = register({ kind: 'popover', trigger: anchor, close: () => api.close(false), el });
    const unBack = typeof root.pushBack === 'function' ? root.pushBack(() => api.close(true)) : null;
    root.addEventListener('resize', sched); doc.addEventListener('scroll', sched, true);
    if (root.visualViewport) { root.visualViewport.addEventListener('resize', sched); root.visualViewport.addEventListener('scroll', sched); }
    doc.addEventListener('pointerdown', onOutside, true);
    const api = {
      el, reposition,
      close(fromStack) {
        if (closed) return; closed = true;
        root.removeEventListener('resize', sched); doc.removeEventListener('scroll', sched, true);
        if (root.visualViewport) { root.visualViewport.removeEventListener('resize', sched); root.visualViewport.removeEventListener('scroll', sched); }
        doc.removeEventListener('pointerdown', onOutside, true);
        if (unBack && !fromStack) unBack();
        el.remove(); reg.release();
        if (o.onClose) o.onClose();
      },
    };
    reposition();
    return api;
  }

  // ---------- menus « flottants » existants (.plv-menu, .sgd-menu, .h2-svc-menu) ----------
  // Quand le menu est affiché en position absolue (donc piégé par le contexte d'empilement / overflow d'une barre collante),
  // il est déplacé dans #overlay-root en position fixe, puis remis à sa place à la fermeture.
  const FLOAT_SEL = '.plv-menu, .sgd-menu, .h2-svc-menu';
  const floating = new Map();
  function floatMenu(menu) {
    if (floating.has(menu) || !hasDOM) return;
    const cs = root.getComputedStyle(menu);
    if (cs.position !== 'absolute') return;   // affichage « intégré » (accordéon) : on ne touche à rien
    const parent = menu.parentNode, next = menu.nextSibling;
    const anchor = menu.previousElementSibling || parent;
    const rec = { parent, next, anchor, raf: 0 };
    const reposition = () => {
      rec.raf = 0; if (!menu.isConnected || menu.hidden) return;
      const a = anchor.getBoundingClientRect(), vv = root.visualViewport;
      const vp = vv ? { left: vv.offsetLeft, top: vv.offsetTop, right: vv.offsetLeft + vv.width, bottom: vv.offsetTop + vv.height } : { left: 0, top: 0, right: root.innerWidth, bottom: root.innerHeight };
      menu.style.maxHeight = ''; menu.style.width = '';
      const p = place(a, { w: menu.offsetWidth, h: menu.scrollHeight }, vp, { align: cs.insetInlineEnd === '0px' && cs.insetInlineStart !== '0px' ? 'end' : 'start' });
      menu.style.left = p.left + 'px'; menu.style.top = p.top + 'px'; menu.style.maxHeight = p.maxH + 'px'; menu.style.right = 'auto'; menu.style.insetInlineStart = 'auto'; menu.style.insetInlineEnd = 'auto';
    };
    rec.sched = () => { if (!rec.raf) rec.raf = (root.requestAnimationFrame || setTimeout)(reposition, 0); };
    rec.sched.reposition = reposition;
    rec.zbase = (() => { let z = 0; for (let n = parent; n && n.nodeType === 1; n = n.parentElement) { const v = parseInt(root.getComputedStyle(n).zIndex, 10); if (v > z) z = v; } return z; })();
    overlayRoot().appendChild(menu);
    menu.classList.add('ov-floated'); menu.style.position = 'fixed'; menu.style.zIndex = String(Math.max(rec.zbase + 1, 65));
    reposition();
    root.addEventListener('resize', rec.sched); doc.addEventListener('scroll', rec.sched, true);
    if (root.visualViewport) { root.visualViewport.addEventListener('resize', rec.sched); root.visualViewport.addEventListener('scroll', rec.sched); }
    rec.reg = register({ kind: 'menu', trigger: anchor, close: () => { menu.hidden = true; } , el: menu });
    rec.unBack = typeof root.pushBack === 'function' ? root.pushBack(() => { menu.hidden = true; }) : null;   // Retour Android : ferme le menu d'abord
    floating.set(menu, rec);
  }
  function unfloatMenu(menu) {
    const rec = floating.get(menu); if (!rec) return; floating.delete(menu);
    root.removeEventListener('resize', rec.sched); doc.removeEventListener('scroll', rec.sched, true);
    if (root.visualViewport) { root.visualViewport.removeEventListener('resize', rec.sched); root.visualViewport.removeEventListener('scroll', rec.sched); }
    menu.classList.remove('ov-floated');
    ['position', 'zIndex', 'left', 'top', 'right', 'maxHeight', 'width', 'insetInlineStart', 'insetInlineEnd'].forEach(k => { menu.style[k] = ''; });
    if (rec.parent && rec.parent.isConnected) rec.parent.insertBefore(menu, rec.next && rec.next.parentNode === rec.parent ? rec.next : null);
    else menu.remove();
    rec.unBack && rec.unBack(); rec.reg && rec.reg.release();
  }
  function watchMenus() {
    if (!hasDOM || watchMenus.on || typeof root.MutationObserver !== 'function') return; watchMenus.on = true;
    const sync = (menu) => { if (!menu.hidden) floatMenu(menu); else unfloatMenu(menu); };
    const mo = new root.MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'attributes' && m.target.matches && m.target.matches(FLOAT_SEL)) sync(m.target);
        else if (m.type === 'childList') {
          m.removedNodes.forEach(n => { if (n.nodeType === 1 && floating.has(n) && !(n.parentNode && n.parentNode.id === 'overlay-root')) unfloatMenu(n); });
          m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.matches && n.matches(FLOAT_SEL) && !n.hidden && n.parentNode && n.parentNode.id !== 'overlay-root') floatMenu(n); });
        }
      }
      // le parent d'origine a été retiré (changement de page) : le menu flottant est orphelin → on le supprime
      for (const [menu, rec] of [...floating]) if (!rec.parent.isConnected) { floating.delete(menu); menu.remove(); rec.reg && rec.reg.release(); }
    });
    mo.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  }

  // ---------- clavier : Échap ferme la couche du dessus ----------
  function initKeys() {
    if (!hasDOM || initKeys.on) return; initKeys.on = true;
    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (stack.closeTop()) e.preventDefault();
    });
  }

  // Diagnostic : feuilles / popovers présents dans le DOM mais absents de la pile (orphelins)
  function audit() {
    if (!hasDOM) return { orphans: [], depth: stack.size() };
    const live = new Set(stack.list().map(e => e.el).filter(Boolean));
    const orphans = [...doc.querySelectorAll('#overlay-root > *')].filter(n => !live.has(n));
    return { orphans, depth: stack.size(), kinds: stack.list().map(e => e.kind) };
  }

  function closeAll(reason) {
    const n = stack.closeAll(reason || 'contexte');
    if (hasDOM) { const r = doc.getElementById('overlay-root'); if (r) r.innerHTML = ''; }
    return n;
  }

  if (hasDOM) { const boot = () => { overlayRoot(); watchMenus(); initKeys(); }; if (doc.body) boot(); else doc.addEventListener('DOMContentLoaded', boot); }

  return { place, createStack, register, popover, floatMenu, unfloatMenu, watchMenus, closeAll, closeTop: () => stack.closeTop(), depth: () => stack.size(), top: () => stack.top(), list: () => stack.list(), audit, root: overlayRoot };
});
