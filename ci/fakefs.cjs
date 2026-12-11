// Double minimal de Firestore pour les tests de collaboration : documents, transactions optimistes (relecture + nouvel essai
// si un autre écrivain a validé entre-temps, comme Firestore), compteurs de lectures/écritures.
// Ce n'est PAS l'émulateur Firestore : il ne vérifie aucune règle de sécurité.
'use strict';
class FakeFs {
  constructor() { this.docs = new Map(); this.ver = new Map(); this.stats = { reads: 0, writes: 0, txRetries: 0, txCommits: 0 }; this.latency = 0; this.clock = 1000; }
  doc(path) { return { path, id: path.split('/').pop() }; }
  _read(path) { this.stats.reads++; const d = this.docs.get(path); return { exists: !!d, data: () => d ? JSON.parse(JSON.stringify(d)) : undefined, v: this.ver.get(path) || 0 }; }
  async runTransaction(fn, maxTry = this.maxTry || 25) {
    for (let i = 0; i < maxTry; i++) {
      const seen = new Map(), writes = [];
      const tx = {
        get: async ref => { const s = this._read(ref.path); seen.set(ref.path, s.v); if (this.latency) await new Promise(r => setTimeout(r, Math.random() * this.latency)); else await Promise.resolve(); return s; },
        set: (ref, data) => { writes.push([ref.path, data]); },
      };
      const res = await fn(tx);
      // validation optimiste : toute lecture dont la version a changé invalide la transaction
      let ok = true; for (const [p, v] of seen) if ((this.ver.get(p) || 0) !== v) ok = false;
      if (!ok) { this.stats.txRetries++; continue; }
      for (const [p, data] of writes) { this.docs.set(p, JSON.parse(JSON.stringify(data))); this.ver.set(p, (this.ver.get(p) || 0) + 1); this.stats.writes++; }
      this.stats.txCommits++;
      return res;
    }
    { const e = new Error('transaction trop contestée (aborted)'); e.code = 'aborted'; throw e; }
  }
  ts() { return ++this.clock; }
}
module.exports = { FakeFs };
