"use strict";
// Kitchen Lab — record editor ("edit"), dynamic list editor with drag-reorder,
// and quick new ingredient dialog ("newing").
function blankRecord(col) {
  if (col === "ingredients") {
    return {
      id: null,
      name: "",
      category: optNames("categories").includes("Other")
        ? "Other"
        : optNames("categories")[0] || "Other",
      unit: "",
      std_price: "",
      nutrition: blankNutrition(),
      notes: "",
      tags: [],
      created: P.today(),
      updated: P.today(),
    };
  }
  if (isMealTab(col)) {
    return {
      id: null,
      date: P.today(),
      name: P.today(),
      meals: [],
      created: P.today(),
      updated: P.today(),
    };
  }
  return {
    id: null,
    name: "",
    cuisine: optNames("cuisines").includes("Other")
      ? "Other"
      : optNames("cuisines")[0] || "Other",
    servings: 2,
    time: { prep_min: 10, cook_min: 20 },
    ingredients: [],
    steps: [],
    experiment_log: [],
    notes: "",
    tags: [],
    reference: "",
    created: P.today(),
    updated: P.today(),
  };
}

function buildEditorState(col, rec) {
  const isNew = !rec;
  const src = rec ? P.clone(rec) : blankRecord(col);
  const meal = isMealTab(col);
  const draft = {
    name: src.name || "",
    date: src.date || P.today(),
    category: src.category || "",
    unit: src.unit || "",
    std_price: src.std_price ?? "",
    cuisine: src.cuisine || "",
    servings: src.servings ?? 2,
    prep_min: src.time ? src.time.prep_min ?? 0 : 0,
    cook_min: src.time ? src.time.cook_min ?? 0 : 0,
    reference: src.reference || "",
    notes: src.notes || "",
    tagsText: (src.tags || []).join(", "),
    nutrition: {
      protein: src.nutrition?.protein ?? "",
      carb: src.nutrition?.carb ?? "",
      fat: src.nutrition?.fat ?? "",
    },
  };
  let formGroups = [];
  let formArrays = {};
  if (col === "recipes") {
    formGroups = ingGroups(src.ingredients)
      .filter((g) => g.name)
      .map((g, k) => ({ id: k + 1, name: g.name }));
    const gidOf = (name) =>
      formGroups.find((g) => g.name === String(name || "").trim())?.id || 0;
    formArrays = {
      ingredients: (src.ingredients || []).map((s) =>
        typeof s === "string"
          ? { item: s, amount: "", unit: "", note: "", gid: 0 }
          : {
              item: s.item || "",
              amount: s.amount ?? "",
              unit: s.unit || "",
              note: s.note || "",
              gid: gidOf(s.group),
            },
      ),
      steps: [...(src.steps || [])],
      experiment_log: (src.experiment_log || []).map((e) => ({
        date: e.date || P.today(),
        status: e.status || (e.result && EXP_STATUSES.includes(e.result) ? e.result : "New"),
        note: e.note || [e.result, e.lesson].filter(Boolean).join(" — "),
        img: e.img || "",
      })),
    };
  } else if (meal) {
    formArrays = { meals: (src.meals || []).map((m) => ({ ...m })) };
  } else {
    formArrays = { nutrition_micro: microEntries(src.nutrition) };
  }
  const state = {
    col,
    id: isNew ? null : src.id,
    draft,
    formArrays,
    formGroups,
    lastIngRow: null,
    expImgRow: null,
    returnView: null,
    hadSubDialog: false,
    baseline: "",
  };
  state.baseline = JSON.stringify(collectDraft(state));
  return state;
}

