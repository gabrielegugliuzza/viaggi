// Fogli che salgono dal basso, con i campi dei moduli. Un foglio alla volta.
import { h, icon, num } from "./util.js";

let current = null;
export function closeSheet() {
  if (!current) return;
  current.scrim.remove(); current.sheet.remove();
  document.removeEventListener("keydown", current.onKey);
  const back = current.back; current = null;
  document.body.style.overflow = "";
  back && back.focus && back.focus();
}

// body: nodo; actions: [{label, cls, onClick}] a destra; danger: {label, onClick} a sinistra.
export function openSheet({ title, body, actions = [], danger, onClose }) {
  closeSheet();
  const scrim = h("div", { class: "scrim", onclick: () => { closeSheet(); onClose && onClose(); } });
  const head = h("div", { class: "sheet-h" }, h("h2", { id: "sheet-t" }, title),
    h("button", { class: "iconbtn", type: "button", "aria-label": "Chiudi", onclick: () => { closeSheet(); onClose && onClose(); } }, icon("close")));
  const foot = actions.length || danger ? h("div", { class: "sheet-f" },
    danger ? h("button", { class: "btn danger", type: "button", onclick: danger.onClick }, danger.label) : h("span"),
    h("div", { class: "row" }, actions.map((a) => h("button", { class: "btn " + (a.cls || ""), type: "button", onclick: a.onClick }, a.label)))) : null;
  const sheet = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-labelledby": "sheet-t" }, head, h("div", { class: "sheet-b" }, body), foot);
  const onKey = (e) => { if (e.key === "Escape") { closeSheet(); onClose && onClose(); } };
  current = { scrim, sheet, onKey, back: document.activeElement };
  document.addEventListener("keydown", onKey);
  document.body.append(scrim, sheet);
  document.body.style.overflow = "hidden";
  const first = sheet.querySelector(".sheet-b input, .sheet-b textarea, .sheet-b select");
  if (first && matchMedia("(hover: hover)").matches) first.focus(); else sheet.querySelector(".sheet-h button").focus({ preventScroll: true });
  return sheet;
}

// Campi. Ognuno restituisce {el, get()}.
export function text(label, value, { help, placeholder, list, type = "text", inputmode } = {}) {
  const input = h("input", { type, value: value ?? "", placeholder, list, inputmode, autocomplete: "off" });
  return { el: h("label", { class: "field" }, h("span", null, label), input, help && h("small", { class: "help" }, help)), get: () => input.value.trim(), input };
}
export function area(label, value, { help, placeholder, rows } = {}) {
  const input = h("textarea", { placeholder, rows }); input.value = value ?? "";
  return { el: h("label", { class: "field" }, h("span", null, label), input, help && h("small", { class: "help" }, help)), get: () => input.value.trim(), input };
}
export function amount(label, value, opts = {}) {
  const f = text(label, value == null ? "" : String(value).replace(".", ","), { ...opts, inputmode: "decimal" });
  return { ...f, get: () => num(f.input.value) };
}
export function date(label, value) {
  const f = text(label, value, { type: "date" });
  return f;
}
export function select(label, value, options) {
  const s = h("select", null, options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h("option", { value: v, selected: v === value }, t); }));
  return { el: h("label", { class: "field" }, h("span", null, label), s), get: () => s.value, input: s };
}
export function check(label, value) {
  const c = h("input", { type: "checkbox", checked: !!value });
  return { el: h("label", { class: "field check" }, c, h("span", null, label)), get: () => c.checked, input: c };
}
export function tones(label, value) {
  let v = +value || 2;
  const wrap = h("div", { class: "swatches", role: "group", "aria-label": label });
  for (let i = 1; i <= 6; i++) {
    const b = h("button", { type: "button", style: `--c:var(--t${i})`, "aria-label": "Colore " + i, "aria-pressed": String(i === v) });
    b.onclick = () => { v = i; wrap.querySelectorAll("button").forEach((x, k) => x.setAttribute("aria-pressed", String(k + 1 === v))); };
    wrap.append(b);
  }
  return { el: h("div", { class: "field" }, h("span", null, label), wrap), get: () => v };
}
export function two(a, b) { return h("div", { class: "two" }, a.el || a, b.el || b); }
export function datalist(id, values) { return h("datalist", { id }, [...new Set(values.filter(Boolean))].map((v) => h("option", { value: v }))); }
