// Every colour of the dashboard, once. main.jsx writes them into the page as --ui-… variables; `themeOf` gives the same
// values to the code that needs a real colour (charts, and the older pages that mix a colour with its transparency).
const LIGHT = {
  page: "#F5F6F8", card: "#FFFFFF", soft: "#F1F3F4", line: "#DADCE0", text: "#202124", second: "#4D5156", muted: "#5F6368",
  selected: "#DFF2EF", accent: "#0F766E", good: "#137333", bad: "#C5221F", warn: "#8F4E00", track: "#DFE9E7", onAccent: "#FFFFFF",
};
const DARK = {
  page: "#0A0A0A", card: "#161616", soft: "#242424", line: "#303030", text: "#F5F5F5", second: "#C9C9C9", muted: "#A6A6A6",
  selected: "#12403A", accent: "#5FD6C6", good: "#7FD79B", bad: "#FF9A90", warn: "#FDE9B8", track: "#343434", onAccent: "#0A0A0A",
};
const BOTH = {
  button: "#0F766E", onButton: "#FFFFFF", hero: "#0B4F4A", onHero: "#FFFFFF", ontime: "#14877D", late: "#F7C55A", pending: "#C5221F",
  "chip-good": "#D5EFDC", "chip-good-text": "#0D652D", "chip-warn": "#FDE9B8", "chip-warn-text": "#6B4500", "chip-poor": "#F9D3CF", "chip-poor-text": "#8C1D18",
};
// The colour of each page, the same in both themes. White is readable on all of them.
export const PAGE_COLOURS = {
  home: "#0F766E", score: "#1A73E8", fms: "#7C3AED", systems: "#0F766E", form: "#4F46E5", survey: "#15803D", correction: "#C2510C",
  bot: "#15803D", erp: "#0369A1", users: "#475569", connectors: "#C2267E",
};

// A thing without a page of its own (a system), and a person, always get the same one of these colours.
const oneOf = (keys) => (name) => PAGE_COLOURS[keys[[...String(name ?? "")].reduce((a, c) => a + c.charCodeAt(0), 0) % keys.length]];
export const hueOf = oneOf(["score", "fms", "systems", "correction", "form", "survey", "connectors", "erp"]);
export const faceOf = oneOf(["score", "fms", "home", "correction", "connectors", "erp"]);

const variables = (o) => Object.entries(o).map(([k, v]) => `--ui-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${v}`).join(";");
export const tokensCss = `:root{${variables(BOTH)};${Object.entries(PAGE_COLOURS).map(([k, v]) => `--ui-hue-${k}:${v}`).join(";")};${variables(LIGHT)};color-scheme:light}:root[data-theme=dark]{${variables(DARK)};color-scheme:dark}`;

const old = (c, dark) => ({ // the names that the pages have always used
  dark, bg: c.page, card: c.card, border: c.line, primary: c.accent, onPrimary: c.onAccent, success: c.good, warning: BOTH.late, danger: c.bad, text: c.text,
  warnText: c.warn, sub: c.muted, hover: c.soft, track: c.track, header: c.muted, selected: c.selected, button: BOTH.button, onButton: BOTH.onButton, hero: BOTH.hero, onHero: BOTH.onHero,
});
const THEMES = { light: old(LIGHT, false), dark: old(DARK, true) };
export const themeOf = (dark) => THEMES[dark ? "dark" : "light"];

// Light, until the person chooses dark. index.html reads the same key before the first drawing, so nothing flashes.
const KEY = "bsm-theme";
export const savedDark = () => { try { return localStorage.getItem(KEY) === "dark"; } catch { return false; } };
export function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.style.background = ""; // the first colour from index.html
}
export const saveTheme = (dark) => { try { localStorage.setItem(KEY, dark ? "dark" : "light"); } catch { /* only for this visit */ } };