function collectDraft(d) {
  const f = d.draft;
  const orig = d.id ? P.byId(d.col, d.id) : null;
  const out = blankRecord(d.col);
  if (orig) {
    out.id = orig.id;
    if (orig.created) out.created = orig.created;
    if (orig.favorite) out.favorite = true;
    if (orig.archived) out.archived = orig.archived;
  }
  if (isMealTab(d.col)) {
    out.date = f.date;
    out.name = f.date;
    out.meals = (d.formArrays.meals || [])
      .map((r) => ({
        slot: String((r && r.slot) || "").trim(),
        recipe: String((r && r.recipe) || "").trim(),
        servings:
          r && r.servings !== "" && r.servings != null && !isNaN(parseFloat(r.servings))
            ? parseFloat(r.servings)
            : "",
        note: String((r && r.note) || "").trim(),
      }))
      .filter((r) => r.recipe || r.slot || r.note);
  } else {
    out.name = String(f.name || "").trim();
    out.notes = String(f.notes || "").trim();
    out.tags = String(f.tagsText || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (d.col === "ingredients") {
      out.category = String(f.category || "").trim();
      out.unit = String(f.unit || "").trim();
      const sp = parseFloat(f.std_price);
      out.std_price =
        String(f.std_price ?? "").trim() === "" || isNaN(sp) || sp <= 0
          ? ""
          : Math.round(sp * 100) / 100;
      ["protein", "carb", "fat"].forEach((k) => {
        const raw = String(f.nutrition[k] ?? "");
        const n = parseFloat(raw);
        out.nutrition[k] = raw.trim() === "" || isNaN(n) || n < 0 ? "" : Math.round(n * 1000) / 1000;
      });
      out.nutrition.micro = (d.formArrays.nutrition_micro || [])
        .map((r) => {
          const a = parseFloat(r && r.amount);
          return {
            name: String((r && r.name) || "").trim(),
            amount:
              r && r.amount !== "" && r.amount != null && isFinite(a) && a >= 0
                ? Math.round(a * 1000) / 1000
                : "",
            unit: String((r && r.unit) || "").trim(),
          };
        })
        .filter((r) => r.name || r.amount !== "");
    } else {
      out.cuisine = String(f.cuisine || "").trim();
      out.servings = parseInt(f.servings, 10) || 1;
      const prep = parseInt(f.prep_min, 10);
      const cook = parseInt(f.cook_min, 10);
      out.time = { prep_min: isNaN(prep) ? 0 : prep, cook_min: isNaN(cook) ? 0 : cook };
      out.reference = String(f.reference || "").trim();
      const groupName = (gid) => (d.formGroups.find((g) => g.id === gid)?.name || "").trim();
      out.ingredients = (d.formArrays.ingredients || [])
        .map((r) => {
          const row = {
            item: String(r.item || "").trim(),
            amount: String(r.amount ?? "").trim(),
            unit: String(r.unit || "").trim(),
            note: String(r.note || "").trim(),
          };
          const group = groupName(r.gid);
          if (group) row.group = group;
          return row;
        })
        .filter((r) => r.item);
      out.steps = (d.formArrays.steps || []).map((s) => String(s).trim()).filter(Boolean);
      out.experiment_log = (d.formArrays.experiment_log || []).map((e) => ({
        date: e.date || P.today(),
        status: e.status || "New",
        note: String(e.note || "").trim(),
        img: e.img || "",
      }));
    }
  }
  out.updated = P.today();
  return out;
}

function openEditor(col, id, fromView) {
  const rec = id ? P.byId(col, id) : null;
  const ed = buildEditorState(col, rec);
  if (fromView && id) ed.returnView = { col, id };
  if (col === "recipes") renderIngOptions();
  else if (isMealTab(col)) renderRecipeOptions();
  P.open("edit", ed, { back: !!fromView });
}

// ---------- dynamic list HTML builders ----------
const ingGroupOrder = (d) => [0, ...d.formGroups.map((g) => g.id)];

function ingRowHtml(item, i, n) {
  return (
    `<div class="li-row ing" data-i="${i}">` +
    `<span class="li-idx">${n}.</span>` +
    `<input class="ing-name" list="ing-options" data-i="${i}" data-k="item" placeholder="Ingredient (type to search)" value="${esc(item.item)}">` +
    `<input class="ing-amt" type="number" step="any" min="0" data-i="${i}" data-k="amount" placeholder="Amount" value="${esc(item.amount)}">` +
    `<select class="ing-unit" data-i="${i}" data-k="unit">${unitOpts(item.unit)}</select>` +
    `<input class="ing-note" data-i="${i}" data-k="note" placeholder="Note (brand, type…)" value="${esc(item.note)}">` +
    `<span class="li-btns"><span class="drag-handle" title="Drag to reorder">⠿</span>` +
    `<button type="button" class="del" data-del-row="ingredients" title="Remove">✕</button></span></div>`
  );
}

function ingNewRowHtml(gid) {
  return (
    `<div class="li-row ing new" data-gid="${gid}">` +
    `<span class="li-idx">·</span>` +
    `<input class="ing-name" list="ing-options" data-k="item" placeholder="Ingredient (type to search)">` +
    `<input class="ing-amt" type="number" step="any" min="0" data-k="amount" placeholder="Amount">` +
    `<select class="ing-unit" data-k="unit">${unitOpts("")}</select>` +
    `<input class="ing-note" data-k="note" placeholder="Note (brand, type…)">` +
    `<span class="li-btns ghost"><button type="button" tabindex="-1">⠿</button>` +
    `<button type="button" tabindex="-1">✕</button></span></div>`
  );
}

function ingGroupHeadHtml(g) {
  return (
    `<div class="ing-group" data-gid="${g.id}">` +
    `<input class="ing-group-name" data-gid="${g.id}" placeholder="Group name (e.g. Marinade)" value="${esc(g.name)}">` +
    `<span class="li-btns"><button type="button" class="del" data-del-group="${g.id}" ` +
    `title="Remove group (its ingredients stay, ungrouped)">✕</button></span></div>`
  );
}

function ingListHtml(d) {
  const order = ingGroupOrder(d);
  const arr = d.formArrays.ingredients;
  arr.sort((a, b) => order.indexOf(a.gid) - order.indexOf(b.gid));
  return order
    .map((gid) => {
      const g = d.formGroups.find((x) => x.id === gid);
      const head = g ? ingGroupHeadHtml(g) : "";
      let n = 0;
      const rows = arr
        .map((item, i) => (item.gid === gid ? ingRowHtml(item, i, ++n) : ""))
        .join("");
      const hideNew = !gid && d.formGroups.length && !n;
      return head + rows + (hideNew ? "" : ingNewRowHtml(gid));
    })
    .join("");
}

function listRowHtml(f, item, i) {
  const delBtn = `<button type="button" class="del" data-del-row="${f}" title="Remove">✕</button>`;
  const btns = `<span class="li-btns"><span class="drag-handle" title="Drag to reorder">⠿</span>${delBtn}</span>`;
  if (f === "experiment_log") {
    return (
      `<div class="li-row" data-i="${i}"><span class="li-idx">${i + 1}.</span>` +
      `<input class="date2" type="date" data-i="${i}" data-k="date" value="${esc(item.date)}">` +
      `<select class="status" data-i="${i}" data-k="status">${selOpts(EXP_STATUSES, item.status)}</select>` +
      `<input class="exp-note" data-i="${i}" data-k="note" placeholder="Note" value="${esc(item.note)}">` +
      `<button type="button" class="img-btn${item.img ? " has" : ""}" data-exp-img="1" ` +
      `title="${item.img ? "View attached image" : "Attach image (max 1)"}">${item.img ? "🖼 View" : "📷"}</button>` +
      btns +
      `</div>`
    );
  }
  if (f === "steps") {
    const rows = Math.max(1, String(item || "").split("\n").length);
    return (
      `<div class="li-row" data-i="${i}"><span class="li-idx">${i + 1}.</span>` +
      `<textarea class="auto" data-i="${i}" data-k="v" placeholder="Step (multi-line supported)" rows="${rows}">${esc(item)}</textarea>` +
      btns +
      `</div>`
    );
  }
  if (f === "nutrition_micro") {
    return (
      `<div class="li-row micro" data-i="${i}"><span class="li-idx">${i + 1}.</span>` +
      `<input class="micro-name" data-i="${i}" data-k="name" placeholder="Nutrient (e.g. Calcium)" value="${esc(item.name)}">` +
      `<input class="micro-amt" type="number" step="any" min="0" data-i="${i}" data-k="amount" placeholder="Amount" value="${esc(item.amount ?? "")}">` +
      `<select class="micro-unit" data-i="${i}" data-k="unit">${microUnitOpts(item.unit)}</select>` +
      btns +
      `</div>`
    );
  }
  return (
    `<div class="li-row meal" data-i="${i}"><span class="li-idx">${i + 1}.</span>` +
    `<select class="meal-slot" data-i="${i}" data-k="slot">${slotOpts(item.slot)}</select>` +
    `<input class="meal-recipe" list="rec-options" data-i="${i}" data-k="recipe" placeholder="Recipe (type to search)" value="${esc(item.recipe)}">` +
    `<input class="meal-serv" type="number" step="any" min="0" data-i="${i}" data-k="servings" placeholder="Servings" value="${esc(item.servings ?? "")}">` +
    `<input class="meal-note" data-i="${i}" data-k="note" placeholder="Note" value="${esc(item.note)}">` +
    btns +
    `</div>`
  );
}

function listPlaceholderHtml(f) {
  const ghost =
    `<span class="li-btns ghost"><button type="button" tabindex="-1">⠿</button>` +
    `<button type="button" tabindex="-1">✕</button></span>`;
  if (f === "experiment_log") {
    return (
      `<div class="li-row new"><span class="li-idx">·</span>` +
      `<input class="date2" type="date" data-k="date" value="${P.today()}">` +
      `<select class="status" data-k="status">${EXP_STATUSES.map((s) => `<option${s === "New" ? " selected" : ""}>${s}</option>`).join("")}</select>` +
      `<input class="exp-note" data-k="note" placeholder="Note">${ghost}</div>`
    );
  }
  if (f === "steps") {
    return (
      `<div class="li-row new"><span class="li-idx">·</span>` +
      `<textarea class="auto" data-k="v" placeholder="Step (multi-line supported)" rows="1"></textarea>${ghost}</div>`
    );
  }
  if (f === "nutrition_micro") {
    return (
      `<div class="li-row micro new"><span class="li-idx">·</span>` +
      `<input class="micro-name" data-k="name" placeholder="Nutrient (e.g. Calcium)">` +
      `<input class="micro-amt" type="number" step="any" min="0" data-k="amount" placeholder="Amount">` +
      `<select class="micro-unit" data-k="unit">${microUnitOpts("")}</select>${ghost}</div>`
    );
  }
  return (
    `<div class="li-row meal new"><span class="li-idx">·</span>` +
    `<select class="meal-slot" data-k="slot">${slotOpts("")}</select>` +
    `<input class="meal-recipe" list="rec-options" data-k="recipe" placeholder="Recipe (type to search)">` +
    `<input class="meal-serv" type="number" step="any" min="0" data-k="servings" placeholder="Servings">` +
    `<input class="meal-note" data-k="note" placeholder="Note">${ghost}</div>`
  );
}

function listHtml(d, f) {
  if (f === "ingredients") return ingListHtml(d);
  return (d.formArrays[f] || []).map((item, i) => listRowHtml(f, item, i)).join("") + listPlaceholderHtml(f);
}

function autogrow(ta) {
  ta.style.height = "auto";
  ta.style.height = ta.scrollHeight + "px";
}

function reindexList(f) {
  const box = P.$("#list-" + f);
  if (!box) return;
  let idx = 0;
  let n = 0;
  for (const el of box.children) {
    if (el.dataset.removing) continue;
    if (f === "ingredients" && el.classList.contains("ing-group")) {
      n = 0;
      continue;
    }
    if (!el.matches(".li-row:not(.new)")) continue;
    el.dataset.i = String(idx);
    el.querySelectorAll("[data-k]").forEach((c) => (c.dataset.i = String(idx)));
    const numEl = el.querySelector(".li-idx");
    if (numEl) numEl.textContent = (f === "ingredients" ? ++n : idx + 1) + ".";
    idx++;
  }
}

function renderListBox(d, f) {
  const box = P.$("#list-" + f);
  if (!box) return;
  box.innerHTML = listHtml(d, f);
  if (f === "steps") box.querySelectorAll("textarea.auto").forEach(autogrow);
}

function promoteRow(d, f, row, el) {
  const arr = d.formArrays[f];
  const gid = f === "ingredients" ? +(row.dataset.gid || 0) : 0;
  const val = (k) => row.querySelector(`[data-k="${k}"]`)?.value ?? "";
  let i = arr.length;
  if (f === "ingredients") {
    const order = ingGroupOrder(d);
    const after = arr.findIndex((r) => order.indexOf(r.gid) > order.indexOf(gid));
    if (after >= 0) i = after;
    arr.splice(i, 0, {
      item: val("item"),
      amount: val("amount"),
      unit: val("unit"),
      note: val("note"),
      gid,
    });
  } else if (f === "experiment_log") {
    arr.push({
      date: val("date") || P.today(),
      status: val("status") || "New",
      note: val("note"),
      img: "",
    });
  } else if (f === "nutrition_micro") {
    arr.push({ name: val("name"), amount: val("amount"), unit: val("unit") });
  } else if (f === "meals") {
    arr.push({
      slot: val("slot"),
      recipe: val("recipe"),
      servings: val("servings"),
      note: val("note"),
    });
  } else {
    arr.push(val("v"));
  }
  row.classList.remove("new");
  delete row.dataset.gid;
  const btns = row.querySelector(".li-btns");
  if (btns) {
    btns.classList.remove("ghost");
    btns.innerHTML =
      `<span class="drag-handle" title="Drag to reorder">⠿</span>` +
      `<button type="button" class="del" data-del-row="${f}" title="Remove">✕</button>`;
  }
  if (f === "experiment_log" && btns) {
    row.insertBefore(
      P.htmlToEl(
        `<button type="button" class="img-btn" data-exp-img="1" title="Attach image (max 1)">📷</button>`,
      ),
      btns,
    );
  }
  const nextPh = P.htmlToEl(f === "ingredients" ? ingNewRowHtml(gid) : listPlaceholderHtml(f));
  row.after(nextPh);
  P.animateIn(nextPh);
  reindexList(f);
  if (f === "ingredients" && el.classList.contains("ing-name")) d.lastIngRow = +row.dataset.i;
}

function addIngGroup(d) {
  const id = Math.max(0, ...d.formGroups.map((g) => g.id)) + 1;
  const g = { id, name: "" };
  d.formGroups.push(g);
  const box = P.$("#list-ingredients");
  if (!box) return;
  if (!d.formArrays.ingredients.some((r) => r.gid === 0)) {
    const emptyPh = box.querySelector('.li-row.new[data-gid="0"]:not([data-removing])');
    if (emptyPh) {
      emptyPh.dataset.removing = "1";
      P.removeAnimated(emptyPh);
    }
  }
  const head = P.htmlToEl(ingGroupHeadHtml(g));
  const ph = P.htmlToEl(ingNewRowHtml(id));
  box.appendChild(head);
  box.appendChild(ph);
  P.animateIn(head);
  P.animateIn(ph);
  head.querySelector(".ing-group-name")?.focus();
}

function delIngGroup(d, gid) {
  const moved = d.formArrays.ingredients.some((r) => r.gid === gid);
  d.formArrays.ingredients.forEach((r) => {
    if (r.gid === gid) r.gid = 0;
  });
  d.formGroups = d.formGroups.filter((g) => g.id !== gid);
  const box = P.$("#list-ingredients");
  if (moved || !box) return renderListBox(d, "ingredients");
  const head = box.querySelector(`.ing-group[data-gid="${gid}"]`);
  const ph = box.querySelector(`.li-row.new[data-gid="${gid}"]:not([data-removing])`);
  if (head) {
    head.dataset.removing = "1";
    P.removeAnimated(head);
  }
  if (ph) {
    ph.dataset.removing = "1";
    P.removeAnimated(ph);
  }
  if (!d.formGroups.length && !box.querySelector('.li-row.new[data-gid="0"]:not([data-removing])')) {
    const basePh = P.htmlToEl(ingNewRowHtml(0));
    box.appendChild(basePh);
    P.animateIn(basePh);
  }
}

function delListRow(d, f, i) {
  if (!d.formArrays[f] || i < 0 || i >= d.formArrays[f].length) return;
  d.formArrays[f].splice(i, 1);
  const box = P.$("#list-" + f);
  const row = box?.querySelectorAll(".li-row:not(.new):not([data-removing])")[i];
  if (!row) return renderListBox(d, f);
  row.dataset.removing = "1";
  reindexList(f);
  P.removeAnimated(row);
  if (
    f === "ingredients" &&
    d.formGroups.length &&
    !d.formArrays.ingredients.some((r) => r.gid === 0)
  ) {
    const emptyPh = box.querySelector('.li-row.new[data-gid="0"]:not([data-removing])');
    if (emptyPh) {
      emptyPh.dataset.removing = "1";
      P.removeAnimated(emptyPh);
    }
  }
}

function regroupFromDom(d, box) {
  let gid = 0;
  const next = [];
  for (const el of box.children) {
    if (el.classList.contains("ing-group") && !el.dataset.removing)
      gid = +el.querySelector("[data-gid]").dataset.gid;
    else if (el.matches(".li-row:not(.new):not([data-removing])")) {
      const r = d.formArrays.ingredients[+el.dataset.i];
      next.push({ ...r, gid });
    }
  }
  d.formArrays.ingredients = next;
}

function syncExpImgBtn(d, i) {
  const box = P.$("#list-experiment_log");
  const row = box?.querySelectorAll(".li-row:not(.new):not([data-removing])")[i];
  const btn = row?.querySelector(".img-btn");
  if (!btn) return renderListBox(d, "experiment_log");
  const has = !!(d.formArrays.experiment_log[i] && d.formArrays.experiment_log[i].img);
  btn.classList.toggle("has", has);
  btn.title = has ? "View attached image" : "Attach image (max 1)";
  btn.textContent = has ? "🖼 View" : "📷";
}

// ---------- editor dialog kind ("edit") ----------
function editHtml(d) {
  const f = d.draft;
  const meal = isMealTab(d.col);
  const tagsRow = P.prop(
    "Tags",
    `<input data-f="tags" type="text" placeholder="comma, separated" value="${esc(f.tagsText)}">`,
    "≣",
  );
  let body = "";
  if (meal) {
    body =
      `<input class="name-input" data-f="date" type="date" aria-label="Date" value="${esc(f.date || P.today())}">` +
      `<h3 class="view-h">Meals <span class="hint">slot · recipe · servings · note</span></h3>` +
      `<div class="li-list" id="list-meals">${listHtml(d, "meals")}</div>`;
  } else if (d.col === "ingredients") {
    body =
      `<div class="props">` +
      P.prop("Category", `<select data-f="category" aria-label="Category">${selOpts(optNames("categories"), f.category)}</select>`, "▾") +
      P.prop("Unit", `<select data-f="unit" aria-label="Unit">${unitOpts(f.unit, ING_UNITS)}</select>`, "▾") +
      P.prop(
        "Standard price",
        `<span class="price-ctrl"><input data-f="std_price" type="number" step="0.01" min="0" value="${esc(f.std_price ?? "")}" placeholder="e.g. 7.00">` +
          `<span class="hint price-unit" id="std-price-unit">${stdPriceUnitLabel(f.unit)}</span></span>`,
        "€",
      ) +
      tagsRow +
      `</div>` +
      `<h3 class="view-h">Nutrition <span class="hint" id="nutr-basis">${nutrBasisLabel({ unit: f.unit })}</span></h3>` +
      `<div class="props">` +
      P.prop("Protein (g)", `<input data-f="nutrition.protein" type="number" step="any" min="0" value="${esc(f.nutrition.protein ?? "")}" placeholder="e.g. 20.5">`, IC.protein) +
      P.prop("Carbs (g)", `<input data-f="nutrition.carb" type="number" step="any" min="0" value="${esc(f.nutrition.carb ?? "")}" placeholder="e.g. 5">`, IC.carb) +
      P.prop("Fat (g)", `<input data-f="nutrition.fat" type="number" step="any" min="0" value="${esc(f.nutrition.fat ?? "")}" placeholder="e.g. 13.5">`, IC.fat) +
      `</div>` +
      `<div class="li-list" id="list-nutrition_micro">${listHtml(d, "nutrition_micro")}</div>` +
      `<h3 class="view-h">Description</h3>` +
      `<textarea class="blk-text" data-f="notes" placeholder="Research findings…">${esc(f.notes)}</textarea>`;
  } else {
    body =
      `<div class="props">` +
      P.prop("Cuisine", `<select data-f="cuisine" aria-label="Cuisine">${selOpts(optNames("cuisines"), f.cuisine)}</select>`, "▾") +
      P.prop("Servings", `<input data-f="servings" type="number" min="1" value="${esc(f.servings)}">`, "#") +
      P.prop("Prep (min)", `<input data-f="prep_min" type="number" min="0" value="${esc(f.prep_min)}">`, IC.prep) +
      P.prop("Cook (min)", `<input data-f="cook_min" type="number" min="0" value="${esc(f.cook_min)}">`, IC.cook) +
      P.prop("Reference", `<input data-f="reference" type="text" inputmode="url" value="${esc(f.reference)}" placeholder="Website or video link">`, "↗") +
      tagsRow +
      `</div>` +
      `<h3 class="view-h">Description</h3>` +
      `<textarea class="blk-text" data-f="notes" placeholder="What is this dish?">${esc(f.notes)}</textarea>` +
      `<h3 class="view-h">Ingredients <span class="hint">type to search your ingredients</span></h3>` +
      `<div class="li-list" id="list-ingredients">${listHtml(d, "ingredients")}</div>` +
      `<button type="button" class="btn ghost add-row" data-add-ing="1">＋ New ingredient</button>` +
      `<button type="button" class="btn ghost add-row" data-add-group="1">＋ Add group</button>` +
      `<h3 class="view-h">Steps</h3>` +
      `<div class="li-list" id="list-steps">${listHtml(d, "steps")}</div>` +
      `<h3 class="view-h">Experiment log</h3>` +
      `<div class="li-list" id="list-experiment_log">${listHtml(d, "experiment_log")}</div>` +
      `<input type="file" id="exp-img-input" accept="image/*" hidden>`;
    queueMicrotask(() => {
      P.modalRoot()
        .querySelectorAll("#list-steps textarea.auto")
        .forEach(autogrow);
    });
  }
  const bar =
    (d.id ? `<button class="btn ghost danger" data-act="delete">Delete</button>` : "") +
    `<button class="btn primary" data-act="save">Save</button>`;
  return P.modalWrap({
    crumb: PAGES[d.col] + " / " + (d.id ? "Edit" : "New"),
    title: meal ? "" : f.name,
    titleId: meal ? "" : "ed-name",
    placeholder: "Untitled",
    body,
    bar,
  });
}

function handleListFieldEdit(e, d, fromChange) {
  const el = e.target;
  if (!fromChange && el.classList.contains("ing-group-name")) {
    const g = d.formGroups.find((x) => x.id === +el.dataset.gid);
    if (g) g.name = el.value;
    return true;
  }
  const row = el.closest(".li-row");
  const box = row?.closest(".li-list");
  if (!row || !box || row.dataset.removing || !el.dataset.k) return false;
  const isDiscrete = el.tagName === "SELECT" || el.type === "date";
  if (fromChange ? !isDiscrete : isDiscrete) return true;
  const f = box.id.slice(5);
  if (row.classList.contains("new")) {
    promoteRow(d, f, row, el);
  } else {
    const i = +row.dataset.i;
    const k = el.dataset.k;
    d.formArrays[f][i] = k === "v" ? el.value : Object.assign({}, d.formArrays[f][i], { [k]: el.value });
  }
  if (el.matches("textarea.auto")) autogrow(el);
  return true;
}

function updateScalarField(el, d) {
  if (el.id === "ed-name") {
    d.draft.name = P.titleText(el);
    return;
  }
  const f = el.dataset.f;
  if (!f) return;
  if (f === "date") {
    d.draft.date = el.value;
    d.draft.name = el.value;
  } else if (f === "tags") {
    d.draft.tagsText = el.value;
  } else if (f.startsWith("nutrition.")) {
    d.draft.nutrition[f.slice("nutrition.".length)] = el.value;
  } else {
    d.draft[f] = el.value;
    if (f === "unit" && d.col === "ingredients") {
      const pu = P.$("#std-price-unit");
      const nb = P.$("#nutr-basis");
      if (pu) pu.textContent = stdPriceUnitLabel(el.value);
      if (nb) nb.textContent = nutrBasisLabel({ unit: el.value });
    }
  }
}

function editInput(e, d) {
  if (handleListFieldEdit(e, d, false)) return;
  updateScalarField(e.target, d);
}

function editChange(e, d) {
  if (e.target.id === "exp-img-input") {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || d.expImgRow == null) return;
    const i = d.expImgRow;
    downscaleImage(file, (dataUrl) => {
      if (d.formArrays.experiment_log[i]) {
        d.formArrays.experiment_log[i].img = dataUrl;
        syncExpImgBtn(d, i);
      }
    });
    return;
  }
  if (handleListFieldEdit(e, d, true)) return;
  updateScalarField(e.target, d);
}

