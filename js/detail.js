"use strict";
// Kitchen Lab — read-only detail dialog ("view"), duplicate, Plan → Log, and image viewer ("img").
function refLink(url) {
  const u = String(url || "").trim();
  if (!u) return "";
  let host = "";
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "http:" || parsed.protocol === "https:")
      host = parsed.hostname.replace(/^www\./, "");
  } catch (e) {
    /* not a URL: shown as plain text */
  }
  return host
    ? `<a class="vlink" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(u)}">↗ ${esc(host)}</a>`
    : esc(u);
}

function detailPropsHtml(col, x) {
  const tags = (x.tags || []).length
    ? `<span class="pills">${x.tags.map((t) => pill(t)).join("")}</span>`
    : "";
  const rows = [];
  if (isMealTab(col)) {
    const nn = mealDayNutrition(x.meals);
    rows.push(
      P.prop("Meals", x.meals && x.meals.length ? P.plural(x.meals.length, "meal") : "", IC.serving),
      P.prop(
        "Nutrition",
        nn.known
          ? `${fmtMacros(nn)} · ≈ ${Math.round(nn.kcal)} kcal` +
              (nn.missing ? ` <span class="hint">(${nn.missing} without nutrition info)</span>` : "")
          : "",
        IC.nutrition,
      ),
    );
  } else if (col === "ingredients") {
    const sp = stdPrice(x);
    const rawSp = parseFloat(x.std_price);
    const spText =
      sp != null
        ? `${eur(sp)} / ${unitBase(x.unit)}`
        : rawSp > 0
          ? `${eur(rawSp)} <span class="hint">(select l, kg or pcs)</span>`
          : "";
    rows.push(
      P.prop("Category", x.category && optPill(col, x.category), "▾"),
      P.prop("Unit", x.unit && esc(x.unit), "▾"),
      P.prop("Standard price", spText, "€"),
      P.prop(
        "Nutrition",
        hasNutrition(x.nutrition)
          ? `${fmtMacros(x.nutrition)} · ≈ ${Math.round(kcalOf(x.nutrition))} kcal ` +
              `<span class="hint">${nutrBasisLabel(x)}</span>`
          : "",
        IC.nutrition,
      ),
    );
  } else {
    const { tot, missing } = recipeTotals(x.ingredients);
    const miss = missing ? ` <span class="hint">(${missing} without price info)</span>` : "";
    const nn = recipeNutrition(x.ingredients);
    const nmiss = nn.missing
      ? ` <span class="hint">(${nn.missing} without nutrition info)</span>`
      : "";
    const serv = parseFloat(x.servings);
    const perServ =
      nn.known && serv > 0 && serv !== 1
        ? ` <span class="hint">(≈ ${Math.round(nn.kcal / serv)} kcal / serving)</span>`
        : "";
    const refresh =
      `<button type="button" class="iconbtn mini" id="detail-refresh" ` +
      `title="Recompute total price and nutrition" aria-label="Recompute total price and nutrition">↻</button>`;
    rows.push(
      P.prop("Cuisine", x.cuisine && optPill(col, x.cuisine), "▾"),
      P.prop("Servings", x.servings && esc(x.servings), "#"),
      P.prop("Prep", x.time && `${esc(x.time.prep_min || 0)} min`, IC.prep),
      P.prop("Cook", x.time && `${esc(x.time.cook_min || 0)} min`, IC.cook),
      P.prop("Total price", `<span>${eur(tot) + miss}</span>${x.archived ? "" : refresh}`, "€"),
      P.prop("Nutrition", nn.known ? fmtNutrLine(nn) + perServ + nmiss : "", IC.nutrition),
      P.prop("Reference", refLink(x.reference), "↗"),
    );
  }
  if (!isMealTab(col)) rows.push(P.prop("Tags", tags, "≣"));
  rows.push(
    P.prop("Created", x.created && esc(x.created), "◷"),
    P.prop("Updated", esc(x.updated || x.created || ""), "◷"),
  );
  return `<div class="props">${rows.join("")}</div>`;
}

