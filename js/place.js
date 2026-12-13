// Riquadro "Posto": cerca un indirizzo (OpenStreetMap, solo quando premete Cerca) o scegliete il punto sulla mappa.
import { h } from "./util.js";
import { pickerMap, mapError } from "./map.js";

export async function searchPlaces(q, near) {
  try { return await nominatim(q, near); } catch { return await photon(q, near); }
}
async function nominatim(q, near) {
  const u = new URL("https://nominatim.openstreetmap.org/search");
  u.searchParams.set("format", "jsonv2"); u.searchParams.set("limit", "6"); u.searchParams.set("q", q);
  u.searchParams.set("accept-language", "it");
  if (near) u.searchParams.set("viewbox", `${near.lon - 1.5},${near.lat + 1.5},${near.lon + 1.5},${near.lat - 1.5}`);
  const r = await fetch(u, { headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("ricerca " + r.status);
  return (await r.json()).map((x) => ({ name: x.name || x.display_name.split(",")[0], addr: x.display_name, lat: +(+x.lat).toFixed(6), lon: +(+x.lon).toFixed(6) }));
}
// Riserva: Photon (komoot), stesso archivio OpenStreetMap.
async function photon(q, near) {
  const u = new URL("https://photon.komoot.io/api/");
  u.searchParams.set("q", q); u.searchParams.set("limit", "6");
  if (near) { u.searchParams.set("lat", near.lat); u.searchParams.set("lon", near.lon); }
  const r = await fetch(u);
  if (!r.ok) throw new Error("ricerca " + r.status);
  return (await r.json()).features.map((f) => {
    const p = f.properties, [lon, lat] = f.geometry.coordinates;
    const street = [p.street, p.housenumber].filter(Boolean).join(" ");
    return { name: p.name || street || p.city || q, addr: [p.name, street, p.city || p.locality, p.state, p.country].filter(Boolean).join(", "), lat: +lat.toFixed(6), lon: +lon.toFixed(6) };
  });
}

// value: {q, lat, lon}; near: punto per dare priorità ai risultati vicini.
export function placeBox(value, near, nameHint) {
  let v = { q: value.q || "", lat: value.lat ?? null, lon: value.lon ?? null };
  const q = h("input", { type: "search", value: v.q, placeholder: "Nome e città, o indirizzo", enterkeyhint: "search", autocomplete: "off" });
  const cur = h("p", { class: "cur muted" });
  const results = h("ul", { class: "results" });
  const pick = h("div");
  const showCur = () => { cur.textContent = v.lat != null ? `Punto sulla mappa: ${v.lat.toFixed(5)}, ${v.lon.toFixed(5)}` : "Nessun punto sulla mappa: la tappa non avrà lo spillo."; };
  showCur();
  const doSearch = async () => {
    const text = q.value.trim() || (nameHint && nameHint()) || "";
    if (!text) return;
    results.replaceChildren(h("li", { class: "muted small" }, "Cerco…"));
    try {
      const res = await searchPlaces(text, v.lat != null ? v : near);
      results.replaceChildren(...(res.length ? res.map((r) => h("li", null, h("button", { type: "button", onclick: () => {
        v = { q: q.value.trim() || r.addr, lat: r.lat, lon: r.lon }; if (!q.value.trim()) q.value = r.addr;
        results.replaceChildren(); showCur();
      } }, h("b", null, r.name), h("br"), h("span", { class: "muted" }, r.addr)))) : [h("li", { class: "muted small" }, "Niente. Provate con l'indirizzo, o scegliete il punto sulla mappa.")]));
    } catch (e) {
      results.replaceChildren(h("li", { class: "muted small" }, navigator.onLine ? "La ricerca non risponde. Riprovate tra poco." : "Serve la rete per cercare."));
    }
  };
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doSearch(); } });
  let pmap = null;
  const openPicker = async () => {
    if (pmap) return;
    const el = h("div", { class: "picker" });
    const use = h("button", { class: "btn small primary", type: "button" }, "Usa questo punto");
    const cancel = h("button", { class: "btn small", type: "button" }, "Annulla");
    pick.replaceChildren(el, h("div", { class: "row", style: "margin-top:8px" }, use, cancel));
    try {
      pmap = await pickerMap(el, v.lat != null ? v : near);
      use.onclick = () => { const c = pmap.getCenter(); v = { ...v, lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) }; showCur(); close(); };
    } catch (e) { mapError(el, e); }
    cancel.onclick = close;
    function close() { if (pmap) pmap.remove(); pmap = null; pick.replaceChildren(); }
  };
  const el = h("div", { class: "field" }, h("span", null, "Posto"),
    h("div", { class: "placebox" }, q,
      h("div", { class: "row" },
        h("button", { class: "btn small primary", type: "button", onclick: doSearch }, "Cerca"),
        h("button", { class: "btn small", type: "button", onclick: openPicker }, "Scegli sulla mappa"),
        h("button", { class: "btn small ghost", type: "button", onclick: () => { v = { ...v, lat: null, lon: null }; showCur(); } }, "Togli punto")),
      cur, results, pick));
  return { el, get: () => ({ q: q.value.trim(), lat: v.lat, lon: v.lon }) };
}