function saveEdit(d) {
  const rec = collectDraft(d);
  if (!rec.name) {
    P.tell(isMealTab(d.col) ? "Date is required." : "Name is required.");
    return;
  }
  if (d.id) {
    const idx = P.state[d.col].findIndex((x) => x.id === d.id);
    if (idx >= 0) {
      if (d.col === "ingredients" || d.col === "recipes")
        propagateRename(d.col, P.state[d.col][idx].name, rec.name);
      P.state[d.col][idx] = rec;
    }
  } else {
    rec.id = nextId(d.col);
    P.state[d.col].push(rec);
  }
  P.reveal(rec.id);
  P.save();
  if (d.col === "ingredients") renderIngOptions();
  else if (d.col === "recipes") renderRecipeOptions();
  if (d.hadSubDialog && d.returnView) P.open("view", { col: d.col, id: rec.id });
  else P.close();
}

function editClick(e, d) {
  const el = e.target;
  if (el.closest('[data-act="save"]')) return saveEdit(d);
  if (el.closest('[data-act="delete"]')) return deleteItem(d.col, d.id);
  if (el.closest("[data-add-ing]")) return openNewIngredient(d);
  if (el.closest("[data-add-group]")) return addIngGroup(d);
  const delGroup = el.closest("[data-del-group]");
  if (delGroup) return delIngGroup(d, +delGroup.dataset.delGroup);
  const delRow = el.closest("[data-del-row]");
  if (delRow) {
    const row = delRow.closest(".li-row");
    if (row) delListRow(d, delRow.dataset.delRow, +row.dataset.i);
    return;
  }
  const imgBtn = el.closest("[data-exp-img]");
  if (imgBtn) {
    const row = imgBtn.closest(".li-row");
    if (!row) return;
    const i = +row.dataset.i;
    const it = d.formArrays.experiment_log[i];
    if (!it) return;
    if (it.img) {
      openImgViewer({
        src: it.img,
        meta: (it.date || "") + " · " + (it.status || "") + " — attached: 1/1",
        readOnly: false,
        editDialog: d,
        rowIdx: i,
      });
    } else {
      d.expImgRow = i;
      P.$("#exp-img-input")?.click();
    }
  }
}

