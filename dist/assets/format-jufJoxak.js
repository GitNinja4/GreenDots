import { r as reactExports, s as sendMessage, j as jsxRuntimeExports, a as clsx } from './Spinner-DYEzxAe2.js';

function useAnalytics() {
  const [data, setData] = reactExports.useState(null);
  const [loading, setLoading] = reactExports.useState(true);
  const [error, setError] = reactExports.useState(null);
  const load = reactExports.useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      if (forceRefresh) {
        await sendMessage({ type: "TRIGGER_SYNC" }).catch(() => {
        });
      }
      const result = await sendMessage({ type: "GET_ANALYTICS" });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, []);
  reactExports.useEffect(() => {
    load();
  }, [load]);
  return {
    analytics: data?.analytics ?? null,
    goalProgress: data?.goalProgress ?? null,
    loading,
    error,
    reload: () => load(true)
  };
}

const variants = {
  default: "bg-surface-800 text-surface-300",
  success: "bg-green-primary/10 text-green-primary",
  warning: "bg-yellow-500/10 text-yellow-400",
  danger: "bg-red-500/10 text-red-400",
  info: "bg-blue-500/10 text-blue-400",
  easy: "bg-green-500/10 text-green-400",
  medium: "bg-yellow-500/10 text-yellow-400",
  hard: "bg-red-500/10 text-red-400"
};
const Badge = ({ children, variant = "default", className }) => /* @__PURE__ */ jsxRuntimeExports.jsx(
  "span",
  {
    className: clsx(
      "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
      variants[variant],
      className
    ),
    children
  }
);

const ProgressBar = ({
  value,
  label,
  sublabel,
  color = "green",
  size = "md",
  showPercent = false,
  className
}) => {
  const colors = {
    green: "bg-green-primary",
    yellow: "bg-yellow-400",
    red: "bg-red-400",
    blue: "bg-blue-400"
  };
  const heights = { sm: "h-1", md: "h-2" };
  const clampedValue = Math.min(100, Math.max(0, value));
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: clsx("w-full", className), children: [
    (label || showPercent) && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-1.5 flex items-center justify-between", children: [
      label && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-surface-300", children: label }),
      sublabel && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-surface-500", children: sublabel }),
      showPercent && /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-xs font-medium text-surface-200", children: [
        clampedValue,
        "%"
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: clsx("w-full overflow-hidden rounded-full bg-surface-800", heights[size]), children: /* @__PURE__ */ jsxRuntimeExports.jsx(
      "div",
      {
        className: clsx("h-full rounded-full transition-all duration-500", colors[color]),
        style: { width: `${clampedValue}%` },
        role: "progressbar",
        "aria-valuenow": clampedValue,
        "aria-valuemin": 0,
        "aria-valuemax": 100
      }
    ) })
  ] });
};

function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1e3);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}
function capitalize(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export { Badge as B, ProgressBar as P, capitalize as c, timeAgo as t, useAnalytics as u };
//# sourceMappingURL=format-jufJoxak.js.map
