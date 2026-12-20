"use strict";
// Kitchen Lab — recipe scaling calculator dialog ("scale").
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

function scaleRowsOf(rec) {
  return (rec.ingredients || []).map((r) => (typeof r === "string" ? { item: r } : r || {}));
}
function amountIn(r, u) {
  const from = normUnit(r.unit);
  const a = parseFloat(r.amount);
  return from && u ? (a * UNIT_SCALE[from]) / UNIT_SCALE[u] : a;
}

function openScale(recipeId) {
  const rec = P.byId("recipes", recipeId);
  if (!rec) return;
  const units = scaleRowsOf(rec).map((r) => normUnit(r.unit));
  P.open("scale", { recipeId: rec.id, factor: 1, units, nutrScope: "serving" }, { back: true });
  P.$("#sc-list input")?.select();
}

function scaleQtyHtml(d, r, i) {
  if (!(parseFloat(r.amount) > 0)) return `<span class="hint">as needed</span>`;
  const u = d.units[i];
  const fam = SAME_FAMILY[u];
  const val = fmtQty(amountIn(r, u) * d.factor);
  const unit = fam
    ? `<select data-i="${i}" aria-label="Unit">${fam
        .map((o) => `<option${o === u ? " selected" : ""}>${o}</option>`)
        .join("")}</select>`
    : `<span class="sc-unit">${esc(u || r.unit || "")}</span>`;
  return (
    `<input type="number" step="any" min="0" data-i="${i}" value="${esc(val)}" ` +
    `aria-label="${esc(r.item)} amount">${unit}`
  );
}

function scaleNutrSectionHtml(d, rec, nn) {
  if (!nn.known) return "";
  const baseServ = parseFloat(rec.servings);
  const hasServ = baseServ > 0;
  const scope = hasServ && baseServ !== 1 ? d.nutrScope || "serving" : "whole";
  const isServ = scope === "serving";
  const head =
    hasServ && baseServ !== 1
      ? `Nutrition <span class="seg-mini" role="group" aria-label="Nutrition scope">` +
        `<button type="button" class="${isServ ? "on" : ""}" data-sc-scope="serving">Per serving (1/${esc(fmtQty(baseServ * d.factor))})</button>` +
        `<button type="button" class="${!isServ ? "on" : ""}" data-sc-scope="whole">Whole recipe</button>` +
        `</span>`
      : `Nutrition <span class="hint">whole recipe</span>`;
  const origK = isServ ? 1 / baseServ : 1;
  const scaledK = isServ ? 1 / baseServ : d.factor;
  const row = (label, orig, scaled) =>
    `<li><span class="ing-main">${label}<span class="hint sc-orig">original ${orig}</span></span>` +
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
  let note = "";
  if (nn.missing)
    note += `<p class="view-p hint">${nn.missing} ingredient(s) without nutrition info.</p>`;
  if (nn.raw.length)
    note += `<p class="view-p hint">Not summed (no amount or name): ${nn.raw.map(esc).join(", ")}</p>`;
  return (
    `<div id="sc-nutr-wrap">` +
    `<h3 class="view-h" id="sc-nutr-head">${head}</h3>` +
    `<ul class="sc-list" id="sc-nutr-list">${items.join("")}</ul>` +
    `<div id="sc-nutr-note">${note}</div></div>`
  );
}

function scaleHtml(d) {
  const rec = P.byId("recipes", d.recipeId);
  if (!rec) return "";
  const rows = scaleRowsOf(rec);
  const baseServ = parseFloat(rec.servings);
  const hasServ = baseServ > 0;
  const { tot, missing } = recipeTotals(rec.ingredients);
  const nn = recipeNutrition(rec.ingredients);
  const li = ({ r, i }) => {
    const note = r.note ? ` <span class="hint">— ${esc(r.note)}</span>` : "";
    const orig =
      parseFloat(r.amount) > 0
        ? `<span class="hint sc-orig">original ${esc(r.amount)} ${esc(r.unit || "")}</span>`
        : "";
    return (
      `<li><span class="ing-main">${esc(r.item)}${note}${orig}</span>` +
      `<span class="sc-qty">${scaleQtyHtml(d, r, i)}</span></li>`
    );
  };
  const listMarkup = ingGroups(rows)
    .map(
      (g) =>
        (g.name ? `<li class="sc-group ing-group-h">${esc(g.name)}</li>` : "") +
        g.rows.map(li).join(""),
    )
    .join("");
  const priceHtml =
    eur(tot * d.factor) +
    (missing ? ` <span class="hint">(${missing} without price info)</span>` : "");
  const nutrHtml = nn.known
    ? fmtNutrLine(nn, d.factor) +
      (nn.missing ? ` <span class="hint">(${nn.missing} without nutrition info)</span>` : "")
    : "";
  const body =
    `<p class="hint sc-hint">Type the amount you have for any ingredient, or the servings you want. ` +
    `Every other amount follows the original ratio. Save overwrites this recipe.</p>` +
    `<div class="props">` +
    P.prop("Factor", `<span id="sc-factor">× ${fmtQty(d.factor)}</span>`, "×") +
    P.prop(
      "Servings",
      `<input id="sc-servings" type="number" step="any" min="0" value="${hasServ ? esc(fmtQty(baseServ * d.factor)) : ""}"` +
        (hasServ ? "" : ' disabled placeholder="not set on this recipe"') +
        `>`,
      "#",
    ) +
    P.prop("Total price", `<span id="sc-price">${priceHtml}</span>`, "€") +
    P.prop("Nutrition", `<span id="sc-nutrition">${nutrHtml || '<span class="hint">Empty</span>'}</span>`, IC.nutrition) +
    (nn.known && hasServ
      ? P.prop("Per serving", `<span id="sc-per-serving">${esc(fmtNutrLine(nn, 1 / baseServ))}</span>`, IC.serving)
      : "") +
    `</div>` +
    `<h3 class="view-h">Ingredients</h3>` +
    `<ul class="sc-list" id="sc-list">${listMarkup}</ul>` +
    scaleNutrSectionHtml(d, rec, nn);
  const bar =
    `<button class="btn ghost" id="sc-reset" title="Back to the original amounts">Reset</button>` +
    `<button class="btn primary" data-act="save">Save</button>`;
  return P.modalWrap({ crumb: `${rec.name || "Untitled"} / Scale`, body, bar, size: "sm" });
}