function editDirty(d) {
  return JSON.stringify(collectDraft(d)) !== d.baseline;
}

// ---------- quick new ingredient dialog ("newing") ----------
function openNewIngredient(parentEdit) {
  parentEdit.hadSubDialog = true;
  const cats = optNames("categories");
  const defCat = cats.includes("Other") ? "Other" : cats[0] || "Other";
  P.open(
    "newing",
    { parent: parentEdit, draft: { name: "", category: defCat, unit: "kg", std_price: "" } },
    { back: true },
  );
  P.$("#ni-name")?.focus();
}

function newIngHtml(d) {
  const f = d.draft;
  const body =
    `<div class="props">` +
    P.prop("Category", `<select id="ni-cat" aria-label="Category">${selOpts(optNames("categories"), f.category)}</select>`, "▾") +
    P.prop("Unit", `<select id="ni-unit" aria-label="Unit">${unitOpts(f.unit, ING_UNITS)}</select>`, "▾") +
    P.prop(
      "Standard price",
      `<span class="price-ctrl"><input id="ni-std-price" type="number" step="0.01" min="0" value="${esc(f.std_price)}" placeholder="e.g. 7.00">` +
        `<span class="hint price-unit" id="ni-price-unit">${stdPriceUnitLabel(f.unit)}</span></span>`,
      "€",
    ) +
    `</div>`;
  const bar = `<button class="btn primary" data-act="save">Save</button>`;
  return P.modalWrap({
    crumb: "New ingredient",
    title: f.name,
    titleId: "ni-name",
    placeholder: "Ingredient name",
    body,
    bar,
    size: "sm",
  });
}