function nutrBodyHtml(ing) {
  const n = ing.nutrition;
  if (!hasNutrition(n)) return "";
  const items = [];
  const add = (label, val) =>
    items.push(`<li><span class="ing-main">${label}</span><span class="ing-amt">${val}</span></li>`);
  if (num(n.protein) > 0) add("Protein", fmtNum(n.protein) + " g");
  if (num(n.carb) > 0) add("Carbs", fmtNum(n.carb) + " g");
  if (num(n.fat) > 0) add("Fat", fmtNum(n.fat) + " g");
  if (items.length) add("Energy", "≈ " + Math.round(kcalOf(n)) + " kcal");
  microEntries(n).forEach((m) => {
    add(
      esc(m.name),
      m.amount !== "" ? fmtNum(m.amount) + (m.unit ? " " + esc(m.unit) : "") : "",
    );
  });
  return (
    `<h3 class="view-h">Nutrition <span class="hint">${nutrBasisLabel(ing)}</span></h3>` +
    `<ol class="detail-ol ing-list">${items.join("")}</ol>`
  );
}

function recipeNutrItemsHtml(n, f) {
  const k = f || 1;
  const items = [];
  const add = (label, val) =>
    items.push(`<li><span class="ing-main">${label}</span><span class="ing-amt">${val}</span></li>`);
  add("Protein", fmtNum(n.protein * k) + " g");
  add("Carbs", fmtNum(n.carb * k) + " g");
  add("Fat", fmtNum(n.fat * k) + " g");
  add("Energy", "≈ " + Math.round(n.kcal * k) + " kcal");
  n.micro.forEach((m) =>
    add(esc(m.name), fmtNum(m.amount * k) + (m.unit ? " " + esc(m.unit) : "")),
  );
  return items.join("");
}

function recipeNutrBodyHtml(rows, servings, activeScope) {
  const n = recipeNutrition(rows);
  if (!n.known) return "";
  const serv = parseFloat(servings);
  const hasServ = serv > 0 && serv !== 1;
  const mode = hasServ && activeScope === "whole" ? "whole" : hasServ ? "serving" : "whole";
  const scope = hasServ
    ? `<span class="seg-mini" role="group" aria-label="Nutrition scope">` +
      `<button type="button" class="${mode === "serving" ? "on" : ""}" data-nutr-scope="serving">Per serving (1/${esc(String(serv))})</button>` +
      `<button type="button" class="${mode === "whole" ? "on" : ""}" data-nutr-scope="whole">Whole recipe</button>` +
      `</span>`
    : `<span class="hint">whole recipe</span>`;
  let note = "";
  if (n.missing)
    note += `<p class="view-p hint">${n.missing} ingredient(s) without nutrition info.</p>`;
  if (n.raw.length)
    note += `<p class="view-p hint">Not summed (no amount or name): ${n.raw.map(esc).join(", ")}</p>`;
  return (
    `<h3 class="view-h">Nutrition ${scope}</h3>` +
    `<ol class="detail-ol ing-list" id="detail-nutr-list">${recipeNutrItemsHtml(n, mode === "serving" ? 1 / serv : 1)}</ol>` +
    note
  );
}

