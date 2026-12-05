"use strict";
/* While any dialog is open the page behind it cannot scroll (html.modal-open), so iOS has one
   scroll box — the dialog's .dlg-body — instead of three. */
function bindModalOpen() {
  const root = document.documentElement;
  const sync = () => root.classList.toggle("modal-open", !!document.querySelector("dialog[open]"));
  // subtree: the ask dialog is created later, on its first question
  new MutationObserver(sync).observe(document.body, { subtree: true, attributeFilter: ["open"] });
}
/* iOS scrolls the whole web view to keep a focused field above the keyboard and does not
   always scroll it back once the keyboard closes. Under a full-screen sheet that leaves the
   bar pushed off the top and an unpainted strip at the bottom, so put the view back — to
   where the page stood when the sheet opened, not the top: opening a sheet moves focus off
   the tapped row (the page goes inert), and that focusout must not scroll the page away. */
function bindKeyboardReset() {
  const root = document.documentElement;
  const sheetOpen = () => root.classList.contains("modal-open");
  let pageY = 0;
  let wasOpen = sheetOpen();
  new MutationObserver(() => {
    if (sheetOpen() && !wasOpen) pageY = window.scrollY;
    wasOpen = sheetOpen();
  }).observe(root, { attributeFilter: ["class"] });
  const reset = () => {
    if (!sheetOpen()) return;
    if (window.scrollY !== pageY || window.scrollX) window.scrollTo(0, pageY);
  };
  if (window.visualViewport) window.visualViewport.addEventListener("resize", reset);
  // moving to the next field keeps the keyboard up, and iOS must keep that field in view
  const typing = () =>
    document.activeElement?.matches("input, select, textarea, [contenteditable]");
  document.addEventListener("focusout", () => setTimeout(() => typing() || reset(), 50));
}
/* On a phone or tablet, the page top bar (.topbar) and a dialog's bar (.dlg-bar) slide out of
   the way on scroll-down and return on scroll-up. The CSS only moves them under max-width: 1024px
   or coarse touch. Clamping to [0, max] ignores iOS rubber-band bounce at both ends. */
const lastBodyY = new WeakMap();
function stepBarScroll(bar, rawY, max, prevY) {
  if (!bar) return 0;
  const y = max > 0 ? Math.max(0, Math.min(rawY, max)) : Math.max(0, rawY);
  if (y <= 10) {
    bar.classList.remove("bar-hide");
    return y;
  }
  const dy = y - prevY;
  if (dy > 6 && y > 44) bar.classList.add("bar-hide");
  else if (dy < -6) bar.classList.remove("bar-hide");
  return Math.abs(dy) > 6 ? y : prevY;
}
/* Snaptic collapses its own title bar as the page scrolls and sends how far, from 0 (full) to
   1 (compact), as a `webxdc-title-bar` event. From the first event on, the page bar and bottom
   dock follow that progress instead of guessing from the scroll, so both bars move together. */
let hostBarProgress = null;
function bindHostTitleBar() {
  window.addEventListener("webxdc-title-bar", (e) => {
    const progress = Math.max(0, Math.min(Number(e.detail?.progress) || 0, 1));
    const bar = document.querySelector(".topbar");
    if (!bar) return;
    const jump = Math.abs(progress - (hostBarProgress ?? 0)) > 0.25;
    hostBarProgress = progress;
    document.documentElement.classList.add("host-title-bar");
    bar.classList.remove("bar-hide");
    bar.classList.toggle("host-bar-anim", jump);
    bar.classList.toggle("host-bar-hidden", progress === 1);
    bar.style.setProperty("--host-bar", String(progress));
    document.querySelector(".tabs")?.classList.toggle("bar-compact", progress >= 0.5);
  });
}
function bindBarScroll() {
  bindHostTitleBar();
  window.addEventListener(
    "scroll",
    () => {
      if (hostBarProgress !== null) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const bar = document.querySelector(".topbar");
      lastWinY = stepBarScroll(bar, window.scrollY, max, lastWinY);
      document.querySelector(".tabs")?.classList.toggle("bar-compact", !!bar?.classList.contains("bar-hide"));
    },
    { passive: true },
  );
  document.addEventListener(
    "scroll",
    (e) => {
      const el = e.target;
      if (!el?.classList?.contains("dlg-body")) return;
      const max = el.scrollHeight - el.clientHeight;
      const bar = el.querySelector(":scope > .dlg-bar");
      lastBodyY.set(el, stepBarScroll(bar, el.scrollTop, max, lastBodyY.get(el) || 0));
    },
    { capture: true, passive: true },
  );
  // a dialog opens with its bar showing, whatever it was when it last closed
  new MutationObserver((records) => {
    for (const r of records) {
      const body = r.target.querySelector?.(":scope > .dlg-body");
      if (!body) continue;
      body.querySelector(":scope > .dlg-bar")?.classList.remove("bar-hide");
      lastBodyY.set(body, body.scrollTop);
    }
  }).observe(document.body, { subtree: true, attributeFilter: ["open"] });
}
/* On a phone, swiping or dragging a read-only sheet (#detaildlg, #infodlg) down from the top
   (or its action bar) closes it. Ignored while scrolled partway down the page so flicking
   back to the top still scrolls, and while another dialog is stacked above it. */
const DETAIL_SWIPE = {
  lock: 10,
  ratio: 1.2,
  commit: 0.33,
  flick: 0.5,
  minFlick: 36,
  windowMs: 100,
  ms: 220,
};
const touchEl = (e) =>
  e.target instanceof Element ? e.target : e.target?.parentElement || null;
