"use strict";
// Kitchen Lab — quick-add experiment dialog ("newexp"), opened from a recipe's detail view.
function openNewExperiment(recipeId) {
  const rec = P.byId("recipes", recipeId);
  if (!rec) return;
  const log = rec.experiment_log || [];
  const lastStatus = log.length ? log[log.length - 1].status : "";
  P.open(
    "newexp",
    {
      recipeId: rec.id,
      title: `${rec.name || "Untitled"} / New experiment`,
      hadSubDialog: false,
      draft: { date: P.today(), status: lastStatus || "New", note: "", img: "" },
    },
    { back: true },
  );
  P.$("#ne-note")?.focus();
}

function newExpImgHtml(img) {
  return img
    ? `<img src="${img}" alt="experiment image" data-ne-view-img="1">` +
        `<button type="button" class="btn ghost sm" id="ne-img-replace">Replace</button>` +
        `<button type="button" class="btn ghost danger sm" id="ne-img-drop">Remove</button>`
    : `<button type="button" class="btn ghost sm" id="ne-img-pick">Attach image</button>`;
}

function newExpHtml(d) {
  const f = d.draft;
  const body =
    `<div class="props">` +
    P.prop("Date", `<input id="ne-date" type="date" value="${esc(f.date)}">`, "◷") +
    P.prop("Status", `<select id="ne-status" aria-label="Status">${selOpts(EXP_STATUSES, f.status)}</select>`, "▾") +
    P.prop("Image", `<span id="ne-img-box">${newExpImgHtml(f.img)}</span>`, IC.image) +
    `</div>` +
    `<textarea id="ne-note" class="blk-text" rows="4" placeholder="What did you change, how did it turn out, what to try next?">${esc(f.note)}</textarea>` +
    `<input type="file" id="ne-img-input" accept="image/*" hidden>`;
  const bar = `<button class="btn primary" data-act="save">Save</button>`;
  return P.modalWrap({ crumb: d.title, body, bar, size: "sm" });
}

function saveNewExperiment(d) {
  const rec = P.byId("recipes", d.recipeId);
  const note = d.draft.note.trim();
  if (!note && !d.draft.img) {
    P.tell("Write a note or attach an image.");
    return;
  }
  if (!rec) {
    P.tell("This recipe no longer exists — the experiment was not saved.");
    return;
  }
  rec.experiment_log = rec.experiment_log || [];
  rec.experiment_log.push({
    date: d.draft.date || P.today(),
    status: d.draft.status || "New",
    note,
    img: d.draft.img || "",
  });
  rec.updated = P.today();
  P.save();
  if (d.hadSubDialog) P.open("view", { col: "recipes", id: rec.id });
  else P.close();
}

function newExpClick(e, d) {
  const el = e.target;
  if (el.closest('[data-act="save"]')) return saveNewExperiment(d);
  if (el.closest("#ne-img-pick") || el.closest("#ne-img-replace"))
    return P.$("#ne-img-input")?.click();
  if (el.closest("#ne-img-drop")) {
    d.draft.img = "";
    const box = P.$("#ne-img-box");
    if (box) box.innerHTML = newExpImgHtml("");
    return;
  }
  if (el.closest("[data-ne-view-img]") && d.draft.img)
    openImgViewer({ src: d.draft.img, readOnly: true });
}

function newExpInput(e, d) {
  if (e.target.id === "ne-note") d.draft.note = e.target.value;
}

function newExpChange(e, d) {
  if (e.target.id === "ne-date") d.draft.date = e.target.value;
  else if (e.target.id === "ne-status") d.draft.status = e.target.value;
  else if (e.target.id === "ne-img-input" && e.target.files[0]) {
    const file = e.target.files[0];
    e.target.value = "";
    downscaleImage(file, (dataUrl) => {
      d.draft.img = dataUrl;
      const box = P.$("#ne-img-box");
      if (box) box.innerHTML = newExpImgHtml(dataUrl);
    });
  }
}

function newExpDirty(d) {
  return !!(d.draft.note.trim() || d.draft.img);
}