function mealBodyHtml(day) {
  const meals = day.meals || [];
  const rows = meals.filter((m) => m.recipe || m.slot || m.note);
  if (!rows.length)
    return `<h3 class="view-h">Meals</h3><p class="view-p hint">No meals yet — click Edit to add some.</p>`;
  const items = rows
    .map((m) => {
      const rec = recipeByName(m.recipe);
      const e = mealEntryNutrition(m);
      const slot = m.slot ? pill(m.slot) : "";
      const name = rec
        ? `<button type="button" class="link-btn" data-open-recipe="${esc(rec.id)}">${esc(m.recipe)}</button>`
        : m.recipe
          ? esc(m.recipe) + ` <span class="hint">(recipe not found)</span>`
          : '<span class="hint">—</span>';
      const note = m.note ? ` <span class="hint">— ${esc(m.note)}</span>` : "";
      const serv =
        m.servings !== "" && m.servings != null && !isNaN(parseFloat(m.servings))
          ? P.plural(parseFloat(m.servings), "serving")
          : rec
            ? P.plural(parseFloat(rec.servings) || 1, "serving") + " (whole)"
            : "";
      const right = [serv ? esc(serv) : "", e ? "≈ " + Math.round(e.kcal) + " kcal" : ""]
        .filter(Boolean)
        .join(" · ");
      return `<li><span class="ing-main">${slot}${slot ? " " : ""}${name}${note}</span><span class="ing-amt">${right}</span></li>`;
    })
    .join("");
  let body =
    `<h3 class="view-h">Meals <span class="hint">${P.plural(meals.length, "meal")}</span></h3>` +
    `<ol class="detail-ol ing-list">${items}</ol>`;
  const nn = mealDayNutrition(meals);
  if (nn.known) {
    const tot = [];
    const add = (label, val) =>
      tot.push(`<li><span class="ing-main">${label}</span><span class="ing-amt">${val}</span></li>`);
    add("Protein", fmtNum(nn.protein) + " g");
    add("Carbs", fmtNum(nn.carb) + " g");
    add("Fat", fmtNum(nn.fat) + " g");
    add("Energy", "≈ " + Math.round(nn.kcal) + " kcal");
    body +=
      `<h3 class="view-h">Nutrition <span class="hint">whole day</span></h3>` +
      `<ol class="detail-ol ing-list">${tot.join("")}</ol>`;
    if (nn.missing)
      body += `<p class="view-p hint">${nn.missing} meal(s) without nutrition info.</p>`;
  }
  return body;
}

function usedInBodyHtml(ing) {
  const uses = [];
  for (const rec of P.state.recipes) {
    const rows = (rec.ingredients || []).map((r) => (typeof r === "string" ? { item: r } : r || {}));
    const hits = rows.filter((r) => ingByName(r.item) === ing);
    if (hits.length) uses.push({ rec, hits });
  }
  const head = `<h3 class="view-h">Used in recipes <span class="hint">${uses.length}</span></h3>`;
  if (!uses.length) return head + `<p class="view-p hint">Not used in any recipe yet.</p>`;
  const items = uses
    .sort((a, b) => String(a.rec.name).localeCompare(String(b.rec.name)))
    .map(({ rec, hits }) => {
      const amt = hits
        .map((r) => (r.amount ? `${esc(r.amount)}${r.unit ? " " + esc(r.unit) : ""}` : "as needed"))
        .join(" + ");
      return (
        `<li><span class="ing-main"><button type="button" class="link-btn" data-open-recipe="${esc(rec.id)}">` +
        `${esc(rec.name || "Untitled")}</button></span><span class="ing-amt">${amt}</span></li>`
      );
    })
    .join("");
  return head + `<ol class="detail-ol ing-list">${items}</ol>`;
}

