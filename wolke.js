// Zugang zur Online-Datenbank (Supabase). Adresse und Schlüssel hier sind öffentlich gedacht: Ohne Login ist nichts sichtbar.
export const ADRESSE = 'https://ckddeextodgkyyhtuxzz.supabase.co', SCHLUESSEL = 'sb_publishable_eeD8XoBjcSkF-aoG6a9U2Q_SH7qr95Z';
export class Abgemeldet extends Error {}
export class Offline extends Error {}

/* lies/schreib: wo die Anmeldung liegt (Handy: Browser, Laptop: Datei) */
export function wolke({lies, schreib, adresse = ADRESSE, schluessel = SCHLUESSEL}) {
  let erneuern = null;
  const hol = async (pfad, o = {}) => {
    try { return await fetch(adresse + pfad, {...o, headers: {apikey: schluessel, ...o.headers}, signal: AbortSignal.timeout(o.warte || 20000)}); }
    catch { throw new Offline('Keine Verbindung zum Internet.'); }
  };
  const merke = d => { const s = {zugang: d.access_token, neu: d.refresh_token, bis: Date.now() + d.expires_in * 1000, id: d.user.id, mail: d.user.email}; schreib(s); return s; };
  const auth = (art, daten) => hol('/auth/v1/token?grant_type=' + art, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(daten)});
  async function anmelden(email, password) {
    const r = await auth('password', {email, password});
    if (r.status === 429) throw new Error('Zu viele Versuche. Warte ein paar Minuten.');
    if (r.status >= 500) throw new Error('Die Anmeldung ist gerade nicht erreichbar.');
    if (!r.ok) throw new Error('E-Mail oder Passwort stimmt nicht.');
    return merke(await r.json());
  }
  async function sitzung() {
    const s = lies(); if (!s) throw new Abgemeldet('Nicht angemeldet.');
    if (s.bis - Date.now() > 60000) return s;
    return erneuern ??= (async () => {
      const r = await auth('refresh_token', {refresh_token: s.neu});
      if (r.ok) return merke(await r.json());
      if (r.status >= 500 || r.status === 429) throw new Offline('Die Datenbank ist gerade nicht erreichbar.');
      const j = lies(); if (j && j.neu !== s.neu) return j; // ein anderes Fenster war schneller
      schreib(null); throw new Abgemeldet('Die Anmeldung ist abgelaufen.');
    })().finally(() => erneuern = null);
  }
  async function frag(pfad, o = {}) {
    const s = await sitzung(), r = await hol(pfad, {...o, headers: {Authorization: 'Bearer ' + s.zugang, ...(o.json !== undefined && {'Content-Type': 'application/json'}), ...o.headers}, body: o.json !== undefined ? JSON.stringify(o.json) : o.body});
    if (r.status === 401) { const j = lies(); if (j) schreib({...j, bis: 0}); throw new Offline('Die Anmeldung wird erneuert.'); }
    if (!r.ok) { const e = new Error('Die Datenbank meldet einen Fehler (' + r.status + ').'); e.status = r.status; throw e; }
    return r;
  }
  const tabelle = async (pfad, o) => { const r = await frag('/rest/v1/' + pfad, o); const t = await r.text(); return t ? JSON.parse(t) : null; };
  const SP = 'art,id,daten,geloescht,geaendert,gespeichert';
  const weg = {
    hoch: z => tabelle(`eintraege?on_conflict=user_id,art,id&select=${SP}`, {method: 'POST', json: z, headers: {Prefer: 'resolution=merge-duplicates,return=representation'}}),
    async runter(marke, gruendlich) {
      const zeilen = [];
      let ab = marke && gruendlich ? new Date(Date.parse(marke) - 60000).toISOString() : marke;
      for (let teil; !teil || teil.length === 200;) {
        teil = await tabelle(`eintraege?select=${SP}${ab ? '&gespeichert=gt.' + encodeURIComponent(ab) : ''}&order=gespeichert.asc&limit=200`);
        zeilen.push(...teil); if (teil.length) ab = teil.at(-1).gespeichert;
      }
      return {zeilen, marke: zeilen.length ? zeilen.at(-1).gespeichert : marke};
    }
  };
  const bildpfad = async id => `/storage/v1/object/bilder/${(await sitzung()).id}/${id}.jpg`;
  return {
    anmelden, sitzung, tabelle, weg,
    abmelden: async () => { try { await frag('/auth/v1/logout?scope=local', {method: 'POST'}); } catch {} schreib(null); },
    bildHoch: async (id, inhalt) => { await frag(await bildpfad(id), {method: 'POST', body: inhalt, warte: 60000, headers: {'Content-Type': 'image/jpeg', 'x-upsert': 'true'}}); },
    bildHol: async id => (await frag((await bildpfad(id)).replace('/object/', '/object/authenticated/'), {warte: 60000})).blob()
  };
}