function saveNewIngredient(d) {
  const f = d.draft;
  const name = f.name.trim();
  if (!name) return P.tell("Give the ingredient a name first.");
  if (ingByName(name)) return P.tell(`"${name}" already exists in your ingredients.`);
  const rawPrice = parseFloat(f.std_price);
  const std_price = isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice * 100) / 100 : "";
  P.state.ingredients.push({
    id: nextId("ingredients"),
    name,
    category: f.category || "Other",
    unit: f.unit || "",
    std_price,
    nutrition: blankNutrition(),
    notes: "",
    tags: [],
    created: P.today(),
    updated: P.today(),
  });
  P.save();
  renderIngOptions();
  const par = d.parent;
  if (
    par &&
    par.lastIngRow != null &&
    par.formArrays.ingredients[par.lastIngRow] &&
    !par.formArrays.ingredients[par.lastIngRow].item
  ) {
    par.formArrays.ingredients[par.lastIngRow].item = name;
    if (f.unit) par.formArrays.ingredients[par.lastIngRow].unit = f.unit;
    par.lastIngRow = null;
  }
  P.close();
}

function newIngInput(e, d) {
  if (e.target.id === "ni-name") d.draft.name = P.titleText(e.target);
  else if (e.target.id === "ni-std-price") d.draft.std_price = e.target.value;
}

