// Archivio sul telefono: IndexedDB, un record per viaggio. Niente server, niente account.
import { uid, clone, addDays, daysBetween, rangeLabel } from "./util.js";

const DB = "fuori-rotta", STORE = "trips";
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
    const out = fn(s);
    t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  }));
}
export const listTrips = () => tx("readonly", (s) => s.getAll());
export const getTrip = (id) => tx("readonly", (s) => s.get(id));
export const deleteTrip = (id) => tx("readwrite", (s) => s.delete(id));
let persisted = false;
export async function putTrip(trip) {
  trip.updated = new Date().toISOString();
  await tx("readwrite", (s) => s.put(clone(trip)));
  if (!persisted && navigator.storage?.persist) { persisted = true; navigator.storage.persist().catch(() => {}); }
}

// Riempie i campi mancanti così che un JSON scritto a mano, o da Claude, si apra comunque.
export function normalizeTrip(t) {
  const n = (v, d = "") => (v == null ? d : v);
  const out = {
    app: "fuori-rotta", version: 1,
    id: String(t.id || uid("v")), title: n(t.title, "Viaggio senza nome"), kicker: n(t.kicker), intro: n(t.intro),
    start: n(t.start), end: n(t.end), updated: t.updated,
    legs: (t.legs || []).map((l) => ({ place: n(l.place), nights: +l.nights || 0 })),
    days: [], tips: [], confirmed: [], todo: [], notes: [],
    money: {},
  };
  out.days = (t.days || []).map((d, i) => ({
    id: d.id || uid("d"), date: n(d.date), title: n(d.title), zone: n(d.zone), drive: n(d.drive), sleep: n(d.sleep),
    mood: n(d.mood), tone: +d.tone || (i % 6) + 1, note: n(d.note),
    plans: (d.plans && d.plans.length ? d.plans : [{ label: "", stops: d.stops || [] }]).map((p) => ({
      label: n(p.label),
      stops: (p.stops || []).map((s) => ({
        id: s.id || uid("s"), when: n(s.when),
        options: (s.options && s.options.length ? s.options : [s]).map((o) => ({
          label: n(o.label), name: n(o.name), desc: n(o.desc), tags: Array.isArray(o.tags) ? o.tags.map(String) : [],
          lat: o.lat == null || o.lat === "" ? null : +o.lat, lon: o.lon == null || o.lon === "" ? null : +o.lon, q: n(o.q),
        })),
      })),
    })),
  }));
  out.tips = (t.tips || []).map((x, i) => ({ id: x.id || uid("t"), cat: n(x.cat), tone: +x.tone || (i % 6) + 1, title: n(x.title), where: n(x.where), text: n(x.text), q: n(x.q), lat: x.lat == null ? null : +x.lat, lon: x.lon == null ? null : +x.lon }));
  out.confirmed = (t.confirmed || []).map((c, i) => ({ id: c.id || uid("c"), cat: n(c.cat), tone: +c.tone || (i % 6) + 1, title: n(c.title), fields: (c.fields || []).map((f) => ({ k: n(f.k), v: n(f.v), copy: !!f.copy })) }));
  out.todo = (t.todo || []).map((k) => ({ id: k.id || uid("k"), group: n(k.group, "Da fare"), title: n(k.title), note: n(k.note), when: n(k.when), cost: n(k.cost), done: !!k.done, paid: !!k.paid, optional: !!k.optional }));
  out.notes = (t.notes || []).map((x) => ({ id: x.id || uid("n"), title: n(x.title), text: n(x.text) }));
  const m = t.money || {};
  out.money = {
    budget: m.budget == null || m.budget === "" ? null : +m.budget,
    rate: +m.rate || 1.1,
    people: Array.isArray(m.people) && m.people.length ? m.people.map(String) : ["Io", "Tu"],
    items: (m.items || []).map((x) => ({ id: x.id || uid("e"), type: "THLFE".includes(x.type) && x.type ? x.type : "E", desc: n(x.desc), amount: x.amount == null || x.amount === "" ? null : +x.amount, cur: x.cur === "$" ? "$" : "€", paid: !!x.paid, method: n(x.method), note: n(x.note) })),
    spent: (m.spent || []).map((x) => ({ id: x.id || uid("p"), date: n(x.date), cat: ["cibo", "trasporti", "altro"].includes(x.cat) ? x.cat : "altro", desc: n(x.desc), amount: x.amount == null || x.amount === "" ? null : +x.amount, cur: x.cur === "€" ? "€" : "$", method: n(x.method) })),
    deposits: (m.deposits || []).map((x) => ({ id: x.id || uid("q"), who: n(x.who), amount: +x.amount || 0, date: n(x.date), note: n(x.note) })),
    methods: (m.methods || []).map((x) => ({ name: n(x.name), owner: n(x.owner) })),
  };
  if (!out.start && out.days.length) out.start = out.days[0].date;
  if (!out.end && out.days.length) out.end = out.days[out.days.length - 1].date;
  return out;
}

// Un viaggio nuovo: un giorno vuoto per ogni data, colori a rotazione.
export function blankTrip({ title, start, end, place, people, methods }) {
  const n = Math.max(1, daysBetween(start, end) + 1);
  const days = Array.from({ length: n }, (_, i) => ({ date: addDays(start, i), title: i === 0 ? "Arrivo" : i === n - 1 ? "Partenza" : "", tone: (i % 6) + 1, plans: [{ label: "", stops: [] }] }));
  return normalizeTrip({
    id: uid("v"), title, start, end,
    kicker: `${rangeLabel(start, end)} · ${n} ${n === 1 ? "giorno" : "giorni"}${place ? " · " + place : ""}`,
    legs: place ? [{ place, nights: Math.max(0, n - 1) }] : [],
    days,
    todo: [
      { group: "Prima di partire", title: "Documenti e passaporti", note: "Controllate scadenze e visti." },
      { group: "Prima di partire", title: "Assicurazione di viaggio" },
    ],
    money: { rate: 1.1, people: people && people.length ? people : ["Io", "Tu"], methods: methods && methods.length ? methods : [{ name: "Contanti", owner: "" }] },
  });
}
