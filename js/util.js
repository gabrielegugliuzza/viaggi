// Piccoli aiuti condivisi: creazione del DOM (sempre con textContent, mai HTML dai dati), date, numeri, avvisi.

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else if (k === "dataset") Object.assign(el.dataset, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else if (k === "checked") el.checked = !!v;
      else el.setAttribute(k, v === true ? "" : v);
    }
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false || c === "") continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const SVGNS = "http://www.w3.org/2000/svg";
// Icone a tratto: ogni voce è una lista di path "d".
const ICONS = {
  days: ["M4 6h16M4 12h16M4 18h10"],
  map: ["M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4z", "M9 4v13M15 6.5v13"],
  tips: ["M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7L12 3z"],
  book: ["M7 3h10a2 2 0 0 1 2 2v16l-7-4-7 4V5a2 2 0 0 1 2-2z"],
  money: ["M3 7h18v12H3z", "M3 11h18", "M7 15h4"],
  notes: ["M6 3h9l4 4v14H6z", "M14 3v5h5", "M9 13h7M9 17h7"],
  more: ["M5 12h.01M12 12h.01M19 12h.01"],
  plus: ["M12 5v14M5 12h14"],
  edit: ["M4 20h4L19 9l-4-4L4 16v4z", "M14 6l4 4"],
  up: ["M12 19V5M6 11l6-6 6 6"],
  down: ["M12 5v14M6 13l6 6 6-6"],
  close: ["M6 6l12 12M18 6 6 18"],
  pin: ["M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z", "M12 10h.01"],
  cross: ["M12 3v7M12 14v7M3 12h7M14 12h7"],
};
export function icon(name) {
  const s = document.createElementNS(SVGNS, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "1.9"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
  s.setAttribute("aria-hidden", "true");
  for (const d of ICONS[name] || []) { const p = document.createElementNS(SVGNS, "path"); p.setAttribute("d", d); s.append(p); }
  return s;
}

export const uid = (p = "x") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clone = (o) => JSON.parse(JSON.stringify(o));

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const MESI_B = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const GIORNI = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];
export function parseDate(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; }
export function isoDate(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
export function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); }
export function dayLong(s) { const d = parseDate(s); return d ? `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}` : ""; }
export function dayShort(s) { const d = parseDate(s); return d ? GIORNI[d.getDay()].slice(0, 3) : ""; }
export function dayNum(s) { const d = parseDate(s); return d ? d.getDate() : "?"; }
export function rangeLabel(a, b) {
  const x = parseDate(a), y = parseDate(b);
  if (!x) return "";
  if (!y) return `${x.getDate()} ${MESI_B[x.getMonth()]} ${x.getFullYear()}`;
  return `${x.getDate()} ${MESI_B[x.getMonth()]} ${x.getFullYear() !== y.getFullYear() ? x.getFullYear() + " " : ""}→ ${y.getDate()} ${MESI_B[y.getMonth()]} ${y.getFullYear()}`;
}
export function daysBetween(a, b) { const x = parseDate(a), y = parseDate(b); return x && y ? Math.round((y - x) / 864e5) : 0; }

export function eur(x) {
  if (x == null || isNaN(x)) return "—";
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(x);
}
export function money(x, cur) {
  if (x == null || isNaN(x)) return "—";
  const n = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x);
  return cur === "$" ? `${n} $` : `${n} €`;
}
export function num(v) { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/\./g, "").replace(",", ".")); return isFinite(n) ? n : null; }

let toastTimer;
export function toast(msg) {
  document.querySelector(".toast")?.remove();
  const t = h("div", { class: "toast", role: "status" }, msg);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2200);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Copiato"); return true; }
  catch {
    const ta = h("textarea", { style: "position:fixed;opacity:0" }); ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    ta.remove(); toast(ok ? "Copiato" : "Non riesco a copiare: tenete premuto sul testo"); return ok;
  }
}

export function mapsLink(o) {
  // Apple Mappe sull'iPhone, Google Maps altrove: entrambi accettano coordinate e testo.
  const q = o.q || o.name || "";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (o.lat != null && o.lon != null) {
    return ios ? `https://maps.apple.com/?ll=${o.lat},${o.lon}&q=${encodeURIComponent(q || "Punto")}`
               : `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lon}`;
  }
  return ios ? `https://maps.apple.com/?q=${encodeURIComponent(q)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareOrDownload(filename, blob, title) {
  // Sull'iPhone il foglio di condivisione permette di salvare in File o mandare su WhatsApp/AirDrop.
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  download(filename, blob);
}

export const TONES = [1, 2, 3, 4, 5, 6];
export const tone = (n) => `var(--t${TONES.includes(+n) ? +n : 2})`;