function detailSwipeAllowed(e, dlg, body, busy) {
  const ready = !busy && dlg.open && e.touches.length === 1;
  if (!ready || !matchMedia("(max-width: 760px)").matches) return false;
  if (document.querySelectorAll("dialog[open]").length > 1) return false;
  const el = touchEl(e);
  if (!el || !body.contains(el) || isTyping(el)) return false;
  return !!el.closest(".dlg-bar") || body.scrollTop <= 1;
}
function pushSheetSample(samples, y, now) {
  samples.push({ y, at: now });
  while (samples.length > 2 && now - samples[0].at > DETAIL_SWIPE.windowMs) samples.shift();
}
function sheetSwipeVelocity(samples, now) {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  if (now - last.at > DETAIL_SWIPE.windowMs) return 0;
  let first = samples[0];
  for (let i = samples.length - 2; i >= 0; i--) {
    first = samples[i];
    if (now - first.at >= DETAIL_SWIPE.windowMs) break;
  }
  return (last.y - first.y) / Math.max(1, last.at - first.at);
}
function shouldCloseSheet(d, dlg, cancelled) {
  if (cancelled || d.mode !== "down") return false;
  const h = dlg.clientHeight || window.innerHeight;
  const far = d.dy > DETAIL_SWIPE.commit * h;
  const v = sheetSwipeVelocity(d.samples, Date.now());
  const flick =
    d.dy >= DETAIL_SWIPE.minFlick && d.dy >= d.maxDy - 12 && v > DETAIL_SWIPE.flick;
  return far || flick;
}
function lockSheetMode(d, dx, dy, body, dlg) {
  if (Math.abs(dx) < DETAIL_SWIPE.lock && Math.abs(dy) < DETAIL_SWIPE.lock) return false;
  const down = dy > DETAIL_SWIPE.ratio * Math.abs(dx) && (d.onBar || body.scrollTop <= 1);
  d.mode = down ? "down" : "other";
  if (d.mode === "down" && !reducedMotion()) {
    dlg.classList.add("sheet-drag");
    dlg.style.animation = "none";
    dlg.style.transition = "none";
  }
  return d.mode === "down";
}
function bindSheetSwipe(id) {
  const dlg = document.getElementById(id);
  const body = dlg?.querySelector(":scope > .dlg-body");
  if (!dlg || !body) return;
  let sheetDrag = null;
  let busy = false;
  let timer = 0;

  function resetSheet() {
    clearTimeout(timer);
    timer = 0;
    busy = false;
    dlg.style.transform = "";
    dlg.style.transition = "";
    dlg.style.animation = "";
    dlg.classList.remove("sheet-drag", "sheet-closing");
  }
  function unbind(d) {
    d.el.removeEventListener("touchmove", onMove);
    d.el.removeEventListener("touchend", onDone);
    d.el.removeEventListener("touchcancel", onCancel);
  }
  function finishSheet(close, dy) {
    if (reducedMotion() || (!close && !dy)) {
      if (close && dlg.open) dlg.close();
      resetSheet();
      return;
    }
    busy = true;
    dlg.style.animation = "none";
    dlg.style.transition = `transform ${DETAIL_SWIPE.ms}ms var(--ease)`;
    dlg.style.transform = close ? "translateY(100%)" : "translateY(0px)";
    if (close) dlg.classList.add("sheet-closing");
    timer = setTimeout(() => {
      try {
        if (close && dlg.open) dlg.close();
      } finally {
        resetSheet();
      }
    }, DETAIL_SWIPE.ms);
  }
  function onMove(e) {
    if (!sheetDrag || sheetDrag.mode === "other") return;
    if (e.touches.length !== 1) return onEnd(true);
    const t = e.touches[0];
    const dx = t.clientX - sheetDrag.x;
    const dy = t.clientY - sheetDrag.y;
    pushSheetSample(sheetDrag.samples, t.clientY, Date.now());
    if (!sheetDrag.mode && !lockSheetMode(sheetDrag, dx, dy, body, dlg)) return;
    e.preventDefault();
    const y = Math.max(0, dy);
    sheetDrag.dy = y;
    if (y > sheetDrag.maxDy) sheetDrag.maxDy = y;
    if (!reducedMotion()) dlg.style.transform = `translateY(${y}px)`;
  }
  function onEnd(cancelled) {
    const d = sheetDrag;
    sheetDrag = null;
    if (!d) return;
    unbind(d);
    if (d.mode !== "down") return;
    finishSheet(shouldCloseSheet(d, dlg, cancelled), d.dy);
  }
  const onDone = () => onEnd(false);
  const onCancel = () => onEnd(true);

  dlg.addEventListener(
    "touchstart",
    (e) => {
      if (sheetDrag) onEnd(true);
      if (!detailSwipeAllowed(e, dlg, body, busy)) return;
      const t = e.touches[0];
      const el = touchEl(e);
      sheetDrag = {
        el,
        onBar: !!el.closest(".dlg-bar"),
        x: t.clientX,
        y: t.clientY,
        dy: 0,
        maxDy: 0,
        mode: "",
        samples: [{ y: t.clientY, at: Date.now() }],
      };
      el.addEventListener("touchmove", onMove, { passive: false });
      el.addEventListener("touchend", onDone, { passive: true });
      el.addEventListener("touchcancel", onCancel, { passive: true });
    },
    { passive: true },
  );
  dlg.addEventListener("close", () => {
    if (sheetDrag) {
      unbind(sheetDrag);
      sheetDrag = null;
    }
    resetSheet();
  });
}
function bindDetailSwipe() {
  bindSheetSwipe("detaildlg");
  bindSheetSwipe("infodlg");
}