function detailBodyHtml(col, x, nutrScope) {
  if (isMealTab(col)) return mealBodyHtml(x);
  let body = "";
  if (x.notes)
    body += `<h3 class="view-h">Description</h3><div class="view-p">${esc(x.notes)}</div>`;
  if (col === "ingredients") {
    body += nutrBodyHtml(x);
    body += usedInBodyHtml(x);
  }
  if (col === "recipes") {
    const ingLi = ({ r: it }) => {
      const amt = it.amount
        ? `<span class="ing-amt">${esc(it.amount)}${it.unit ? " " + esc(it.unit) : ""}</span>`
        : "";
      return (
        `<li><span class="ing-main">${esc(it.item)}` +
        `${it.note ? ` <span class="hint">— ${esc(it.note)}</span>` : ""}</span>${amt}</li>`
      );
    };
    body +=
      `<h3 class="view-h">Ingredients</h3>` +
      ingGroups(x.ingredients)
        .map(
          (g) =>
            (g.name ? `<h4 class="ing-group-h">${esc(g.name)}</h4>` : "") +
            `<ol class="detail-ol ing-list">${g.rows.map(ingLi).join("")}</ol>`,
        )
        .join("");
    body += recipeNutrBodyHtml(x.ingredients, x.servings, nutrScope);
    body +=
      `<h3 class="view-h">Steps</h3><ol class="detail-ol">` +
      (x.steps || []).map((s) => `<li>${esc(s).replace(/\n/g, "<br>")}</li>`).join("") +
      `</ol>`;
    if ((x.experiment_log || []).length) {
      body +=
        `<h3 class="view-h">Experiments</h3><ol class="detail-ol exp-list">` +
        x.experiment_log
          .map(
            (e) =>
              `<li><div class="exp-item"><span class="exp-date">${esc(e.date || "")}</span> ` +
              (e.status ? pill(e.status, STATUS_COLORS[e.status]) : "") +
              (e.note ? `<div>${esc(e.note)}</div>` : "") +
              (e.img ? `<img src="${e.img}" alt="experiment image" data-view-img="1">` : "") +
              `</div></li>`,
          )
          .join("") +
        `</ol>`;
    }
  }
  return body;
}

function viewHtml(d) {
  const x = P.byId(d.col, d.id);
  if (!x) return "";
  const arch = !!x.archived;
  const body =
    (arch
      ? `<div class="card banner"><span class="pill tag-gray">Archived ${esc(x.archived)}</span>` +
        `<span class="hint">Hidden from lists and pickers. Restore it to edit or use it again.</span></div>`
      : "") +
    detailPropsHtml(d.col, x) +
    detailBodyHtml(d.col, x, d.nutrScope);
  const bar = arch
    ? `<button class="btn ghost danger" data-act="delete">Delete forever</button>` +
      `<button class="btn primary" data-act="restore">Restore</button>`
    : `<button class="btn ghost" data-act="edit">Edit</button>` +
      `<button class="btn ghost" data-kact="copy" title="Duplicate (D)">Duplicate</button>` +
      `<button class="btn ghost danger" data-act="delete">Delete</button>`;
  let extra = "";
  if (!arch && d.col === "recipes") {
    const favLabel = x.favorite ? "Remove from favorites" : "Add to favorites";
    extra =
      `<button class="btn ghost" data-kact="exp" title="Add experiment (N)">＋ Experiment</button>` +
      `<button class="btn ghost" data-kact="scale" title="Scale to the amount you have (S)">Scale</button>` +
      `<button class="btn ghost fav-btn${x.favorite ? " on" : ""}" data-kact="fav" title="${favLabel} (F)">` +
      `${x.favorite ? "★ Favorite" : "☆ Favorite"}</button>`;
  } else if (!arch && d.col === "meal_plan") {
    extra = `<button class="btn ghost" data-kact="log" title="Copy this planned day into the meal log">→ Log</button>`;
  }
  return P.modalWrap({
    crumb: PAGES[d.col] + (arch ? " / Archive" : ""),
    title: x.name || "Untitled",
    body,
    bar,
    extra,
  });
}

function duplicateItem(col, id) {
  const src = P.byId(col, id);
  if (!src) return;
  const copy = P.clone(src);
  copy.id = nextId(col);
  copy.name = (src.name || "") + " (copy)";
  copy.created = P.today();
  copy.updated = P.today();
  delete copy.favorite;
  P.state[col].push(copy);
  P.reveal(copy.id);
  P.save();
  P.open("view", { col, id: copy.id });
  openEditor(col, copy.id, true);
}

async function logPlanDay(planId) {
  const plan = P.byId("meal_plan", planId);
  if (!plan) return;
  const meals = (plan.meals || []).map((m) => ({ ...m }));
  if (!meals.length) {
    P.tell("This planned day has no meals to copy.");
    return;
  }
  let day = P.state.meal_log.find((x) => x.date === plan.date);
  if (day) {
    const msg = `A meal log for ${plan.date} already exists. Add the ${P.plural(meals.length, "planned meal")} to it?`;
    if (!(await P.ask(msg, "Add meals"))) return;
    day.meals = [...day.meals, ...meals];
    day.updated = P.today();
  } else {
    day = {
      id: nextId("meal_log"),
      date: plan.date,
      name: plan.date,
      meals,
      created: P.today(),
      updated: P.today(),
    };
    P.state.meal_log.push(day);
  }
  P.reveal(day.id);
  P.save();
  P.close();
  P.showTab("meal_log");
  P.open("view", { col: "meal_log", id: day.id });
}

