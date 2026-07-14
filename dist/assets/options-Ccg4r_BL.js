import { r as reactExports, s as sendMessage, j as jsxRuntimeExports, a as clsx, u as useAuth, S as Spinner, B as Button, b as createRoot } from './Spinner-DYEzxAe2.js';
import { C as Card, a as CardHeader } from './Card-CR_Ud9uO.js';

const scriptRel = 'modulepreload';const assetsURL = function(dep) { return "/"+dep };const seen = {};const __vitePreload = function preload(baseModule, deps, importerUrl) {
  let promise = Promise.resolve();
  if (true && deps && deps.length > 0) {
    document.getElementsByTagName("link");
    const cspNonceMeta = document.querySelector(
      "meta[property=csp-nonce]"
    );
    const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
    promise = Promise.allSettled(
      deps.map((dep) => {
        dep = assetsURL(dep);
        if (dep in seen) return;
        seen[dep] = true;
        const isCss = dep.endsWith(".css");
        const cssSelector = isCss ? '[rel="stylesheet"]' : "";
        if (document.querySelector(`link[href="${dep}"]${cssSelector}`)) {
          return;
        }
        const link = document.createElement("link");
        link.rel = isCss ? "stylesheet" : scriptRel;
        if (!isCss) {
          link.as = "script";
        }
        link.crossOrigin = "";
        link.href = dep;
        if (cspNonce) {
          link.setAttribute("nonce", cspNonce);
        }
        document.head.appendChild(link);
        if (isCss) {
          return new Promise((res, rej) => {
            link.addEventListener("load", res);
            link.addEventListener(
              "error",
              () => rej(new Error(`Unable to preload CSS for ${dep}`))
            );
          });
        }
      })
    );
  }
  function handlePreloadError(err) {
    const e = new Event("vite:preloadError", {
      cancelable: true
    });
    e.payload = err;
    window.dispatchEvent(e);
    if (!e.defaultPrevented) {
      throw err;
    }
  }
  return promise.then((res) => {
    for (const item of res || []) {
      if (item.status !== "rejected") continue;
      handlePreloadError(item.reason);
    }
    return baseModule().catch(handlePreloadError);
  });
};

function useSettings() {
  const [settings, setSettings] = reactExports.useState(null);
  const [loading, setLoading] = reactExports.useState(true);
  const [error, setError] = reactExports.useState(null);
  const load = reactExports.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await sendMessage({ type: "GET_SETTINGS" });
      setSettings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);
  reactExports.useEffect(() => {
    load();
  }, [load]);
  const updateSettings = reactExports.useCallback(async (partial) => {
    const updated = await sendMessage({
      type: "UPDATE_SETTINGS",
      payload: partial
    });
    setSettings(updated);
  }, []);
  return { settings, loading, error, updateSettings, reload: load };
}

const Input = ({
  label,
  error,
  hint,
  icon,
  className,
  id,
  ...props
}) => {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "w-full", children: [
    label && /* @__PURE__ */ jsxRuntimeExports.jsx(
      "label",
      {
        htmlFor: inputId,
        className: "mb-1.5 block text-xs font-medium text-surface-300",
        children: label
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
      icon && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute inset-y-0 left-3 flex items-center text-surface-400", children: icon }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "input",
        {
          id: inputId,
          className: clsx(
            "w-full rounded-lg border bg-surface-800 px-3 py-2 text-sm text-surface-100 placeholder-surface-500",
            "transition-colors duration-150",
            "focus:border-green-primary focus:outline-none focus:ring-1 focus:ring-green-primary",
            error ? "border-red-500" : "border-surface-700",
            icon && "pl-9",
            className
          ),
          ...props
        }
      )
    ] }),
    error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-red-400", children: error }),
    hint && !error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-surface-500", children: hint })
  ] });
};
const Select = ({
  label,
  error,
  hint,
  children,
  className,
  id,
  ...props
}) => {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, "-");
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "w-full", children: [
    label && /* @__PURE__ */ jsxRuntimeExports.jsx(
      "label",
      {
        htmlFor: selectId,
        className: "mb-1.5 block text-xs font-medium text-surface-300",
        children: label
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      "select",
      {
        id: selectId,
        className: clsx(
          "w-full rounded-lg border bg-surface-800 px-3 py-2 text-sm text-surface-100",
          "transition-colors duration-150",
          "focus:border-green-primary focus:outline-none focus:ring-1 focus:ring-green-primary",
          error ? "border-red-500" : "border-surface-700",
          className
        ),
        ...props,
        children
      }
    ),
    error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-red-400", children: error }),
    hint && !error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-surface-500", children: hint })
  ] });
};
const Toggle = ({ checked, onChange, label, disabled }) => /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: clsx("flex items-center gap-3", disabled && "opacity-50"), children: [
  /* @__PURE__ */ jsxRuntimeExports.jsx(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": checked,
      onClick: () => !disabled && onChange(!checked),
      className: clsx(
        "relative h-5 w-9 rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-primary",
        checked ? "bg-green-primary" : "bg-surface-700",
        disabled && "cursor-not-allowed"
      ),
      children: /* @__PURE__ */ jsxRuntimeExports.jsx(
        "span",
        {
          className: clsx(
            "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200",
            checked ? "left-4" : "left-0.5"
          )
        }
      )
    }
  ),
  label && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-surface-200", children: label })
] });

