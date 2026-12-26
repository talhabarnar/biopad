// One-column summaries: coefficient of variation, standard error, geometric and harmonic mean, IQR, MAD, skewness, kurtosis, range, mode.
import { Entry } from "./core";

const R = String.raw;
// per statistic: [id, patterns, example, label, python expr on x, R expr, C++ expr, PowerShell expr]
// x is the cleaned numeric column; C++ has q(p) = quantile (type 7), PowerShell has Get-Q7 $sorted p
type Spec = [string, string[], string, string, string, string, string, string];
const SPECS: Spec[] = [
  ["cv", ["(coefficient of variation|cv) (of|for) {y}"], "Coefficient of variation of reads", "coefficient of variation (%)", "x.std() / x.mean() * 100", "sd(x) / mean(x) * 100", "v_sd(x) / v_mean(x) * 100", "100 * $sd / $mean"],
  ["sem", ["standard error (of the mean )?(of|for) {y}", "sem (of|for) {y}"], "Standard error of reads", "standard error of the mean", "x.sem()", "sd(x) / sqrt(length(x))", "v_sd(x) / std::sqrt((double)x.size())", "$sd / [math]::Sqrt($n)"],
  ["geomean", ["geometric mean (of|for) {y}"], "Geometric mean of reads", "geometric mean", "float(np.exp(np.log(x).mean()))", "exp(mean(log(x)))", "[&] { double s = 0; for (double v : x) s += std::log(v); return std::exp(s / x.size()); }()", "[math]::Exp(($sorted | ForEach-Object { [math]::Log($_) } | Measure-Object -Average).Average)"],
  ["harmean", ["harmonic mean (of|for) {y}"], "Harmonic mean of gc", "harmonic mean", "float(len(x) / (1 / x).sum())", "length(x) / sum(1 / x)", "[&] { double s = 0; for (double v : x) s += 1 / v; return x.size() / s; }()", "$n / (($sorted | ForEach-Object { 1 / $_ } | Measure-Object -Sum).Sum)"],
  ["iqr", ["(interquartile range|iqr) (of|for) {y}"], "Interquartile range of gc", "interquartile range", "x.quantile(0.75) - x.quantile(0.25)", "IQR(x)", "q(0.75) - q(0.25)", "(Get-Q7 $sorted 0.75) - (Get-Q7 $sorted 0.25)"],
  ["mad", ["(median absolute deviation|mad) (of|for) {y}"], "Median absolute deviation of gc", "median absolute deviation (raw)", "(x - x.median()).abs().median()", "median(abs(x - median(x)))", "[&] { double m = v_median(x); std::vector<double> d; for (double v : x) d.push_back(std::fabs(v - m)); return v_median(d); }()", "& { $m = Get-Q7 $sorted 0.5; $dv = $sorted | ForEach-Object { [math]::Abs($_ - $m) } | Sort-Object; Get-Q7 ([double[]]$dv) 0.5 }"],
  ["skew", ["skewness (of|for) {y}"], "Skewness of gc", "skewness (adjusted Fisher-Pearson)", "x.skew()", "{ m <- mean(x); s <- sd(x); n <- length(x); n / ((n - 1) * (n - 2)) * sum(((x - m) / s)^3) }", "[&] { double m = v_mean(x), s = v_sd(x), n = x.size(), t = 0; for (double v : x) t += std::pow((v - m) / s, 3); return n / ((n - 1) * (n - 2)) * t; }()", "& { $t = 0.0; foreach ($v in $sorted) { $t += [math]::Pow(($v - $mean) / $sd, 3) }; $n / (($n - 1) * ($n - 2)) * $t }"],
  ["kurt", ["kurtosis (of|for) {y}"], "Kurtosis of gc", "excess kurtosis (adjusted)", "x.kurt()", "{ m <- mean(x); s <- sd(x); n <- length(x); n * (n + 1) / ((n - 1) * (n - 2) * (n - 3)) * sum(((x - m) / s)^4) - 3 * (n - 1)^2 / ((n - 2) * (n - 3)) }", "[&] { double m = v_mean(x), s = v_sd(x), n = x.size(), t = 0; for (double v : x) t += std::pow((v - m) / s, 4); return n * (n + 1) / ((n - 1) * (n - 2) * (n - 3)) * t - 3 * (n - 1) * (n - 1) / ((n - 2) * (n - 3)); }()", "& { $t = 0.0; foreach ($v in $sorted) { $t += [math]::Pow(($v - $mean) / $sd, 4) }; $n * ($n + 1) / (($n - 1) * ($n - 2) * ($n - 3)) * $t - 3 * [math]::Pow($n - 1, 2) / (($n - 2) * ($n - 3)) }"],
  ["range", ["range (of|for) {y}"], "Range of reads", "range (max - min)", "x.max() - x.min()", "diff(range(x))", "v_max(x) - v_min(x)", "$sorted[-1] - $sorted[0]"],
];