function newIngChange(e, d) {
  if (e.target.id === "ni-cat") d.draft.category = e.target.value;
  else if (e.target.id === "ni-unit") {
    d.draft.unit = e.target.value;
    const pu = P.$("#ni-price-unit");
    if (pu) pu.textContent = stdPriceUnitLabel(e.target.value);
  }
}

function newIngClick(e, d) {
  if (e.target.closest('[data-act="save"]')) saveNewIngredient(d);
}

function newIngDirty(d) {
  return !!(d.draft.name.trim() || String(d.draft.std_price || "").trim());
}

// ---------- focus tracking & drag-to-reorder inside the editor ----------
function bindEditorExtras() {
  P.modalRoot().addEventListener("focusin", (e) => {
    const d = P.dialog();
    if (!d || d.kind !== "edit" || !e.target.classList.contains("ing-name")) return;
    const row = e.target.closest(".li-row:not(.new):not([data-removing])");
    if (row) d.lastIngRow = +row.dataset.i;
  });

  document.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(".drag-handle");
    const d = P.dialog();
    if (!handle || !d || d.kind !== "edit") return;
    const row = handle.closest(".li-row");
    const box = handle.closest(".li-list");
    if (
      !row ||
      !box ||
      row.classList.contains("new") ||
      row.dataset.removing ||
      box.querySelectorAll(".li-row:not(.new):not([data-removing])").length < 2
    )
      return;
    e.preventDefault();
    const f = box.id.replace("list-", "");
    const rows = () => [...box.querySelectorAll(".li-row:not(.new):not([data-removing])")];
    row.classList.add("dragging");
    try {
      handle.setPointerCapture(e.pointerId);
    } catch (err) {}
    const onMove = (ev) => {
      for (const other of rows()) {
        if (other === row) continue;
        const r = other.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        const follows = other.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING;
        if (ev.clientY < mid && follows) box.insertBefore(row, other);
        else if (ev.clientY > mid && !follows) box.insertBefore(row, other.nextSibling);
      }
    };
    const onUp = () => {
      row.classList.remove("dragging");
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      const order = rows().map((r) => (r.dataset.i !== undefined ? +r.dataset.i : -1));
      if (order.includes(-1)) return;
      if (f === "ingredients") {
        regroupFromDom(d, box);
        renderListBox(d, f);
      } else if (!order.every((v, idx) => v === idx)) {
        d.formArrays[f] = order.map((idx) => d.formArrays[f][idx]);
        reindexList(f);
      }
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
  });
}
