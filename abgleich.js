// Gemeinsamer Abgleich für Handy, Browser und Laptop-Programm.
// Jeder Eintrag (Thema, Quelle, Kapitel, Zusammenführung, Entwurf) wird einzeln abgeglichen. Die neuere Fassung gewinnt.
export const fest = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v) ?? 'null';
const ms = t => Date.parse(t) || 0;
export const zeile = (key, e) => { const i = key.indexOf('/'); return {art: key.slice(0, i), id: key.slice(i + 1), daten: e.d, geloescht: e.d === null, geaendert: e.t}; };

/* e: {Schlüssel: {d: Daten oder null (gelöscht), t: geändert am, n: laufende Nummer, offen: noch nicht hochgeladen}} */
export class Lager {
  constructor(stand, {gespeichert = () => {}, archiv = () => {}} = {}) {
    Object.assign(this, {e: {}, nr: 0, marke: null, quelle: null}, stand); this.gespeichert = gespeichert; this.archiv = archiv; this.laeuft = null;
  }
  stand() { return {e: this.e, nr: this.nr, marke: this.marke, quelle: this.quelle}; }
  offen() { return Object.keys(this.e).filter(k => this.e[k].offen); }
  lies(key) { return this.e[key]?.d ?? null; }
  /* Eigene Änderung. Ohne Zeitangabe ist sie immer neuer als das, was gerade dasteht. */
  setze(key, d, t) {
    const alt = this.e[key]; d = d === undefined ? null : JSON.parse(JSON.stringify(d));
    if (alt ? fest(alt.d) === fest(d) : d === null) return false;
    t ??= new Date(Math.max(Date.now(), ms(alt?.t) + 1)).toISOString();
    if (alt && ms(t) < ms(alt.t)) { this.archiv(key, {d, t}); return false; }
    if (alt) this.archiv(key, alt);
    this.e[key] = {d, t, n: ++this.nr, offen: true}; return true;
  }
  /* Fassung der Gegenseite. Noch nicht hochgeladenes Eigenes bleibt stehen und wird zuerst geschickt. */
  uebernimm(z, gesendet) {
    const key = z.art + '/' + z.id, alt = this.e[key], d = z.geloescht ? null : z.daten;
    if (alt?.offen && alt.t !== gesendet) return false;
    const gleich = alt && fest(alt.d) === fest(d);
    this.e[key] = {d, t: z.geaendert, n: gleich ? alt.n : ++this.nr, offen: false};
    if (!gleich && alt) this.archiv(key, alt);
    return !gleich;
  }
  /* weg: {hoch(zeilen) -> zeilen, runter(marke) -> {zeilen, marke, quelle}}; liefert die geänderten Schlüssel */
  abgleichen(weg, gruendlich) {
    return this.laeuft ??= (async () => {
      const neu = new Set, merk = (z, t) => this.uebernimm(z, t) && neu.add(z.art + '/' + z.id);
      try {
        for (let offen; (offen = this.offen().slice(0, 25)).length;) {
          const sendung = offen.map(k => zeile(k, this.e[k])), zeit = Object.fromEntries(offen.map(k => [k, this.e[k].t]));
          const zurueck = await weg.hoch(sendung);
          if (zurueck.length !== sendung.length) throw new Error('Nicht alles ist angekommen.');
          zurueck.forEach(z => merk(z, zeit[z.art + '/' + z.id])); await this.gespeichert();
        }
        const r = await weg.runter(this.marke, gruendlich, this.quelle);
        r.zeilen.forEach(z => merk(z)); 
        if (r.zeilen.length || r.marke !== this.marke) { this.marke = r.marke; this.quelle = r.quelle ?? null; await this.gespeichert(); }
        return [...neu];
      } finally { this.laeuft = null; }
    })();
  }
  /* Kennungen aller Bilder, die in den Notizen vorkommen */
  bilder() {
    const s = new Set;
    for (const {d} of Object.values(this.e)) if (d) JSON.stringify(d, (k, v) => {
      if (k === 'img' && Array.isArray(v)) v.forEach(([id]) => /^[a-z0-9]{1,40}$/.test(id) && s.add(id));
      if (typeof v === 'string') for (const m of v.matchAll(/^\[Bild:([a-z0-9]{1,40})\]$|^bild:([a-z0-9]{1,40})$/gm)) s.add(m[1] || m[2]);
      return v;
    });
    return s;
  }
}
