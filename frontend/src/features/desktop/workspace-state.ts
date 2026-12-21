export type Pane = "left" | "right";
export type Tab = { id: number; pane: Pane; history: string[]; index: number };
export type WorkspaceState = {
  tabs: Tab[];
  active: Record<Pane, number | null>;
  focused: Pane;
  maximized: Pane | null;
  nextId: number;
};

/** Intentional desktop entrance: the Aurora hub, not the sales dashboard. */
export const HOME = "/home";
export const otherPane = (pane: Pane): Pane => pane === "left" ? "right" : "left";

export type DesktopShellState =
  | "loading"
  | "missing-company"
  | "api-unreachable"
  | "resolving-access"
  | "ready";

/**
 * Nothing mounts until identity, company and (for regular users) permissions
 * are resolved. A settled user without a company is reported as its own state
 * instead of an endless entrance — but only when the API actually answered:
 * a failed request must never be described as "no company".
 */
export function desktopShellState(input: {
  isLoading: boolean;
  hasUser: boolean;
  companyResolved: boolean;
  activeCompanySlug: string;
  companiesError: string | null;
  isSuperuser: boolean;
  accessLoading: boolean;
}): DesktopShellState {
  if (input.isLoading || !input.hasUser || !input.companyResolved) return "loading";
  if (!input.activeCompanySlug) {
    return input.companiesError ? "api-unreachable" : "missing-company";
  }
  if (!input.isSuperuser && input.accessLoading) return "resolving-access";
  return "ready";
}
export const tabHref = (tab: Tab) => tab.history[tab.index];

export type WorkspaceAction =
  | { type: "add"; pane: Pane; href?: string; split?: boolean }
  | { type: "reset"; href?: string }
  | { type: "select" | "close" | "split-tab"; id: number }
  | { type: "focus"; pane: Pane }
  | { type: "toggle-split" | "toggle-maximize" | "swap" }
  | { type: "move"; id: number; pane: Pane; before?: number }
  | { type: "navigate"; id: number; href: string; replace?: boolean }
  | { type: "history"; id: number; offset: number };

export function initialWorkspace(href: string): WorkspaceState {
  return { tabs: [{ id: 1, pane: "left", history: [href], index: 0 }],
    active: { left: 1, right: null }, focused: "left", maximized: null, nextId: 2 };
}

function select(state: WorkspaceState, tab: Tab): WorkspaceState {
  if (state.active[tab.pane] === tab.id && state.focused === tab.pane) return state;
  return { ...state, active: { ...state.active, [tab.pane]: tab.id }, focused: tab.pane,
    maximized: state.maximized ? tab.pane : null };
}

function settle(state: WorkspaceState): WorkspaceState {
  const first = (pane: Pane) => state.tabs.find(tab => tab.pane === pane)?.id ?? null;
  const valid = (pane: Pane) => state.tabs.some(tab => tab.pane === pane && tab.id === state.active[pane]);
  const left = valid("left") ? state.active.left : first("left");
  const right = valid("right") ? state.active.right : first("right");
  if (left === null) {
    return { ...state, tabs: state.tabs.map(tab => ({ ...tab, pane: "left" })),
      active: { left: right, right: null }, focused: "left", maximized: null };
  }
  if (right === null) {
    return { ...state, active: { left, right: null }, focused: "left", maximized: null };
  }
  return { ...state, active: { left, right } };
}

export function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  switch (action.type) {
    case "add": {
      const pane = action.split ? otherPane(action.pane) : action.pane;
      const tab: Tab = { id: state.nextId, pane, history: [action.href ?? HOME], index: 0 };
      return select({ ...state, tabs: [...state.tabs, tab], nextId: tab.id + 1, maximized: action.split ? null : state.maximized }, tab);
    }
    case "select": {
      const tab = state.tabs.find(item => item.id === action.id);
      return tab ? select(state, tab) : state;
    }
    case "focus":
      return state.active[action.pane] && state.focused !== action.pane
        ? { ...state, focused: action.pane } : state;
    case "reset":
      // Used when the active company changes: never carry tabs, pane layout or
      // history from the previous company into the new one.
      return initialWorkspace(action.href ?? HOME);
    case "close":
      return state.tabs.length > 1 ? settle({ ...state, tabs: state.tabs.filter(tab => tab.id !== action.id) }) : state;
    case "toggle-split": {
      if (!state.active.right) return workspaceReducer(state, { type: "add", pane: "left", split: true });
      return { ...state, tabs: state.tabs.map(tab => ({ ...tab, pane: "left" })),
        active: { left: state.active[state.focused], right: null }, focused: "left", maximized: null };
    }
    case "toggle-maximize":
      return state.active.right ? { ...state, maximized: state.maximized ? null : state.focused } : state;
    case "swap":
      return state.active.right ? { ...state, tabs: state.tabs.map(tab => ({ ...tab, pane: otherPane(tab.pane) })),
        active: { left: state.active.right, right: state.active.left }, focused: otherPane(state.focused),
        maximized: state.maximized ? otherPane(state.maximized) : null } : state;
    case "split-tab": {
      const tab = state.tabs.find(item => item.id === action.id);
      if (!tab || !state.tabs.some(item => item.pane === tab.pane && item.id !== tab.id)) return state;
      return workspaceReducer({ ...state, maximized: null }, { type: "move", id: tab.id, pane: otherPane(tab.pane) });
    }
    case "move": {
      const tab = state.tabs.find(item => item.id === action.id);
      if (!tab || action.before === tab.id) return state;
      const moved = { ...tab, pane: action.pane };
      const tabs = state.tabs.filter(item => item.id !== tab.id);
      const position = tabs.findIndex(item => item.id === action.before && item.pane === action.pane);
      tabs.splice(position === -1 ? tabs.length : position, 0, moved);
      const next = { ...state, tabs };
      return tab.pane === moved.pane ? next : settle(select(next, moved));
    }
    case "navigate":
      return { ...state, tabs: state.tabs.map(tab => {
        if (tab.id !== action.id || tabHref(tab) === action.href) return tab;
        const history = action.replace
          ? tab.history.map((href, index) => index === tab.index ? action.href : href)
          : [...tab.history.slice(0, tab.index + 1), action.href];
        return { ...tab, history, index: action.replace ? tab.index : history.length - 1 };
      }) };
    case "history":
      return { ...state, tabs: state.tabs.map(tab => tab.id === action.id
        ? { ...tab, index: Math.min(tab.history.length - 1, Math.max(0, tab.index + action.offset)) } : tab) };
  }
}
