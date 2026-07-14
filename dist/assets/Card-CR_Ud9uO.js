import { j as jsxRuntimeExports, a as clsx } from './Spinner-DYEzxAe2.js';

const Card = ({
  children,
  className,
  glass = false,
  padding = "md"
}) => {
  const paddings = {
    none: "",
    sm: "p-3",
    md: "p-4",
    lg: "p-6"
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsx(
    "div",
    {
      className: clsx(
        "rounded-xl border border-surface-800",
        glass ? "bg-white/5 backdrop-blur-md shadow-glass" : "bg-surface-900",
        paddings[padding],
        className
      ),
      children
    }
  );
};
const CardHeader = ({ title, subtitle, icon, action }) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-4 flex items-start justify-between", children: [
  /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3", children: [
    icon && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex h-8 w-8 items-center justify-center rounded-lg bg-green-primary/10 text-green-primary", children: icon }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-sm font-semibold text-surface-100", children: title }),
      subtitle && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 text-xs text-surface-400", children: subtitle })
    ] })
  ] }),
  action && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { children: action })
] });

export { Card as C, CardHeader as a };
//# sourceMappingURL=Card-CR_Ud9uO.js.map
