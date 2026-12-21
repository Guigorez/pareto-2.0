const handle = document.querySelector("#handle");

function applyTheme() {
  const dark = localStorage.getItem("theme") === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function invoke(action) {
  if (!window.__TAURI_INTERNALS__) return Promise.resolve();
  return window.__TAURI_INTERNALS__.invoke("desktop_tabs", { action });
}

let dragging = false;
let activePointerId = null;
let startScreenX = 0;
let inFlight = false;
let queuedDelta = null;
let rafId = 0;

function flushResize() {
  rafId = 0;
  if (inFlight || queuedDelta === null) return;
  const deltaPx = queuedDelta;
  queuedDelta = null;
  inFlight = true;
  invoke({ type: "resize_split", delta_px: deltaPx })
    .catch(console.error)
    .finally(() => {
      inFlight = false;
      if (queuedDelta !== null && !rafId) {
        rafId = requestAnimationFrame(flushResize);
      }
    });
}

function scheduleResize(deltaPx) {
  queuedDelta = deltaPx;
  if (!inFlight && !rafId) {
    rafId = requestAnimationFrame(flushResize);
  }
}

function endDrag(event) {
  if (!dragging || event.pointerId !== activePointerId) return;
  dragging = false;
  activePointerId = null;
  handle.removeAttribute("data-dragging");
  if (handle.hasPointerCapture(event.pointerId)) {
    handle.releasePointerCapture(event.pointerId);
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  if (queuedDelta !== null && !inFlight) {
    flushResize();
  }
}

handle.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  dragging = true;
  activePointerId = event.pointerId;
  startScreenX = event.screenX;
  queuedDelta = null;
  handle.setAttribute("data-dragging", "");
  handle.setPointerCapture(event.pointerId);

  inFlight = true;
  invoke({ type: "drag_split_start" })
    .catch(console.error)
    .finally(() => {
      inFlight = false;
      if (queuedDelta !== null && !rafId) {
        rafId = requestAnimationFrame(flushResize);
      }
    });
});

handle.addEventListener("pointermove", (event) => {
  if (!dragging || event.pointerId !== activePointerId) return;
  scheduleResize(event.screenX - startScreenX);
});

handle.addEventListener("pointerup", endDrag);
handle.addEventListener("pointercancel", endDrag);

handle.addEventListener("dblclick", () => {
  queuedDelta = null;
  invoke({ type: "reset_split" }).catch(console.error);
});

handle.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    invoke({ type: "step_split", delta_ratio: -0.05 }).catch(console.error);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    invoke({ type: "step_split", delta_ratio: 0.05 }).catch(console.error);
  } else if (event.key === "Home" || event.key === "Enter" || event.key === "0") {
    event.preventDefault();
    invoke({ type: "reset_split" }).catch(console.error);
  }
});

window.addEventListener("storage", (event) => {
  if (!event.key || event.key === "theme") applyTheme();
});

applyTheme();