export const SUMMARY: Entry[] = SPECS.map(([id, patterns, example, label, py, r, cpp, ps]) => ({
  id: "sum_" + id, group: "Describing data", patterns, example, out: "none", needsTable: true, slots: { y: "col" },
  pyImports: ["import pandas as pd", "import numpy as np"], pyPkgs: ["pandas", "numpy"],
  py: R`x = pd.to_numeric({df}[{y}], errors="coerce").dropna()
print("${label} of", {y}, "=", round(float(${py}), 6))`,
  r: R`x <- suppressWarnings(as.numeric({df}[[{y}]])); x <- x[!is.na(x)]
cat("${label} of", {y}, "=", signif(${r}, 7), "\n")`,
  cpp: R`{ auto x = {df}.num({y}); x.erase(std::remove_if(x.begin(), x.end(), [](double v) { return std::isnan(v); }), x.end()); std::sort(x.begin(), x.end());
  auto q = [&](double p) { double h = (x.size() - 1) * p; size_t lo = (size_t)h; return lo + 1 < x.size() ? x[lo] + (h - lo) * (x[lo + 1] - x[lo]) : x[lo]; }; (void)q;
  std::cout << "${label} of " << {y} << " = " << std::setprecision(10) << ${cpp} << "\n"; }`,
  ps: R`$sorted = [double[]]@({df} | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ } | Sort-Object); $n = $sorted.Count
$mean = ($sorted | Measure-Object -Average).Average; $ss = 0.0; foreach ($v in $sorted) { $ss += ($v - $mean) * ($v - $mean) }; $sd = [math]::Sqrt($ss / ($n - 1))
function Get-Q7($s, [double]$p) { $h = ($s.Count - 1) * $p; $lo = [int][math]::Floor($h); if ($lo + 1 -lt $s.Count) { return $s[$lo] + ($h - $lo) * ($s[$lo + 1] - $s[$lo]) } else { return $s[$lo] } }
Write-Output ("${label} of {y:txt} = {0:G7}" -f (${ps}))`,
  cppNeeds: ["table", "stats"], psHelpers: ["num"],
}));

const MODE: Entry = {
  id: "sum_mode", group: "Describing data", patterns: ["mode (of|for) {y}", "most common value (of|in) {y}"], example: "Mode of tissue", out: "none", needsTable: true, slots: { y: "col" },
  pyImports: ["import pandas as pd"], pyPkgs: ["pandas"],
  py: R`m = {df}[{y}].mode(dropna=True)
print("mode of", {y}, "=", ", ".join(map(str, m)), f"({int({df}[{y}].eq(m.iloc[0]).sum())} times)")`,
  r: R`tb <- table({df}[[{y}]]); top <- names(tb)[tb == max(tb)]
cat("mode of", {y}, "=", paste(top, collapse = ", "), "(", max(tb), "times )\n")`,
  cpp: R`{ auto vals = {df}.str({y}); std::map<std::string, int> c; for (auto& v : vals) if (!v.empty()) ++c[v]; int best = 0; for (auto& [k, n] : c) best = std::max(best, n);
  std::cout << "mode of " << {y} << " ="; bool first = true; for (auto& [k, n] : c) if (n == best) { std::cout << (first ? " " : ", ") << k; first = false; } std::cout << " (" << best << " times)\n"; }`,
  ps: R`$g = @({df} | ForEach-Object { $_.({y}) } | Where-Object { $_ -ne '' -and $null -ne $_ } | Group-Object); $top = ($g | Measure-Object -Property Count -Maximum).Maximum
Write-Output ("mode of {y:txt} = " + ((($g | Where-Object { $_.Count -eq $top } | Sort-Object Name).Name) -join ', ') + " ($top times)")`,
  cppNeeds: ["table"], cppHelpers: ["mapinc"],
};
SUMMARY.push(MODE);
