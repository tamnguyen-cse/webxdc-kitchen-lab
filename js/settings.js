"use strict";
// ---------- settings page: cuisine / category lists, Data and About lists ----------
const OPT_LABEL = {
  cuisines: { title: "Cuisines", one: "cuisine", used: "recipes", desc: "Recipe cuisines" },
  categories: {
    title: "Categories",
    one: "category",
    used: "ingredients",
    desc: "Ingredient categories",
  },
};
function optRowHtml(kind, o, i) {
  const swatches = PILL_COLORS.map(
    (c) =>
      `<button type="button" class="swatch c-${c}${c === o.color ? " on" : ""}" data-kind="${kind}" ` +
      `data-i="${i}" data-opt-color="${c}" title="${c}" aria-label="${esc(o.name)}: ${c}" ` +
      `aria-pressed="${c === o.color}"></button>`,
  ).join("");
  return `<li class="opt-row"><span class="opt-name">${pill(o.name, o.color)}</span>
    <span class="swatches" role="group" aria-label="${esc(o.name)} colour">${swatches}</span>
    <button type="button" class="x-btn opt-del" data-kind="${kind}" data-i="${i}" data-opt-del
      title="Remove ${esc(o.name)}" aria-label="Remove ${esc(o.name)}">✕</button></li>`;
}
function optCardHtml(kind) {
  const L = OPT_LABEL[kind];
  const rows = S.settings[kind].map((o, i) => optRowHtml(kind, o, i)).join("");
  return `<div class="data-card" data-opt-card="${kind}">
      <div class="data-title">${L.title} <span class="dim opt-count">${S.settings[kind].length}</span></div>
      <p class="data-desc">${L.desc} for pills, filters and the editor. Pick a colour for each.
        Removing one keeps it on ${L.used} that already use it.</p>
      <ul class="opt-list">${rows}</ul>
      <form class="opt-add" data-opt-add="${kind}">
        <input placeholder="New ${L.one}" aria-label="New ${L.one}" maxlength="40">
        <button type="submit" class="btn">Add</button>
      </form>
    </div>`;
}
function syncSettingsMeta(kind) {
  const count = document.querySelector(`#settings-panel [data-opt-card="${kind}"] .opt-count`);
  if (count) count.textContent = String(S.settings[kind].length);
  const sub = document.querySelector("#settings-panel .data-list .set-row:first-child .set-tx span");
  if (sub) sub.innerHTML = storageLine();
}
function reindexOptRows(kind) {
  document
    .querySelectorAll(`#settings-panel [data-opt-card="${kind}"] .opt-list > .opt-row:not([data-removing])`)
    .forEach((row, idx) => {
      row.querySelectorAll("[data-i]").forEach((b) => {
        b.dataset.i = String(idx);
      });
    });
}
const usedOpt = (kind, name) => {
  const n = name.toLowerCase();
  const field = kind === "cuisines" ? "cuisine" : "category";
  return S[OPT_LABEL[kind].used].filter((x) => String(x[field] || "").toLowerCase() === n).length;
};
function addOpt(kind, input) {
  const name = input.value.trim();
  if (!name) return input.focus();
  if (S.settings[kind].some((o) => o.name.toLowerCase() === name.toLowerCase())) {
    tell(`"${name}" is already in ${OPT_LABEL[kind].title}.`);
    return;
  }
  const opt = { name, color: hashColor(name) };
  S.settings[kind].push(opt);
  save();
  const list = document.querySelector(`#settings-panel [data-opt-card="${kind}"] .opt-list`);
  if (!list) return renderSettings();
  const row = htmlToEl(optRowHtml(kind, opt, S.settings[kind].length - 1));
  list.appendChild(row);
  animateIn(row);
  syncSettingsMeta(kind);
  input.value = "";
  input.focus({ preventScroll: true });
}
function setOptColor(kind, i, color) {
  const o = S.settings[kind][i];
  if (!o || !PILL_COLORS.includes(color)) return;
  o.color = color;
  save();
  const row = document.querySelectorAll(
    `#settings-panel [data-opt-card="${kind}"] .opt-list > .opt-row:not([data-removing])`,
  )[i];
  if (!row) return renderSettings();
  const pillEl = row.querySelector(".opt-name .pill");
  if (pillEl) pillEl.className = "pill c-" + color;
  row.querySelectorAll("[data-opt-color]").forEach((b) => {
    const on = b.dataset.optColor === color;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  syncSettingsMeta(kind);
}
async function removeOpt(kind, i) {
  const o = S.settings[kind][i];
  if (!o) return;
  const k = usedOpt(kind, o.name);
  const L = OPT_LABEL[kind];
  if (
    k &&
    !(await ask(
      `"${o.name}" is used by ${plural(k, L.used.replace(/s$/, ""))}. Remove it from ${L.title}? ` +
        `They keep the value; it just leaves the list.`,
      "Remove",
      true,
    ))
  )
    return;
  const idx = S.settings[kind].indexOf(o);
  if (idx < 0) return;
  S.settings[kind].splice(idx, 1);
  save();
  const row = document.querySelectorAll(
    `#settings-panel [data-opt-card="${kind}"] .opt-list > .opt-row:not([data-removing])`,
  )[idx];
  if (!row) return renderSettings();
  row.dataset.removing = "1";
  reindexOptRows(kind);
  syncSettingsMeta(kind);
  removeAnimated(row);
}

/* ---- Data and About lists: storage, backup, restore, erase; version, help ----
   Data lives only in this device's localStorage. A backup is the one way to move it: in Delta
   Chat (window.webxdc) it is shared into the chat, where downloads do nothing; in a browser
   it downloads. */
// Every localStorage key this app writes. Erase clears exactly these; a new key joins here.
const APP_KEYS = () => [KEY, COLS_KEY, THEME_KEY];
// localStorage holds about 5 MB per origin, and Chrome and Arc give every file:// page the
// same origin, so free space counts every app opened from disk. Sizes are in characters,
// which is what browsers count against the quota.
const STORAGE_QUOTA = 5 * 1024 * 1024;
const SET_ICONS = {
  theme:
    '<circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none" />',
  saved:
    '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" />',
  backup:
    '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
  restore:
    '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />',
  erase: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />',
  offline:
    '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.8M14.5 10.4A10 10 0 0 1 19 13" />' +
    '<path d="M2 9.5a14.5 14.5 0 0 1 4.2-2.7M10.6 5.6A14.5 14.5 0 0 1 22 9.5M12 20h.01" />',
  help:
    '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z" /><path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11M21.5 9v5" />',
};
function setIcon(name) {
  return (
    '<span class="set-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    SET_ICONS[name] +
    "</svg></span>"
  );
}
// One row of a settings list: a button (with a chevron) when it has an id, else plain text.
function setRow({ id = "", icon = "", lead = "", title, sub, danger = false }) {
  const tag = id ? "button" : "div";
  return (
    "<" +
    tag +
    (id ? ' type="button" id="' + id + '"' : "") +
    ' class="set-row' +
    (danger ? " danger" : "") +
    '">' +
    (lead || setIcon(icon)) +
    '<span class="set-tx"><b>' +
    esc(title) +
    "</b><span>" +
    sub +
    "</span></span>" +
    (id
      ? '<svg class="set-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M9 6l6 6-6 6" /></svg>'
      : "") +
    "</" +
    tag +
    ">"
  );
}
function fmtSize(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(2) + " MB";
}
function storageUse() {
  const mine = APP_KEYS();
  let app = 0;
  let all = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || "";
    const n = k.length + (localStorage.getItem(k) || "").length;
    all += n;
    if (mine.includes(k)) app += n;
  }
  return { app, all };
}
function dataSummary(d) {
  return [
    plural((d.recipes || []).length, "recipe"),
    plural((d.ingredients || []).length, "ingredient"),
    plural((d.meal_plan || []).length, "planned day"),
    plural((d.meal_log || []).length, "logged day"),
  ].join(" · ");
}
function storageLine() {
  let use;
  try {
    use = storageUse();
  } catch (e) {
    return "Storage size unavailable: " + esc(e.message || String(e));
  }
  const free = Math.max(0, STORAGE_QUOTA - use.all);
  const line = dataSummary(S) + " · " + fmtSize(use.app) + " · " + fmtSize(free) + " available";
  return use.all / STORAGE_QUOTA < 0.7
    ? line
    : line + '<br><span class="warn">Almost full: back up, then erase old records.</span>';
}
function appearanceHtml() {
  const cur = currentTheme();
  const btns = THEME_CHOICES.map(
    ([id, label, svg]) =>
      `<button type="button" class="seg-btn${id === cur ? " on" : ""}" ` +
      `data-theme-choice="${id}" aria-pressed="${id === cur}">${svg}<span>${label}</span></button>`,
  ).join("");
  return (
    '<div class="stat-t set-group">Appearance</div><div class="data-card set-list">' +
    '<div class="set-row theme-row">' +
    setIcon("theme") +
    '<span class="set-tx"><b>Theme</b><span>Follow system, light, or dark.</span></span>' +
    `<div class="seg" role="group" aria-label="Theme">${btns}</div></div></div>`
  );
}
function dataListHtml() {
  return (
    '<div class="stat-t set-group">Data</div><div class="data-card set-list data-list">' +
    setRow({ icon: "saved", title: "Safely saved on this device", sub: storageLine() }) +
    setRow({
      id: "dt-backup",
      icon: "backup",
      title: "Make a backup",
      sub: "All your recipes, ingredients, meals and settings in one file.",
    }) +
    setRow({
      id: "dt-restore",
      icon: "restore",
      title: "Restore a backup",
      sub: "Bring back your data from a backup file.",
    }) +
    setRow({
      id: "dt-erase",
      icon: "erase",
      title: "Erase everything",
      sub: "Deletes every recipe, ingredient and meal on this device.",
      danger: true,
    }) +
    '</div><input id="dt-import" type="file" accept=".json,application/json" hidden>'
  );
}
function aboutListHtml() {
  return (
    '<div class="stat-t set-group">About</div><div class="data-card set-list">' +
    setRow({
      id: "dt-about",
      lead: '<img class="set-app" src="icon.png" alt="">',
      title: "Kitchen Lab",
      sub: "Version " + esc(APP_VERSION) + " · what it does, your data, what's new",
    }) +
    setRow({
      id: "dt-help",
      icon: "help",
      title: "Help",
      sub: "A quick guide to using the app.",
    }) +
    "</div>"
  );
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
async function makeBackup() {
  const name = "kitchen-lab-backup-" + today() + ".json";
  const text = JSON.stringify(S, null, 2);
  if (!window.webxdc) {
    download(name, text, "application/json");
    return;
  }
  try {
    await window.webxdc.sendToChat({
      file: { name, plainText: text },
      text: "Kitchen Lab backup · " + today(),
    });
  } catch (e) {
    tell("Backup failed: " + (e && e.message ? e.message : e));
  }
}
async function restoreBackup() {
  if (!window.webxdc) {
    document.getElementById("dt-import").click(); // its change handler reads the picked file
    return;
  }
  try {
    const [file] = await window.webxdc.importFiles({ extensions: [".json"] });
    if (file) await importBackup(await file.text());
  } catch (e) {
    tell("Restore failed: " + (e && e.message ? e.message : e));
  }
}
async function importBackup(text) {
  let p = null;
  try {
    p = JSON.parse(String(text || ""));
  } catch (err) {
    tell("Restore failed: the file is not a JSON backup (" + err.message + ").");
    return;
  }
  if (!isData(p)) {
    tell("Restore failed: not a Kitchen Lab backup (no ingredients or recipes list).");
    return;
  }
  const msg =
    "Replace everything on this device with this backup?\n\n" +
    dataSummary(p) +
    " in the file.\n\nThis cannot be undone.";
  if (!(await ask(msg, "Replace", true))) return;
  S = p;
  migrate();
  save();
  render();
}
async function eraseEverything() {
  const msg =
    "Erase everything?\n\n" +
    dataSummary(S) +
    ", your settings and display choices are deleted from this device. " +
    "Make a backup first if you may want them back.\n\nThis cannot be undone.";
  if (!(await ask(msg, "Erase", true))) return;
  try {
    APP_KEYS().forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    tell("Erase failed: " + (e && e.message ? e.message : e));
    return;
  }
  location.reload(); // start clean: data, layout and theme back to a fresh install
}
const SETTINGS_ACTIONS = {
  "dt-backup": makeBackup,
  "dt-restore": restoreBackup,
  "dt-erase": eraseEverything,
  "dt-about": () => openInfo("about"),
  "dt-help": () => openInfo("help"),
};
function renderSettings() {
  document.getElementById("settings-panel").innerHTML =
    appearanceHtml() + optCardHtml("cuisines") + optCardHtml("categories") + dataListHtml() + aboutListHtml();
}