function viewClick(e, d) {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "edit") return openEditor(d.col, d.id, true);
  if (act === "restore") return P.setArchived(P.byId(d.col, d.id), false);
  if (act === "delete") return deleteItem(d.col, d.id);

  const kact = e.target.closest("[data-kact]")?.dataset.kact;
  if (kact === "copy") return duplicateItem(d.col, d.id);
  if (kact === "exp") return openNewExperiment(d.id);
  if (kact === "scale") return openScale(d.id);
  if (kact === "fav") return toggleFav(d.id);
  if (kact === "log") return logPlanDay(d.id);

  if (e.target.closest("#detail-refresh")) return P.renderModal();

  const scopeBtn = e.target.closest("[data-nutr-scope]");
  if (scopeBtn && d.col === "recipes") {
    const rec = P.byId("recipes", d.id);
    const list = P.$("#detail-nutr-list");
    if (!rec || !list) return;
    d.nutrScope = scopeBtn.dataset.nutrScope;
    const serv = parseFloat(rec.servings);
    const f = d.nutrScope === "serving" && serv > 0 ? 1 / serv : 1;
    scopeBtn.parentElement
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("on", b === scopeBtn));
    list.innerHTML = recipeNutrItemsHtml(recipeNutrition(rec.ingredients), f);
    return;
  }

  const openRec = e.target.closest("[data-open-recipe]");
  if (openRec) {
    const recId = openRec.dataset.openRecipe;
    if (!P.byId("recipes", recId)) return;
    P.close();
    P.showTab("recipes");
    P.open("view", { col: "recipes", id: recId });
    return;
  }

  const img = e.target.closest("[data-view-img]");
  if (img) openImgViewer({ src: img.src, readOnly: true });
}

// ---------- experiment image viewer dialog ("img") ----------
function openImgViewer(opts) {
  const cur = P.dialog();
  if (cur && (cur.kind === "edit" || cur.kind === "newexp")) cur.hadSubDialog = true;
  P.open("img", opts, { back: !!cur });
}

function imgHtml(d) {
  const foot = d.readOnly
    ? `<div class="img-foot"><button type="button" class="btn primary" data-close="1">Close</button></div>`
    : `<div class="img-foot">` +
      `<button type="button" class="btn ghost danger" id="img-remove">Remove image</button>` +
      `<button type="button" class="btn" id="img-replace">Replace</button>` +
      `<button type="button" class="btn primary" data-close="1">Close</button>` +
      `</div><input type="file" id="img-replace-input" accept="image/*" hidden>`;
  const body =
    `<div class="hint">${esc(d.meta || "Read-only view")}</div>` +
    `<img class="img-view-img" src="${d.src}" alt="Experiment image">` +
    foot;
  return P.modalWrap({ crumb: "Experiment image", body, size: "sm" });
}

function imgClick(e, d) {
  if (e.target.closest("#img-remove") && d.editDialog) {
    d.editDialog.formArrays.experiment_log[d.rowIdx].img = "";
    P.close();
  } else if (e.target.closest("#img-replace")) {
    P.$("#img-replace-input")?.click();
  }
}

function imgChange(e, d) {
  if (e.target.id !== "img-replace-input" || !e.target.files[0]) return;
  const f = e.target.files[0];
  e.target.value = "";
  downscaleImage(f, (dataUrl) => {
    d.src = dataUrl;
    if (d.editDialog) d.editDialog.formArrays.experiment_log[d.rowIdx].img = dataUrl;
    P.renderModal();
  });
}
