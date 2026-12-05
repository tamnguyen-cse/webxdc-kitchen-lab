"use strict";
// ---------- dynamic list editor ----------
let formArrays = null;
// Ingredient groups while a recipe editor is open: [{ id, name }]. Rows point at a group by
// `gid` (0 = ungrouped), so renaming or briefly clearing a group's name never merges groups.
let formGroups = [];
const ingGroupOrder = () => [0, ...formGroups.map((g) => g.id)];
function ingRowHtml(item, i, n) {
  const f = "ingredients";
  return `<div class="li-row ing" data-i="${i}">
        <span class="li-idx">${n}.</span>
        <input class="ing-name" list="ing-options" data-i="${i}" data-k="item" placeholder="Ingredient (type to search)" value="${esc(item.item)}">
        <input class="ing-amt" type="number" step="any" min="0" data-i="${i}" data-k="amount" placeholder="Amount" value="${esc(item.amount)}">
        <select class="ing-unit" data-i="${i}" data-k="unit">${unitOpts(item.unit)}</select>
        <input class="ing-note" data-i="${i}" data-k="note" placeholder="Note (brand, type…)" value="${esc(item.note)}">
        <span class="li-btns">
          <span class="drag-handle" title="Drag to reorder">⠿</span>
          <button type="button" class="del" title="Remove" onclick="delList('${f}',+this.closest('.li-row').dataset.i)">✕</button>
        </span>
      </div>`;
}
function ingNewRowHtml(gid) {
  return `<div class="li-row ing new" data-gid="${gid}">
        <span class="li-idx">·</span>
        <input class="ing-name" list="ing-options" data-k="item" placeholder="Ingredient (type to search)">
        <input class="ing-amt" type="number" step="any" min="0" data-k="amount" placeholder="Amount">
        <select class="ing-unit" data-k="unit">${unitOpts("")}</select>
        <input class="ing-note" data-k="note" placeholder="Note (brand, type…)">
        <span class="li-btns ghost">
          <button type="button" tabindex="-1">⠿</button>
          <button type="button" tabindex="-1">✕</button>
        </span>
      </div>`;
}
function ingGroupHeadHtml(g) {
  return `<div class="ing-group" data-gid="${g.id}">
        <input class="ing-group-name" data-gid="${g.id}" placeholder="Group name (e.g. Marinade)" value="${esc(g.name)}">
        <span class="li-btns">
          <button type="button" class="del" title="Remove group (its ingredients stay, ungrouped)" onclick="delIngGroup(${g.id})">✕</button>
        </span>
      </div>`;
}
// Ungrouped rows first, then one block per group: a renamable header, its rows (numbered from 1)
// and its own placeholder row. The array is kept sorted in that order so data-i matches the DOM
// and drag-reorder can read each row's group back from the header above it.
function ingListHtml() {
  const order = ingGroupOrder();
  const arr = formArrays.ingredients;
  arr.sort((a, b) => order.indexOf(a.gid) - order.indexOf(b.gid));
  return order
    .map((gid) => {
      const g = formGroups.find((x) => x.id === gid);
      const head = g ? ingGroupHeadHtml(g) : "";
      let n = 0;
      const rows = arr.map((item, i) => (item.gid === gid ? ingRowHtml(item, i, ++n) : "")).join("");
      const hideNew = !gid && formGroups.length && !n;
      return head + rows + (hideNew ? "" : ingNewRowHtml(gid));
    })
    .join("");
}
window.addIngGroup = () => {
  const id = Math.max(0, ...formGroups.map((g) => g.id)) + 1;
  const g = { id, name: "" };
  formGroups.push(g);
  const box = document.getElementById("list-ingredients");
  if (!box) return renderList("ingredients");
  if (!formArrays.ingredients.some((r) => r.gid === 0)) {
    const emptyPh = box.querySelector('.li-row.new[data-gid="0"]:not([data-removing])');
    if (emptyPh) {
      emptyPh.dataset.removing = "1";
      removeAnimated(emptyPh);
    }
  }
  const head = htmlToEl(ingGroupHeadHtml(g));
  const ph = htmlToEl(ingNewRowHtml(id));
  box.appendChild(head);
  box.appendChild(ph);
  animateIn(head);
  animateIn(ph);
  head.querySelector(".ing-group-name")?.focus();
};
window.renameIngGroup = (gid, v) => {
  const g = formGroups.find((x) => x.id === gid);
  if (g) g.name = v;
};
window.delIngGroup = (gid) => {
  const moved = formArrays.ingredients.some((r) => r.gid === gid);
  formArrays.ingredients.forEach((r) => {
    if (r.gid === gid) r.gid = 0;
  });
  formGroups = formGroups.filter((g) => g.id !== gid);
  const box = document.getElementById("list-ingredients");
  if (moved || !box) return renderList("ingredients");
  const head = box.querySelector(`.ing-group[data-gid="${gid}"]`);
  const ph = box.querySelector(`.li-row.new[data-gid="${gid}"]:not([data-removing])`);
  if (head) {
    head.dataset.removing = "1";
    removeAnimated(head);
  }
  if (ph) {
    ph.dataset.removing = "1";
    removeAnimated(ph);
  }
  if (!formGroups.length && !box.querySelector('.li-row.new[data-gid="0"]:not([data-removing])')) {
    const basePh = htmlToEl(ingNewRowHtml(0));
    box.appendChild(basePh);
    animateIn(basePh);
  }
};
// After a drag: each row takes the group of the nearest header above it.
function regroupFromDom(box) {
  let gid = 0;
  const next = [];
  for (const el of box.children) {
    if (el.classList.contains("ing-group") && !el.dataset.removing)
      gid = +el.querySelector("[data-gid]").dataset.gid;
    else if (el.matches(".li-row:not(.new):not([data-removing])")) {
      const r = formArrays.ingredients[+el.dataset.i];
      next.push({ ...r, gid });
    }
  }
  formArrays.ingredients = next;
}
function listRowHtml(f, item, i) {
  const lb =
    f === "steps"
      ? "Step"
      : f === "nutrition_micro"
        ? "Micro nutrient"
        : f === "meals"
          ? "Meal"
          : "Experiment";
  const delBtn = `<button type="button" class="del" title="Remove" onclick="delList('${f}',+this.closest('.li-row').dataset.i)">✕</button>`;
  if (f === "experiment_log")
    return `<div class="li-row" data-i="${i}">
        <span class="li-idx">${i + 1}.</span>
        <input class="date2" type="date" data-i="${i}" data-k="date" value="${esc(item.date)}">
        <select class="status" data-i="${i}" data-k="status">${selOpts(EXP_STATUSES, item.status)}</select>
        <input class="exp-note" data-i="${i}" data-k="note" placeholder="Note" value="${esc(item.note)}">
        <button type="button" class="img-btn${item.img ? " has" : ""}" title="${item.img ? "View attached image" : "Attach image (max 1)"}" onclick="expImg('${f}',+this.closest('.li-row').dataset.i)">${item.img ? "🖼 View" : "📷"}</button>
        <span class="li-btns">
          <span class="drag-handle" title="Drag to reorder">⠿</span>
          ${delBtn}
        </span>
      </div>`;
  if (f === "steps")
    return `<div class="li-row" data-i="${i}">
        <span class="li-idx">${i + 1}.</span>
        <textarea class="auto" data-i="${i}" data-k="v" placeholder="Step (multi-line supported)" rows="1">${esc(item)}</textarea>
        <span class="li-btns">
          <span class="drag-handle" title="Drag to reorder">⠿</span>
          ${delBtn}
        </span>
      </div>`;
  if (f === "nutrition_micro")
    return `<div class="li-row micro" data-i="${i}">
        <span class="li-idx">${i + 1}.</span>
        <input class="micro-name" data-i="${i}" data-k="name" placeholder="Nutrient (e.g. Calcium)" value="${esc(item.name)}">
        <input class="micro-amt" type="number" step="any" min="0" data-i="${i}" data-k="amount" placeholder="Amount" value="${esc(item.amount ?? "")}">
        <select class="micro-unit" data-i="${i}" data-k="unit">${microUnitOpts(item.unit)}</select>
        <span class="li-btns">
          <span class="drag-handle" title="Drag to reorder">⠿</span>
          ${delBtn}
        </span>
      </div>`;
  if (f === "meals")
    return `<div class="li-row meal" data-i="${i}">
        <span class="li-idx">${i + 1}.</span>
        <select class="meal-slot" data-i="${i}" data-k="slot">${slotOpts(item.slot)}</select>
        <input class="meal-recipe" list="rec-options" data-i="${i}" data-k="recipe" placeholder="Recipe (type to search)" value="${esc(item.recipe)}">
        <input class="meal-serv" type="number" step="any" min="0" data-i="${i}" data-k="servings" placeholder="Servings" value="${esc(item.servings ?? "")}">
        <input class="meal-note" data-i="${i}" data-k="note" placeholder="Note" value="${esc(item.note)}">
        <span class="li-btns">
          <span class="drag-handle" title="Drag to reorder">⠿</span>
          ${delBtn}
        </span>
      </div>`;
  return `<div class="li-row" data-i="${i}">
        <span class="li-idx">${i + 1}.</span>
        <input data-i="${i}" data-k="v" placeholder="${esc(lb)}" value="${esc(item)}">
        <span class="li-btns">
          <span class="drag-handle" title="Drag to reorder">⠿</span>
          ${delBtn}
        </span>
      </div>`;
}
// trailing placeholder row: no index, no buttons — promotes to a real row in place on first input
function listPlaceholderHtml(f) {
  const lb =
    f === "steps"
      ? "Step"
      : f === "nutrition_micro"
        ? "Micro nutrient"
        : f === "meals"
          ? "Meal"
          : "Experiment";
  if (f === "experiment_log")
    return `<div class="li-row new">
        <span class="li-idx">·</span>
        <input class="date2" type="date" data-k="date" value="${today()}">
        <select class="status" data-k="status">${EXP_STATUSES.map((s) => `<option${s === "New" ? " selected" : ""}>${s}</option>`).join("")}</select>
        <input class="exp-note" data-k="note" placeholder="Note">
        <span class="li-btns ghost">
          <button type="button" tabindex="-1">⠿</button>
          <button type="button" tabindex="-1">✕</button>
        </span>
      </div>`;
  if (f === "steps")
    return `<div class="li-row new">
        <span class="li-idx">·</span>
        <textarea class="auto" data-k="v" placeholder="Step (multi-line supported)" rows="1"></textarea>
        <span class="li-btns ghost">
          <button type="button" tabindex="-1">⠿</button>
          <button type="button" tabindex="-1">✕</button>
        </span>
      </div>`;
  if (f === "nutrition_micro")
    return `<div class="li-row micro new">
        <span class="li-idx">·</span>
        <input class="micro-name" data-k="name" placeholder="Nutrient (e.g. Calcium)">
        <input class="micro-amt" type="number" step="any" min="0" data-k="amount" placeholder="Amount">
        <select class="micro-unit" data-k="unit">${microUnitOpts("")}</select>
        <span class="li-btns ghost">
          <button type="button" tabindex="-1">⠿</button>
          <button type="button" tabindex="-1">✕</button>
        </span>
      </div>`;
  if (f === "meals")
    return `<div class="li-row meal new">
        <span class="li-idx">·</span>
        <select class="meal-slot" data-k="slot">${slotOpts("")}</select>
        <input class="meal-recipe" list="rec-options" data-k="recipe" placeholder="Recipe (type to search)">
        <input class="meal-serv" type="number" step="any" min="0" data-k="servings" placeholder="Servings">
        <input class="meal-note" data-k="note" placeholder="Note">
        <span class="li-btns ghost">
          <button type="button" tabindex="-1">⠿</button>
          <button type="button" tabindex="-1">✕</button>
        </span>
      </div>`;
  return `<div class="li-row new">
        <span class="li-idx">·</span>
        <input data-k="v" placeholder="Add ${esc(lb.toLowerCase())}…">
        <span class="li-btns ghost">
          <button type="button" tabindex="-1">⠿</button>
          <button type="button" tabindex="-1">✕</button>
        </span>
      </div>`;
}
// Rows + trailing placeholder for every list editor except ingredients (ingListHtml).
function listHtml(f, arr) {
  return arr.map((item, i) => listRowHtml(f, item, i)).join("") + listPlaceholderHtml(f);
}
function reindexList(f) {
  const box = document.getElementById("list-" + f);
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
function renderList(f) {
  const box = document.getElementById("list-" + f);
  if (!box) return;
  box.innerHTML = f === "ingredients" ? ingListHtml() : listHtml(f, formArrays[f]);
  if (f === "steps") box.querySelectorAll("textarea.auto").forEach(autogrow);
}
// Promote a trailing placeholder row in place so typing keeps focus, selection, and IME intact,
// then insert a fresh placeholder row directly after it with a subtle entrance.
function promoteRow(f, row, el) {
  const arr = formArrays[f];
  const gid = f === "ingredients" ? +(row.dataset.gid || 0) : 0;
  const val = (k) => row.querySelector(`[data-k="${k}"]`)?.value ?? "";
  let i = arr.length;
  if (f === "ingredients") {
    const order = ingGroupOrder();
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
      date: val("date") || today(),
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
      '<span class="drag-handle" title="Drag to reorder">⠿</span>' +
      `<button type="button" class="del" title="Remove" onclick="delList('${f}',+this.closest('.li-row').dataset.i)">✕</button>`;
  }
  if (f === "experiment_log" && btns) {
    row.insertBefore(
      htmlToEl(
        `<button type="button" class="img-btn" title="Attach image (max 1)" onclick="expImg('${f}',+this.closest('.li-row').dataset.i)">📷</button>`,
      ),
      btns,
    );
  }
  const nextPh = htmlToEl(f === "ingredients" ? ingNewRowHtml(gid) : listPlaceholderHtml(f));
  row.after(nextPh);
  animateIn(nextPh);
  reindexList(f);
  if (f === "ingredients" && el.classList.contains("ing-name"))
    window.__lastIngRow = +row.dataset.i;
}
function onListEdit(e, fromChange) {
  const el = e.target;
  if (!fromChange && el.classList.contains("ing-group-name")) {
    renameIngGroup(+el.dataset.gid, el.value);
    return;
  }
  const isDiscrete = el.tagName === "SELECT" || el.type === "date";
  if (fromChange ? !isDiscrete : isDiscrete) return;
  const row = el.closest(".li-row");
  const box = row?.closest(".li-list");
  if (!row || !box || row.dataset.removing || !el.dataset.k) return;
  const f = box.id.slice(5);
  if (row.classList.contains("new")) promoteRow(f, row, el);
  else updList(f, +row.dataset.i, el.dataset.k, el.value);
  if (el.matches("textarea.auto")) autogrow(el);
}
const dlgForm = document.getElementById("dlg-form");
dlgForm.addEventListener("input", (e) => onListEdit(e, false));
dlgForm.addEventListener("change", (e) => onListEdit(e, true));
dlgForm.addEventListener("focusin", (e) => {
  if (!e.target.classList.contains("ing-name")) return;
  const row = e.target.closest(".li-row:not(.new):not([data-removing])");
  if (row) window.__lastIngRow = +row.dataset.i;
});
window.autogrow = (ta) => {
  ta.style.height = "auto";
  ta.style.height = ta.scrollHeight + "px";
};
window.moveList = (f, i, d) => {
  const a = formArrays[f],
    j = i + d;
  if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]];
  renderList(f);
};
// ---------- drag to reorder list rows (hold handle, move, release) ----------
document.addEventListener("pointerdown", (e) => {
  const handle = e.target.closest(".drag-handle");
  if (!handle) return;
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
      regroupFromDom(box);
      renderList(f);
    } else if (!order.every((v, i) => v === i)) {
      formArrays[f] = order.map((i) => formArrays[f][i]);
      reindexList(f);
    }
  };
  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerup", onUp);
  document.addEventListener("pointercancel", onUp);
});
