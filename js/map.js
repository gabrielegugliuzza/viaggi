// Mappe: MapLibre caricato solo quando serve, base OpenFreeMap (nomi in italiano dove esistono),
// spilli HTML numerati con le etichette che si spostano per non sovrapporsi.
import { h, icon } from "./util.js";

const STYLE = { light: "https://tiles.openfreemap.org/styles/positron", dark: "https://tiles.openfreemap.org/styles/dark" };
let libP;
export function loadLib() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (!libP) libP = new Promise((res, rej) => {
    const css = h("link", { rel: "stylesheet", href: "vendor/maplibre-gl.css" });
    document.head.append(css);
    const s = h("script", { src: "vendor/maplibre-gl.js" });
    s.onload = () => res(window.maplibregl);
    s.onerror = () => { libP = null; rej(new Error("maplibre")); };
    document.head.append(s);
  });
  return libP;
}

export function isDark() {
  const t = document.documentElement.dataset.theme;
  return t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
}

const styleCache = {};
async function getStyle() {
  const k = isDark() ? "dark" : "light";
  if (styleCache[k]) return styleCache[k];
  const r = await fetch(STYLE[k]);
  if (!r.ok) throw new Error("style " + r.status);
  const st = await r.json();
  const it = ["coalesce", ["get", "name:it"], ["get", "name:latin"], ["get", "name"]];
  for (const l of st.layers) {
    const tf = l.layout && l.layout["text-field"];
    if (tf && JSON.stringify(tf).includes("name:latin")) l.layout["text-field"] = it;
  }
  styleCache[k] = st;
  return st;
}

// Tutte le mappe aperte: vanno chiuse cambiando pagina, Safari concede pochi contesti WebGL.
const live = new Set();
export function closeMaps() { for (const m of live) { try { m.remove(); } catch {} } live.clear(); }

export async function makeMap(el, { points = [], fit = true, interactive = true } = {}) {
  const gl = await loadLib();
  const style = await getStyle();
  const map = new gl.Map({
    container: el, style, attributionControl: { compact: true }, interactive,
    center: points.length ? [points[0].lon, points[0].lat] : [12.5, 41.9], zoom: points.length ? 11 : 4,
    cooperativeGestures: false, dragRotate: false, pitchWithRotate: false, touchPitch: false,
  });
  map.touchZoomRotate.disableRotation();
  if (interactive) map.addControl(new gl.NavigationControl({ showCompass: false }), "bottom-right");
  live.add(map);
  map.on("remove", () => live.delete(map));
  if (fit && points.length) fitTo(map, points, true);
  return map;
}

export function fitTo(map, points, instant) {
  const gl = window.maplibregl;
  if (!points.length) return;
  if (points.length === 1) { map.jumpTo({ center: [points[0].lon, points[0].lat], zoom: 14 }); return; }
  const b = new gl.LngLatBounds();
  points.forEach((p) => b.extend([p.lon, p.lat]));
  const el = map.getContainer();
  const pad = { top: 60, bottom: 40, left: 30, right: Math.min(150, el.clientWidth * 0.3) };
  map.fitBounds(b, { padding: pad, maxZoom: 15, duration: instant ? 0 : 600 });
}

// Spilli: [{lat, lon, n, name, c (colore css), tip, onClick}]
export function setPins(map, pins, { topGap = 58, bottomGap = 44, compact = false } = {}) {
  const gl = window.maplibregl;
  (map._pins || []).forEach((m) => m.marker.remove());
  const markers = pins.map((p) => {
    const el = h("button", { class: "pin" + (p.tip ? " tip" : "") + (compact ? " dot nolabel" : ""), type: "button", style: `--c:${p.c}`, "aria-label": p.name },
      h("span", { class: "pin-n" }, p.n ?? ""), h("span", { class: "pin-l" }, p.name));
    el.addEventListener("click", (e) => { e.stopPropagation(); p.onClick && p.onClick(p, el); });
    const marker = new gl.Marker({ element: el, anchor: "center" }).setLngLat([p.lon, p.lat]).addTo(map);
    return { marker, el, p };
  });
  map._pins = markers;
  let pending = false;
  const layout = () => {
    if (pending) return; pending = true;
    requestAnimationFrame(() => { pending = false; if (!compact) layoutPins(map, markers, topGap, bottomGap); });
  };
  if (!map._pinHook) { map._pinHook = true; map.on("move", () => map._layout && map._layout()); map.on("resize", () => map._layout && map._layout()); }
  map._layout = layout;
  layout();
  return markers;
}

