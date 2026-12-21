(() => {
  if (!window.__TAURI_INTERNALS__ || window.__paretoPaneTabsInstalled) return;
  window.__paretoPaneTabsInstalled = true;

  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "/desktop-tabs/pane-tabs.css";
  (document.head || document.documentElement)?.append(style);

  let mount;
  let paneName = "left";
  let items = [];
  let active;
  let latestSnapshot;
  let draggedId;
  let dropBefore;
  let status;
  let windowBar;
  let toggleSplitBtn;
  let toggleMaxPaneBtn;
  let windowControls;
  let maximizeBtn;

  const invoke = (action) => window.__TAURI_INTERNALS__.invoke("desktop_tabs", { action });
  const invokeWindow = (command) => window.__TAURI_INTERNALS__.invoke(`plugin:window|${command}`, { label: "main" });
  const syncMaximizeButton = () => invokeWindow("is_maximized").then((maximized) => {
    if (!maximizeBtn) return;
    const label = maximized ? "Restaurar tamanho" : "Maximizar";
    maximizeBtn.dataset.maximized = String(maximized);
    maximizeBtn.title = label;
    maximizeBtn.setAttribute("aria-label", label);
  }).catch(() => {});
  const run = (action) => {
    if (status) status.textContent = "";
    return invoke(action).catch((error) => {
      if (status) status.textContent = "Não foi possível atualizar as abas. Tente novamente.";
      console.error(error);
    });
  };
  const createButton = (label, className, click) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.addEventListener("click", click);
    return button;
  };
  const icon = (paths) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    for (const d of paths) {
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  };

  function headerSlot() {
    return document.querySelector("[data-pareto-pane-tabs]:not(.pareto-pane-tabs-fallback)");
  }

  function ensureWindowBar() {
    const header = mount?.closest("header");
    const sidebarBrand = document.querySelector("[data-pareto-sidebar-brand]");
    if (header) header.setAttribute("data-tauri-drag-region", "");
    if (sidebarBrand) sidebarBrand.setAttribute("data-tauri-drag-region", "");
    const host = header ?? mount;
    if (!host) return;
    if (!header) host.setAttribute("data-tauri-drag-region", "");
    if (windowBar && windowBar.parentElement === host) return;

    if (!windowBar) {
      windowBar = document.createElement("div");
      windowBar.className = "pareto-window-bar";

      const layoutControls = document.createElement("div");
      layoutControls.className = "pareto-layout-controls";
      layoutControls.setAttribute("role", "group");
      layoutControls.setAttribute("aria-label", "Layout da janela");

      toggleMaxPaneBtn = createButton("Maximizar painel em foco", "pareto-layout-btn pareto-max-pane-btn", () => run({ type: "toggle_maximize_pane" }));
      toggleMaxPaneBtn.hidden = true;
      toggleMaxPaneBtn.setAttribute("aria-pressed", "false");
      const expandSvg = icon(["M9.5 2.5h4v4", "M13.5 2.5 9 7", "M6.5 13.5h-4v-4", "M2.5 13.5 7 9"]);
      expandSvg.classList.add("pareto-expand-icon");
      const restoreSvg = icon(["M13.5 6.5h-4v-4", "M9.5 6.5 14 2", "M2.5 9.5h4v4", "M6.5 9.5 2 14"]);
      restoreSvg.classList.add("pareto-restore-pane-icon");
      toggleMaxPaneBtn.append(expandSvg, restoreSvg);

      toggleSplitBtn = createButton("Dividir tela", "pareto-layout-btn", () => run({ type: "toggle_split" }));
      toggleSplitBtn.setAttribute("aria-pressed", "false");
      const splitSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      splitSvg.setAttribute("viewBox", "0 0 16 16");
      splitSvg.setAttribute("aria-hidden", "true");
      splitSvg.setAttribute("fill", "none");
      splitSvg.setAttribute("stroke", "currentColor");
      splitSvg.setAttribute("stroke-linejoin", "round");
      splitSvg.setAttribute("stroke-width", "1.25");
      const rect = document.createElementNS(splitSvg.namespaceURI, "rect");
      rect.setAttribute("x", "2"); rect.setAttribute("y", "3"); rect.setAttribute("width", "12"); rect.setAttribute("height", "10"); rect.setAttribute("rx", "1.5");
      const splitLine = document.createElementNS(splitSvg.namespaceURI, "path");
      splitLine.setAttribute("d", "M8 3v10");
      splitSvg.append(rect, splitLine);
      toggleSplitBtn.append(splitSvg);

      layoutControls.append(toggleMaxPaneBtn, toggleSplitBtn);

      windowControls = document.createElement("div");
      windowControls.className = "pareto-window-controls";
      windowControls.setAttribute("role", "group");
      windowControls.setAttribute("aria-label", "Controles da janela");

      const minBtn = createButton("Minimizar", "pareto-win-min", () => invokeWindow("minimize").catch(console.error));
      minBtn.innerHTML = '<span class="pareto-caption-icon" aria-hidden="true">&#xE921;</span>';

      maximizeBtn = createButton("Maximizar", "pareto-win-max", () => invokeWindow("toggle_maximize").then(syncMaximizeButton).catch(console.error));
      maximizeBtn.innerHTML = '<span class="pareto-caption-icon pareto-maximize-icon" aria-hidden="true">&#xE922;</span><span class="pareto-caption-icon pareto-restore-icon" aria-hidden="true">&#xE923;</span>';

      const closeBtn = createButton("Fechar janela", "pareto-win-close", () => invokeWindow("close").catch(console.error));
      closeBtn.innerHTML = '<span class="pareto-caption-icon" aria-hidden="true">&#xE8BB;</span>';

      windowControls.append(minBtn, maximizeBtn, closeBtn);
      windowBar.append(layoutControls, windowControls);

      window.addEventListener("resize", syncMaximizeButton);
      syncMaximizeButton();
    }

    host.append(windowBar);
  }

  function ensureMount(slot = headerSlot()) {
    if (slot) {
      if (mount?.classList.contains("pareto-pane-tabs-fallback")) mount.remove();
      mount = slot;
    } else if (!mount?.isConnected) {
      // Login and lightweight routes can render without the shared React header.
      mount = document.createElement("div");
      mount.dataset.paretoPaneTabs = "";
      mount.className = "pareto-pane-tabs-fallback";
      document.body?.prepend(mount);
    }
    if (!mount.isConnected || mount.dataset.paneTabsReady) {
      ensureWindowBar();
      return;
    }
    mount.dataset.paneTabsReady = "true";
    mount.hidden = false;
    const nav = document.querySelector('nav[data-pareto-breadcrumb], nav[aria-label="Navegação estrutural"]');
    if (nav) nav.hidden = true;

    const list = document.createElement("div");
    list.className = "pareto-pane-tab-list";
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "Abas deste painel");
    const add = createButton("Nova aba", "pareto-pane-tab-add", () => run({ type: "add", pane: paneName }));
    add.append(icon(["M8 3v10M3 8h10"]));
    status = document.createElement("span");
    status.className = "pareto-pane-tab-status";
    status.setAttribute("role", "status");
    mount.replaceChildren(list, add, status);
    mount._tabList = list;
    mount._addButton = add;
    ensureWindowBar();

    list.addEventListener("wheel", (event) => {
      if (event.deltaX || list.scrollWidth <= list.clientWidth) return;
      event.preventDefault();
      list.scrollLeft += event.deltaY;
    }, { passive: false });
    list.addEventListener("contextmenu", showMenu);
    list.addEventListener("keydown", (event) => {
      if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
      showMenu(event);
    });
    list.addEventListener("dragstart", (event) => {
      const tab = event.target.closest("[data-tab-id]");
      if (!tab) return;
      draggedId = Number(tab.dataset.tabId);
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-pareto-tab", String(draggedId));
      tab.dataset.dragging = "";
    });
    list.addEventListener("dragover", (event) => {
      if (!event.dataTransfer.types.includes("application/x-pareto-tab")) return;
      list.querySelector("[data-drop]")?.removeAttribute("data-drop");
      const row = event.target.closest("[data-tab-id]");
      if (!row) { event.preventDefault(); dropBefore = null; return; }
      const id = Number(row.dataset.tabId);
      if (id === draggedId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const before = event.clientX < row.getBoundingClientRect().left + row.offsetWidth / 2;
      dropBefore = before ? id : items[items.findIndex((item) => item.id === id) + 1]?.id ?? null;
      row.dataset.drop = before ? "before" : "after";
    });
    list.addEventListener("dragleave", (event) => {
      if (!list.contains(event.relatedTarget)) clearDrop();
    });
    list.addEventListener("drop", (event) => {
      const id = draggedId ?? Number(event.dataTransfer.getData("application/x-pareto-tab"));
      if (!id) return;
      event.preventDefault();
      run({ type: "move_tab", id, target_pane: paneName, before: dropBefore ?? null });
      clearDrop();
    });
    list.addEventListener("dragend", clearDrop);
  }

  function clearDrop() {
    mount?._tabList?.querySelectorAll("[data-drop], [data-dragging]").forEach((el) => {
      delete el.dataset.drop;
      delete el.dataset.dragging;
    });
    draggedId = undefined;
    dropBefore = undefined;
  }

  function showMenu(event) {
    const tab = event.target.closest("[data-tab-id]");
    if (!tab) return;
    event.preventDefault();
    const rect = tab.getBoundingClientRect();
    const pointer = event.type === "contextmenu" && (event.clientX || event.clientY);
    run({ type: "tab_menu", id: Number(tab.dataset.tabId), x: pointer ? event.clientX : rect.left, y: rect.bottom });
  }

  function adoptHeaderSlot() {
    const slot = headerSlot();
    if (!mount?.isConnected || (slot && slot !== mount)) {
      ensureMount(slot);
      if (latestSnapshot) render(latestSnapshot);
    }
  }

  function render(snapshot) {
    ensureMount();
    if (!mount?._tabList || !snapshot) return;
    const state = snapshot[snapshot.pane];
    if (!state?.items) return;
    latestSnapshot = snapshot;
    const previousActive = active;
    paneName = snapshot.pane === "right" ? "right" : "left";
    items = state.items;
    active = state.active;
    mount.dataset.pane = paneName;

    const splitActive = snapshot.right != null;
    const isMax = snapshot.maximized_pane != null;
    if (toggleSplitBtn) {
      const splitLabel = splitActive ? "Sair da tela dividida" : "Dividir tela";
      toggleSplitBtn.setAttribute("aria-pressed", String(splitActive));
      toggleSplitBtn.title = splitLabel;
      toggleSplitBtn.setAttribute("aria-label", splitLabel);
    }
    if (toggleMaxPaneBtn) {
      toggleMaxPaneBtn.hidden = !splitActive;
      const maxLabel = isMax ? "Restaurar divisão" : "Maximizar painel em foco";
      toggleMaxPaneBtn.setAttribute("aria-pressed", String(isMax));
      toggleMaxPaneBtn.title = maxLabel;
      toggleMaxPaneBtn.setAttribute("aria-label", maxLabel);
    }
    if (windowControls) {
      windowControls.hidden = splitActive && !isMax && paneName !== "right";
    }
    const adding = snapshot.pending_panes?.includes(paneName) ?? false;
    mount._addButton.disabled = adding;
    mount._addButton.setAttribute("aria-busy", String(adding));
    mount._addButton.title = adding ? "Preparando nova aba" : "Nova aba";
    const list = mount._tabList;
    const focused = document.activeElement;
    const existing = new Map([...list.children].map((node) => [Number(node.dataset.tabId), node]));
    const rows = items.map(({ id, title }) => {
      let row = existing.get(id);
      if (row) existing.delete(id);
      else {
        row = document.createElement("div");
        row.className = "pareto-pane-tab";
        row.dataset.tabId = String(id);
        row.draggable = true;
        const select = createButton("", "pareto-pane-tab-select", () => run({ type: "select", id }));
        const close = createButton("", "pareto-pane-tab-close", (event) => {
          event.stopPropagation();
          run({ type: "close", id });
        });
        close.append(icon(["M4 4l8 8M12 4l-8 8"]));
        row.append(select, close);
      }
      const select = row.firstElementChild;
      select.textContent = title;
      select.title = title;
      select.setAttribute("aria-label", title);
      if (id === active) select.setAttribute("aria-current", "page");
      else select.removeAttribute("aria-current");
      const close = row.lastElementChild;
      close.title = `Fechar aba ${title}`;
      close.setAttribute("aria-label", close.title);
      return row;
    });
    existing.forEach((node) => node.remove());
    rows.forEach((row, index) => {
      if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null);
    });
    const soleTabOnly = items.length === 1 && snapshot.right == null && (snapshot.left?.items?.length ?? 1) === 1;
    rows.forEach((row) => { row.lastElementChild.hidden = soleTabOnly; });
    if (focused?.closest?.(".pareto-pane-tab") && !focused.isConnected) {
      list.querySelector(`[data-tab-id="${active}"] .pareto-pane-tab-select`)?.focus({ preventScroll: true });
    }
    if (active !== previousActive) {
      rows.find(row => Number(row.dataset.tabId) === active)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  window.renderParetoPaneTabs = render;
  window.__paretoPaneTabsReady = () => {
    ensureMount();
    // Breadcrumb stays in the DOM (and remains available for title metadata).
    const nav = document.querySelector('nav[data-pareto-breadcrumb], nav[aria-label="Navegação estrutural"]');
    if (nav) nav.hidden = true;
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", window.__paretoPaneTabsReady, { once: true });
  else window.__paretoPaneTabsReady();
  new MutationObserver(adoptHeaderSlot).observe(document.documentElement, { childList: true, subtree: true });
})();
