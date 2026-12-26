// Cleaning a loaded table: missing values, text columns, numbers hidden in text, dates, unique values.
import { Entry, helper } from "./core";

const R = String.raw;
const C = (id: string, patterns: string[], example: string, code: Pick<Entry, "py" | "r"> & Partial<Pick<Entry, "ps" | "cpp">>, more: Partial<Entry> = {}): Entry => ({
  id, group: "Cleaning data", patterns, example, out: "none", needsTable: true,
  why: "Cleaning sentences are available in Python and R (and some in PowerShell). Switch the language in the panel.",
  pyImports: ["import pandas as pd"], pyPkgs: ["pandas"], ...code, ...more,
});

helper("cpp", "cleanutil", String.raw`static bool is_missing(const std::string& v) { return v.empty() || v == "NA" || v == "NaN" || v == "nan" || v == "null"; }
static std::string num_text(double x) { std::ostringstream o; o << std::setprecision(10) << x; return o.str(); }
static std::string trim_copy(const std::string& s) { size_t a = s.find_first_not_of(" \t"), b = s.find_last_not_of(" \t"); return a == std::string::npos ? "" : s.substr(a, b - a + 1); }`);

export const CLEAN: Entry[] = [
  C("missing_counts", ["count (the )?missing values( (per|in each|for each|by) column)?", "how many (values are )?missing (values )?(per|in each) column", "missing values (per|in each|by) column"], "Count the missing values per column",
    { py: R`missing = {df}.isna().sum()
print(pd.DataFrame({"missing": missing, "percent": (100 * missing / len({df})).round(1)}).to_string())`,
      r: R`m <- colSums(is.na({df}) | (sapply({df}, is.character) & {df} == "")); print(data.frame(missing = m, percent = round(100 * m / nrow({df}), 1)))`,
      ps: R`foreach ($c in {df}[0].PSObject.Properties.Name) { $n = @({df} | Where-Object { [string]::IsNullOrWhiteSpace([string]$_.$c) -or $_.$c -eq 'NA' }).Count; Write-Output ("{0,-20}{1,8}{2,8:F1}%" -f $c, $n, (100 * $n / {df}.Count)) }`,
      cpp: R`for (size_t c = 0; c < {df}.cols.size(); ++c) { size_t n = 0; for (auto& r : {df}.rows) n += is_missing(r[c]); std::cout << std::left << std::setw(20) << {df}.cols[c] << std::right << std::setw(8) << n << std::setw(8) << std::fixed << std::setprecision(1) << 100.0 * n / {df}.rows.size() << "%" << std::defaultfloat << "\n"; }` }, { cppHelpers: ["cleanutil"], cppNeeds: ["table"] }),
  C("fill_stat", ["fill (the )?missing values (in|of) {y} with (the |its )?(mean|average)", "replace (the )?missing values (in|of) {y} with (the |its )?(mean|average)", "impute {y} with (the )?(mean|average)"], "Fill the missing values in a with the mean",
    { py: R`n = {df}[{y}].isna().sum()
{df}[{y}] = {df}[{y}].fillna({df}[{y}].mean())
print(n, "missing values in {y:txt} filled with the mean", round({df}[{y}].mean(), 4))`,
      r: R`n <- sum(is.na({df}[[{y}]])); {df}[[{y}]][is.na({df}[[{y}]])] <- mean({df}[[{y}]], na.rm = TRUE)
cat(n, "missing values in {y:txt} filled with the mean", round(mean({df}[[{y}]]), 4), "\n")`,
      cpp: R`{ int c = {df}.idx({y}); double s = 0, k = 0; for (auto& r : {df}.rows) if (!is_missing(r[c]) && !std::isnan(to_num(r[c]))) { s += to_num(r[c]); k += 1; } size_t n = 0; for (auto& r : {df}.rows) if (is_missing(r[c])) { r[c] = num_text(s / k); ++n; }
  std::cout << n << " missing values in {y:txt} filled with the mean " << s / k << "\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("fill_median", ["fill (the )?missing values (in|of) {y} with (the |its )?median", "replace (the )?missing values (in|of) {y} with (the |its )?median", "impute {y} with (the )?median"], "Fill the missing values in a with the median",
    { py: R`n = {df}[{y}].isna().sum()
{df}[{y}] = {df}[{y}].fillna({df}[{y}].median())
print(n, "missing values in {y:txt} filled with the median", {df}[{y}].median())`,
      r: R`n <- sum(is.na({df}[[{y}]])); {df}[[{y}]][is.na({df}[[{y}]])] <- median({df}[[{y}]], na.rm = TRUE)
cat(n, "missing values in {y:txt} filled with the median", median({df}[[{y}]]), "\n")`,
      cpp: R`{ int c = {df}.idx({y}); std::vector<double> v; for (auto& r : {df}.rows) if (!is_missing(r[c]) && !std::isnan(to_num(r[c]))) v.push_back(to_num(r[c])); std::sort(v.begin(), v.end());
  double med = v.size() % 2 ? v[v.size() / 2] : (v[v.size() / 2 - 1] + v[v.size() / 2]) / 2; size_t n = 0; for (auto& r : {df}.rows) if (is_missing(r[c])) { r[c] = num_text(med); ++n; }
  std::cout << n << " missing values in {y:txt} filled with the median " << med << "\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("fill_value", ["fill (the )?missing values (in|of) {y} with {v}", "replace (the )?missing values (in|of) {y} with {v}"], "Fill the missing values in a with 0",
    { py: R`n = {df}[{y}].isna().sum()
{df}[{y}] = {df}[{y}].fillna({v})
print(n, "missing values in {y:txt} filled with", {v})`,
      r: R`n <- sum(is.na({df}[[{y}]])); {df}[[{y}]][is.na({df}[[{y}]])] <- {v}; cat(n, "missing values in {y:txt} filled with", {v}, "\n")`,
      ps: R`$n = 0; foreach ($r in {df}) { if ([string]::IsNullOrWhiteSpace([string]$r.({y})) -or $r.({y}) -eq 'NA') { $r.({y}) = {v}; $n++ } }; Write-Output "$n missing values in {y:txt} filled with $({v})"`,
      cpp: R`{ int c = {df}.idx({y}); size_t n = 0; for (auto& r : {df}.rows) if (is_missing(r[c])) { r[c] = num_text({v}); ++n; } std::cout << n << " missing values in {y:txt} filled with " << {v} << "\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col", v: "num" } }),
  C("ffill", ["fill (the )?missing values (in|of) {y} (forward|downward|from the (row|value) above)", "carry {y} forward( into (the )?missing values)?"], "Fill the missing values in a forward",
    { py: R`n = {df}[{y}].isna().sum()
{df}[{y}] = {df}[{y}].ffill()
print(n, "missing values in {y:txt} filled from the row above")`,
      r: R`x <- {df}[[{y}]]; n <- sum(is.na(x)); for (i in seq_along(x)[-1]) if (is.na(x[i])) x[i] <- x[i - 1]; {df}[[{y}]] <- x
cat(n, "missing values in {y:txt} filled from the row above\n")`,
      cpp: R`{ int c = {df}.idx({y}); size_t n = 0; std::string last; for (auto& r : {df}.rows) { if (is_missing(r[c])) { if (!last.empty()) { r[c] = last; ++n; } } else last = r[c]; } std::cout << n << " missing values in {y:txt} filled from the row above\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("lower", ["(make|convert|change) {y} (to )?lower(-| )?case", "lower(-| )?case {y}"], "Make tissue lowercase",
    { py: R`{df}[{y}] = {df}[{y}].str.lower()
print({df}[{y}].head().to_string())`, r: R`{df}[[{y}]] <- tolower({df}[[{y}]]); print(head({df}[[{y}]]))`,
      ps: R`foreach ($r in {df}) { $r.({y}) = ([string]$r.({y})).ToLower() }; {df} | Select-Object -First 5 -ExpandProperty ({y}) | Write-Output`,
      cpp: R`{ int c = {df}.idx({y}); for (auto& r : {df}.rows) for (auto& ch : r[c]) ch = (char)std::tolower((unsigned char)ch); std::cout << "made {y:txt} lowercase\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("upper", ["(make|convert|change) {y} (to )?upper(-| )?case", "upper(-| )?case {y}"], "Make tissue uppercase",
    { py: R`{df}[{y}] = {df}[{y}].str.upper()
print({df}[{y}].head().to_string())`, r: R`{df}[[{y}]] <- toupper({df}[[{y}]]); print(head({df}[[{y}]]))`,
      ps: R`foreach ($r in {df}) { $r.({y}) = ([string]$r.({y})).ToUpper() }; {df} | Select-Object -First 5 -ExpandProperty ({y}) | Write-Output`,
      cpp: R`{ int c = {df}.idx({y}); for (auto& r : {df}.rows) for (auto& ch : r[c]) ch = (char)std::toupper((unsigned char)ch); std::cout << "made {y:txt} uppercase\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("trim_spaces", ["trim (the )?(spaces|whitespace|blanks) (in|from|of) {y}", "strip (the )?(spaces|whitespace) (in|from) {y}"], "Trim the spaces in tissue",
    { py: R`{df}[{y}] = {df}[{y}].astype(str).str.strip()
print("trimmed", {y})`, r: R`{df}[[{y}]] <- trimws({df}[[{y}]]); cat("trimmed", {y}, "\n")`,
      ps: R`foreach ($r in {df}) { $r.({y}) = ([string]$r.({y})).Trim() }; Write-Output "trimmed {y:txt}"`,
      cpp: R`{ int c = {df}.idx({y}); for (auto& r : {df}.rows) r[c] = trim_copy(r[c]); std::cout << "trimmed {y:txt}\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("replace_in_col", ["replace {a} with {b} in (the )?column {y}", "in (the )?column {y}(,)? replace {a} with {b}"], "Replace \"lung\" with \"lungs\" in the column tissue",
    { py: R`n = ({df}[{y}].astype(str) == {a}).sum()
{df}[{y}] = {df}[{y}].replace({a}, {b})
print(n, "values replaced in {y:txt}")`,
      r: R`n <- sum({df}[[{y}]] == {a}, na.rm = TRUE); {df}[[{y}]][!is.na({df}[[{y}]]) & {df}[[{y}]] == {a}] <- {b}; cat(n, "values replaced in {y:txt}\n")`,
      ps: R`$n = 0; foreach ($r in {df}) { if ([string]$r.({y}) -ceq {a}) { $r.({y}) = {b}; $n++ } }; Write-Output "$n values replaced in {y:txt}"`,
      cpp: R`{ int c = {df}.idx({y}); size_t n = 0; for (auto& r : {df}.rows) if (r[c] == {a}) { r[c] = {b}; ++n; } std::cout << n << " values replaced in {y:txt}\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { a: "text", b: "text", y: "col" } }),
  C("extract_num", ["extract (the )?numbers? (from|in|out of) {y}", "(get|pull) (the )?numbers? out of {y}"], "Extract the numbers from sample",
    { py: R`{df}["{y:txt}_number"] = pd.to_numeric({df}[{y}].astype(str).str.extract(r"(-?\d+(?:\.\d+)?)", expand=False), errors="coerce")
print({df}[[{y}, "{y:txt}_number"]].head().to_string())`,
      r: R`m <- regmatches({df}[[{y}]], regexpr("-?[0-9]+(\\.[0-9]+)?", {df}[[{y}]])); v <- rep(NA_real_, nrow({df}))
v[grepl("-?[0-9]+", {df}[[{y}]])] <- as.numeric(m); {df}[["{y:txt}_number"]] <- v; print(head({df}[c({y}, "{y:txt}_number")]))`,
      ps: R`foreach ($r in {df}) { $m = [regex]::Match([string]$r.({y}), '-?\d+(\.\d+)?'); $r | Add-Member -NotePropertyName '{y:txt}_number' -NotePropertyValue $(if ($m.Success) { [double]$m.Value } else { $null }) -Force }
{df} | Select-Object -First 5 ({y}), '{y:txt}_number' | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`,
      cpp: R`{ int c = {df}.idx({y}); {df}.cols.push_back("{y:txt}_number"); std::regex re("-?[0-9]+(\\.[0-9]+)?");
  for (auto& r : {df}.rows) { std::smatch m; r.push_back(std::regex_search(r[c], m, re) ? m.str() : ""); } std::cout << "added {y:txt}_number\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table", "files"], slots: { y: "col" } }),
  C("to_number", ["(convert|change|make) {y} (to|into) (a )?numbers?", "make {y} numeric", "convert {y} to numeric"], "Convert reads to a number",
    { py: R`before = {df}[{y}].notna().sum()
{df}[{y}] = pd.to_numeric({df}[{y}].astype(str).str.replace(",", "", regex=False).str.strip(), errors="coerce")
print({df}[{y}].notna().sum(), "of", len({df}), "values are numbers;", before - {df}[{y}].notna().sum(), "could not be read")`,
      r: R`before <- sum(!is.na({df}[[{y}]])); {df}[[{y}]] <- suppressWarnings(as.numeric(gsub(",", "", trimws({df}[[{y}]]))))
cat(sum(!is.na({df}[[{y}]])), "of", nrow({df}), "values are numbers;", before - sum(!is.na({df}[[{y}]])), "could not be read\n")`,
      cpp: R`{ int c = {df}.idx({y}); size_t ok = 0, bad = 0; for (auto& r : {df}.rows) { std::string v; for (char ch : trim_copy(r[c])) if (ch != ',') v += ch; if (is_missing(v)) { r[c] = ""; continue; } double x = to_num(v); if (std::isnan(x)) { r[c] = ""; ++bad; } else { r[c] = num_text(x); ++ok; } }
  std::cout << ok << " of " << {df}.rows.size() << " values are numbers; " << bad << " could not be read\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("to_date", ["(convert|change|make) {y} (to|into) (a )?dates?", "read {y} as (a )?dates?", "parse {y} as (a )?dates?"], "Convert visit_date to a date",
    { py: R`{df}[{y}] = pd.to_datetime({df}[{y}], errors="coerce")
print({df}[{y}].notna().sum(), "dates read, from", {df}[{y}].min().date(), "to", {df}[{y}].max().date())`,
      r: R`{df}[[{y}]] <- as.Date({df}[[{y}]], tryFormats = c("%Y-%m-%d", "%d.%m.%Y", "%d/%m/%Y", "%m/%d/%Y"), optional = TRUE)
cat(sum(!is.na({df}[[{y}]])), "dates read, from", format(min({df}[[{y}]], na.rm = TRUE)), "to", format(max({df}[[{y}]], na.rm = TRUE)), "\n")` },
    { slots: { y: "col" } }),
  C("date_filter", ["keep (the )?rows (where|with) {y} (is )?(after|before|on or after|on or before|from|until) {d}"], "Keep the rows where visit_date is after 2024-01-01",
    {},
    { slots: { y: "col", d: "raw" },
      fn: {
        python: (sl) => { const w = sl.__sentence?.k === "text" ? sl.__sentence.s.toLowerCase() : ""; const op = /on or after|\bfrom\b/.test(w) ? ">=" : /on or before|\buntil\b/.test(w) ? "<=" : /\bbefore\b/.test(w) ? "<" : ">";
          return `n = len({df})\n{df} = {df}[pd.to_datetime({df}[{y}], errors="coerce") ${op} pd.Timestamp("{d:txt}")]\nprint(len({df}), "of", n, "rows kept")`; },
        r: (sl) => { const w = sl.__sentence?.k === "text" ? sl.__sentence.s.toLowerCase() : ""; const op = /on or after|\bfrom\b/.test(w) ? ">=" : /on or before|\buntil\b/.test(w) ? "<=" : /\bbefore\b/.test(w) ? "<" : ">";
          return `n <- nrow({df}); d <- as.Date({df}[[{y}]], optional = TRUE); {df} <- {df}[!is.na(d) & d ${op} as.Date("{d:txt}"), ]\ncat(nrow({df}), "of", n, "rows kept\\n")`; },
      } }),
  C("date_part", ["(add|extract|get) (the )?(year|month|weekday|day of the week) (from|of) {y}"], "Add the year from visit_date",
    {},
    { slots: { y: "col" },
      fn: {
        python: (sl) => { const w = sl.__sentence?.k === "text" ? sl.__sentence.s.toLowerCase() : ""; const part = /month/.test(w) ? ["month", "dt.month"] : /week/.test(w) ? ["weekday", "dt.day_name()"] : ["year", "dt.year"];
          return `{df}["{y:txt}_${part[0]}"] = pd.to_datetime({df}[{y}], errors="coerce").${part[1]}\nprint({df}["{y:txt}_${part[0]}"].value_counts().sort_index().to_string())`; },
        r: (sl) => { const w = sl.__sentence?.k === "text" ? sl.__sentence.s.toLowerCase() : ""; const part = /month/.test(w) ? ["month", `as.integer(format(d, "%m"))`] : /week/.test(w) ? ["weekday", "weekdays(d)"] : ["year", `as.integer(format(d, "%Y"))`];
          return `d <- as.Date({df}[[{y}]], optional = TRUE); {df}[["{y:txt}_${part[0]}"]] <- ${part[1]}\nprint(table({df}[["{y:txt}_${part[0]}"]]))`; },
      } }),
  C("unique_values", ["(show |list )?(the )?(unique|distinct|different) values (of|in) {y}", "how many (unique|distinct|different) values (are )?(in|of) {y}"], "Unique values of tissue",
    { py: R`values = {df}[{y}].dropna().unique()
print(len(values), "different values:", ", ".join(map(str, sorted(values, key=str)[:50])))`,
      r: R`v <- sort(unique(na.omit({df}[[{y}]]))); cat(length(v), "different values:", paste(head(v, 50), collapse = ", "), "\n")`,
      ps: R`$v = @({df} | ForEach-Object { [string]$_.({y}) } | Where-Object { $_ -ne '' } | Sort-Object -Unique); Write-Output "$($v.Count) different values: $(($v | Select-Object -First 50) -join ', ')"`,
      cpp: R`{ auto v = {df}.str({y}); std::vector<std::string> u; for (auto& x : v) if (!is_missing(x)) u.push_back(x); std::sort(u.begin(), u.end()); u.erase(std::unique(u.begin(), u.end()), u.end());
  std::cout << u.size() << " different values:"; for (size_t i = 0; i < u.size() && i < 50; ++i) std::cout << (i ? ", " : " ") << u[i]; std::cout << "\n"; }` },
    { cppHelpers: ["cleanutil"], cppNeeds: ["table"], slots: { y: "col" } }),
  C("row_numbers", ["add (a column of )?row numbers", "number the rows", "add an id column"], "Add row numbers",
    { py: R`{df}.insert(0, "row", range(1, len({df}) + 1))
print({df}.head().to_string(index=False))`, r: R`{df} <- cbind(row = seq_len(nrow({df})), {df}); print(head({df}))`,
      ps: R`$i = 0; foreach ($r in {df}) { $i++; $r | Add-Member -NotePropertyName row -NotePropertyValue $i -Force }; Write-Output "numbered $i rows"`,
      cpp: R`{ {df}.cols.insert({df}.cols.begin(), "row"); for (size_t i = 0; i < {df}.rows.size(); ++i) {df}.rows[i].insert({df}.rows[i].begin(), std::to_string(i + 1)); std::cout << "numbered " << {df}.rows.size() << " rows\n"; }` }, { cppHelpers: ["cleanutil"], cppNeeds: ["table"] }),
];
