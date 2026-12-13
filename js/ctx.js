// Stato condiviso tra i moduli: il viaggio aperto, la modalità Modifica, le scelte fatte a schermo.
export const state = { trip: null, editing: false, optSel: {}, planSel: {}, route: { view: "home" } };
let saver = null, goer = null;
export function setHooks(s, g) { saver = s; goer = g; }
export const save = (opts) => saver(opts);       // salva il viaggio aperto e ridisegna
export const go = (hash, replace) => goer(hash, replace);
export const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
