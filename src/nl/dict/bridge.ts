// Any function from an R package or a Python module, called on columns of the loaded table:
//   "Apply psych::describe to reads and gc"   "Apply scipy.stats.skew to each of a, b and c"
// R: pkg::fun installs the package when it is missing.  Python: module.fun imports the module (and pip-installs its package).
import { Entry, Env, SlotVal } from "./core";

const PIP: Record<string, string> = { sklearn: "scikit-learn", skimage: "scikit-image", cv2: "opencv-python", PIL: "pillow", Bio: "biopython", yaml: "pyyaml", umap: "umap-learn", skbio: "scikit-bio" };
const PY_MODULES = new Set(["np", "numpy", "pd", "pandas", "scipy", "sklearn", "statsmodels", "math", "statistics", "seaborn", "matplotlib", "Bio", "skbio", "pingouin", "lifelines", "sympy", "networkx"]);
const PY_BUILTINS = new Set(["len", "sum", "max", "min", "sorted", "abs", "round", "list", "set"]);
const text = (v: SlotVal | undefined) => (v && v.k === "text" ? v.s : "");
const pyTop = (f: string) => f.split(".")[0];

function rFn(f: string, env: Env): string | { unsupported: string } {
  if (!f.includes("::") && f.includes(".") && PY_MODULES.has(pyTop(f))) return { unsupported: `${f} is a Python function; switch the language to Python, or name an R function (package::function).` };
  if (f.includes("::") && !["base", "stats", "utils", "graphics", "grDevices", "methods", "tools", "parallel", "splines", "tcltk", "grid"].includes(f.split("::")[0])) env.need("rPkg", f.split("::")[0]);
  return f;
}
function pyFn(f: string, env: Env): string | { unsupported: string } {
  if (f.includes("::")) return { unsupported: `${f} is an R function; switch the language to R, or name a Python function (module.function).` };
  if (!f.includes(".")) return PY_BUILTINS.has(f) ? f : { unsupported: `${f} isn't a Python built-in; write it as module.function (for example scipy.stats.skew), or switch the language to R.` };
  const top = pyTop(f), alias: Record<string, [string, string]> = { np: ["import numpy as np", "numpy"], pd: ["import pandas as pd", "pandas"] };
  if (alias[top]) { env.need("pyImport", alias[top][0]); env.need("pyPkg", alias[top][1]); return f; }
  env.need("pyImport", `import ${f.slice(0, f.lastIndexOf("."))}`);
  if (!["math", "statistics"].includes(top)) env.need("pyPkg", PIP[top] ?? top);
  return f;
}
const WHY = "Calling a package function works in Python (module.function) and R (package::function).";

export const BRIDGE: Entry[] = [
  {
    id: "apply_fn", group: "Any R or Python function", out: "none", needsTable: true, why: WHY,
    patterns: ["(apply|use|run|call) (the function )?{fn} (to|on|with|for) {cols}", "(apply|use|run|call) (the function )?{fn} (to|on) the (whole )?(table|data)"],
    example: "Apply psych::describe to reads and gc",
    slots: { fn: "fname", cols: "cols" }, optional: ["cols"],
    fn: {
      r: (sl, env) => { const f = rFn(text(sl.fn), env); return typeof f === "object" ? f : `result <- ${f}(${sl.cols ? "{df}[{cols}]" : "{df}"})\nprint(result)`; },
      python: (sl, env) => { const f = pyFn(text(sl.fn), env); return typeof f === "object" ? f : `result = ${f}(${sl.cols ? "{df}[{cols}]" : "{df}"})\nprint(result)`; },
    },
  },
  {
    id: "apply_each", group: "Any R or Python function", out: "none", needsTable: true, why: WHY,
    patterns: ["(apply|use|run|call) (the function )?{fn} (to|on) each (of )?(the columns )?{cols}", "{fn} of each (of )?(the columns )?{cols}"],
    example: "Apply scipy.stats.skew to each of reads and gc",
    slots: { fn: "fname", cols: "cols" },
    fn: {
      r: (sl, env) => { const f = rFn(text(sl.fn), env); return typeof f === "object" ? f : `for (column in {cols}) cat(column, ":", format(${f}(na.omit({df}[[column]]))), "\\n")`; },
      python: (sl, env) => { const f = pyFn(text(sl.fn), env); return typeof f === "object" ? f : `for column in {cols}:\n    print(column, ":", ${f}({df}[column].dropna()))`; },
    },
  },
];
