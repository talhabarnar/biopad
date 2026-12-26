// Files, folders, running programs, the system and the network — in PowerShell and Python (and R where it is natural).
// Paths can be written with or without quotes: copy "C:\data\a.csv" to D:\backup
import { Entry, helper } from "./core";

const R = String.raw;
const S = (id: string, group: string, patterns: string | string[], example: string, code: Pick<Entry, "py" | "ps" | "r"> & Partial<Pick<Entry, "cpp">>, more: Partial<Entry> = {}): Entry =>
  ({ id, group, patterns: Array.isArray(patterns) ? patterns : [patterns], example, out: "none", why: "This is available in PowerShell and Python.", ...code, ...more });
const PY_OS = ["import os", "import shutil", "from pathlib import Path"];
const P = (x: string) => `Path(${x}).expanduser()`;


helper("cpp", "fsutil", String.raw`#include <fstream>
#include <sstream>
#include <chrono>
#include <map>
namespace fs = std::filesystem;
static bool glob_match(const std::string& pat, const std::string& s) {
    // * and ? wildcards, case-insensitive like Windows
    size_t p = 0, i = 0, star = std::string::npos, mark = 0;
    auto eq = [](char a, char b) { return std::tolower((unsigned char)a) == std::tolower((unsigned char)b); };
    while (i < s.size()) {
        if (p < pat.size() && (pat[p] == '?' || eq(pat[p], s[i]))) { ++p; ++i; }
        else if (p < pat.size() && pat[p] == '*') { star = p++; mark = i; }
        else if (star != std::string::npos) { p = star + 1; i = ++mark; }
        else return false;
    }
    while (p < pat.size() && pat[p] == '*') ++p;
    return p == pat.size();
}
static std::vector<fs::path> files_under(const fs::path& dir, bool recursive = true) {
    std::vector<fs::path> out; std::error_code ec;
    if (recursive) { for (auto it = fs::recursive_directory_iterator(dir, fs::directory_options::skip_permission_denied, ec); it != fs::recursive_directory_iterator(); it.increment(ec)) if (!ec && it->is_regular_file(ec)) out.push_back(it->path()); }
    else for (auto& e : fs::directory_iterator(dir, ec)) if (e.is_regular_file(ec)) out.push_back(e.path());
    std::sort(out.begin(), out.end()); return out;
}
static std::string human_size(double b) { const char* u[] = {"B", "KB", "MB", "GB", "TB"}; int k = 0; while (b >= 1024 && k < 4) { b /= 1024; ++k; } std::ostringstream o; o << std::fixed << std::setprecision(k ? 1 : 0) << b << " " << u[k]; return o.str(); }
static std::vector<std::string> read_lines(const fs::path& f) { std::ifstream in(f, std::ios::binary); std::vector<std::string> v; std::string l; while (std::getline(in, l)) { if (!l.empty() && l.back() == '\r') l.pop_back(); v.push_back(l); } return v; }`);
export const SYSTEM: Entry[] = [
  // ============================================================ Files & folders
  S("fs_copy", "Files & folders", ["copy {src} (to|into) {dst}"], "copy \"results.csv\" to \"D:\\backup\"",
    { ps: R`Copy-Item -Path {src} -Destination {dst} -Recurse -Force
Write-Output "Copied {src:txt} to {dst:txt}"`,
      py: R`src, dst = ${P("{src}")}, ${P("{dst}")}
if src.is_dir():
    shutil.copytree(src, dst / src.name if dst.is_dir() else dst, dirs_exist_ok=True)
else:
    shutil.copy2(src, dst)
print("Copied", src, "to", dst)`,
      r: R`ok <- file.copy({src}, {dst}, recursive = TRUE, overwrite = TRUE)
cat(if (all(ok)) "Copied" else "Could not copy", {src}, "to", {dst}, "\n")`,
      cpp: R`{ fs::path src = {src}, dst = {dst}; if (fs::is_directory(dst)) dst /= src.filename();
  fs::copy(src, dst, fs::copy_options::recursive | fs::copy_options::overwrite_existing); std::cout << "Copied " << src.string() << " to " << dst.string() << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { src: "path", dst: "path" }, pyImports: PY_OS }),
  S("fs_move", "Files & folders", ["move {src} (to|into) {dst}"], "move \"old_runs\" to \"D:\\archive\"",
    { ps: R`Move-Item -Path {src} -Destination {dst} -Force
Write-Output "Moved {src:txt} to {dst:txt}"`, py: R`shutil.move(str(${P("{src}")}), str(${P("{dst}")}))
print("Moved", {src}, "to", {dst})`, r: R`ok <- file.rename({src}, file.path({dst}, basename({src})))
cat(if (ok) "Moved" else "Could not move", {src}, "\n")`,
      cpp: R`{ fs::path src = {src}, dst = {dst}; if (fs::is_directory(dst)) dst /= src.filename(); fs::rename(src, dst); std::cout << "Moved " << src.string() << " to " << dst.string() << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { src: "path", dst: "path" }, pyImports: PY_OS }),
  S("fs_rename", "Files & folders", ["rename (the )?(file|folder) {src} to {dst}"], "rename the file \"run1.fastq\" to \"sample1.fastq\"",
    { ps: R`Rename-Item -Path {src} -NewName {dst}
Write-Output "Renamed {src:txt} to {dst:txt}"`, py: R`p = ${P("{src}")}
p.rename(p.with_name({dst}))
print("Renamed", p.name, "to", {dst})`, r: R`file.rename({src}, file.path(dirname({src}), {dst}))`,
      cpp: R`{ fs::path src = {src}, dst = {dst}; if (!dst.has_parent_path()) dst = src.parent_path() / dst; fs::rename(src, dst); std::cout << "Renamed " << src.string() << " to " << dst.string() << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { src: "path", dst: "path" }, pyImports: PY_OS }),
  S("fs_delete", "Files & folders", ["delete (the )?(file|folder)? {p}", "remove (the )?(file|folder) {p}"], "delete the file \"temp.txt\"",
    { ps: R`Remove-Item -Path {p} -Recurse
Write-Output "Deleted {p:txt}"`, py: R`p = ${P("{p}")}
shutil.rmtree(p) if p.is_dir() else p.unlink()
print("Deleted", p)`, r: R`unlink({p}, recursive = TRUE)
cat("Deleted", {p}, "\n")`,
      cpp: R`{ fs::path p = {p}; auto n = fs::remove_all(p); std::cout << (n ? "Deleted " : "Nothing to delete at ") << p.string() << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { p: "path" }, pyImports: PY_OS }),
  S("fs_mkdir", "Files & folders", ["(create|make) (a |the )?(new )?(folder|directory) {p}", "new folder {p}"], "create a folder \"results\\plots\"",
    { ps: R`New-Item -ItemType Directory -Path {p} -Force | Out-Null
Write-Output "Folder ready: {p:txt}"`, py: R`${P("{p}")}.mkdir(parents=True, exist_ok=True)
print("Folder ready:", {p})`, r: R`dir.create({p}, recursive = TRUE, showWarnings = FALSE)
cat("Folder ready:", {p}, "\n")`,
      cpp: R`{ fs::path p = {p}; fs::create_directories(p); std::cout << "Folder ready: " << fs::absolute(p).string() << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { p: "path" }, pyImports: PY_OS }),
  S("fs_zip", "Files & folders", ["(zip|compress) {p} (into|to|as) {z}"], "zip \"results\" into \"results.zip\"",
    { ps: R`Compress-Archive -Path {p} -DestinationPath {z} -Force
Write-Output "Created {z:txt}"`, py: R`src = ${P("{p}")}
out = shutil.make_archive(str(${P("{z}")}.with_suffix("")), "zip", root_dir=src.parent, base_dir=src.name)
print("Created", out)`, r: R`zip({z}, {p})` }, { slots: { p: "path", z: "path" }, pyImports: PY_OS }),
  S("fs_unzip", "Files & folders", ["(unzip|extract) {z} (into|to) {d}", "(unzip|extract) {z}"], "unzip \"data.zip\" into \"data\"",
    { ps: R`Expand-Archive -Path {z} -DestinationPath {d} -Force
Write-Output "Extracted to {d:txt}"`, py: R`with zipfile.ZipFile(${P("{z}")}) as z:
    z.extractall(${P("{d}")})
print("Extracted to", {d})`, r: R`unzip({z}, exdir = {d})` }, { slots: { z: "path", d: "path" }, defaults: { d: "." }, pyImports: [...PY_OS, "import zipfile"] }),
  S("fs_gunzip", "Files & folders", ["(decompress|gunzip|ungzip) {f}"], "decompress \"reads.fastq.gz\"",
    { ps: R`$in = [System.IO.File]::OpenRead((Resolve-Path {f}))
$outPath = ({f}) -replace '\.gz$', ''
$out = [System.IO.File]::Create($outPath)
$gz = New-Object System.IO.Compression.GZipStream($in, [System.IO.Compression.CompressionMode]::Decompress)
$gz.CopyTo($out); $gz.Close(); $out.Close(); $in.Close()
Write-Output "Wrote $outPath"`, py: R`src = ${P("{f}")}
with gzip.open(src, "rb") as fin, open(src.with_suffix(""), "wb") as fout:
    shutil.copyfileobj(fin, fout, 16 * 1024 * 1024)
print("Wrote", src.with_suffix(""))`, r: R`con_in <- gzfile({f}, "rb"); out <- sub("\\.gz$", "", {f}); con_out <- file(out, "wb")
while (length(buf <- readBin(con_in, "raw", 16e6)) > 0) writeBin(buf, con_out)
close(con_in); close(con_out); cat("Wrote", out, "\n")` }, { slots: { f: "path" }, pyImports: [...PY_OS, "import gzip"] }),
  S("fs_gzip", "Files & folders", ["(gzip|compress) (the file )?{f} (with|using) gzip", "gzip {f}"], "gzip \"reads.fastq\"",
    { ps: R`$in = [System.IO.File]::OpenRead((Resolve-Path {f}))
$out = [System.IO.File]::Create((Resolve-Path {f}).Path + '.gz')
$gz = New-Object System.IO.Compression.GZipStream($out, [System.IO.Compression.CompressionLevel]::Optimal)
$in.CopyTo($gz); $gz.Close(); $out.Close(); $in.Close()
Write-Output "Wrote {f:txt}.gz"`, py: R`src = ${P("{f}")}
with open(src, "rb") as fin, gzip.open(str(src) + ".gz", "wb") as fout:
    shutil.copyfileobj(fin, fout, 16 * 1024 * 1024)
print("Wrote", str(src) + ".gz")` }, { slots: { f: "path" }, pyImports: [...PY_OS, "import gzip"] }),
  S("fs_size", "Files & folders", ["(size|disk usage) of {p}", "how (big|large) is {p}"], "size of \"D:\\data\"",
    { ps: R`$item = Get-Item {p}
$bytes = if ($item.PSIsContainer) { (Get-ChildItem $item -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum } else { $item.Length }
Write-Output ("{0}: {1:F2} MB ({2:F0} bytes)" -f $item.FullName, ($bytes / 1MB), $bytes)`,
      py: R`p = ${P("{p}")}
size = sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) if p.is_dir() else p.stat().st_size
print(p, ":", round(size / 1024 ** 2, 2), "MB (", size, "bytes )")`,
      r: R`p <- {p}
size <- if (dir.exists(p)) sum(file.info(list.files(p, recursive = TRUE, full.names = TRUE, all.files = TRUE))$size) else file.size(p)
cat(p, ":", round(size / 1024^2, 2), "MB (", size, "bytes )\n")`,
      cpp: R`{ fs::path p = {p}; std::uintmax_t total = 0; size_t n = 0; if (fs::is_directory(p)) { for (auto& f : files_under(p)) { std::error_code ec; total += fs::file_size(f, ec); ++n; } } else { total = fs::file_size(p); n = 1; }
  std::cout << p.string() << ": " << human_size((double)total) << " in " << n << " file(s)\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { p: "path" }, pyImports: PY_OS }),
  S("fs_find", "Files & folders", ["find (all )?files (named|called|matching) {pat} in {d}", "find (all )?files (named|called|matching) {pat}", "search for files (named|matching) {pat} in {d}"], "find files named \"*.bam\" in \"D:\\runs\"",
    { ps: R`$found = @(Get-ChildItem -Path {d} -Filter {pat} -Recurse -File -ErrorAction SilentlyContinue)
$found | Select-Object FullName, @{n = 'MB'; e = { [math]::Round($_.Length / 1MB, 2) } }, LastWriteTime | Format-Table -AutoSize | Out-String -Width 220 | Write-Output
Write-Output "$($found.Count) file(s)"`, py: R`found = sorted(${P("{d}")}.rglob({pat}))
for f in found:
    print(f, round(f.stat().st_size / 1024 ** 2, 2), "MB")
print(len(found), "file(s)")`, r: R`found <- list.files({d}, pattern = glob2rx({pat}), recursive = TRUE, full.names = TRUE)
print(found); cat(length(found), "file(s)\n")`,
      cpp: R`{ size_t n = 0; for (auto& f : files_under({d})) if (glob_match({pat}, f.filename().string())) { std::cout << f.string() << "\n"; ++n; } std::cout << n << " file(s) found\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { pat: "path", d: "path" }, defaults: { d: "." }, pyImports: PY_OS }),
  S("fs_large", "Files & folders", ["(find|list|show) files (larger|bigger) than {n} ?(gb|mb|kb) in {d}", "(find|list|show) files (larger|bigger) than {n} ?(gb|mb|kb)"], "find files larger than 500 MB in \"D:\\\"",
    {}, { slots: { n: "num", d: "path" }, defaults: { d: "." }, pyImports: PY_OS, fn: {
      ps: (s) => { const u = unit(s); return R`Get-ChildItem -Path {d} -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt {n} * 1${u} } | Sort-Object Length -Descending |
    Select-Object FullName, @{n = '${u}'; e = { [math]::Round($_.Length / 1${u}, 2) } } | Format-Table -AutoSize | Out-String -Width 220 | Write-Output`; },
      python: (s) => { const u = unit(s); return R`limit = {n} * 1024 ** ${({ KB: 1, MB: 2, GB: 3 } as Record<string, number>)[u]}
big = sorted((f for f in ${P("{d}")}.rglob("*") if f.is_file() and f.stat().st_size > limit), key=lambda f: -f.stat().st_size)
for f in big:
    print(f, round(f.stat().st_size / 1024 ** ${({ KB: 1, MB: 2, GB: 3 } as Record<string, number>)[u]}, 2), "${u}")`; },
    } }),
  S("fs_recent", "Files & folders", ["(find|list|show) files (changed|modified|edited) in the last {k} days?( in {d})?"], "find files changed in the last 7 days in \"Documents\"",
    { ps: R`$since = (Get-Date).AddDays(-{k})
Get-ChildItem -Path {d} -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt $since } | Sort-Object LastWriteTime -Descending |
    Select-Object LastWriteTime, FullName | Format-Table -AutoSize | Out-String -Width 220 | Write-Output`,
      py: R`since = time.time() - {k} * 86400
recent = sorted((f for f in ${P("{d}")}.rglob("*") if f.is_file() and f.stat().st_mtime > since), key=lambda f: -f.stat().st_mtime)
for f in recent:
    print(time.strftime("%Y-%m-%d %H:%M", time.localtime(f.stat().st_mtime)), f)`,
      cpp: R`{ auto cutoff = fs::file_time_type::clock::now() - std::chrono::hours(24 * {k}); size_t n = 0;
  for (auto& f : files_under({d})) { std::error_code ec; auto t = fs::last_write_time(f, ec); if (!ec && t >= cutoff) { std::cout << f.string() << "\n"; ++n; } } std::cout << n << " file(s) changed in the last {k} days\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { k: "int", d: "path" }, defaults: { d: "." }, pyImports: [...PY_OS, "import time"] }),
  S("fs_count", "Files & folders", ["count (the )?files in {d}", "how many files (are )?in {d}"], "count the files in \"D:\\runs\"",
    { ps: R`$files = @(Get-ChildItem -Path {d} -Recurse -File -ErrorAction SilentlyContinue)
Write-Output "$($files.Count) files"
$files | Group-Object Extension | Sort-Object Count -Descending | Select-Object -First 15 Count, Name | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`,
      py: R`files = [f for f in ${P("{d}")}.rglob("*") if f.is_file()]
print(len(files), "files")
for ext, n in collections.Counter(f.suffix.lower() for f in files).most_common(15):
    print(" ", ext or "(none)", n)`, r: R`files <- list.files({d}, recursive = TRUE)
cat(length(files), "files\n"); print(head(sort(table(tools::file_ext(files)), decreasing = TRUE), 15))`,
      cpp: R`{ auto files = files_under({d}); std::map<std::string, size_t> by; for (auto& f : files) by[f.extension().string().empty() ? "(none)" : f.extension().string()]++;
  std::cout << files.size() << " files\n"; for (auto& [e, n] : by) std::cout << "  " << e << "\t" << n << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { d: "path" }, pyImports: [...PY_OS, "import collections"] }),
  S("fs_folders", "Files & folders", ["list (the )?(folders|directories|subfolders) in {d}"], "list the folders in \"D:\\projects\"",
    { ps: R`Get-ChildItem -Path {d} -Directory | Select-Object Name, LastWriteTime | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`, py: R`for d in sorted(p for p in ${P("{d}")}.iterdir() if p.is_dir()):
    print(d.name)`, r: R`print(list.dirs({d}, recursive = FALSE, full.names = FALSE))`,
      cpp: R`{ std::vector<std::string> v; for (auto& e : fs::directory_iterator({d})) if (e.is_directory()) v.push_back(e.path().filename().string()); std::sort(v.begin(), v.end()); for (auto& x : v) std::cout << x << "\n"; std::cout << v.size() << " folder(s)\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { d: "path" }, pyImports: PY_OS }),
  S("fs_grep", "Files & folders", ["search for {text} in (all )?(the )?{glob} files( in {d})?", "find {text} in (all )?(the )?{glob} files( in {d})?"], "search for \"BRCA1\" in all *.txt files",
    { ps: R`Get-ChildItem -Path {d} -Filter {glob} -Recurse -File | Select-String -SimpleMatch {text} | ForEach-Object { "{0}:{1}: {2}" -f $_.Path, $_.LineNumber, $_.Line.Trim() } | Write-Output`,
      py: R`for f in sorted(${P("{d}")}.rglob({glob})):
    with open(f, encoding="utf-8", errors="replace") as fh:
        for n, line in enumerate(fh, 1):
            if {text} in line:
                print(f, n, line.strip(), sep=":")`,
      cpp: R`{ size_t hits = 0; for (auto& f : files_under({d})) { if (!glob_match({glob}, f.filename().string())) continue; auto lines = read_lines(f);
    for (size_t i = 0; i < lines.size(); ++i) if (lines[i].find({text}) != std::string::npos) { std::cout << f.string() << ":" << i + 1 << ": " << lines[i] << "\n"; ++hits; } }
  std::cout << hits << " matching line(s)\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { text: "text", glob: "path", d: "path" }, defaults: { d: "." }, pyImports: PY_OS }),
  S("fs_replace", "Files & folders", ["replace {a} with {b} in {f}"], "replace \"chr\" with \"\" in \"calls.bed\"",
    { ps: R`$text = [System.IO.File]::ReadAllText((Resolve-Path {f}))
$n = ([regex]::Matches($text, [regex]::Escape({a}))).Count
[System.IO.File]::WriteAllText((Resolve-Path {f}), $text.Replace({a}, {b}))
Write-Output "$n replacement(s) in {f:txt}"`, py: R`p = ${P("{f}")}
text = p.read_text(encoding="utf-8")
print(text.count({a}), "replacement(s) in", p)
p.write_text(text.replace({a}, {b}), encoding="utf-8")`, r: R`lines <- readLines({f}, warn = FALSE)
writeLines(gsub({a}, {b}, lines, fixed = TRUE), {f}); cat("done\n")`,
      cpp: R`{ fs::path f = {f}; std::ifstream in(f, std::ios::binary); std::string text((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>()); in.close();
  std::string a = {a}, b = {b}; size_t n = 0; if (!a.empty()) for (size_t p = text.find(a); p != std::string::npos; p = text.find(a, p + b.size())) { text.replace(p, a.size(), b); ++n; }
  std::ofstream(f, std::ios::binary) << text; std::cout << n << " replacement(s) in " << f.string() << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { a: "text", b: "text", f: "path" }, pyImports: PY_OS }),
  S("fs_prefix", "Files & folders", ["(add|put) (the )?prefix {pre} to (all )?(the )?{glob} files( in {d})?", "rename all {glob} files (with|adding) (the )?prefix {pre}"], "add the prefix \"run1_\" to all *.fastq files",
    { ps: R`Get-ChildItem -Path {d} -Filter {glob} -File | ForEach-Object { Rename-Item $_.FullName -NewName ({pre} + $_.Name); Write-Output "$($_.Name) -> $({pre} + $_.Name)" }`,
      py: R`for f in sorted(${P("{d}")}.glob({glob})):
    f.rename(f.with_name({pre} + f.name))
    print(f.name, "->", {pre} + f.name)`,
      cpp: R`{ size_t n = 0; for (auto& f : files_under({d}, false)) if (glob_match({glob}, f.filename().string())) { fs::rename(f, f.parent_path() / (std::string({pre}) + f.filename().string())); ++n; } std::cout << n << " file(s) renamed\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { pre: "text", glob: "path", d: "path" }, defaults: { d: "." }, pyImports: PY_OS }),
  S("fs_ext", "Files & folders", ["change the extension of (all )?{glob} files to {ext}( in {d})?"], "change the extension of all *.txt files to \".tsv\"",
    { ps: R`Get-ChildItem -Path {d} -Filter {glob} -File | ForEach-Object { Rename-Item $_.FullName -NewName ($_.BaseName + {ext}); Write-Output "$($_.Name) -> $($_.BaseName + {ext})" }`,
      py: R`for f in sorted(${P("{d}")}.glob({glob})):
    f.rename(f.with_suffix({ext}))
    print(f.name, "->", f.with_suffix({ext}).name)`,
      cpp: R`{ size_t n = 0; for (auto& f : files_under({d}, false)) if (glob_match({glob}, f.filename().string())) { auto g = f; g.replace_extension({ext}); fs::rename(f, g); ++n; } std::cout << n << " file(s) renamed\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { glob: "path", ext: "text", d: "path" }, defaults: { d: "." }, pyImports: PY_OS }),
  S("fs_hash", "Files & folders", ["(md5|sha256|sha1|sha512) (hash|checksum|sum) of {f}", "(hash|checksum) of {f}"], "sha256 checksum of \"reads.fastq.gz\"",
    {}, { slots: { f: "path" }, pyImports: [...PY_OS, "import hashlib"], fn: {
      ps: (s) => `$hasher = [System.Security.Cryptography.${algo(s)}]::Create(); $stream = [System.IO.File]::OpenRead((Resolve-Path {f}))
$hash = -join ($hasher.ComputeHash($stream) | ForEach-Object { $_.ToString('x2') }); $stream.Close()
Write-Output "${algo(s)} $hash {f:txt}"`,
      python: (s) => R`h = hashlib.${algo(s).toLowerCase()}()
with open(${P("{f}")}, "rb") as fh:
    for block in iter(lambda: fh.read(16 * 1024 * 1024), b""):
        h.update(block)
print("${algo(s)}", h.hexdigest(), {f})`,
    } }),
  S("fs_same", "Files & folders", ["(are|is) {a} and {b} (the same|identical)", "compare (the files )?{a} (and|with) {b}"], "compare \"a.bam\" and \"b.bam\"",
    { ps: R`function Get-Sha256($p) { $h = [System.Security.Cryptography.SHA256]::Create(); $s = [System.IO.File]::OpenRead((Resolve-Path $p)); try { -join ($h.ComputeHash($s) | ForEach-Object { $_.ToString('x2') }) } finally { $s.Close() } }
$h1 = Get-Sha256 {a}; $h2 = Get-Sha256 {b}
if ($h1 -eq $h2) { Write-Output 'The files are identical' } else { Write-Output 'The files differ' }`, py: R`print("The files are identical" if filecmp.cmp(${P("{a}")}, ${P("{b}")}, shallow=False) else "The files differ")`,
      r: R`cat(if (identical(tools::md5sum({a})[[1]], tools::md5sum({b})[[1]])) "The files are identical" else "The files differ", "\n")`,
      cpp: R`{ std::ifstream a({a}, std::ios::binary), b({b}, std::ios::binary); std::string x((std::istreambuf_iterator<char>(a)), std::istreambuf_iterator<char>()), y((std::istreambuf_iterator<char>(b)), std::istreambuf_iterator<char>());
  std::cout << (x == y ? "The files are identical" : "The files differ") << " (" << x.size() << " and " << y.size() << " bytes)\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { a: "path", b: "path" }, pyImports: [...PY_OS, "import filecmp"] }),
  S("fs_lines", "Files & folders", ["(how many lines (are )?in|line count of|count (the )?lines (in|of)) {f}"], "how many lines in \"reads.fastq\"",
    { ps: R`$n = 0; foreach ($line in [System.IO.File]::ReadLines((Resolve-Path {f}))) { $n++ }
Write-Output "$n lines"`, py: R`with open(${P("{f}")}, "rb") as fh:
    n = sum(block.count(b"\n") for block in iter(lambda: fh.read(16 * 1024 * 1024), b""))
print(n, "lines")`, r: R`cat(length(readLines({f}, warn = FALSE)), "lines\n")`,
      cpp: R`{ std::ifstream in({f}, std::ios::binary); size_t n = 0; std::string l; while (std::getline(in, l)) ++n; std::cout << n << " lines\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { f: "path" }, pyImports: PY_OS }),
  S("fs_head", "Files & folders", ["(show the )?first {k} lines (of|in) {f}", "head of {f}"], "first 8 lines of \"reads.fastq\"",
    { ps: R`Get-Content -Path {f} -TotalCount {k}`, py: R`with open(${P("{f}")}, encoding="utf-8", errors="replace") as fh:
    for line, _ in zip(fh, range({k})):
        print(line, end="")`, r: R`writeLines(readLines({f}, n = {k}, warn = FALSE))`,
      cpp: R`{ std::ifstream in({f}, std::ios::binary); std::string l; for (int i = 0; i < {k} && std::getline(in, l); ++i) { if (!l.empty() && l.back() == '\r') l.pop_back(); std::cout << l << "\n"; } }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { k: "int", f: "path" }, defaults: { k: "10" }, pyImports: PY_OS }),
  S("fs_tail", "Files & folders", ["(show the )?last {k} lines (of|in) {f}", "tail of {f}"], "last 5 lines of \"run.log\"",
    { ps: R`Get-Content -Path {f} -Tail {k}`, py: R`with open(${P("{f}")}, encoding="utf-8", errors="replace") as fh:
    print("".join(collections.deque(fh, maxlen={k})), end="")`, r: R`x <- readLines({f}, warn = FALSE); writeLines(tail(x, {k}))`,
      cpp: R`{ auto lines = read_lines({f}); for (size_t i = lines.size() > (size_t){k} ? lines.size() - {k} : 0; i < lines.size(); ++i) std::cout << lines[i] << "\n"; }` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { k: "int", f: "path" }, defaults: { k: "10" }, pyImports: [...PY_OS, "import collections"] }),
  S("fs_watch", "Files & folders", ["(follow|watch) (the file )?{f}"], "watch \"run.log\"",
    { ps: R`Get-Content -Path {f} -Tail 10 -Wait`, py: R`with open(${P("{f}")}, encoding="utf-8", errors="replace") as fh:
    fh.seek(0, 2)
    while True:
        line = fh.readline()
        if line:
            print(line, end="", flush=True)
        else:
            time.sleep(0.5)` }, { slots: { f: "path" }, pyImports: [...PY_OS, "import time"] }),
  S("fs_backup", "Files & folders", ["back ?up {src} to {dst}( with (the )?date)?"], "back up \"Documents\\thesis\" to \"E:\\backups\"",
    { ps: R`$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$target = Join-Path {dst} ((Split-Path {src} -Leaf) + "_$stamp")
Copy-Item -Path {src} -Destination $target -Recurse
Write-Output "Backed up to $target"`, py: R`src = ${P("{src}")}
target = ${P("{dst}")} / (src.name + "_" + time.strftime("%Y-%m-%d_%H%M"))
shutil.copytree(src, target) if src.is_dir() else shutil.copy2(src, target)
print("Backed up to", target)` }, { slots: { src: "path", dst: "path" }, pyImports: [...PY_OS, "import time"] }),
  S("fs_open", "Files & folders", ["open (the )?(file|folder)? {p} (in|with) (the default app|explorer|its app)", "show {p} in explorer"], "open \"report.pdf\" with the default app",
    { ps: R`Invoke-Item {p}`, py: R`os.startfile(${P("{p}")})  # Windows; on a Mac use subprocess.run(["open", path])` }, { slots: { p: "path" }, pyImports: PY_OS }),
  S("fs_pwd", "Files & folders", ["(show|print|what is) the current (folder|directory)", "where am i"], "show the current folder",
    { ps: R`Get-Location`, py: R`print(os.getcwd())`, r: R`print(getwd())`,
      cpp: R`std::cout << fs::current_path().string() << "\n";` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], pyImports: PY_OS }),
  S("fs_cd", "Files & folders", ["(change|switch) (the current )?(folder|directory) to {p}", "cd (to )?{p}"], "change folder to \"D:\\runs\"",
    { ps: R`Set-Location -Path {p}`, py: R`os.chdir(${P("{p}")})
print(os.getcwd())`, r: R`setwd({p}); print(getwd())`,
      cpp: R`fs::current_path({p}); std::cout << "Now in " << fs::current_path().string() << "\n";` }, { cppHelpers: ["fsutil"], cppNeeds: ["files"], slots: { p: "path" }, pyImports: PY_OS }),
  S("fs_download", "Files & folders", ["download {url} (to|as|into) {f}", "download {url}"], "download \"https://example.org/data.csv\" to \"data.csv\"",
    {}, { slots: { url: "path", f: "path" }, pyImports: [...PY_OS, "import urllib.request"], fn: {
      ps: (s) => R`$ProgressPreference = 'SilentlyContinue'   # much faster in Windows PowerShell
Invoke-WebRequest -Uri {url} -OutFile ${s.f ? "{f}" : "(Split-Path {url} -Leaf)"}
Write-Output "Downloaded {url:txt}"`,
      python: (s) => R`target = ${s.f ? P("{f}") : "Path({url}.rstrip(\"/\").split(\"/\")[-1])"}
urllib.request.urlretrieve({url}, target)
print("Downloaded", target, round(target.stat().st_size / 1024 ** 2, 2), "MB")`,
      r: (s) => R`download.file({url}, ${s.f ? "{f}" : "basename({url})"}, mode = "wb")`,
    } }),

  // ============================================================ Running programs
  S("run_py", "Running programs", ["run (the script )?{f} (with|in|using) python"], "run \"analysis.py\" with python",
    { ps: R`& python {f}
Write-Output "exit code: $LASTEXITCODE"`, py: R`res = subprocess.run([sys.executable, str(${P("{f}")})])
print("exit code:", res.returncode)` }, { slots: { f: "path" }, pyImports: [...PY_OS, "import subprocess", "import sys"] }),
  S("run_r", "Running programs", ["run (the script )?{f} (with|in|using) (r|rscript)"], "run \"analysis.R\" with Rscript",
    { ps: R`& Rscript {f}
Write-Output "exit code: $LASTEXITCODE"`, py: R`res = subprocess.run(["Rscript", str(${P("{f}")})])
print("exit code:", res.returncode)`, r: R`source({f}, echo = TRUE)` }, { slots: { f: "path" }, pyImports: [...PY_OS, "import subprocess"] }),
  S("run_cmd", "Running programs", ["run (the command )?{cmd}", "execute {cmd}"], "run \"fastqc --version\"",
    { ps: R`& $env:ComSpec /c {cmd}
Write-Output "exit code: $LASTEXITCODE"`, py: R`res = subprocess.run({cmd}, shell=True, text=True, capture_output=True)
print(res.stdout, end="")
print(res.stderr, end="")
print("exit code:", res.returncode)`, r: R`out <- system({cmd}, intern = TRUE); writeLines(out)` }, { slots: { cmd: "text" }, pyImports: ["import subprocess"] }),
  S("run_save", "Running programs", ["run {cmd} and save (the )?(output|result) (to|in|as) {f}"], "run \"samtools flagstat a.bam\" and save the output to \"flagstat.txt\"",
    { ps: R`& $env:ComSpec /c {cmd} *> {f}
Write-Output "exit code $LASTEXITCODE; output saved to {f:txt}"`, py: R`with open(${P("{f}")}, "w", encoding="utf-8") as fh:
    res = subprocess.run({cmd}, shell=True, text=True, stdout=fh, stderr=subprocess.STDOUT)
print("exit code", res.returncode, "; output saved to", {f})` }, { slots: { cmd: "text", f: "path" }, pyImports: [...PY_OS, "import subprocess"] }),
  S("run_time", "Running programs", ["(time|measure) how long {cmd} takes", "how long does {cmd} take"], "time how long \"python align.py\" takes",
    { ps: R`$t = Measure-Command { & $env:ComSpec /c {cmd} | Out-Default }
Write-Output ("took {0:F2} seconds" -f $t.TotalSeconds)`, py: R`start = time.perf_counter()
subprocess.run({cmd}, shell=True)
print("took", round(time.perf_counter() - start, 2), "seconds")`, r: R`print(system.time(system({cmd})))` }, { slots: { cmd: "text" }, pyImports: ["import subprocess", "import time"] }),
  S("run_each", "Running programs", ["run {cmd} on (each|every) {glob} file( in {d})?( with {k} (jobs|workers|threads) at once| in parallel with {k} (jobs|workers|threads))?"], "run \"gzip -k {}\" on every *.fastq file with 8 jobs at once",
    {}, { slots: { cmd: "text", glob: "path", d: "path", k: "int" }, defaults: { d: ".", k: "1" }, pyImports: [...PY_OS, "import subprocess", "from concurrent.futures import ThreadPoolExecutor"], fn: {
      ps: (s) => (s.k as any).v > 1 ? R`# {} in the command is replaced by each file's full path
$files = Get-ChildItem -Path {d} -Filter {glob} -File
if ($PSVersionTable.PSVersion.Major -ge 7) {
    $files | ForEach-Object -Parallel { $c = $using:cmdTemplate.Replace('{}', '"' + $_.FullName + '"'); & $env:ComSpec /c $c; "$($_.Name): exit $LASTEXITCODE" } -ThrottleLimit {k}
} else {
    foreach ($f in $files) { & $env:ComSpec /c ($cmdTemplate.Replace('{}', '"' + $f.FullName + '"')); Write-Output "$($f.Name): exit $LASTEXITCODE" }   # Windows PowerShell 5.1 runs one at a time
}`.replace("# {} in the command", "$cmdTemplate = {cmd}\n# {} in the command") : R`# {} in the command is replaced by each file's full path
$cmdTemplate = {cmd}
foreach ($f in Get-ChildItem -Path {d} -Filter {glob} -File) { & $env:ComSpec /c ($cmdTemplate.Replace('{}', '"' + $f.FullName + '"')); Write-Output "$($f.Name): exit $LASTEXITCODE" }`,
      python: () => R`def run_one(f):
    # {} in the command is replaced by the file's path
    res = subprocess.run({cmd}.replace("{}", '"' + str(f) + '"'), shell=True)
    return f.name, res.returncode

files = sorted(${P("{d}")}.glob({glob}))
with ThreadPoolExecutor(max_workers={k}) as pool:
    for name, code in pool.map(run_one, files):
        print(name, "exit", code)`,
    } }),
  S("pip_install", "Running programs", ["install (the )?python (package|library|module) {name}", "pip install {name}"], "install the python package biopython",
    { ps: R`& python -m pip install --user {name:txt}`, py: R`subprocess.run([sys.executable, "-m", "pip", "install", "--user", "{name:txt}"])`, r: R`system("python -m pip install --user {name:txt}")` }, { slots: { name: "path" }, pyImports: ["import subprocess", "import sys"] }),
  S("r_install", "Running programs", ["install (the )?r (package|library) {name}"], "install the R package ggplot2",
    { ps: R`& Rscript -e "install.packages('{name:txt}', repos = 'https://cloud.r-project.org')"`, py: R`subprocess.run(["Rscript", "-e", "install.packages('{name:txt}', repos = 'https://cloud.r-project.org')"])`, r: R`install.packages("{name:txt}", repos = "https://cloud.r-project.org")` }, { slots: { name: "path" }, pyImports: ["import subprocess"] }),
  S("winget", "Running programs", ["install {name} (with|using) winget", "winget install {name}"], "install Git.Git with winget",
    { ps: R`winget install --id {name:txt} -e --accept-source-agreements`, py: R`subprocess.run(["winget", "install", "--id", "{name:txt}", "-e"])` }, { slots: { name: "path" }, pyImports: ["import subprocess"] }),
  S("sleep", "Running programs", ["wait (for )?{k} (seconds|second|secs|s)", "sleep (for )?{k} (seconds|second|s)", "pause (for )?{k} seconds"], "wait 5 seconds",
    { ps: R`Start-Sleep -Seconds {k}`, py: R`time.sleep({k})`, r: R`Sys.sleep({k})` }, { slots: { k: "num" }, pyImports: ["import time"] }),
  S("which", "Running programs", ["where is {name} installed", "(find|locate) the program {name}", "is {name} installed"], "is samtools installed",
    { ps: R`$c = Get-Command {name:txt} -ErrorAction SilentlyContinue
if ($c) { Write-Output "{name:txt} is installed: $($c.Source)" } else { Write-Output "{name:txt} was not found on PATH" }`, py: R`where = shutil.which("{name:txt}")
print("{name:txt} is installed:", where) if where else print("{name:txt} was not found on PATH")`, r: R`w <- Sys.which("{name:txt}"); cat(if (nzchar(w)) paste("installed:", w) else "not found on PATH", "\n")` }, { slots: { name: "path" }, pyImports: PY_OS }),

  // ============================================================ System
  S("sys_procs", "System & network", ["(list|show) (the )?(running )?(processes|programs)( by (memory|cpu))?", "what is (using|eating) (the most )?(memory|cpu|ram)"], "show the running processes by memory",
    {}, { pyPkgs: ["psutil"], pyImports: ["import psutil"], fn: {
      ps: (_s, _e) => R`Get-Process | Sort-Object ${"WorkingSet64"} -Descending | Select-Object -First 15 Name, Id, @{n = 'MB'; e = { [math]::Round($_.WorkingSet64 / 1MB) } }, @{n = 'CPU s'; e = { [math]::Round($_.CPU, 1) } } | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`,
      python: () => R`procs = [p.info for p in psutil.process_iter(["name", "pid", "memory_info", "cpu_times"])]
for p in sorted(procs, key=lambda p: -(p["memory_info"].rss if p["memory_info"] else 0))[:15]:
    print(f'{p["name"]:<30} {p["pid"]:>7} {p["memory_info"].rss / 1024 ** 2:>9.0f} MB')`,
    } }),
  S("sys_kill", "System & network", ["(stop|kill|end|close) (the )?(process|program) {name}"], "stop the process notepad",
    { ps: R`Stop-Process -Name ({name} -replace '\.exe$', '') -Confirm
Write-Output "Stopped {name:txt}"`, py: R`for p in psutil.process_iter(["name"]):
    if p.info["name"] and p.info["name"].lower().removesuffix(".exe") == {name}.lower().removesuffix(".exe"):
        p.terminate()
        print("Stopped", p.info["name"], p.pid)` }, { slots: { name: "path" }, pyPkgs: ["psutil"], pyImports: ["import psutil"] }),
  S("sys_running", "System & network", ["is {name} running"], "is chrome running",
    { ps: R`$p = Get-Process -Name ({name} -replace '\.exe$', '') -ErrorAction SilentlyContinue
if ($p) { Write-Output "{name:txt} is running ($($p.Count) process(es))" } else { Write-Output "{name:txt} is not running" }`, py: R`hits = [p for p in psutil.process_iter(["name"]) if p.info["name"] and p.info["name"].lower().removesuffix(".exe") == {name}.lower().removesuffix(".exe")]
print({name}, "is running" if hits else "is not running")` }, { slots: { name: "path" }, pyPkgs: ["psutil"], pyImports: ["import psutil"] }),
  S("sys_disk", "System & network", ["(show|how much) (the )?(free )?disk space( is left)?", "(show|list) (the )?drives"], "show the free disk space",
    { ps: R`Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Used -ne $null } | Select-Object Name, @{n = 'Used GB'; e = { [math]::Round($_.Used / 1GB, 1) } }, @{n = 'Free GB'; e = { [math]::Round($_.Free / 1GB, 1) } }, Root | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`,
      py: R`for part in psutil.disk_partitions():
    try:
        u = psutil.disk_usage(part.mountpoint)
    except OSError:
        continue
    print(f"{part.mountpoint:<12} used {u.used / 1024 ** 3:8.1f} GB   free {u.free / 1024 ** 3:8.1f} GB   ({u.percent}% full)")` }, { pyPkgs: ["psutil"], pyImports: ["import psutil"] }),
  S("sys_mem", "System & network", ["(show|how much) (the )?(memory|ram)( usage| is used| is free)?"], "show the memory usage",
    { ps: R`$os = Get-CimInstance Win32_OperatingSystem
Write-Output ("RAM: {0:F1} GB used of {1:F1} GB ({2:F1} GB free)" -f (($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB), ($os.TotalVisibleMemorySize / 1MB), ($os.FreePhysicalMemory / 1MB))`,
      py: R`m = psutil.virtual_memory()
print(f"RAM: {m.used / 1024 ** 3:.1f} GB used of {m.total / 1024 ** 3:.1f} GB ({m.available / 1024 ** 3:.1f} GB available)")` }, { pyPkgs: ["psutil"], pyImports: ["import psutil"] }),
  S("sys_cpu", "System & network", ["(show|what is) (the )?cpu (usage|load)", "how busy is the cpu"], "show the CPU usage",
    { ps: R`$load = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
Write-Output "CPU load: $load %"`, py: R`print("CPU load:", psutil.cpu_percent(interval=1), "%   per core:", psutil.cpu_percent(interval=1, percpu=True))` }, { pyPkgs: ["psutil"], pyImports: ["import psutil"] }),
  S("sys_info", "System & network", ["(show|what are) (the )?(system|computer|pc) (info|information|specs|specifications)", "(what|which) (windows|os|operating system) version"], "show the system information",
    { ps: R`$os = Get-CimInstance Win32_OperatingSystem; $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$gpu = (Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join ', '
Write-Output "Computer: $env:COMPUTERNAME"
Write-Output "OS:       $($os.Caption) $($os.Version)"
Write-Output "CPU:      $($cpu.Name.Trim()) ($($cpu.NumberOfCores) cores, $($cpu.NumberOfLogicalProcessors) threads)"
Write-Output ("RAM:      {0:F1} GB" -f ($os.TotalVisibleMemorySize / 1MB))
Write-Output "GPU:      $gpu"
Write-Output "Uptime:   $((Get-Date) - $os.LastBootUpTime)"`,
      py: R`print("Computer:", platform.node())
print("OS:      ", platform.platform())
print("CPU:     ", platform.processor() or platform.machine(), "-", psutil.cpu_count(logical=False), "cores,", psutil.cpu_count(), "threads")
print("RAM:     ", round(psutil.virtual_memory().total / 1024 ** 3, 1), "GB")
print("Python:  ", platform.python_version())`, r: R`print(Sys.info()); cat("cores:", parallel::detectCores(), "\n")` }, { pyPkgs: ["psutil"], pyImports: ["import platform", "import psutil"] }),
  S("sys_gpu", "System & network", ["(show|what is|which) (the )?(gpu|graphics card|video card)( info)?"], "show the GPU",
    { ps: R`Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, @{n = 'VRAM GB'; e = { [math]::Round($_.AdapterRAM / 1GB, 1) } } | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) { nvidia-smi }`, py: R`res = subprocess.run(["nvidia-smi"], capture_output=True, text=True) if shutil.which("nvidia-smi") else None
print(res.stdout if res else "nvidia-smi not found (no NVIDIA driver on PATH)")` }, { pyImports: ["import shutil", "import subprocess"] }),
  S("sys_temp", "System & network", ["(show|what is) (the )?(cpu |gpu )?temperature"], "show the GPU temperature",
    { ps: R`if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) { nvidia-smi --query-gpu=name,temperature.gpu,utilization.gpu --format=csv }
try { Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | ForEach-Object { Write-Output ("thermal zone: {0:F1} °C" -f ($_.CurrentTemperature / 10 - 273.15)) } }
catch { Write-Output 'Windows does not expose the CPU temperature here without admin rights or a vendor tool.' }`,
      py: R`if shutil.which("nvidia-smi"):
    print(subprocess.run(["nvidia-smi", "--query-gpu=name,temperature.gpu,utilization.gpu", "--format=csv"], capture_output=True, text=True).stdout)
temps = getattr(psutil, "sensors_temperatures", lambda: {})()
for name, entries in temps.items():
    for t in entries:
        print(name, t.label, t.current, "°C")
if not temps:
    print("This system does not report CPU temperatures to Python (common on Windows).")` }, { pyPkgs: ["psutil"], pyImports: ["import psutil", "import shutil", "import subprocess"] }),
  S("sys_uptime", "System & network", ["(show|what is) (the )?uptime", "when did (the )?(pc|computer) (start|boot)"], "show the uptime",
    { ps: R`$boot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime
Write-Output "Booted $boot (up $((Get-Date) - $boot))"`, py: R`boot = datetime.datetime.fromtimestamp(psutil.boot_time())
print("Booted", boot, "(up", datetime.datetime.now() - boot, ")")` }, { pyPkgs: ["psutil"], pyImports: ["import datetime", "import psutil"] }),
  S("sys_user", "System & network", ["who am i", "(show|what is) (the|my) user ?name"], "who am I",
    { ps: R`Write-Output "$env:USERDOMAIN\$env:USERNAME"`, py: R`print(getpass.getuser())`, r: R`print(Sys.info()[["user"]])` }, { pyImports: ["import getpass"] }),
  S("sys_services", "System & network", ["(list|show) (the )?(running )?services"], "list the running services",
    { ps: R`Get-Service | Where-Object Status -eq 'Running' | Sort-Object DisplayName | Format-Table Name, DisplayName -AutoSize | Out-String -Width 200 | Write-Output` }),
  S("sys_service", "System & network", ["(start|stop|restart) (the )?service {name}"], "restart the service Spooler",
    {}, { slots: { name: "path" }, fn: { ps: (s) => R`# needs an administrator PowerShell
${/stop/i.test(((s as any).__sentence?.s ?? ""))? "Stop" : "Restart"}-Service -Name {name} -Confirm` } }),
  S("sys_programs", "System & network", ["(list|show) (the )?installed (programs|apps|software)"], "list the installed programs",
    { ps: R`$keys = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object DisplayName | Sort-Object DisplayName -Unique | Format-Table DisplayName, DisplayVersion, Publisher -AutoSize | Out-String -Width 220 | Write-Output` }),
  S("env_get", "System & network", ["(show|get|what is) (the )?environment variable {name}", "(show|print) \\${name}"], "show the environment variable PATH",
    { ps: R`Write-Output ([Environment]::GetEnvironmentVariable({name}))`, py: R`print(os.environ.get({name}, "(not set)"))`, r: R`print(Sys.getenv({name}))` }, { slots: { name: "path" }, pyImports: ["import os"] }),
  S("env_set", "System & network", ["set (the )?environment variable {name} to {value}"], "set the environment variable OMP_NUM_THREADS to 30",
    { ps: R`$env:{name:txt} = {value}                                                  # this session
[Environment]::SetEnvironmentVariable({name}, {value}, 'User')                   # and new programs from now on
Write-Output "{name:txt} = {value:txt}"`, py: R`os.environ[{name}] = {value}   # this program and what it starts
print({name}, "=", os.environ[{name}])`, r: R`Sys.setenv({name:txt} = {value})` }, { slots: { name: "path", value: "path" }, pyImports: ["import os"] }),
  S("path_show", "System & network", ["(show|list) (the )?path", "what is on (the|my) path"], "show the PATH",
    { ps: R`$env:Path -split ';' | Where-Object { $_ } | Write-Output`, py: R`for p in os.environ.get("PATH", "").split(os.pathsep):
    print(p)`, r: R`writeLines(strsplit(Sys.getenv("PATH"), .Platform$path.sep)[[1]])` }, { pyImports: ["import os"] }),
  S("path_add", "System & network", ["add {p} to (the|my) path"], "add \"C:\\tools\\bin\" to the PATH",
    { ps: R`$user = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($user -split ';') -notcontains {p}) { [Environment]::SetEnvironmentVariable('Path', ($user.TrimEnd(';') + ';' + {p}), 'User') }
$env:Path += ';' + {p}
Write-Output "Added {p:txt} to your PATH (open a new terminal to see it everywhere)"` }, { slots: { p: "path" } }),
  S("net_ip", "System & network", ["(show|what is) (the|my) ip( address)?", "(show|list) (the )?network adapters"], "show my IP address",
    { ps: R`Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' } | Select-Object InterfaceAlias, IPAddress | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`,
      py: R`s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.connect(("8.8.8.8", 80))   # no data is sent; this picks the outgoing interface
print("IP address:", s.getsockname()[0])
s.close()` }, { pyImports: ["import socket"] }),
  S("net_ping", "System & network", ["ping {host}( {k} times)?"], "ping github.com",
    { ps: R`Test-Connection -ComputerName {host} -Count {k} | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`, py: R`res = subprocess.run(["ping", "-n" if platform.system() == "Windows" else "-c", "{k}", {host}], capture_output=True, text=True)
print(res.stdout)` }, { slots: { host: "path", k: "int" }, defaults: { k: "4" }, pyImports: ["import platform", "import subprocess"] }),
  S("net_port", "System & network", ["is port {port} open on {host}", "(check|test) port {port} on {host}"], "is port 443 open on github.com",
    { ps: R`$ok = (Test-NetConnection -ComputerName {host} -Port {port} -WarningAction SilentlyContinue).TcpTestSucceeded
Write-Output "port {port} on {host:txt}: $(if ($ok) { 'open' } else { 'closed or filtered' })"`, py: R`try:
    with socket.create_connection(({host}, {port}), timeout=5):
        print("port {port} on", {host}, ": open")
except OSError:
    print("port {port} on", {host}, ": closed or filtered")` }, { slots: { port: "int", host: "path" }, pyImports: ["import socket"] }),
  S("net_up", "System & network", ["is {url} (up|online|reachable)", "check if {url} is (up|online|reachable)"], "is \"https://github.com\" up",
    { ps: R`try { $r = Invoke-WebRequest -Uri {url} -Method Head -UseBasicParsing -TimeoutSec 15; Write-Output "{url:txt} is up (HTTP $($r.StatusCode))" }
catch { Write-Output "{url:txt} is not reachable: $($_.Exception.Message)" }`, py: R`try:
    with urllib.request.urlopen(urllib.request.Request({url}, method="HEAD"), timeout=15) as r:
        print({url}, "is up (HTTP", r.status, ")")
except Exception as e:
    print({url}, "is not reachable:", e)` }, { slots: { url: "path" }, pyImports: ["import urllib.request"] }),
  S("net_conns", "System & network", ["(list|show) (the )?(open|network) connections", "what is (listening|connected)"], "show the open connections",
    { ps: R`Get-NetTCPConnection -State Listen, Established | Select-Object LocalPort, RemoteAddress, RemotePort, State, @{n = 'Process'; e = { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).Name } } | Sort-Object State, LocalPort | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`,
      py: R`for c in psutil.net_connections(kind="tcp"):
    if c.status in ("LISTEN", "ESTABLISHED"):
        print(c.status, c.laddr.port if c.laddr else "", c.raddr.ip if c.raddr else "", c.pid)` }, { pyPkgs: ["psutil"], pyImports: ["import psutil"] }),
];

function unit(s: Record<string, any>): string { const t = (s.__sentence?.s ?? "").toLowerCase(); return /\bgb\b/.test(t) ? "GB" : /\bkb\b/.test(t) ? "KB" : "MB"; }
function algo(s: Record<string, any>): string { const t = (s.__sentence?.s ?? "").toLowerCase(); return /md5/.test(t) ? "MD5" : /sha1\b/.test(t) ? "SHA1" : /sha512/.test(t) ? "SHA512" : "SHA256"; }
