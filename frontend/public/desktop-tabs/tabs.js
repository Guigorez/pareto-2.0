const status = document.querySelector("#status");
const toggleSplitBtn = document.querySelector("#toggle-split");
const toggleMaxPaneBtn = document.querySelector("#toggle-maximize-pane");
const maximize = document.querySelector("#window-maximize");

function applyTheme() {
  const dark = localStorage.getItem("theme") === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  if (window.__TAURI_INTERNALS__) run({ type: "theme", dark });
}

function run(action) {
  status.textContent = "";
  return window.__TAURI_INTERNALS__.invoke("desktop_tabs", { action }).catch((error) => {
    window.showParetoTabsError();
    console.error(error);
  });
}

window.showParetoTabsError = () => {
  status.textContent = "Não foi possível atualizar o layout. Tente novamente.";
};

function invokeWindow(command) {
  return window.__TAURI_INTERNALS__.invoke(`plugin:window|${command}`, { label: "main" });
}

async function syncMaximizeButton() {
  const maximized = await invokeWindow("is_maximized");
  const label = maximized ? "Restaurar tamanho" : "Maximizar";
  maximize.dataset.maximized = String(maximized);
  maximize.title = label;
  maximize.setAttribute("aria-label", label);
}

function reportWindowError(error) {
  status.textContent = "Não foi possível atualizar a janela. Tente novamente.";
  console.error(error);
}

window.renderParetoTabs = ({ right, maximized_pane: maximizedPane }) => {
  const splitActive = right != null;
  document.documentElement.dataset.split = String(splitActive);

  const splitLabel = splitActive ? "Sair da tela dividida" : "Dividir tela";
  toggleSplitBtn.setAttribute("aria-pressed", String(splitActive));
  toggleSplitBtn.title = splitLabel;
  toggleSplitBtn.setAttribute("aria-label", splitLabel);

  toggleMaxPaneBtn.hidden = !splitActive;
  const isMax = maximizedPane != null;
  const maxLabel = isMax ? "Restaurar divisão" : "Maximizar painel em foco";
  toggleMaxPaneBtn.setAttribute("aria-pressed", String(isMax));
  toggleMaxPaneBtn.title = maxLabel;
  toggleMaxPaneBtn.setAttribute("aria-label", maxLabel);
};

toggleSplitBtn.onclick = () => run({ type: "toggle_split" });
toggleMaxPaneBtn.onclick = () => run({ type: "toggle_maximize_pane" });

window.addEventListener("storage", (event) => {
  if (!event.key || event.key === "theme") applyTheme();
});

applyTheme();
if (window.__TAURI_INTERNALS__) {
  document.querySelector("#window-minimize").onclick = () => invokeWindow("minimize").catch(reportWindowError);
  document.querySelector("#window-close").onclick = () => invokeWindow("close").catch(reportWindowError);
  maximize.onclick = () => invokeWindow("toggle_maximize").then(syncMaximizeButton).catch(reportWindowError);
  window.addEventListener("resize", () => syncMaximizeButton().catch(reportWindowError));
  syncMaximizeButton().catch(reportWindowError);
  run({ type: "read" });
}
