import { u as useAuth, r as reactExports, R as React, s as sendMessage, j as jsxRuntimeExports, S as Spinner, B as Button, b as createRoot } from './Spinner-DYEzxAe2.js';
import { u as useAnalytics, P as ProgressBar, t as timeAgo, B as Badge, c as capitalize } from './format-jufJoxak.js';
import { P as PLATFORM_NAMES } from './platform-CCJxtFr6.js';

const PopupApp = () => {
  const { analytics, goalProgress, loading: analyticsLoading } = useAnalytics();
  const { auth, isAuthenticated, loading: authLoading } = useAuth();
  const [syncState, setSyncState] = reactExports.useState("idle");
  const [pendingCount, setPendingCount] = reactExports.useState(null);
  const isLoading = analyticsLoading || authLoading;
  React.useEffect(() => {
    if (!isAuthenticated) return;
    sendMessage({ type: "GET_UPLOAD_QUEUE" }).then((q) => setPendingCount(q?.length ?? 0)).catch(() => setPendingCount(0));
  }, [isAuthenticated]);
  const handleSync = async () => {
    setSyncState("checking");
    let pending = [];
    try {
      pending = await sendMessage({ type: "GET_UPLOAD_QUEUE" });
    } catch {
      pending = [];
    }
    if (!pending || pending.length === 0) {
      setSyncState("all-synced");
      setTimeout(() => setSyncState("idle"), 3e3);
      return;
    }
    setSyncState("syncing");
    try {
      await sendMessage({ type: "TRIGGER_SYNC" });
      await new Promise((r) => setTimeout(r, 4e3));
      const remaining = await sendMessage({ type: "GET_UPLOAD_QUEUE" }).catch(() => []);
      setPendingCount(remaining?.length ?? 0);
      setSyncState("done");
    } catch {
      setSyncState("idle");
    }
    setTimeout(() => setSyncState("idle"), 3e3);
  };
  const syncLabel = () => {
    switch (syncState) {
      case "checking":
        return "Checking…";
      case "syncing":
        return `Syncing ${pendingCount ?? ""}…`.trim();
      case "done":
        return "✓ Synced!";
      case "all-synced":
        return "✓ All synced";
      default:
        return pendingCount != null && pendingCount > 0 ? `Sync (${pendingCount})` : "Sync GitHub";
    }
  };
  const syncIcon = () => {
    if (syncState === "done" || syncState === "all-synced") return null;
    if (syncState === "checking" || syncState === "syncing") return null;
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { className: "h-3.5 w-3.5", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M1 4v6h6M23 20v-6h-6" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" })
    ] });
  };
  const isSyncBusy = syncState === "checking" || syncState === "syncing";
  const openDashboard = () => {
    sendMessage({ type: "OPEN_DASHBOARD" });
    window.close();
  };
  const openSettings = () => {
    chrome.runtime.openOptionsPage();
    window.close();
  };
  if (isLoading) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { style: { width: 380, height: 560 }, className: "flex items-center justify-center bg-surface-950", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Spinner, { size: "md" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-slate-500", children: "Loading…" })
    ] }) });
  }
  if (!isAuthenticated) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(SetupScreen, { onOpenSettings: openSettings });
  }
  const streak = analytics?.streak.current ?? 0;
  const totalSolved = analytics?.totalSolved ?? 0;
  const dailyProgress = goalProgress?.dailyPercent ?? 0;
  const weeklyProgress = goalProgress?.weeklyPercent ?? 0;
  const todayCount = goalProgress?.todayCount ?? 0;
  const dailyGoal = goalProgress?.goals.daily ?? 2;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { style: { width: 380, height: 560 }, className: "flex flex-col bg-surface-950 text-surface-100 overflow-hidden", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("header", { className: "flex items-center justify-between border-b border-surface-800 px-4 py-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lg", children: "🟢" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-semibold text-surface-100", children: "GreenDots" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
        auth && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5", children: [
          auth.avatarUrl && /* @__PURE__ */ jsxRuntimeExports.jsx(
            "img",
            {
              src: auth.avatarUrl,
              alt: auth.username,
              className: "h-6 w-6 rounded-full"
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-surface-400", children: auth.username })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: openSettings,
            className: "rounded-lg p-1.5 text-surface-400 hover:bg-surface-800 hover:text-surface-100",
            "aria-label": "Settings",
            children: /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { className: "h-4 w-4", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M12 15a3 3 0 100-6 3 3 0 000 6z" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" })
            ] })
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-3 divide-x divide-surface-800 border-b border-surface-800", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(StatCell, { label: "Total Solved", value: totalSolved }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        StatCell,
        {
          label: "Streak",
          value: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex items-center gap-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm", children: "🔥" }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { children: [
              streak,
              "d"
            ] })
          ] })
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(StatCell, { label: "Today", value: `${todayCount}/${dailyGoal}` })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-b border-surface-800 px-4 py-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs font-medium text-surface-300", children: "Daily Goal" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-xs text-surface-500", children: [
          todayCount,
          "/",
          dailyGoal,
          " solved"
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        ProgressBar,
        {
          value: dailyProgress,
          color: dailyProgress >= 100 ? "green" : dailyProgress >= 50 ? "yellow" : "red",
          size: "sm"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-1.5 flex items-center justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-xs text-surface-500", children: [
          "Weekly: ",
          goalProgress?.weekCount ?? 0,
          "/",
          goalProgress?.goals.weekly ?? 10
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-xs text-surface-500", children: [
          weeklyProgress,
          "%"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex-1 overflow-y-auto px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx(RecentSubmissions, {}) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("footer", { className: "border-t border-surface-800 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        Button,
        {
          variant: "primary",
          size: "sm",
          onClick: openDashboard,
          icon: /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { className: "h-3.5 w-3.5", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("rect", { x: "3", y: "3", width: "7", height: "7", rx: "1" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("rect", { x: "14", y: "3", width: "7", height: "7", rx: "1" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("rect", { x: "3", y: "14", width: "7", height: "7", rx: "1" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("rect", { x: "14", y: "14", width: "7", height: "7", rx: "1" })
          ] }),
          children: "Dashboard"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        Button,
        {
          variant: syncState === "done" || syncState === "all-synced" ? "primary" : "secondary",
          size: "sm",
          onClick: handleSync,
          loading: isSyncBusy,
          icon: syncIcon() ?? void 0,
          children: syncLabel()
        }
      )
    ] }) })
  ] });
};
const StatCell = ({ label, value }) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center py-3 px-2", children: [
  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-base font-bold text-surface-100", children: value }),
  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] text-surface-500", children: label })
] });
const RecentSubmissions = () => {
  const [submissions, setSubmissions] = reactExports.useState([]);
  const [loading, setLoading] = reactExports.useState(true);
  React.useEffect(() => {
    sendMessage({ type: "GET_SUBMISSIONS", payload: { limit: 20 } }).then((data) => {
      const seen = /* @__PURE__ */ new Set();
      const deduped = data.filter((s) => {
        const key = `${s.platform}:${s.problemTitle}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setSubmissions(deduped.slice(0, 5));
    }).catch(() => setSubmissions([])).finally(() => setLoading(false));
  }, []);
  if (loading) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-center justify-center py-6", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Spinner, { size: "sm" }) });
  }
  if (submissions.length === 0) {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center justify-center py-8 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-2xl", children: "🎯" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-xs text-surface-400", children: "No solutions yet. Solve a problem on LeetCode, GFG, or HackerRank to get started!" })
    ] });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h4", { className: "mb-2 text-xs font-medium text-surface-400", children: "Recent Submissions" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "space-y-1.5", children: submissions.map((sub) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "li",
      {
        className: "flex items-center justify-between rounded-lg bg-surface-900 px-3 py-2",
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex-1 min-w-0", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-xs font-medium text-surface-100", children: sub.problemTitle }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-[10px] text-surface-500", children: [
              PLATFORM_NAMES[sub.platform] || sub.platform,
              " · ",
              timeAgo(sub.submittedAt)
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Badge, { variant: sub.difficulty === "unknown" ? "default" : sub.difficulty, children: capitalize(sub.difficulty) })
        ]
      },
      sub.id
    )) })
  ] });
};
const SetupScreen = ({ onOpenSettings }) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
  "div",
  {
    style: { width: 380, height: 560 },
    className: "flex flex-col items-center justify-center bg-surface-950 px-8 text-center",
    children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-green-primary/10 ring-2 ring-green-primary/30", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-4xl", children: "🟢" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "mb-2 text-xl font-bold text-white", children: "Welcome to GreenDots" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-8 text-sm leading-relaxed text-slate-400", children: "Connect your GitHub account to automatically track and upload your coding solutions." }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "button",
        {
          onClick: onOpenSettings,
          style: {
            background: "#22c55e",
            color: "#000000",
            fontWeight: 600,
            fontSize: 14,
            padding: "10px 32px",
            borderRadius: 10,
            border: "none",
            cursor: "pointer",
            width: "100%",
            maxWidth: 240
          },
          children: "Get Started →"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 text-xs text-slate-600", children: "LeetCode · GeeksforGeeks · HackerRank" })
    ]
  }
);

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");
createRoot(root).render(/* @__PURE__ */ jsxRuntimeExports.jsx(PopupApp, {}));
//# sourceMappingURL=popup-LEeKN5BN.js.map
