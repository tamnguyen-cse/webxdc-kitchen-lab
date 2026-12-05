"use strict";
// ---------- scale a recipe to the amount you have (Save overwrites the recipe) ----------
// One factor drives every row. Typing an amount in any row (or the servings) sets the factor from
// that row; the unit select only changes how a row is entered and shown (kg <-> g, l <-> ml).
let scale = null; // { rec, factor, units } while the dialog is open
const VOLUME_UNITS = ["ml", "l", "tbsp", "tsp"];
const SAME_FAMILY = {
  g: ["g", "kg"],
  kg: ["g", "kg"],
  ml: VOLUME_UNITS,
  l: VOLUME_UNITS,
  tbsp: VOLUME_UNITS,
  tsp: VOLUME_UNITS,
};
const fmtQty = (n) => String(+n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2));
const scaleRows = () =>
  (scale.rec.ingredients || []).map((r) => (typeof r === "string" ? { item: r } : r || {}));
// Original amount of row r expressed in unit u (the row's own unit when u is empty).
function amountIn(r, u) {
  const from = normUnit(r.unit);
  const a = parseFloat(r.amount);
  return from && u ? (a * UNIT_SCALE[from]) / UNIT_SCALE[u] : a;
}
function scaleQty(r, i) {
  if (!(parseFloat(r.amount) > 0)) return `<span class="dim">as needed</span>`;
  const u = scale.units[i];
  const fam = SAME_FAMILY[u];
  const unit = fam
    ? `<select data-i="${i}" aria-label="Unit">${fam
        .map((o) => `<option${o === u ? " selected" : ""}>${o}</option>`)
        .join("")}</select>`
    : `<span class="sc-unit">${esc(u || r.unit || "")}</span>`;
  return `<input type="number" step="any" min="0" data-i="${i}" aria-label="${esc(r.item)} amount">${unit}`;
}
function paintScaleList() {
  const li = ({ r, i }) => {
    const note = r.note ? ` <span class="dim">— ${esc(r.note)}</span>` : "";
    const orig = parseFloat(r.amount) > 0
      ? `<span class="meta sc-orig">original ${esc(r.amount)} ${esc(r.unit || "")}</span>`
      : "";
    return `<li><span class="ing-main">${esc(r.item)}${note}${orig}</span>
        <span class="sc-qty">${scaleQty(r, i)}</span></li>`;
  };
  document.getElementById("sc-list").innerHTML = ingGroups(scaleRows())
    .map(
      (g) =>
        (g.name ? `<li class="sc-group ing-group-h">${esc(g.name)}</li>` : "") +
        g.rows.map(li).join(""),
    )
    .join("");
}
// Rewrite every derived value except the field being typed in.
function paintScaleValues(typing) {
  const rows = scaleRows();
  for (const el of document.querySelectorAll("#sc-list input")) {
    const i = +el.dataset.i;
    if (el !== typing) el.value = fmtQty(amountIn(rows[i], scale.units[i]) * scale.factor);
  }
  const serv = document.getElementById("sc-servings");
  const baseServ = parseFloat(scale.rec.servings);
  serv.disabled = !(baseServ > 0);
  serv.placeholder = serv.disabled ? "not set on this recipe" : "";
  if (serv !== typing) serv.value = serv.disabled ? "" : fmtQty(baseServ * scale.factor);
  document.getElementById("sc-factor").textContent = "× " + fmtQty(scale.factor);
  const { tot, missing } = recipeTotals(scale.rec.ingredients);
  document.getElementById("sc-price").innerHTML =
    eur(tot * scale.factor) +
    (missing ? ` <span class="dim">(${missing} without price info)</span>` : "");
  const nn = recipeNutrition(scale.rec.ingredients);
  document.getElementById("sc-nutrition").innerHTML = nn.known
    ? fmtNutrLine(nn, scale.factor) +
      (nn.missing ? ` <span class="dim">(${nn.missing} without nutrition info)</span>` : "")
    : "";
  const perServRow = document.getElementById("sc-per-serving-row");
  const hasServ = baseServ > 0;
  perServRow.hidden = !(nn.known && hasServ);
  if (nn.known && hasServ)
    document.getElementById("sc-per-serving").textContent = fmtNutrLine(nn, 1 / baseServ);
  const nutrWrap = document.getElementById("sc-nutr-wrap");
  nutrWrap.hidden = !nn.known;
  if (nn.known) {
    const scope = hasServ && baseServ !== 1 ? scale.nutrScope || "serving" : "whole";
    const isServ = scope === "serving";
    const head = document.getElementById("sc-nutr-head");
    if (hasServ && baseServ !== 1) {
      const scaledServ = fmtQty(baseServ * scale.factor);
      head.innerHTML =
        `Nutrition <span class="seg-mini" role="group" aria-label="Nutrition scope">` +
        `<button type="button" class="${isServ ? "on" : ""}" data-sc-scope="serving">Per serving (1/${esc(scaledServ)})</button>` +
        `<button type="button" class="${!isServ ? "on" : ""}" data-sc-scope="whole">Whole recipe</button>` +
        `</span>`;
    } else {
      head.innerHTML = `Nutrition <span class="dim">whole recipe</span>`;
    }
    const origK = isServ ? 1 / baseServ : 1;
    const scaledK = isServ ? 1 / baseServ : scale.factor;
    const row = (label, orig, scaled) =>
      `<li><span class="ing-main">${label}<span class="meta sc-orig">original ${orig}</span></span>` +
      `<span class="sc-nutr-val">${scaled}</span></li>`;
    const items = [
      row("Protein", fmtNum(nn.protein * origK) + " g", fmtNum(nn.protein * scaledK) + " g"),
      row("Carbs", fmtNum(nn.carb * origK) + " g", fmtNum(nn.carb * scaledK) + " g"),
      row("Fat", fmtNum(nn.fat * origK) + " g", fmtNum(nn.fat * scaledK) + " g"),
      row(
        "Energy",
        "≈ " + Math.round(nn.kcal * origK) + " kcal",
        "≈ " + Math.round(nn.kcal * scaledK) + " kcal",
      ),
      ...nn.micro.map((m) => {
        const u = m.unit ? " " + esc(m.unit) : "";
        return row(esc(m.name), fmtNum(m.amount * origK) + u, fmtNum(m.amount * scaledK) + u);
      }),
    ];
    document.getElementById("sc-nutr-list").innerHTML = items.join("");
    let note = "";
    if (nn.missing)
      note += `<p class="blk-p dim">${nn.missing} ingredient(s) without nutrition info.</p>`;
    if (nn.raw.length)
      note += `<p class="blk-p dim">Not summed (no amount or name): ${nn.raw.map(esc).join(", ")}</p>`;
    document.getElementById("sc-nutr-note").innerHTML = note;
  }
}
function resetScale() {
  scale.factor = 1;
  scale.nutrScope = "serving";
  scale.units = scaleRows().map((r) => normUnit(r.unit));
  paintScaleList();
  paintScaleValues();
}
function openScale() {
  const rec = tab === "recipes" && S.recipes.find((x) => x.id === detailId);
  if (!rec) return;
  scale = { rec, factor: 1, units: [], nutrScope: "serving" };
  document.getElementById("sc-title").textContent = `${rec.name || "Untitled"} / Scale`;
  resetScale();
  document.getElementById("scaledlg").showModal();
  const first = document.querySelector("#sc-list input");
  if (first) first.select();
}
document.getElementById("sc-list").addEventListener("input", (e) => {
  if (e.target.tagName !== "INPUT") return;
  const i = +e.target.dataset.i;
  const v = parseFloat(e.target.value);
  if (!(v > 0)) return; // keep the last factor while the field is empty or mid-edit
  scale.factor = v / amountIn(scaleRows()[i], scale.units[i]);
  paintScaleValues(e.target);
});
document.getElementById("sc-list").addEventListener("change", (e) => {
  if (e.target.tagName !== "SELECT") return;
  scale.units[+e.target.dataset.i] = e.target.value;
  paintScaleValues();
});
document.getElementById("sc-servings").oninput = (e) => {
  const v = parseFloat(e.target.value);
  if (!(v > 0)) return;
  scale.factor = v / parseFloat(scale.rec.servings);
  paintScaleValues(e.target);
};
function saveScale() {
  if (!scale) return;
  const rec = S.recipes.find((x) => x.id === scale.rec.id);
  if (!rec) {
    tell("This recipe no longer exists — the scaled values were not saved.");
    return;
  }
  const rows = rec.ingredients || [];
  const unitChanged = rows.some(
    (r, i) => r && parseFloat(r.amount) > 0 && scale.units[i] !== normUnit(r.unit),
  );
  if (scale.factor === 1 && !unitChanged) {
    document.getElementById("scaledlg").close();
    return;
  }
  rows.forEach((r, i) => {
    if (!r || typeof r === "string" || !(parseFloat(r.amount) > 0)) return;
    const u = scale.units[i];
    const inp = document.querySelector(`#sc-list input[data-i="${i}"]`);
    const typed = inp ? parseFloat(inp.value) : NaN;
    r.amount = typed > 0 ? String(typed) : fmtQty(amountIn(r, u) * scale.factor);
    if (u) r.unit = u;
  });
  const baseServ = parseFloat(rec.servings);
  if (baseServ > 0) {
    const servEl = document.getElementById("sc-servings");
    const typedServ = servEl ? parseFloat(servEl.value) : NaN;
    rec.servings = typedServ > 0 ? typedServ : +fmtQty(baseServ * scale.factor);
  }
  rec.updated = today();
  save();
  render();
  document.getElementById("scaledlg").close();
  if (tab === "recipes" && detailId === rec.id) paintDetail(rec);
}
document.getElementById("detail-content").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-nutr-scope]");
  if (!btn || tab !== "recipes" || !detailId) return;
  const rec = S.recipes.find((x) => x.id === detailId);
  const list = document.getElementById("detail-nutr-list");
  if (!rec || !list) return;
  const serv = parseFloat(rec.servings);
  const f = btn.dataset.nutrScope === "serving" && serv > 0 ? 1 / serv : 1;
  btn.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === btn));
  list.innerHTML = recipeNutrItems(recipeNutrition(rec.ingredients), f);
});
document.getElementById("sc-nutr-head").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-sc-scope]");
  if (!btn || !scale) return;
  scale.nutrScope = btn.dataset.scScope;
  paintScaleValues();
});
document.getElementById("detail-scale").onclick = openScale;
document.getElementById("detail-log").onclick = window.logPlanDay;
document.getElementById("sc-reset").onclick = resetScale;
document.getElementById("sc-save").onclick = saveScale;
document.getElementById("sc-x").onclick = () => document.getElementById("scaledlg").close();
document.getElementById("scaledlg").addEventListener("close", () => (scale = null));
document.getElementById("newing-x").onclick = () => document.getElementById("newingdlg").close();