// Repaint every derived value in place except the field being typed in.
function paintScaleValues(d, typing) {
  const rec = P.byId("recipes", d.recipeId);
  if (!rec) return;
  const rows = scaleRowsOf(rec);
  for (const el of P.modalRoot().querySelectorAll("#sc-list input")) {
    const i = +el.dataset.i;
    if (el !== typing) el.value = fmtQty(amountIn(rows[i], d.units[i]) * d.factor);
  }
  const serv = P.$("#sc-servings");
  const baseServ = parseFloat(rec.servings);
  if (serv && serv !== typing && baseServ > 0) serv.value = fmtQty(baseServ * d.factor);
  const factorEl = P.$("#sc-factor");
  if (factorEl) factorEl.textContent = "× " + fmtQty(d.factor);
  const { tot, missing } = recipeTotals(rec.ingredients);
  const priceEl = P.$("#sc-price");
  if (priceEl) {
    priceEl.innerHTML =
      eur(tot * d.factor) +
      (missing ? ` <span class="hint">(${missing} without price info)</span>` : "");
  }
  const nn = recipeNutrition(rec.ingredients);
  const nutrEl = P.$("#sc-nutrition");
  if (nutrEl) {
    nutrEl.innerHTML = nn.known
      ? fmtNutrLine(nn, d.factor) +
        (nn.missing ? ` <span class="hint">(${nn.missing} without nutrition info)</span>` : "")
      : '<span class="hint">Empty</span>';
  }
  const wrap = P.$("#sc-nutr-wrap");
  if (wrap && nn.known) wrap.replaceWith(P.htmlToEl(scaleNutrSectionHtml(d, rec, nn)));
}

function saveScale(d) {
  const rec = P.byId("recipes", d.recipeId);
  if (!rec) {
    P.tell("This recipe no longer exists — the scaled values were not saved.");
    return;
  }
  const rows = rec.ingredients || [];
  const unitChanged = rows.some(
    (r, i) => r && parseFloat(r.amount) > 0 && d.units[i] !== normUnit(r.unit),
  );
  if (d.factor === 1 && !unitChanged) {
    P.close();
    return;
  }
  rows.forEach((r, i) => {
    if (!r || typeof r === "string" || !(parseFloat(r.amount) > 0)) return;
    const u = d.units[i];
    const inp = P.modalRoot().querySelector(`#sc-list input[data-i="${i}"]`);
    const typed = inp ? parseFloat(inp.value) : NaN;
    r.amount = typed > 0 ? String(typed) : fmtQty(amountIn(r, u) * d.factor);
    if (u) r.unit = u;
  });
  const baseServ = parseFloat(rec.servings);
  if (baseServ > 0) {
    const servEl = P.$("#sc-servings");
    const typedServ = servEl ? parseFloat(servEl.value) : NaN;
    rec.servings = typedServ > 0 ? typedServ : +fmtQty(baseServ * d.factor);
  }
  rec.updated = P.today();
  P.save();
  P.close();
}

function scaleInput(e, d) {
  const rec = P.byId("recipes", d.recipeId);
  if (!rec) return;
  const v = parseFloat(e.target.value);
  if (!(v > 0)) return;
  if (e.target.id === "sc-servings") {
    d.factor = v / parseFloat(rec.servings);
    paintScaleValues(d, e.target);
  } else if (e.target.closest("#sc-list") && e.target.tagName === "INPUT") {
    const i = +e.target.dataset.i;
    d.factor = v / amountIn(scaleRowsOf(rec)[i], d.units[i]);
    paintScaleValues(d, e.target);
  }
}

function scaleChange(e, d) {
  if (e.target.closest("#sc-list") && e.target.tagName === "SELECT") {
    d.units[+e.target.dataset.i] = e.target.value;
    paintScaleValues(d);
  }
}

function scaleClick(e, d) {
  if (e.target.closest('[data-act="save"]')) return saveScale(d);
  if (e.target.closest("#sc-reset")) {
    const rec = P.byId("recipes", d.recipeId);
    if (!rec) return;
    d.factor = 1;
    d.nutrScope = "serving";
    d.units = scaleRowsOf(rec).map((r) => normUnit(r.unit));
    P.renderModal();
    return;
  }
  const scopeBtn = e.target.closest("[data-sc-scope]");
  if (scopeBtn) {
    d.nutrScope = scopeBtn.dataset.scScope;
    paintScaleValues(d);
  }
}