function layoutPins(map, markers, topGap, bottomGap) {
  if (!markers.length) return;
  const pos = markers.map((m) => { const q = map.project(m.marker.getLngLat()); return [q.x, q.y]; });
  const orig = pos.map((q) => q.slice());
  for (let it = 0; it < 8; it++) {
    for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++) {
      let dx = pos[b][0] - pos[a][0], dy = pos[b][1] - pos[a][1], d = Math.hypot(dx, dy);
      const need = 27;
      if (d < need) {
        if (d < 0.01) { dx = 0.3; dy = 1; d = 1.04; }
        const push = (need - d) / 2;
        pos[a][0] -= dx / d * push; pos[a][1] -= dy / d * push;
        pos[b][0] += dx / d * push; pos[b][1] += dy / d * push;
      }
    }
  }
  const boxes = [];
  markers.forEach((m, k) => {
    m.marker.setOffset([pos[k][0] - orig[k][0], pos[k][1] - orig[k][1]]);
    boxes.push([pos[k][0] - 13, pos[k][1] - 13, pos[k][0] + 13, pos[k][1] + 13]);
  });
  const el = map.getContainer(), W = el.clientWidth, H = el.clientHeight;
  const free = (box) => {
    if (box[0] < 4 || box[2] > W - 4 || box[1] < topGap || box[3] > H - bottomGap) return false;
    return !boxes.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]));
  };
  markers.forEach((m, k) => {
    const lab = m.el.querySelector(".pin-l"), lw = lab.offsetWidth, lh = lab.offsetHeight || 22, x = pos[k][0], y = pos[k][1];
    const cands = [["r", [x + 18, y - lh / 2, x + 18 + lw, y + lh / 2]], ["l", [x - 18 - lw, y - lh / 2, x - 18, y + lh / 2]],
      ["t", [x - lw / 2, y - 18 - lh, x + lw / 2, y - 18]], ["b", [x - lw / 2, y + 18, x + lw / 2, y + 18 + lh]]];
    const pick = cands.find((c) => free(c[1]));
    m.el.classList.remove("pos-l", "pos-t", "pos-b");
    m.el.classList.toggle("nolabel", !pick);
    if (pick) { if (pick[0] !== "r") m.el.classList.add("pos-" + pick[0]); boxes.push(pick[1]); }
  });
}

export function mapError(el, err) {
  el.replaceChildren(h("div", { class: "map-off" },
    h("div", null, h("b", null, "Mappa non disponibile"),
      h("p", { class: "small" }, navigator.onLine ? "Non riesco a caricare la mappa. Riprovate tra poco." : "Siete offline e questa zona non è stata scaricata. Dal menu ⋯ del viaggio: «Scarica mappa offline», quando avete rete."))));
  console.warn(err);
}

// Mappa per scegliere un punto: mirino al centro, si sposta la mappa sotto.
export async function pickerMap(el, start) {
  const map = await makeMap(el, { points: start ? [start] : [], fit: false });
  if (start) map.jumpTo({ center: [start.lon, start.lat], zoom: 15 });
  const cross = icon("cross"); cross.classList.add("cross"); el.append(cross);
  return map;
}

// Tasselli da scaricare per l'uso offline: zone ampie a zoom bassi, dettaglio attorno a ogni punto.
export function tileList(points) {
  const t = (lat, lon, z) => {
    const n = 2 ** z, x = Math.floor((lon + 180) / 360 * n);
    const r = lat * Math.PI / 180, y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n);
    return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
  };
  const set = new Set();
  if (!points.length) return [];
  let s = 90, w = 180, nn = -90, e = -180;
  points.forEach((p) => { s = Math.min(s, p.lat); nn = Math.max(nn, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); });
  for (let z = 4; z <= 9; z++) {
    const [x0, y0] = t(nn + 0.3, w - 0.3, z), [x1, y1] = t(s - 0.3, e + 0.3, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) set.add(`${z}/${x}/${y}`);
  }
  for (const p of points) for (let z = 10; z <= 14; z++) {
    const r = z >= 13 ? 1 : 1; const [x, y] = t(p.lat, p.lon, z);
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) set.add(`${z}/${x + dx}/${y + dy}`);
  }
  return [...set];
}

export async function tileTemplate() {
  const r = await fetch("https://tiles.openfreemap.org/planet");
  const j = await r.json();
  return j.tiles[0];
}