const OptionsApp = () => {
  const [activeTab, setActiveTab] = reactExports.useState("github");
  const { auth, isAuthenticated, loading: authLoading, startAuth, logout } = useAuth();
  const { settings, loading: settingsLoading, updateSettings } = useSettings();
  const [saved, setSaved] = reactExports.useState(false);
  const isLoading = authLoading || settingsLoading;
  const handleSave = async (partial) => {
    await updateSettings(partial);
    setSaved(true);
    setTimeout(() => setSaved(false), 2e3);
  };
  if (isLoading) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex min-h-screen items-center justify-center bg-surface-950", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Spinner, { size: "lg" }) });
  }
  const tabs = [
    { id: "github", label: "GitHub", icon: "🐙" },
    { id: "reminders", label: "Reminders", icon: "🔔" },
    { id: "goals", label: "Goals", icon: "🎯" },
    { id: "ai", label: "AI Features", icon: "🤖" },
    { id: "notifications", label: "Notifications", icon: "📢" },
    { id: "about", label: "About", icon: "ℹ️" }
  ];
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-h-screen bg-surface-950 text-surface-100", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-4xl px-6 py-8", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-8 flex items-center gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-3xl", children: "🟢" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-2xl font-bold text-surface-100", children: "GreenDots Settings" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-surface-400", children: "Manage your coding tracker preferences" })
      ] }),
      saved && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "ml-auto rounded-lg bg-green-primary/10 px-3 py-1.5 text-xs text-green-primary", children: "✓ Saved" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("nav", { className: "w-48 shrink-0", children: /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "space-y-1", children: tabs.map((tab) => /* @__PURE__ */ jsxRuntimeExports.jsx("li", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          onClick: () => setActiveTab(tab.id),
          className: `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${activeTab === tab.id ? "bg-green-primary/10 text-green-primary" : "text-surface-400 hover:bg-surface-800 hover:text-surface-100"}`,
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: tab.icon }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: tab.label })
          ]
        }
      ) }, tab.id)) }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex-1", children: [
        activeTab === "github" && /* @__PURE__ */ jsxRuntimeExports.jsx(
          GitHubTab,
          {
            auth,
            isAuthenticated,
            settings,
            onStartAuth: startAuth,
            onLogout: logout,
            onSave: handleSave
          }
        ),
        activeTab === "reminders" && settings && /* @__PURE__ */ jsxRuntimeExports.jsx(RemindersTab, { settings, onSave: handleSave }),
        activeTab === "goals" && settings && /* @__PURE__ */ jsxRuntimeExports.jsx(GoalsTab, { settings, onSave: handleSave }),
        activeTab === "ai" && settings && /* @__PURE__ */ jsxRuntimeExports.jsx(AITab, { settings, onSave: handleSave }),
        activeTab === "notifications" && settings && /* @__PURE__ */ jsxRuntimeExports.jsx(NotificationsTab, { settings, onSave: handleSave }),
        activeTab === "about" && /* @__PURE__ */ jsxRuntimeExports.jsx(AboutTab, {})
      ] })
    ] })
  ] }) });
};
const GitHubTab = ({
  auth,
  isAuthenticated,
  settings,
  onLogout,
  onSave
}) => {
  const [repos, setRepos] = reactExports.useState([]);
  const [loadingRepos, setLoadingRepos] = reactExports.useState(false);
  const [rootFolder, setRootFolder] = reactExports.useState(settings?.github.rootFolder ?? "DSA-Solutions");
  const [autoPush, setAutoPush] = reactExports.useState(settings?.github.autoPush ?? true);
  const [authError, setAuthError] = reactExports.useState(null);
  const [authLoading, setAuthLoading] = reactExports.useState(false);
  reactExports.useEffect(() => {
    setRootFolder(settings?.github.rootFolder ?? "DSA-Solutions");
    setAutoPush(settings?.github.autoPush ?? true);
  }, [settings]);
  const loadRepos = async () => {
    if (!auth) return;
    setLoadingRepos(true);
    try {
      const { fetchUserRepos } = await __vitePreload(async () => { const { fetchUserRepos } = await import('./auth-AVWv9g7n.js').then(n => n.f);return { fetchUserRepos }},true?[]:void 0);
      const data = await fetchUserRepos(auth.accessToken);
      setRepos(data);
    } finally {
      setLoadingRepos(false);
    }
  };
  const handleAuth = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const { startGitHubAuth } = await __vitePreload(async () => { const { startGitHubAuth } = await import('./auth-AVWv9g7n.js').then(n => n.f);return { startGitHubAuth }},true?[]:void 0);
      await startGitHubAuth();
      window.location.reload();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
      setAuthLoading(false);
    }
  };
  const handleSave = () => {
    const base = settings?.github ?? { rootFolder: "DSA-Solutions", autoPush: true, syncIntervalMinutes: 0 };
    onSave({ github: { ...base, rootFolder, autoPush } });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(CardHeader, { title: "GitHub Account", icon: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "🐙" }) }),
      isAuthenticated && auth ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3 rounded-lg bg-surface-800 px-4 py-3", children: [
          auth.avatarUrl && /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: auth.avatarUrl, alt: auth.username, className: "h-10 w-10 rounded-full" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-medium text-surface-100", children: auth.displayName }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-surface-400", children: [
              "@",
              auth.username
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "ml-auto", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-full bg-green-primary/10 px-2 py-0.5 text-xs text-green-primary", children: "✓ Connected" }) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "danger", size: "sm", onClick: onLogout, children: "Disconnect GitHub" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            Button,
            {
              variant: "secondary",
              size: "sm",
              onClick: async () => {
                await onLogout();
                await handleAuth();
              },
              loading: authLoading,
              children: "Switch Account"
            }
          )
        ] })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-surface-400", children: "Connect your GitHub account to automatically push solutions to your repository." }),
        authError && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400", children: [
          "❌ ",
          authError
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "primary", onClick: handleAuth, loading: authLoading, children: authLoading ? "Opening GitHub…" : "🐙 Connect GitHub" })
      ] })
    ] }),
    isAuthenticated && /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(CardHeader, { title: "Repository", icon: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "📁" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "secondary", size: "sm", onClick: loadRepos, loading: loadingRepos, children: repos.length > 0 ? "Refresh Repos" : "Load Repositories" }),
        repos.length > 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs(
          Select,
          {
            label: "Repository",
            value: settings?.github.repoFullName ?? "",
            onChange: (e) => {
              const base = settings?.github ?? { rootFolder: "DSA-Solutions", autoPush: true, syncIntervalMinutes: 0 };
              void onSave({ github: { ...base, repoFullName: e.target.value } });
            },
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "", children: "Select a repository…" }),
              repos.map((r) => /* @__PURE__ */ jsxRuntimeExports.jsxs("option", { value: r.fullName, children: [
                r.fullName,
                " ",
                r.isPrivate ? "🔒" : ""
              ] }, r.fullName))
            ]
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          Input,
          {
            label: "Root Folder",
            value: rootFolder,
            onChange: (e) => setRootFolder(e.target.value),
            hint: "Solutions will be placed under this folder in your repo"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          Toggle,
          {
            checked: autoPush,
            onChange: setAutoPush,
            label: "Auto-push on accepted submission"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "primary", size: "sm", onClick: handleSave, children: "Save GitHub Settings" })
      ] })
    ] })
  ] });
};
const RemindersTab = ({
  settings,
  onSave
}) => {
  const [enabled, setEnabled] = reactExports.useState(settings.reminders.enabled);
  const [time, setTime] = reactExports.useState(settings.reminders.time);
  const [weekendEnabled, setWeekendEnabled] = reactExports.useState(settings.reminders.weekendEnabled);
  const [snooze, setSnooze] = reactExports.useState(settings.reminders.snoozeDurationMinutes);
  const handleSave = () => {
    onSave({ reminders: { enabled, time, weekendEnabled, snoozeDurationMinutes: snooze } });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(CardHeader, { title: "Daily Reminders", subtitle: "Get notified if you haven't solved today", icon: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "🔔" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Toggle, { checked: enabled, onChange: setEnabled, label: "Enable daily reminders" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: !enabled ? "pointer-events-none opacity-50" : "", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          Input,
          {
            label: "Reminder Time",
            type: "time",
            value: time,
            onChange: (e) => setTime(e.target.value)
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
          Toggle,
          {
            checked: weekendEnabled,
            onChange: setWeekendEnabled,
            label: "Send reminders on weekends"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(
          Select,
          {
            label: "Snooze Duration",
            value: snooze,
            onChange: (e) => setSnooze(Number(e.target.value)),
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: 15, children: "15 minutes" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: 30, children: "30 minutes" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: 60, children: "1 hour" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: 120, children: "2 hours" })
            ]
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "primary", size: "sm", onClick: handleSave, children: "Save Reminder Settings" })
    ] })
  ] });
};
const GoalsTab = ({
  settings,
  onSave
}) => {
  const [daily, setDaily] = reactExports.useState(settings.goals.daily);
  const [weekly, setWeekly] = reactExports.useState(settings.goals.weekly);
  const [monthly, setMonthly] = reactExports.useState(settings.goals.monthly);
  const handleSave = () => {
    onSave({ goals: { daily, weekly, monthly } });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(CardHeader, { title: "Coding Goals", subtitle: "Set targets to stay consistent", icon: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "🎯" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-3 gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-xs font-medium text-surface-300", children: "Daily" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "input",
            {
              type: "number",
              min: 1,
              max: 20,
              value: daily,
              onChange: (e) => setDaily(Number(e.target.value)),
              className: "w-full rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-center text-sm text-surface-100 focus:border-green-primary focus:outline-none"
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-xs font-medium text-surface-300", children: "Weekly" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "input",
            {
              type: "number",
              min: 1,
              max: 100,
              value: weekly,
              onChange: (e) => setWeekly(Number(e.target.value)),
              className: "w-full rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-center text-sm text-surface-100 focus:border-green-primary focus:outline-none"
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-xs font-medium text-surface-300", children: "Monthly" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "input",
            {
              type: "number",
              min: 1,
              max: 365,
              value: monthly,
              onChange: (e) => setMonthly(Number(e.target.value)),
              className: "w-full rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-center text-sm text-surface-100 focus:border-green-primary focus:outline-none"
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "primary", size: "sm", onClick: handleSave, children: "Save Goals" })
    ] })
  ] });
};
const AITab = ({
  settings,
  onSave
}) => {
  const [provider, setProvider] = reactExports.useState(settings.ai.provider);
  const [apiKey, setApiKey] = reactExports.useState(settings.ai.apiKey ?? "");
  const [model, setModel] = reactExports.useState(settings.ai.model ?? "");
  const [endpoint, setEndpoint] = reactExports.useState(settings.ai.endpoint ?? "http://localhost:11434");
  const handleSave = () => {
    onSave({ ai: { provider, apiKey: apiKey || void 0, model: model || void 0, endpoint: endpoint || void 0 } });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(CardHeader, { title: "AI Features", subtitle: "Explain code, find mistakes, generate flashcards", icon: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "🤖" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        Select,
        {
          label: "AI Provider",
          value: provider,
          onChange: (e) => setProvider(e.target.value),
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "none", children: "None (disable AI)" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "openai", children: "OpenAI (GPT-4o)" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "anthropic", children: "Anthropic (Claude)" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "gemini", children: "Google Gemini" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "ollama", children: "Ollama (local)" })
          ]
        }
      ),
      provider !== "none" && provider !== "ollama" && /* @__PURE__ */ jsxRuntimeExports.jsx(
        Input,
        {
          label: "API Key",
          type: "password",
          value: apiKey,
          onChange: (e) => setApiKey(e.target.value),
          hint: "Your API key is stored locally and never shared",
          placeholder: "sk-..."
        }
      ),
      provider !== "none" && /* @__PURE__ */ jsxRuntimeExports.jsx(
        Input,
        {
          label: "Model (optional)",
          value: model,
          onChange: (e) => setModel(e.target.value),
          hint: provider === "openai" ? "Default: gpt-4o-mini" : provider === "anthropic" ? "Default: claude-3-haiku-20240307" : provider === "gemini" ? "Default: gemini-1.5-flash" : "Default: llama3",
          placeholder: "Leave blank for default"
        }
      ),
      provider === "ollama" && /* @__PURE__ */ jsxRuntimeExports.jsx(
        Input,
        {
          label: "Ollama Endpoint",
          value: endpoint,
          onChange: (e) => setEndpoint(e.target.value),
          hint: "Your local Ollama server URL"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "primary", size: "sm", onClick: handleSave, children: "Save AI Settings" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-surface-500", children: "⚠️ API keys are stored in local Chrome storage. Never share your keys." })
    ] })
  ] });
};
const NotificationsTab = ({
  settings,
  onSave
}) => {
  const [notifs, setNotifs] = reactExports.useState({ ...settings.notifications });
  const update = (key, value) => {
    const updated = { ...notifs, [key]: value };
    setNotifs(updated);
    onSave({ notifications: updated });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(CardHeader, { title: "Notifications", icon: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "📢" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Toggle, { checked: notifs.enabled, onChange: (v) => update("enabled", v), label: "Enable all notifications" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: !notifs.enabled ? "pointer-events-none opacity-50" : "space-y-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Toggle, { checked: notifs.onAcceptance, onChange: (v) => update("onAcceptance", v), label: "On solution upload" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Toggle, { checked: notifs.onStreak, onChange: (v) => update("onStreak", v), label: "Streak at risk" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Toggle, { checked: notifs.onRevisionDue, onChange: (v) => update("onRevisionDue", v), label: "Revision due" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Toggle, { checked: notifs.onMilestone, onChange: (v) => update("onMilestone", v), label: "Streak milestones" })
      ] })
    ] })
  ] });
};
const AboutTab = () => {
  const [clearState, setClearState] = reactExports.useState("idle");
  const [keepAuth, setKeepAuth] = reactExports.useState(true);
  const handleClear = async () => {
    if (clearState !== "confirm") {
      setClearState("confirm");
      return;
    }
    setClearState("clearing");
    try {
      await sendMessage({ type: "CLEAR_HISTORY", payload: { keepAuth } });
      setClearState("done");
      setTimeout(() => window.location.reload(), 1500);
    } catch {
      setClearState("idle");
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-4xl", children: "🟢" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-bold text-surface-100", children: "GreenDots" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-surface-400", children: "Version 1.0.0 · Chrome MV3" })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-3 text-sm text-surface-400", children: "Automatically track and upload your competitive programming solutions to GitHub." }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-4 flex gap-2", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
        Button,
        {
          variant: "secondary",
          size: "sm",
          onClick: async () => {
            const data = await sendMessage({ type: "EXPORT_DATA", payload: { format: "json" } });
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `greendots-backup-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
          },
          children: "📥 Export Backup"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Card, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 mb-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-base", children: "⚠️" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-sm font-semibold text-red-400", children: "Danger Zone" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-lg border border-red-500/20 bg-red-500/5 p-4 space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-medium text-surface-100", children: "Clear all local history" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-surface-400", children: "Permanently deletes all problems, submissions, analytics, and streak data stored locally in this browser. Your GitHub repo and its commits are not affected." })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "flex items-center gap-3 cursor-pointer select-none", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "div",
            {
              onClick: () => setKeepAuth(!keepAuth),
              className: `relative h-5 w-9 rounded-full transition-colors ${keepAuth ? "bg-green-primary" : "bg-surface-600"}`,
              children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: `absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${keepAuth ? "translate-x-4" : "translate-x-0.5"}` })
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-surface-300", children: "Keep GitHub connection (recommended)" })
        ] }),
        clearState === "confirm" && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-red-400 font-medium", children: "⚠️ This cannot be undone. Are you sure?" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-surface-400 mt-0.5", children: keepAuth ? "Your GitHub connection will be preserved." : "Your GitHub connection will also be removed." })
        ] }),
        clearState === "done" && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-lg bg-green-primary/10 border border-green-primary/30 px-3 py-2", children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-green-primary font-medium", children: "✓ History cleared. Reloading…" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            Button,
            {
              variant: "danger",
              size: "sm",
              loading: clearState === "clearing",
              onClick: handleClear,
              children: [
                clearState === "idle" && "🗑 Clear All History",
                clearState === "confirm" && "Yes, Delete Everything",
                clearState === "clearing" && "Clearing…",
                clearState === "done" && "✓ Cleared"
              ]
            }
          ),
          clearState === "confirm" && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { variant: "secondary", size: "sm", onClick: () => setClearState("idle"), children: "Cancel" })
        ] })
      ] })
    ] })
  ] });
};

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");
createRoot(root).render(/* @__PURE__ */ jsxRuntimeExports.jsx(OptionsApp, {}));
//# sourceMappingURL=options-Ccg4r_BL.js.map
