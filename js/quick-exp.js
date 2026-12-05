"use strict";
// ---------- quick-add experiment (from the recipe detail popup, no full edit form) ----------
let newExp = null; // { recipeId, img } while the dialog is open
function paintNewExpImg() {
  const box = document.getElementById("ne-img-box");
  box.innerHTML = newExp.img
    ? `<img src="${newExp.img}" alt="experiment image" onclick="viewImg(this.src)">
       <button type="button" class="btn ghost" onclick="pickNewExpImg()">Replace</button>
       <button type="button" class="btn ghost del" onclick="dropNewExpImg()">Remove</button>`
    : `<button type="button" class="btn ghost" onclick="pickNewExpImg()">Attach image</button>`;
}
window.pickNewExpImg = () => document.getElementById("ne-img-input").click();
window.dropNewExpImg = () => {
  newExp.img = "";
  paintNewExpImg();
};
document.getElementById("ne-img-input").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f || !newExp) return;
  downscale(f, (dataUrl) => {
    newExp.img = dataUrl;
    paintNewExpImg();
  });
};
function openNewExperiment() {
  const rec = tab === "recipes" && S.recipes.find((x) => x.id === detailId);
  if (!rec) return;
  const log = rec.experiment_log || [];
  const lastStatus = log.length ? log[log.length - 1].status : "";
  newExp = { recipeId: rec.id, img: "" };
  document.getElementById("ne-title").textContent = `${rec.name || "Untitled"} / New experiment`;
  document.getElementById("ne-date").value = today();
  document.getElementById("ne-status").innerHTML = selOpts(EXP_STATUSES, lastStatus || "New");
  const note = document.getElementById("ne-note");
  note.value = "";
  note.setCustomValidity("");
  paintNewExpImg();
  document.getElementById("newexpdlg").showModal();
  note.focus();
}
function saveNewExperiment() {
  if (!newExp) return;
  const rec = S.recipes.find((x) => x.id === newExp.recipeId);
  const noteEl = document.getElementById("ne-note");
  const note = noteEl.value.trim();
  if (!note && !newExp.img) {
    noteEl.setCustomValidity("Write a note or attach an image.");
    noteEl.reportValidity();
    noteEl.oninput = () => noteEl.setCustomValidity("");
    return;
  }
  if (!rec) {
    tell("This recipe no longer exists — the experiment was not saved.");
    return;
  }
  rec.experiment_log = rec.experiment_log || [];
  rec.experiment_log.push({
    date: document.getElementById("ne-date").value || today(),
    status: document.getElementById("ne-status").value || "New",
    note,
    img: newExp.img,
  });
  rec.updated = today();
  save();
  render();
  newExp = null;
  document.getElementById("newexpdlg").close();
  if (tab === "recipes" && detailId === rec.id) paintDetail(rec);
}
// Closing with a note typed or an image attached asks first, like the edit form.
// Same shape as confirmDiscard: true = it took over the close and asks first.
const confirmDropExp = (e) => {
  const typed = newExp && (document.getElementById("ne-note").value.trim() || newExp.img);
  if (!typed) return false;
  e.preventDefault();
  ask("Discard this experiment?", "Discard", true).then((yes) => {
    if (!yes) return;
    newExp = null;
    document.getElementById("newexpdlg").close();
  });
  return true;
};
const closeNewExp = (e) => confirmDropExp(e) || document.getElementById("newexpdlg").close();
document.getElementById("detail-exp").onclick = openNewExperiment;
document.getElementById("ne-ok").onclick = saveNewExperiment;
document.getElementById("ne-x").onclick = closeNewExp;
document.getElementById("newexpdlg").addEventListener("cancel", confirmDropExp);
document.getElementById("newexpdlg").addEventListener("close", () => (newExp = null));
