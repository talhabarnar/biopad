import type { Op, Cond, ECond, PathSpec } from "./ops";
import { Expr, emit, derive, pretty } from "./expr";
import { Backend, BlockOut, inlineFuncs, walkOps } from "./gen_common";
import { BY_ID } from "./dict";
import { render, HELPERS, Env, SlotVal } from "./dict/core";

const S = (s: string) => JSON.stringify(s);
// ---------------------------------------------------------------- the helper library (only the parts a program uses are included)
const H: Record<string, { deps?: string[]; inc?: string[]; code: string }> = {
  base: { inc: ["<filesystem>", "<iostream>", "<iomanip>", "<string>", "<vector>", "<cmath>", "<algorithm>", "<stdexcept>"], code: `#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#ifndef M_E
#define M_E 2.71828182845904523536
#endif

static void show(const std::string& label, double v) { std::cout << label << " " << std::setprecision(10) << v << "\\n"; }
static void show_vec(const std::string& label, const std::vector<double>& v, size_t max = 20) {
    std::cout << label;
    for (size_t i = 0; i < v.size() && i < max; ++i) std::cout << " " << std::setprecision(8) << v[i];
    if (v.size() > max) std::cout << " ... (" << v.size() << " values)";
    std::cout << "\\n";
}
static double to_num(const std::string& s) {
    try { size_t used = 0; double v = std::stod(s, &used); return used ? v : NAN; } catch (...) { return NAN; }
}
static std::vector<double> clean(const std::vector<double>& v) { std::vector<double> o; for (double x : v) if (!std::isnan(x)) o.push_back(x); return o; }
static std::vector<double> seq(double from, double to, double by = 1) {
    std::vector<double> v; if (by == 0) return v;
    for (double x = from; by > 0 ? x <= to + 1e-9 : x >= to - 1e-9; x += by) v.push_back(x);
    return v;
}` },
  fact: { code: `static double factorial(double n) { double r = 1; for (int i = 2; i <= (int)n; ++i) r *= i; return r; }` },
  gcd: { inc: ["<numeric>"], code: "" },
  home: { inc: ["<filesystem>", "<cstdlib>"], code: `static std::filesystem::path home_dir() {
    const char* h = std::getenv("USERPROFILE"); if (!h) h = std::getenv("HOME");
    return std::filesystem::path(h ? h : ".");
}` },
  files: { inc: ["<filesystem>", "<regex>"], code: `static std::vector<std::filesystem::path> find_files(const std::filesystem::path& dir, const std::string& glob, bool recursive) {
    std::string re; for (char c : glob) { if (c == '*') re += ".*"; else if (c == '?') re += "."; else if (std::string(".+()[]{}^$|\\\\").find(c) != std::string::npos) { re += '\\\\'; re += c; } else re += c; }
    std::regex pat(re, std::regex::icase); std::vector<std::filesystem::path> out;
    auto take = [&](const std::filesystem::directory_entry& e) { if (e.is_regular_file() && std::regex_match(e.path().filename().string(), pat)) out.push_back(e.path()); };
    if (recursive) { for (auto& e : std::filesystem::recursive_directory_iterator(dir)) take(e); } else { for (auto& e : std::filesystem::directory_iterator(dir)) take(e); }
    std::sort(out.begin(), out.end()); return out;
}` },
  table: { inc: ["<fstream>", "<sstream>"], code: `struct Table {
    std::vector<std::string> cols;
    std::vector<std::vector<std::string>> rows;
    int idx(const std::string& c) const { for (size_t i = 0; i < cols.size(); ++i) if (cols[i] == c) return (int)i; throw std::runtime_error("no column named '" + c + "'"); }
    std::vector<double> num(const std::string& c) const { int i = idx(c); std::vector<double> v; for (auto& r : rows) v.push_back(i < (int)r.size() ? to_num(r[i]) : NAN); return v; }
    std::vector<std::string> str(const std::string& c) const { int i = idx(c); std::vector<std::string> v; for (auto& r : rows) v.push_back(i < (int)r.size() ? r[i] : ""); return v; }
};
static std::vector<std::string> split_line(const std::string& line, char sep) {
    std::vector<std::string> out; std::string cur; bool q = false;
    for (size_t i = 0; i < line.size(); ++i) {
        char c = line[i];
        if (q) { if (c == '"' && i + 1 < line.size() && line[i + 1] == '"') { cur += '"'; ++i; } else if (c == '"') q = false; else cur += c; }
        else if (c == '"') q = true; else if (c == sep) { out.push_back(cur); cur.clear(); } else if (c != '\\r') cur += c;
    }
    out.push_back(cur); return out;
}
static Table read_table(const std::string& path, char sep) {
    std::ifstream f(path); if (!f) throw std::runtime_error("can't open " + path);
    Table t; std::string line; bool first = true;
    while (std::getline(f, line)) { if (line.empty()) continue; auto cells = split_line(line, sep); if (first) { t.cols = cells; first = false; } else { cells.resize(t.cols.size()); t.rows.push_back(cells); } }
    return t;
}
static void write_table(const Table& t, const std::string& path, char sep) {
    std::ofstream f(path);
    auto cell = [&](const std::string& s) { if (s.find(sep) != std::string::npos || s.find('"') != std::string::npos) { std::string e = "\\""; for (char c : s) { if (c == '"') e += '"'; e += c; } return e + "\\""; } return s; };
    for (size_t i = 0; i < t.cols.size(); ++i) f << (i ? std::string(1, sep) : "") << cell(t.cols[i]); f << "\\n";
    for (auto& r : t.rows) { for (size_t i = 0; i < r.size(); ++i) f << (i ? std::string(1, sep) : "") << cell(r[i]); f << "\\n"; }
}
static void print_rows(const Table& t, size_t from, size_t to) {
    for (size_t i = 0; i < t.cols.size(); ++i) std::cout << (i ? "\\t" : "") << t.cols[i]; std::cout << "\\n";
    for (size_t k = from; k < to && k < t.rows.size(); ++k) { for (size_t i = 0; i < t.rows[k].size(); ++i) std::cout << (i ? "\\t" : "") << t.rows[k][i]; std::cout << "\\n"; }
}
static bool num_less(const std::string& a, const std::string& b) {
    double x = to_num(a), y = to_num(b);
    if (std::isnan(x) || std::isnan(y)) { if (std::isnan(x) != std::isnan(y)) return !std::isnan(x); return a < b; }
    return x < y;
}
static std::string trim(const std::string& s) { size_t a = s.find_first_not_of(" \\t"), b = s.find_last_not_of(" \\t"); return a == std::string::npos ? "" : s.substr(a, b - a + 1); }
static bool ends_with(const std::string& s, const std::string& e) { return s.size() >= e.size() && s.compare(s.size() - e.size(), e.size(), e) == 0; }` },
  genomic: { deps: ["table"], code: `static Table read_genomic(const std::string& path, const std::string& kind) {
    // BED, GFF/GTF or SAM: tab-separated, no header line; columns get their standard names
    std::vector<std::string> bed = {"chrom", "start", "end", "name", "score", "strand", "thickStart", "thickEnd", "itemRgb", "blockCount", "blockSizes", "blockStarts"};
    std::vector<std::string> gff = {"seqid", "source", "type", "start", "end", "score", "strand", "phase", "attributes"};
    std::vector<std::string> sam = {"QNAME", "FLAG", "RNAME", "POS", "MAPQ", "CIGAR", "RNEXT", "PNEXT", "TLEN", "SEQ", "QUAL", "TAGS"};
    std::ifstream f(path); if (!f) throw std::runtime_error("can't open " + path);
    Table t; t.cols = kind == "bed" ? bed : kind == "gff" ? gff : sam; std::string line; size_t width = 0;
    while (std::getline(f, line)) {
        if (!line.empty() && line.back() == '\\r') line.pop_back();
        if (line.empty() || line[0] == '#' || line[0] == '@' || line.rfind("track", 0) == 0 || line.rfind("browser", 0) == 0) continue;
        std::vector<std::string> cells; size_t a = 0, b;
        while ((b = line.find('\\t', a)) != std::string::npos && (kind != "gff" || cells.size() < 8) && (kind != "sam" || cells.size() < 11)) { cells.push_back(line.substr(a, b - a)); a = b + 1; }
        cells.push_back(line.substr(a)); width = std::max(width, cells.size()); cells.resize(t.cols.size()); t.rows.push_back(cells);
    }
    if (kind == "bed") t.cols.resize(std::max<size_t>(3, width)), [&] { for (auto& r : t.rows) r.resize(t.cols.size()); }();
    return t;
}` },
  vcf: { deps: ["table"], code: `static Table read_vcf(const std::string& path) {
    std::ifstream f(path); if (!f) throw std::runtime_error("can't open " + path);
    Table t; std::string line;
    while (std::getline(f, line)) {
        if (line.rfind("##", 0) == 0 || line.empty()) continue;
        auto cells = split_line(line, '\\t');
        if (line[0] == '#') { cells[0] = cells[0].substr(1); t.cols = cells; } else t.rows.push_back(cells);
    }
    return t;
}` },
  fasta: { inc: ["<fstream>"], code: `struct Rec { std::string id, desc, seq, qual, protein; double gc = 0; };
static std::vector<Rec> read_fasta(const std::string& path) {
    std::ifstream f(path); if (!f) throw std::runtime_error("can't open " + path);
    std::vector<Rec> out; std::string line;
    while (std::getline(f, line)) {
        if (!line.empty() && line.back() == '\\r') line.pop_back();
        if (!line.empty() && line[0] == '>') { Rec r; size_t sp = line.find(' '); r.id = line.substr(1, sp == std::string::npos ? std::string::npos : sp - 1); if (sp != std::string::npos) r.desc = line.substr(sp + 1); out.push_back(r); }
        else if (!out.empty()) for (char c : line) if (!std::isspace((unsigned char)c)) out.back().seq += c;
    }
    return out;
}
static std::vector<Rec> read_fastq(const std::string& path) {
    std::ifstream f(path); if (!f) throw std::runtime_error("can't open " + path);
    std::vector<Rec> out; std::string h, s, p, q;
    while (std::getline(f, h) && std::getline(f, s) && std::getline(f, p) && std::getline(f, q)) { Rec r; r.id = h.substr(1, h.find(' ') == std::string::npos ? std::string::npos : h.find(' ') - 1); r.seq = s; r.qual = q; out.push_back(r); }
    return out;
}
static void write_fasta(const std::vector<Rec>& recs, const std::string& path, size_t width = 70) {
    std::ofstream f(path);
    for (auto& r : recs) { f << ">" << r.id << (r.desc.empty() ? "" : " " + r.desc) << "\\n"; for (size_t i = 0; i < r.seq.size(); i += width) f << r.seq.substr(i, width) << "\\n"; }
}` },
  gc: { code: `static double gc_content(const std::string& s) { if (s.empty()) return 0; size_t n = 0; for (char c : s) if (c == 'G' || c == 'C' || c == 'g' || c == 'c') ++n; return (double)n / s.size(); }` },
  revcomp: { code: `static std::string reverse_complement(const std::string& s) {
    std::string out(s.rbegin(), s.rend());
    for (char& c : out) switch (c) { case 'A': c = 'T'; break; case 'T': case 'U': c = 'A'; break; case 'G': c = 'C'; break; case 'C': c = 'G'; break;
        case 'a': c = 't'; break; case 't': case 'u': c = 'a'; break; case 'g': c = 'c'; break; case 'c': c = 'g'; break; }
    return out;
}` },
  translate: { code: `static std::string translate_dna(std::string s) {
    static const std::string aa = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
    auto b = [](char c) { switch (std::toupper(c)) { case 'T': case 'U': return 0; case 'C': return 1; case 'A': return 2; case 'G': return 3; } return -1; };
    std::string p;
    for (size_t i = 0; i + 2 < s.size(); i += 3) { int x = b(s[i]), y = b(s[i + 1]), z = b(s[i + 2]); p += (x < 0 || y < 0 || z < 0) ? 'X' : aa[x * 16 + y * 4 + z]; }
    return p;
}` },
  stats: { code: `static double v_sum(const std::vector<double>& v) { double s = 0; for (double x : v) s += x; return s; }
static double v_mean(const std::vector<double>& v) { return v.empty() ? NAN : v_sum(v) / v.size(); }
static double v_var(const std::vector<double>& v) { if (v.size() < 2) return NAN; double m = v_mean(v), s = 0; for (double x : v) s += (x - m) * (x - m); return s / (v.size() - 1); }
static double v_sd(const std::vector<double>& v) { return std::sqrt(v_var(v)); }
static double v_median(std::vector<double> v) { if (v.empty()) return NAN; std::sort(v.begin(), v.end()); size_t n = v.size(); return n % 2 ? v[n / 2] : (v[n / 2 - 1] + v[n / 2]) / 2; }
static double v_max(const std::vector<double>& v) { return v.empty() ? NAN : *std::max_element(v.begin(), v.end()); }
static double v_min(const std::vector<double>& v) { return v.empty() ? NAN : *std::min_element(v.begin(), v.end()); }
static std::vector<double> ranks(const std::vector<double>& v) {
    std::vector<size_t> o(v.size()); for (size_t i = 0; i < o.size(); ++i) o[i] = i;
    std::sort(o.begin(), o.end(), [&](size_t a, size_t b) { return v[a] < v[b]; });
    std::vector<double> r(v.size());
    for (size_t i = 0; i < o.size();) { size_t j = i; while (j + 1 < o.size() && v[o[j + 1]] == v[o[i]]) ++j; for (size_t k = i; k <= j; ++k) r[o[k]] = (i + j) / 2.0 + 1; i = j + 1; }
    return r;
}
static void drop_nan_pairs(std::vector<double>& a, std::vector<double>& b) {
    std::vector<double> x, y; for (size_t i = 0; i < a.size() && i < b.size(); ++i) if (!std::isnan(a[i]) && !std::isnan(b[i])) { x.push_back(a[i]); y.push_back(b[i]); }
    a = x; b = y;
}` },
  dist: { code: `// p-values: regularized incomplete beta / gamma (Numerical Recipes), normal cdf and its inverse (Acklam)
static double betacf(double a, double b, double x) {
    double qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (std::fabs(d) < 1e-300) d = 1e-300; d = 1 / d; double h = d;
    for (int m = 1; m <= 300; ++m) { int m2 = 2 * m; double aa = m * (b - m) * x / ((qam + m2) * (a + m2));
        d = 1 + aa * d; if (std::fabs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (std::fabs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (std::fabs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (std::fabs(c) < 1e-300) c = 1e-300; d = 1 / d;
        double del = d * c; h *= del; if (std::fabs(del - 1) < 1e-15) break; }
    return h;
}
static double betai(double a, double b, double x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    double bt = std::exp(std::lgamma(a + b) - std::lgamma(a) - std::lgamma(b) + a * std::log(x) + b * std::log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
static double t_p_two_sided(double t, double df) { return betai(df / 2, 0.5, df / (df + t * t)); }
static double f_p_upper(double f, double d1, double d2) { return f <= 0 ? 1 : betai(d2 / 2, d1 / 2, d2 / (d2 + d1 * f)); }
static double gammq(double a, double x) {
    if (x <= 0) return 1; double gln = std::lgamma(a);
    if (x < a + 1) { double ap = a, sum = 1 / a, del = sum; for (int n = 0; n < 500; ++n) { ap += 1; del *= x / ap; sum += del; if (std::fabs(del) < std::fabs(sum) * 1e-15) break; } return 1 - sum * std::exp(-x + a * std::log(x) - gln); }
    double b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (int i = 1; i < 500; ++i) { double an = -i * (i - a); b += 2; d = an * d + b; if (std::fabs(d) < 1e-300) d = 1e-300; c = b + an / c; if (std::fabs(c) < 1e-300) c = 1e-300; d = 1 / d; double del = d * c; h *= del; if (std::fabs(del - 1) < 1e-15) break; }
    return std::exp(-x + a * std::log(x) - gln) * h;
}
static double chisq_p_upper(double x, double df) { return gammq(df / 2, x / 2); }
static double norm_cdf(double z) { return 0.5 * std::erfc(-z / std::sqrt(2.0)); }
static double norm_inv(double p) {
    static const double a[] = {-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00};
    static const double b[] = {-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01};
    static const double c[] = {-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00};
    static const double d[] = {7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00};
    double q, r;
    if (p < 0.02425) { q = std::sqrt(-2 * std::log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - 0.02425) { q = std::sqrt(-2 * std::log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    q = p - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}` },
  corr: { deps: ["stats", "dist"], code: `static double pearson(const std::vector<double>& x, const std::vector<double>& y) {
    double mx = v_mean(x), my = v_mean(y), sxy = 0, sxx = 0, syy = 0;
    for (size_t i = 0; i < x.size(); ++i) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) * (x[i] - mx); syy += (y[i] - my) * (y[i] - my); }
    return sxy / std::sqrt(sxx * syy);
}
static void correlation(std::vector<double> x, std::vector<double> y, const std::string& method, const std::string& label) {
    drop_nan_pairs(x, y); double n = (double)x.size(), r, p;
    if (method == "kendall") {
        double conc = 0, disc = 0, tx = 0, ty = 0;
        for (size_t i = 0; i < x.size(); ++i) for (size_t j = i + 1; j < x.size(); ++j) { double a = (x[i] - x[j]) * (y[i] - y[j]); if (a > 0) ++conc; else if (a < 0) ++disc; else { if (x[i] == x[j]) ++tx; if (y[i] == y[j]) ++ty; } }
        double n0 = n * (n - 1) / 2; r = (conc - disc) / std::sqrt((n0 - tx) * (n0 - ty));
        double z = 3 * (conc - disc) / std::sqrt(n * (n - 1) * (2 * n + 5) / 2); p = 2 * (1 - norm_cdf(std::fabs(z)));
    } else {
        r = method == "spearman" ? pearson(ranks(x), ranks(y)) : pearson(x, y);
        double t = r * std::sqrt((n - 2) / std::max(1e-300, 1 - r * r)); p = t_p_two_sided(t, n - 2);
    }
    std::cout << label << " " << std::fixed << std::setprecision(4) << r << std::defaultfloat << ", p = " << std::setprecision(4) << p << " (n = " << (int)n << ")\\n";
}` },
  mat: { code: `using Mat = std::vector<std::vector<double>>;
static void print_mat(const Mat& m) { for (auto& r : m) { for (double x : r) std::cout << std::setw(12) << std::setprecision(6) << x; std::cout << "\\n"; } }
static Mat transpose(const Mat& a) { Mat t(a.empty() ? 0 : a[0].size(), std::vector<double>(a.size())); for (size_t i = 0; i < a.size(); ++i) for (size_t j = 0; j < a[i].size(); ++j) t[j][i] = a[i][j]; return t; }
static Mat matmul(const Mat& a, const Mat& b) {
    if (a.empty() || a[0].size() != b.size()) throw std::runtime_error("matrix sizes don't match for multiplication");
    Mat c(a.size(), std::vector<double>(b[0].size(), 0)); for (size_t i = 0; i < a.size(); ++i) for (size_t k = 0; k < b.size(); ++k) for (size_t j = 0; j < b[0].size(); ++j) c[i][j] += a[i][k] * b[k][j]; return c;
}
static double det(Mat a) {
    size_t n = a.size(); double d = 1;
    for (size_t c = 0; c < n; ++c) { size_t p = c; for (size_t r = c + 1; r < n; ++r) if (std::fabs(a[r][c]) > std::fabs(a[p][c])) p = r;
        if (std::fabs(a[p][c]) < 1e-14) return 0; if (p != c) { std::swap(a[p], a[c]); d = -d; } d *= a[c][c];
        for (size_t r = c + 1; r < n; ++r) { double f = a[r][c] / a[c][c]; for (size_t k = c; k < n; ++k) a[r][k] -= f * a[c][k]; } }
    return d;
}
static Mat inverse(Mat a) {
    size_t n = a.size(); Mat inv(n, std::vector<double>(n, 0)); for (size_t i = 0; i < n; ++i) inv[i][i] = 1;
    for (size_t c = 0; c < n; ++c) { size_t p = c; for (size_t r = c + 1; r < n; ++r) if (std::fabs(a[r][c]) > std::fabs(a[p][c])) p = r;
        if (std::fabs(a[p][c]) < 1e-14) throw std::runtime_error("the matrix is singular (no inverse)");
        std::swap(a[p], a[c]); std::swap(inv[p], inv[c]); double piv = a[c][c];
        for (size_t k = 0; k < n; ++k) { a[c][k] /= piv; inv[c][k] /= piv; }
        for (size_t r = 0; r < n; ++r) if (r != c) { double f = a[r][c]; for (size_t k = 0; k < n; ++k) { a[r][k] -= f * a[c][k]; inv[r][k] -= f * inv[c][k]; } } }
    return inv;
}
static std::vector<double> solve_linear(const Mat& a, const std::vector<double>& b) { Mat inv = inverse(a); std::vector<double> x(b.size(), 0); for (size_t i = 0; i < a.size(); ++i) for (size_t j = 0; j < b.size(); ++j) x[i] += inv[i][j] * b[j]; return x; }
static int rank(Mat a) {
    int rk = 0; size_t rows = a.size(), cols = rows ? a[0].size() : 0;
    for (size_t c = 0; c < cols && (size_t)rk < rows; ++c) { size_t p = rk; for (size_t r = rk; r < rows; ++r) if (std::fabs(a[r][c]) > std::fabs(a[p][c])) p = r;
        if (std::fabs(a[p][c]) < 1e-10) continue; std::swap(a[p], a[rk]);
        for (size_t r = rk + 1; r < rows; ++r) { double f = a[r][c] / a[rk][c]; for (size_t k = c; k < cols; ++k) a[r][k] -= f * a[rk][k]; } ++rk; }
    return rk;
}
static std::vector<double> eigenvalues(Mat a) {
    // unshifted QR iterations; fine for small matrices with real eigenvalues
    size_t n = a.size();
    for (int it = 0; it < 2000; ++it) {
        Mat q(n, std::vector<double>(n, 0)), r(n, std::vector<double>(n, 0));
        for (size_t j = 0; j < n; ++j) { std::vector<double> v(n); for (size_t i = 0; i < n; ++i) v[i] = a[i][j];
            for (size_t k = 0; k < j; ++k) { double d = 0; for (size_t i = 0; i < n; ++i) d += q[i][k] * a[i][j]; r[k][j] = d; for (size_t i = 0; i < n; ++i) v[i] -= d * q[i][k]; }
            double nn = 0; for (double x : v) nn += x * x; nn = std::sqrt(nn); r[j][j] = nn; for (size_t i = 0; i < n; ++i) q[i][j] = nn > 1e-300 ? v[i] / nn : 0; }
        a = matmul(r, q);
    }
    std::vector<double> ev; for (size_t i = 0; i < n; ++i) ev.push_back(a[i][i]); std::sort(ev.rbegin(), ev.rend()); return ev;
}` },
  ols: { deps: ["mat", "dist", "stats"], code: `static void linear_regression(const Table& t, const std::string& yname, const std::vector<std::string>& xnames, const std::vector<std::vector<double>>& xcols) {
    std::vector<double> y = t.num(yname); std::vector<std::vector<double>> X; std::vector<double> Y;
    for (size_t i = 0; i < y.size(); ++i) { std::vector<double> row{1.0}; bool ok = !std::isnan(y[i]); for (auto& c : xcols) { row.push_back(c[i]); ok = ok && !std::isnan(c[i]); } if (ok) { X.push_back(row); Y.push_back(y[i]); } }
    size_t n = X.size(), p = xcols.size() + 1;
    if (n <= p) throw std::runtime_error("not enough rows for this regression");
    Mat Xt = transpose(X), XtX = matmul(Xt, X), inv = inverse(XtX);
    std::vector<double> Xty(p, 0); for (size_t j = 0; j < p; ++j) for (size_t i = 0; i < n; ++i) Xty[j] += X[i][j] * Y[i];
    std::vector<double> beta(p, 0); for (size_t j = 0; j < p; ++j) for (size_t k = 0; k < p; ++k) beta[j] += inv[j][k] * Xty[k];
    double rss = 0, ym = v_mean(Y), tss = 0; for (size_t i = 0; i < n; ++i) { double f = 0; for (size_t j = 0; j < p; ++j) f += X[i][j] * beta[j]; rss += (Y[i] - f) * (Y[i] - f); tss += (Y[i] - ym) * (Y[i] - ym); }
    double df = (double)(n - p), s2 = rss / df, r2 = 1 - rss / tss, adj = 1 - (1 - r2) * (n - 1) / df, F = ((tss - rss) / (p - 1)) / s2;
    std::cout << "Linear regression: " << yname << " ~"; for (size_t j = 0; j < xnames.size(); ++j) std::cout << (j ? " + " : " ") << xnames[j]; std::cout << "   (n = " << n << ")\\n";
    std::cout << std::left << std::setw(16) << "term" << std::right << std::setw(12) << "estimate" << std::setw(12) << "std.error" << std::setw(10) << "t" << std::setw(12) << "p" << "\\n";
    for (size_t j = 0; j < p; ++j) { double se = std::sqrt(s2 * inv[j][j]), tv = beta[j] / se;
        std::cout << std::left << std::setw(16) << (j ? xnames[j - 1] : "(intercept)") << std::right << std::setw(12) << std::setprecision(5) << beta[j] << std::setw(12) << se << std::setw(10) << std::setprecision(4) << tv << std::setw(12) << t_p_two_sided(tv, df) << "\\n"; }
    std::cout << "R-squared " << std::setprecision(4) << r2 << ", adjusted " << adj << ", F = " << F << " on " << p - 1 << " and " << df << " df, p = " << f_p_upper(F, (double)(p - 1), df) << "\\n";
}` },
  logit: { deps: ["mat", "dist"], code: `static void logistic_regression(const Table& t, const std::string& yname, const std::vector<std::string>& xnames) {
    std::vector<double> y = t.num(yname); std::vector<std::vector<double>> cols; for (auto& x : xnames) cols.push_back(t.num(x));
    Mat X; std::vector<double> Y;
    for (size_t i = 0; i < y.size(); ++i) { std::vector<double> row{1.0}; bool ok = !std::isnan(y[i]); for (auto& c : cols) { row.push_back(c[i]); ok = ok && !std::isnan(c[i]); } if (ok) { X.push_back(row); Y.push_back(y[i]); } }
    size_t n = X.size(), p = xnames.size() + 1; std::vector<double> beta(p, 0); Mat cov;
    for (int it = 0; it < 50; ++it) {   // iteratively reweighted least squares
        Mat H(p, std::vector<double>(p, 0)); std::vector<double> g(p, 0);
        for (size_t i = 0; i < n; ++i) { double eta = 0; for (size_t j = 0; j < p; ++j) eta += X[i][j] * beta[j]; double mu = 1 / (1 + std::exp(-eta)), w = mu * (1 - mu);
            for (size_t j = 0; j < p; ++j) { g[j] += X[i][j] * (Y[i] - mu); for (size_t k = 0; k < p; ++k) H[j][k] += w * X[i][j] * X[i][k]; } }
        cov = inverse(H); double change = 0; for (size_t j = 0; j < p; ++j) { double s = 0; for (size_t k = 0; k < p; ++k) s += cov[j][k] * g[k]; beta[j] += s; change += std::fabs(s); }
        if (change < 1e-10) break;
    }
    std::cout << "Logistic regression: " << yname << " (n = " << n << ")\\n";
    for (size_t j = 0; j < p; ++j) { double se = std::sqrt(cov[j][j]), z = beta[j] / se;
        std::cout << std::left << std::setw(16) << (j ? xnames[j - 1] : "(intercept)") << std::right << " estimate " << std::setw(10) << std::setprecision(5) << beta[j] << "  odds ratio " << std::setw(10) << std::exp(beta[j]) << "  z " << std::setw(8) << std::setprecision(4) << z << "  p " << 2 * (1 - norm_cdf(std::fabs(z))) << "\\n"; }
}` },
  tests: { deps: ["table", "stats", "dist"], code: `static void welch_t(std::vector<double> a, std::vector<double> b, const std::string& label) {
    a = clean(a); b = clean(b); double ma = v_mean(a), mb = v_mean(b), va = v_var(a) / a.size(), vb = v_var(b) / b.size();
    double t = (ma - mb) / std::sqrt(va + vb), df = (va + vb) * (va + vb) / (va * va / (a.size() - 1) + vb * vb / (b.size() - 1));
    std::cout << label << ": means " << ma << " vs " << mb << ", t = " << std::setprecision(4) << t << ", df = " << df << ", p = " << t_p_two_sided(t, df) << "\\n";
}
static void paired_t(std::vector<double> a, std::vector<double> b, const std::string& label) {
    drop_nan_pairs(a, b); std::vector<double> d; for (size_t i = 0; i < a.size(); ++i) d.push_back(a[i] - b[i]);
    double t = v_mean(d) / (v_sd(d) / std::sqrt((double)d.size())), df = d.size() - 1.0;
    std::cout << label << ": mean difference " << v_mean(d) << ", t = " << std::setprecision(4) << t << ", df = " << df << ", p = " << t_p_two_sided(t, df) << "\\n";
}
static void one_sample_t(std::vector<double> a, double mu, const std::string& label) {
    a = clean(a); double t = (v_mean(a) - mu) / (v_sd(a) / std::sqrt((double)a.size())), df = a.size() - 1.0;
    std::cout << label << ": mean " << v_mean(a) << ", t = " << std::setprecision(4) << t << ", df = " << df << ", p = " << t_p_two_sided(t, df) << "\\n";
}
static void mann_whitney(std::vector<double> a, std::vector<double> b, const std::string& label) {
    a = clean(a); b = clean(b); std::vector<double> all(a); all.insert(all.end(), b.begin(), b.end()); auto r = ranks(all);
    double ra = 0; for (size_t i = 0; i < a.size(); ++i) ra += r[i]; double n1 = a.size(), n2 = b.size(), U = ra - n1 * (n1 + 1) / 2;
    double z = (U - n1 * n2 / 2) / std::sqrt(n1 * n2 * (n1 + n2 + 1) / 12);
    std::cout << label << ": U = " << U << ", z = " << std::setprecision(4) << z << ", p = " << 2 * (1 - norm_cdf(std::fabs(z))) << " (normal approximation)\\n";
}
static void signed_rank(std::vector<double> a, std::vector<double> b, const std::string& label) {
    drop_nan_pairs(a, b); std::vector<double> d, ad; for (size_t i = 0; i < a.size(); ++i) if (a[i] != b[i]) { d.push_back(a[i] - b[i]); ad.push_back(std::fabs(a[i] - b[i])); }
    auto r = ranks(ad); double W = 0; for (size_t i = 0; i < d.size(); ++i) if (d[i] > 0) W += r[i]; double n = d.size();
    double z = (W - n * (n + 1) / 4) / std::sqrt(n * (n + 1) * (2 * n + 1) / 24);
    std::cout << label << ": V = " << W << ", z = " << std::setprecision(4) << z << ", p = " << 2 * (1 - norm_cdf(std::fabs(z))) << " (normal approximation)\\n";
}
static std::vector<std::pair<std::string, std::vector<double>>> groups_of(const Table& t, const std::string& value, const std::string& group) {
    auto v = t.num(value); auto g = t.str(group); std::vector<std::pair<std::string, std::vector<double>>> out;
    for (size_t i = 0; i < v.size(); ++i) { if (std::isnan(v[i])) continue; auto it = std::find_if(out.begin(), out.end(), [&](auto& p) { return p.first == g[i]; }); if (it == out.end()) { out.push_back({g[i], {}}); it = out.end() - 1; } it->second.push_back(v[i]); }
    return out;
}
static void one_way_anova(const std::vector<std::pair<std::string, std::vector<double>>>& groups, const std::string& label) {
    double n = 0, grand = 0; for (auto& g : groups) { n += g.second.size(); grand += v_sum(g.second); } grand /= n;
    double ssb = 0, ssw = 0; for (auto& g : groups) { double m = v_mean(g.second); ssb += g.second.size() * (m - grand) * (m - grand); for (double x : g.second) ssw += (x - m) * (x - m); }
    double d1 = groups.size() - 1.0, d2 = n - groups.size(), F = (ssb / d1) / (ssw / d2);
    std::cout << label << ": " << groups.size() << " groups, F = " << std::setprecision(4) << F << " on " << d1 << " and " << d2 << " df, p = " << f_p_upper(F, d1, d2) << "\\n";
}
static void chi_square(const std::vector<std::string>& a, const std::vector<std::string>& b) {
    std::vector<std::string> ra, cb; for (auto& x : a) if (std::find(ra.begin(), ra.end(), x) == ra.end()) ra.push_back(x); for (auto& x : b) if (std::find(cb.begin(), cb.end(), x) == cb.end()) cb.push_back(x);
    std::vector<std::vector<double>> o(ra.size(), std::vector<double>(cb.size(), 0));
    for (size_t i = 0; i < a.size(); ++i) o[std::find(ra.begin(), ra.end(), a[i]) - ra.begin()][std::find(cb.begin(), cb.end(), b[i]) - cb.begin()] += 1;
    double n = a.size(), chi = 0; std::cout << std::setw(14) << ""; for (auto& c : cb) std::cout << std::setw(10) << c; std::cout << "\\n";
    for (size_t i = 0; i < ra.size(); ++i) { std::cout << std::setw(14) << ra[i]; double rs = 0; for (double x : o[i]) rs += x;
        for (size_t j = 0; j < cb.size(); ++j) { double cs = 0; for (size_t k = 0; k < ra.size(); ++k) cs += o[k][j]; double e = rs * cs / n; chi += (o[i][j] - e) * (o[i][j] - e) / e; std::cout << std::setw(10) << o[i][j]; } std::cout << "\\n"; }
    double df = (ra.size() - 1.0) * (cb.size() - 1.0);
    std::cout << "chi-square = " << std::setprecision(5) << chi << ", df = " << df << ", p = " << chisq_p_upper(chi, df) << "\\n";
}
static void shapiro_wilk(std::vector<double> x, const std::string& label) {
    // Royston (1992) approximation, valid for 4 <= n <= 5000
    x = clean(x); std::sort(x.begin(), x.end()); size_t n = x.size();
    if (n < 4) { std::cout << "Shapiro-Wilk needs at least 4 values\\n"; return; }
    std::vector<double> m(n), a(n); double ms = 0; for (size_t i = 0; i < n; ++i) { m[i] = norm_inv((i + 1 - 0.375) / (n + 0.25)); ms += m[i] * m[i]; }
    double u = 1 / std::sqrt((double)n), an = -2.706056 * std::pow(u, 5) + 4.434685 * std::pow(u, 4) - 2.07119 * std::pow(u, 3) - 0.147981 * u * u + 0.221157 * u + m[n - 1] / std::sqrt(ms);
    double phi;
    if (n > 5) { double an1 = -3.582633 * std::pow(u, 5) + 5.682633 * std::pow(u, 4) - 1.752461 * std::pow(u, 3) - 0.293762 * u * u + 0.042981 * u + m[n - 2] / std::sqrt(ms);
        phi = (ms - 2 * m[n - 1] * m[n - 1] - 2 * m[n - 2] * m[n - 2]) / (1 - 2 * an * an - 2 * an1 * an1);
        for (size_t i = 0; i < n; ++i) a[i] = m[i] / std::sqrt(phi); a[n - 1] = an; a[0] = -an; a[n - 2] = an1; a[1] = -an1; }
    else { phi = (ms - 2 * m[n - 1] * m[n - 1]) / (1 - 2 * an * an); for (size_t i = 0; i < n; ++i) a[i] = m[i] / std::sqrt(phi); a[n - 1] = an; a[0] = -an; }
    double mean = v_mean(x), num = 0, den = 0; for (size_t i = 0; i < n; ++i) { num += a[i] * x[i]; den += (x[i] - mean) * (x[i] - mean); }
    double W = num * num / den, z;
    if (n <= 11) { double g = 0.459 * n - 2.273, mu = 0.544 - 0.39978 * n + 0.025054 * n * n - 0.0006714 * n * n * n, sg = std::exp(1.3822 - 0.77857 * n + 0.062767 * n * n - 0.0020322 * n * n * n); z = (-std::log(g - std::log(1 - W)) - mu) / sg; }
    else { double L = std::log((double)n), mu = 0.0038915 * L * L * L - 0.083751 * L * L - 0.31082 * L - 1.5861, sg = std::exp(0.0030302 * L * L - 0.082676 * L - 0.4803); z = (std::log(1 - W) - mu) / sg; }
    double p = 1 - norm_cdf(z);
    std::cout << label << ": W = " << std::setprecision(5) << W << ", p = " << std::setprecision(4) << p << (p > 0.05 ? " (looks normal)" : " (not normal)") << "\\n";
}` },
  calc: { inc: ["<functional>"], code: `static double integrate(const std::function<double(double)>& f, double a, double b, int n = 20000) {
    // composite Simpson's rule
    double h = (b - a) / n, s = f(a) + f(b); for (int i = 1; i < n; ++i) s += f(a + i * h) * (i % 2 ? 4 : 2); return s * h / 3;
}
static std::vector<double> find_roots(const std::function<double(double)>& f, double lo = -100, double hi = 100, int steps = 20000) {
    std::vector<double> roots; double h = (hi - lo) / steps, x0 = lo, y0 = f(lo);
    for (int i = 1; i <= steps; ++i) { double x1 = lo + i * h, y1 = f(x1);
        if (y0 == 0) roots.push_back(x0);
        else if (!std::isnan(y0) && !std::isnan(y1) && y0 * y1 < 0) { double a = x0, b = x1; for (int k = 0; k < 200; ++k) { double m = (a + b) / 2; if (f(a) * f(m) <= 0) b = m; else a = m; } roots.push_back((a + b) / 2); }
        x0 = x1; y0 = y1; }
    return roots;
}
static double numeric_limit(const std::function<double(double)>& f, double a) {
    if (std::isinf(a)) return f(a > 0 ? 1e8 : -1e8);
    double l = f(a - 1e-7), r = f(a + 1e-7);
    if (std::fabs(l - r) > 1e-4 * std::max(1.0, std::fabs(l))) { std::cout << "left limit " << l << ", right limit " << r << "\\n"; return NAN; }
    return std::round((l + r) / 2 * 1e8) / 1e8;
}` },
  primes: { code: `static std::vector<long long> primes_up_to(long long n) {
    std::vector<char> s(n + 1, 1); std::vector<long long> out; for (long long i = 2; i <= n; ++i) if (s[i]) { out.push_back(i); for (long long j = i * i; j <= n; j += i) s[j] = 0; } return out;
}` },
  isprime: { code: `static bool is_prime(double x) { long long n = (long long)x; if (n < 2) return false; for (long long i = 2; i * i <= n; ++i) if (n % i == 0) return false; return true; }` },
  fib: { code: `static std::vector<double> fibonacci(int n) { std::vector<double> v; double a = 0, b = 1; for (int i = 0; i < n; ++i) { v.push_back(a); double t = a + b; a = b; b = t; } return v; }` },
  random: { inc: ["<random>"], code: `static std::mt19937 rng(42);` },
  demo: { deps: ["table", "random"], code: `static Table example_data(int n = 60) {
    // a small made-up table: a depends on b and c, group is a category
    std::uniform_real_distribution<double> ub(0, 10), uc(0, 5); std::normal_distribution<double> noise(0, 1); std::bernoulli_distribution coin(0.5);
    Table t; t.cols = {"id", "a", "b", "c", "group"};
    for (int i = 0; i < n; ++i) { double b = ub(rng), c = uc(rng); bool treated = coin(rng); double a = 2 + 1.5 * b - 0.8 * c + (treated ? 1 : 0) + noise(rng);
        auto f = [](double v) { std::ostringstream s; s << std::fixed << std::setprecision(3) << v; return s.str(); };
        t.rows.push_back({"s" + std::to_string(i + 1), f(a), f(b), f(c), treated ? "treated" : "control"}); }
    return t;
}` },
};
const ORDER = ["base", "fact", "gcd", "home", "files", "table", "vcf", "genomic", "fasta", "gc", "revcomp", "translate", "stats", "dist", "corr", "mat", "ols", "logit", "tests", "calc", "primes", "isprime", "fib", "random", "demo"];

type DK = "none" | "df" | "seqs" | "lines" | "files";
export class CppGen implements Backend {
  lang = "cpp" as const; ext = ".cpp"; comment = "//"; packages = new Set<string>();
  helpers = new Set<string>(["base"]); decls = new Map<string, string>(); funcDefs: string[] = []; declared = new Set<string>();
  data: DK = "none"; v = ""; unit = ""; folder: string | null = null; argv = false; counts: string | null = null;
  funcs = new Map<string, { params: string[]; body: Expr }>(); vectors = new Set<string>(); matrices = new Set<string>(); strings = new Set<string>();
  constructor(ops: Op[]) {
    walkOps(ops, (o) => {
      if (o.t === "assign" || (o.t === "ask" && o.num)) this.decls.set(o.name, "double");
      if (o.t === "ask" && !o.num) { this.decls.set(o.name, "std::string"); this.strings.add(o.name); }
      if (o.t === "loop") this.decls.set(o.v, "double");
      if (o.t === "sumrange") this.decls.set(o.v, "double");
      if (o.t === "vector" || o.t === "random" || o.t === "getcol") { this.decls.set(o.t === "getcol" ? o.name : o.name, "std::vector<double>"); }
      if (o.t === "matrix") { this.decls.set(o.name, "Mat"); this.helpers.add("mat"); }
      if (o.t === "dict") { const k = BY_ID.get(o.id)?.out; if (k === "scalar") this.decls.set(o.out, "double"); if (k === "vector") this.decls.set(o.out, "std::vector<double>"); if (k === "matrix") { this.decls.set(o.out, "Mat"); this.helpers.add("mat"); } }
    });
  }
  extra = new Map<string, string>();
  private dictEnv(): Env {
    return {
      str: (t: string) => JSON.stringify(t), lang: "cpp", ex: (e) => this.e(e), sym: (e) => this.e(e), symDecl: () => [],
      table: () => this.v || "df", fname: (n) => n, strs: (ns) => `{${ns.map((n) => S(n)).join(", ")}}`,
      list: (v: SlotVal) => {
        if (v.k !== "list") return "std::vector<double>{}";
        if (v.ref) return v.ref;
        if (v.col) { this.help("stats"); return this.data === "df" ? `clean(${this.v}.num(${S(v.col)}))` : "std::vector<double>{}"; }
        return `std::vector<double>{${v.items!.map((e) => this.e(e)).join(", ")}}`;
      },
      need: (kind, name) => { if (kind === "cppNeed") this.help(name); else if (kind === "cppHelper") { this.extra.set(name, HELPERS.cpp[name]); if (name === "rk4" || name === "linsolve2") this.help("calc"); } },
    };
  }
  private help(h: string) { if (this.helpers.has(h)) return; this.helpers.add(h); for (const d of H[h].deps || []) this.help(d); }
  private e(x: Expr) { const s = emit(x, "cpp"); if (/\bfactorial\(/.test(s)) this.help("fact"); if (/std::(gcd|lcm)/.test(s)) this.help("gcd"); return s; }
  private path(p: PathSpec) { this.help("home"); return p.kind === "abs" ? `std::filesystem::path(${S(p.value!.replace(/\\/g, "/"))})` : p.kind === "cwd" ? "std::filesystem::current_path()" : p.kind === "home" ? "home_dir()" : `home_dir() / ${S(p.kind === "downloads" ? "Downloads" : p.kind === "desktop" ? "Desktop" : "Documents")}`; }
  private target(name: string) { return this.folder ? `(${this.folder} / ${S(name)}).string()` : S(name); }
  private decl(type: string, name: string, init: string) { if (this.declared.has(name)) return `${name} = ${init};`; this.declared.add(name); return `${type} ${name} = ${init};`; }
  private vec(c: string): string { // numeric data for a column or vector variable
    if (this.vectors.has(c) || this.decls.get(c) === "std::vector<double>") return c;
    if (this.data === "seqs") { this.help("gc"); return /^gc$/i.test(c) ? `[&] { std::vector<double> v; for (auto& r : ${this.v}) v.push_back(gc_content(r.seq)); return v; }()` : `[&] { std::vector<double> v; for (auto& r : ${this.v}) v.push_back((double)r.seq.size()); return v; }()`; }
    return `${this.v}.num(${S(c)})`;
  }
  private cmp(c: ECond) { return `${this.e(c.a)} ${c.op} ${this.e(c.b)}`; }
  private needTable(): BlockOut | null { return this.data === "df" ? null : { unsupported: "This needs a table. Read a CSV/TSV file first, or \"use the example data\"." }; }

  op(o: Op): BlockOut {
    const L: string[] = []; const v = this.v;
    switch (o.t) {
      case "lang": return { lines: [], note: "Code language: C++ (C++17)" };
      case "note": return { lines: o.text.split("\n").map((l) => "// " + l) };
      case "dict": { const ent = BY_ID.get(o.id)!; const r = render(ent, o.slots, o.out, this.dictEnv()); if (!Array.isArray(r)) return r; if (ent.out === "vector") this.vectors.add(o.out); if (ent.out === "matrix") this.matrices.add(o.out); return { lines: r }; }
      case "print": L.push(`std::cout << ${S(o.text)} << "\\n";`); break;
      case "argv": L.push(`if (argc < 2) { std::cerr << "Usage: program <file>\\n"; return 1; }`, this.decl("std::string", "path", "argv[1]")); this.argv = true; break;
      case "ask": L.push(`std::cout << ${S(o.prompt + ": ")};`, o.num ? `std::cin >> ${o.name};` : `std::getline(std::cin, ${o.name});`); break;
      case "seed": this.help("random"); L.push(`rng.seed(${o.n});`); break;
      case "folder": L.push(this.decl("std::filesystem::path", "folder", this.path(o.path)), `if (!std::filesystem::is_directory(folder)) { std::cerr << "Folder not found: " << folder << "\\n"; return 1; }`); this.folder = "folder"; break;
      case "list": {
        this.help("files");
        if (o.folder) { L.push(this.decl("std::filesystem::path", "folder", this.path(o.folder))); this.folder = "folder"; }
        L.push(this.decl("auto", "files", `find_files(${this.folder || "std::filesystem::current_path()"}, ${S(o.glob)}, ${o.rec})`), `std::cout << "Found " << files.size() << " file(s)\\n";`, `for (auto& p : files) std::cout << "  " << p.filename().string() << "\\n";`);
        this.data = "files"; this.v = "files"; this.unit = "files"; break;
      }
      case "read": {
        if (o.all) return { unsupported: "Reading many files at once isn't available in C++ yet; read one file, or switch to Python or R." };
        if (o.ftype === "json" || o.ftype === "excel" || o.ftype === "sav") return { unsupported: `C++ has no built-in ${o.ftype.toUpperCase()} reader; switch to Python or R for this file.` };
        if (o.folder) { L.push(this.decl("std::filesystem::path", "folder", this.path(o.folder))); this.folder = "folder"; }
        const base = this.folder || "std::filesystem::current_path()";
        if (o.file) L.push(this.decl("std::string", "path", /[\\/]|^[A-Za-z]:/.test(o.file) ? S(o.file.replace(/\\/g, "/")) : `(${base} / ${S(o.file)}).string()`));
        else if (!this.argv) { this.help("files"); if (!this.declared.has("path")) L.push(this.decl("std::string", "path", `""`)); L.push(`{ auto matches = find_files(${base}, ${S(o.glob)}, false);`, `  if (matches.empty()) { std::cerr << "No ${o.ftype.toUpperCase()} file found\\n"; return 1; }`, `  path = matches[0].string(); }`, `std::cout << "Reading " << path << "\\n";`); }
        const t = o.ftype;
        if (t === "fasta" || t === "fastq") { this.help("fasta"); const name = t === "fastq" ? "reads" : "records"; L.push(this.decl("std::vector<Rec>", name, `read_${t}(path)`), `std::cout << ${name}.size() << ${S(t === "fastq" ? " reads\n" : " sequences\n")};`); this.data = "seqs"; this.v = name; this.unit = t === "fastq" ? "reads" : "sequences"; break; }
        if (t === "text") { L.push(this.decl("std::vector<std::string>", "lines", "{}"), `{ std::ifstream f(path); std::string line; while (std::getline(f, line)) lines.push_back(line); }`, `std::cout << lines.size() << " lines\\n";`); this.helpers.add("table"); this.data = "lines"; this.v = "lines"; this.unit = "lines"; break; }
        if (t === "vcf") { this.help("vcf"); L.push(this.decl("Table", "df", "read_vcf(path)")); this.unit = "variants"; }
        else if (t === "bed" || t === "gff" || t === "sam") { this.help("genomic"); L.push(this.decl("Table", "df", `read_genomic(path, "${t}")`)); this.unit = t === "bed" ? "intervals" : t === "gff" ? "features" : "alignments"; }
        else { this.help("table"); L.push(this.decl("Table", "df", `read_table(path, ${t === "tsv" ? "'\\t'" : "','"})`)); this.unit = "rows"; }
        L.push(`std::cout << df.rows.size() << " ${this.unit}, " << df.cols.size() << " columns\\n";`); this.data = "df"; this.v = "df"; break;
      }
      case "example":
        if (o.name !== "demo") return { unsupported: `The ${o.name} data set is built into Python and R, not C++. Use "use the example data" instead.` };
        this.help("demo"); L.push(this.decl("Table", "df", "example_data()"), `std::cout << df.rows.size() << " rows, columns:"; for (auto& c : df.cols) std::cout << " " << c; std::cout << "\\n";`); this.data = "df"; this.v = "df"; this.unit = "rows"; break;
      case "showcols": { const n = this.needTable(); if (n) return n; L.push(`for (auto& c : ${v}.cols) std::cout << c << "\\n";`); break; }
      case "describe": {
        const n = this.needTable(); if (n) return n; this.help("stats");
        L.push(`for (auto& c : ${v}.cols) { auto x = clean(${v}.num(c)); if (x.empty()) { std::cout << c << ": text\\n"; continue; }`, `    std::cout << c << ": n " << x.size() << ", mean " << v_mean(x) << ", sd " << v_sd(x) << ", min " << v_min(x) << ", median " << v_median(x) << ", max " << v_max(x) << "\\n"; }`); break;
      }
      case "show": {
        if (this.data === "seqs") { L.push(`for (size_t i = ${o.last && o.n ? `${v}.size() > ${o.n} ? ${v}.size() - ${o.n} : 0` : "0"}; i < ${o.n === null || o.last ? `${v}.size()` : `std::min<size_t>(${o.n}, ${v}.size())`}; ++i)`, `    std::cout << ${v}[i].id << "\\t" << ${v}[i].seq.size() << "\\t" << ${v}[i].seq.substr(0, 60) << "\\n";`); break; }
        if (this.data === "lines" || this.data === "files") { L.push(`for (size_t i = 0; i < ${o.n === null ? `${v}.size()` : `std::min<size_t>(${o.n}, ${v}.size())`}; ++i) std::cout << ${v}[i]${this.data === "files" ? ".string()" : ""} << "\\n";`); break; }
        const n = this.needTable(); if (n) return n;
        L.push(o.n === null ? `print_rows(${v}, 0, ${v}.rows.size());` : o.last ? `print_rows(${v}, ${v}.rows.size() > ${o.n} ? ${v}.rows.size() - ${o.n} : 0, ${v}.rows.size());` : `print_rows(${v}, 0, ${o.n});`); break;
      }
      case "count": L.push(`std::cout << ${v}${this.data === "df" ? ".rows" : ""}.size() << ${S(" " + this.unit + "\n")};`); break;
      case "countby": {
        const n = this.needTable(); if (n) return n;
        L.push(`std::vector<std::pair<std::string, int>> counts;`, `for (auto& value : ${v}.str(${S(o.col)})) { auto it = std::find_if(counts.begin(), counts.end(), [&](auto& p) { return p.first == value; }); if (it == counts.end()) counts.push_back({value, 1}); else ++it->second; }`,
          `std::stable_sort(counts.begin(), counts.end(), [](auto& a, auto& b) { return a.second > b.second; });`, `for (auto& [value, n] : counts) std::cout << value << "\\t" << n << "\\n";`);
        this.counts = "counts"; break;
      }
      case "filterlines": L.push(`${v}.erase(std::remove_if(${v}.begin(), ${v}.end(), [&](const std::string& line) { return ${o.neg ? "" : "!"}(line.find(${S(o.text)}) != std::string::npos); }), ${v}.end());`, `std::cout << ${v}.size() << " lines left\\n";`); break;
      case "filter": {
        if (this.data === "seqs") { L.push(`${v}.erase(std::remove_if(${v}.begin(), ${v}.end(), [&](const Rec& r) { return ${o.neg ? "" : "!"}(${this.cond(o.cond)}); }), ${v}.end());`, `std::cout << ${v}.size() << ${S(" " + this.unit + " left\n")};`); break; }
        const n = this.needTable(); if (n) return n;
        L.push(`{ int ci = ${v}.idx(${S(o.cond.col)});`, `  ${v}.rows.erase(std::remove_if(${v}.rows.begin(), ${v}.rows.end(), [&](const std::vector<std::string>& r) { return ${o.neg ? "" : "!"}(${this.cond(o.cond)}); }), ${v}.rows.end()); }`, `std::cout << ${v}.rows.size() << ${S(" " + this.unit + " left\n")};`); break;
      }
      case "sort": {
        const cmp = o.desc ? ">" : "<";
        if (this.data === "seqs") { if (o.key === "gc") this.help("gc"); const k = o.key === "gc" ? "gc_content(X.seq)" : o.key === "id" ? "X.id" : "X.seq.size()"; L.push(`std::stable_sort(${v}.begin(), ${v}.end(), [](const Rec& a, const Rec& b) { return ${k.replace("X", "a")} ${cmp} ${k.replace("X", "b")}; });`); break; }
        if (this.data === "lines") { L.push(`std::sort(${v}.begin(), ${v}.end()${o.desc ? ", std::greater<>()" : ""});`); break; }
        const n = this.needTable(); if (n) return n;
        L.push(`{ int ci = ${v}.idx(${S(o.col!)});`, `  std::stable_sort(${v}.rows.begin(), ${v}.rows.end(), [&](const auto& a, const auto& b) { return ${o.desc ? "num_less(b[ci], a[ci])" : "num_less(a[ci], b[ci])"}; }); }`); break;
      }
      case "unique": { const n = this.needTable(); if (n) return n; L.push(`{ auto values = ${v}.str(${S(o.col)}); std::sort(values.begin(), values.end()); values.erase(std::unique(values.begin(), values.end()), values.end());`, `  std::cout << values.size() << " unique values:"; for (auto& x : values) std::cout << " " << x; std::cout << "\\n"; }`); break; }
      case "stat": {
        this.help("stats"); const f = { mean: "v_mean", median: "v_median", sd: "v_sd", var: "v_var", sum: "v_sum", max: "v_max", min: "v_min" }[o.fn];
        const label = { mean: "mean", median: "median", sd: "standard deviation", var: "variance", sum: "sum", max: "maximum", min: "minimum" }[o.fn];
        const src = o.v ? o.v : this.data === "seqs" ? this.vec(o.field === "gc" ? "gc" : "length") : `clean(${this.vec(o.col!)})`;
        L.push(`show(${S(`${label} of ${o.v || (this.data === "seqs" ? (o.field === "gc" ? "GC content" : "length") : o.col)}:`)}, ${f}(${src}));`); break;
      }
      case "getcol": L.push(`${o.name} = ${this.vec(o.col)};`, `show_vec(${S(o.name + ":")}, ${o.name}, 10);`); this.vectors.add(o.name); break;
      case "gc": this.help("gc"); L.push(`for (auto& r : ${v}) { r.gc = gc_content(r.seq); std::cout << r.id << "\\t" << std::fixed << std::setprecision(1) << 100 * r.gc << "%" << std::defaultfloat << "\\n"; }`); break;
      case "revcomp": this.help("revcomp"); L.push(`for (auto& r : ${v}) r.seq = reverse_complement(r.seq);`); break;
      case "translate": this.help("translate"); L.push(`for (auto& r : ${v}) { r.protein = translate_dna(r.seq); std::cout << r.id << "\\t" << r.protein.substr(0, 60) << "\\n"; }`); break;
      case "plot": return { unsupported: "C++ has no built-in plotting. Switch this script to Python or R for plots." };
      case "save": {
        const name = o.file || (this.data === "seqs" ? "output.fasta" : this.data === "lines" ? "output.txt" : "output.csv"); const t = this.target(name);
        if (o.counts && this.counts) L.push(`{ std::ofstream f(${t}); for (auto& [value, n] : counts) f << value << "\\t" << n << "\\n"; }`);
        else if (this.data === "seqs") L.push(`write_fasta(${v}, ${t});`);
        else if (this.data === "lines") L.push(`{ std::ofstream f(${t}); for (auto& line : ${v}) f << line << "\\n"; }`);
        else if (this.data === "df") L.push(`write_table(${v}, ${t}, ${/\.(tsv|tab)$/i.test(name) ? "'\\t'" : "','"});`);
        else return { unsupported: "Nothing to save yet." };
        L.push(`std::cout << "Saved " << ${t} << "\\n";`); break;
      }
      // ---------------- math
      case "assign": L.push(`${o.name} = ${this.e(o.expr)};`, `show(${S(o.name + " =")}, ${o.name});`); break;
      case "vector":
        if (o.values) L.push(`${o.name} = {${o.values.map((x) => (Number.isInteger(x) ? x.toFixed(1) : String(x))).join(", ")}};`);
        else { const [a, b, st] = o.range!; L.push(`${o.name} = seq(${this.e(a)}, ${this.e(b)}${st ? `, ${this.e(st)}` : ""});`); }
        L.push(`show_vec(${S(o.name + " =")}, ${o.name});`); this.vectors.add(o.name); break;
      case "matrix": L.push(`${o.name} = Mat{${o.rows.map((r) => `{${r.map((x) => (Number.isInteger(x) ? x.toFixed(1) : String(x))).join(", ")}}`).join(", ")}};`, `std::cout << ${S(o.name + " =\n")};`, `print_mat(${o.name});`); this.matrices.add(o.name); break;
      case "update": {
        const r = this.e(o.expr);
        if (this.vectors.has(o.name)) L.push(`for (auto& x : ${o.name}) x = ${o.op === "^" ? `std::pow(x, ${r})` : `x ${o.op} ${r}`};`, `show_vec(${S(o.name + " =")}, ${o.name});`);
        else L.push(o.op === "^" ? `${o.name} = std::pow(${o.name}, ${r});` : `${o.name} ${o.op}= ${r};`, `show(${S(o.name + " =")}, ${o.name});`);
        break;
      }
      case "calc": L.push(`show(${S(o.text.trim() + " =")}, ${this.e(o.expr)});`); break;
      case "printexpr": L.push(`std::cout << ${this.e(o.expr)} << "\\n";`); break;
      case "printvar":
        if (this.vectors.has(o.name)) L.push(`show_vec(${S(o.name + " =")}, ${o.name});`);
        else if (this.matrices.has(o.name)) L.push(`print_mat(${o.name});`);
        else if (this.strings.has(o.name)) L.push(`std::cout << ${S(o.name + " = ")} << ${o.name} << "\\n";`);
        else L.push(`show(${S(o.name + " =")}, ${o.name});`);
        break;
      case "loop":
        if (o.overVec) L.push(`for (double item : ${o.overVec}) {`, `    ${o.v} = item;`, ...this.body(o.body), `}`);
        else { const step = o.step ? this.e(o.step) : "1.0"; const neg = step.startsWith("-"); L.push(`for (${o.v} = ${this.e(o.from)}; ${o.v} ${neg ? ">=" : "<="} ${this.e(o.to)} ${neg ? "-" : "+"} 1e-9; ${o.v} += ${step}) {`, ...this.body(o.body), `}`); }
        break;
      case "repeat": L.push(`for (int k = 0; k < (int)(${this.e(o.n)}); ++k) {`, ...this.body(o.body), `}`); break;
      case "while": L.push(`while (${this.cmp(o.cond)}) {`, ...this.body(o.body), `}`); break;
      case "if": L.push(`if (${this.cmp(o.cond)}) {`, ...this.body(o.then), ...(o.else ? [`} else {`, ...this.body(o.else)] : []), `}`); break;
      case "sumrange": L.push(`{ double acc = ${o.fn === "sum" ? "0" : "1"};`, `  for (${o.v} = ${this.e(o.from)}; ${o.v} <= ${this.e(o.to)} + 1e-9; ${o.v} += 1) acc ${o.fn === "sum" ? "+" : "*"}= ${this.e(o.expr)};`, `  show(${S(o.text + " =")}, acc); }`); break;
      case "func": this.funcs.set(o.name, { params: o.params, body: o.body }); this.funcDefs.push(`static double ${o.name}(${o.params.map((p) => "double " + p).join(", ")}) { return ${this.e(o.body)}; }`); return { lines: [`// ${o.name}(${o.params.join(", ")}) is defined above main()`] };
      case "deriv": {
        let d = inlineFuncs(o.expr, this.funcs, true);
        try { for (let k = 0; k < o.order; k++) d = derive(d, o.v); } catch (err) { return { unsupported: String((err as Error).message) }; }
        L.push(`// derivative worked out symbolically: ${pretty(d)}`, `auto derivative = [&](double ${o.v}) { return ${this.e(d)}; };`, `std::cout << ${S(`d${o.order > 1 ? "^" + o.order : ""}/d${o.v}${o.order > 1 ? "^" + o.order : ""} = ${pretty(d)}\n`)};`);
        if (o.at) L.push(`show(${S(`at ${o.v} = ${pretty(o.at)}:`)}, derivative(${this.e(o.at)}));`);
        return { lines: [`{`, ...L.map((l) => "    " + l), `}`] };
      }
      case "integral": {
        if (!o.from || !o.to) return { unsupported: "C++ can't find antiderivatives symbolically. Give limits (\"from 0 to 3\") for a number, or switch to Python or R." };
        if ([o.from, o.to].some((x) => x.k === "var" && x.n === "oo")) return { unsupported: "Infinite limits need Python or R." };
        this.help("calc"); const ex = inlineFuncs(o.expr, this.funcs, true);
        L.push(`show("integral =", integrate([&](double ${o.v}) { return ${this.e(ex)}; }, ${this.e(o.from)}, ${this.e(o.to)}));`); break;
      }
      case "solve": {
        this.help("calc"); const ex = inlineFuncs({ k: "bin", op: "-", a: o.lhs, b: o.rhs }, this.funcs, true);
        L.push(`{ auto roots = find_roots([&](double ${o.v}) { return ${this.e(ex)}; });`, `  if (roots.empty()) std::cout << "no real solution between -100 and 100\\n";`, `  for (double r : roots) show(${S(o.v + " =")}, r); }`); break;
      }
      case "limit": { this.help("calc"); const to = o.to.k === "var" && o.to.n === "oo" ? "INFINITY" : this.e(o.to); L.push(`show("limit =", numeric_limit([&](double ${o.v}) { return ${this.e(inlineFuncs(o.expr, this.funcs, true))}; }, ${to}));`); break; }
      case "algebra": return { unsupported: `C++ has no computer algebra, so it can't ${o.fn} symbolically. Switch to Python (SymPy) or R (Ryacas).` };
      case "matop": {
        this.help("mat");
        if (o.op === "eigen") L.push(`show_vec("eigenvalues:", eigenvalues(${o.a}));`);
        else if (o.op === "det") L.push(`show("determinant:", det(${o.a}));`);
        else if (o.op === "rank") L.push(`show("rank:", rank(${o.a}));`);
        else if (o.op === "solve") L.push(`show_vec(${S("solution:")}, solve_linear(${o.a}, ${o.b}));`);
        else L.push(`std::cout << ${S(o.op === "mul" ? `${o.a} x ${o.b} =\n` : o.op + ":\n")};`, `print_mat(${o.op === "inverse" ? `inverse(${o.a})` : o.op === "transpose" ? `transpose(${o.a})` : `matmul(${o.a}, ${o.b})`});`);
        break;
      }
      case "primes": this.help("primes"); L.push(`{ auto primes = primes_up_to(${o.upto}); std::cout << primes.size() << " primes up to ${o.upto}:"; for (auto p : primes) std::cout << " " << p; std::cout << "\\n"; }`); break;
      case "fib": this.help("fib"); L.push(`show_vec("fibonacci:", fibonacci(${o.n}), ${o.n});`); break;
      case "isprime": this.help("isprime"); L.push(`{ double n = ${this.e(o.n)}; std::cout << n << (is_prime(n) ? " is prime\\n" : " is not prime\\n"); }`); break;
      case "random": {
        this.help("random");
        const d = o.dist === "normal" ? `std::normal_distribution<double> dist(${o.p1}, ${o.p2})` : o.dist === "int" ? `std::uniform_int_distribution<long long> dist(${Math.round(o.p1)}, ${Math.round(o.p2)})` : `std::uniform_real_distribution<double> dist(${o.p1}, ${o.p2})`;
        L.push(`{ ${d}; ${o.name}.clear(); for (int i = 0; i < ${o.n}; ++i) ${o.name}.push_back((double)dist(rng)); }`, `show_vec(${S(o.name + ":")}, ${o.name}, 10);`); this.vectors.add(o.name); break;
      }
      case "round": L.push(this.vectors.has(o.name) ? `for (auto& x : ${o.name}) x = std::round(x * 1e${o.digits}) / 1e${o.digits};` : `${o.name} = std::round(${o.name} * 1e${o.digits}) / 1e${o.digits};`, this.vectors.has(o.name) ? `show_vec(${S(o.name + " =")}, ${o.name});` : `show(${S(o.name + " =")}, ${o.name});`); break;
      // ---------------- statistics
      case "corr": this.help("corr"); L.push(`correlation(${this.vec(o.x)}, ${this.vec(o.y)}, ${S(o.method)}, ${S(`${o.method} correlation between ${o.x} and ${o.y}: ${o.method === "pearson" ? "r" : o.method === "spearman" ? "rho" : "tau"} =`)});`); break;
      case "regress": {
        const n = this.needTable(); if (n) return n;
        if (o.guessed) L.push(`// assumed: ${o.y} is the outcome, ${o.xs.join(", ")} are the predictors`);
        if (o.kind === "logistic") { this.help("logit"); L.push(`logistic_regression(${v}, ${S(o.y)}, {${o.xs.map(S).join(", ")}});`); break; }
        this.help("ols");
        if (o.kind === "poly") { const deg = o.degree || 2; const x = o.xs[0]; L.push(`{ auto x = ${v}.num(${S(x)}); std::vector<std::vector<double>> cols; std::vector<std::string> names;`, `  for (int d = 1; d <= ${deg}; ++d) { std::vector<double> c; for (double xi : x) c.push_back(std::pow(xi, d)); cols.push_back(c); names.push_back(d == 1 ? ${S(x)} : ${S(x + "^")} + std::to_string(d)); }`, `  linear_regression(${v}, ${S(o.y)}, names, cols); }`); break; }
        L.push(`linear_regression(${v}, ${S(o.y)}, {${o.xs.map(S).join(", ")}}, {${o.xs.map((x) => `${v}.num(${S(x)})`).join(", ")}});`); break;
      }
      case "ttest": {
        this.help("tests");
        if (o.group) { L.push(`{ auto g = groups_of(${v}, ${S(o.a)}, ${S(o.group)});`, `  if (g.size() != 2) std::cout << "A t-test needs exactly 2 groups; found " << g.size() << "\\n";`, `  else welch_t(g[0].second, g[1].second, "Welch t-test of ${o.a}: " + g[0].first + " vs " + g[1].first); }`); break; }
        if (o.b) L.push(o.paired ? `paired_t(${this.vec(o.a)}, ${this.vec(o.b)}, ${S(`paired t-test ${o.a} vs ${o.b}`)});` : `welch_t(${this.vec(o.a)}, ${this.vec(o.b)}, ${S(`Welch t-test ${o.a} vs ${o.b}`)});`);
        else L.push(`one_sample_t(${this.vec(o.a)}, ${o.mu ?? 0}, ${S(`one-sample t-test of ${o.a} against ${o.mu ?? 0}`)});`);
        break;
      }
      case "wilcox":
        this.help("tests");
        if (o.group) L.push(`{ auto g = groups_of(${v}, ${S(o.a)}, ${S(o.group)}); if (g.size() >= 2) mann_whitney(g[0].second, g[1].second, "Mann-Whitney U of ${o.a}: " + g[0].first + " vs " + g[1].first); }`);
        else L.push(o.paired ? `signed_rank(${this.vec(o.a)}, ${this.vec(o.b!)}, ${S(`Wilcoxon signed-rank ${o.a} vs ${o.b}`)});` : `mann_whitney(${this.vec(o.a)}, ${this.vec(o.b!)}, ${S(`Mann-Whitney U ${o.a} vs ${o.b}`)});`);
        break;
      case "anova": { const n = this.needTable(); if (n) return n; this.help("tests"); L.push(`one_way_anova(groups_of(${v}, ${S(o.y)}, ${S(o.group)}), ${S(`one-way ANOVA of ${o.y} by ${o.group}`)});`); break; }
      case "chisq": { const n = this.needTable(); if (n) return n; this.help("tests"); L.push(`chi_square(${v}.str(${S(o.a)}), ${v}.str(${S(o.b)}));`); break; }
      case "normal": this.help("tests"); L.push(`shapiro_wilk(${this.vec(o.col)}, ${S(`Shapiro-Wilk test of ${o.col}`)});`); break;
    }
    return { lines: L };
  }
  private body(ops: Op[]): string[] {
    const out: string[] = [];
    for (const o of ops) { const r = this.op(o); if ("unsupported" in r) out.push(`// not supported here: ${r.unsupported}`); else out.push(...r.lines); }
    return out.flatMap((l) => l.split("\n")).map((l) => "    " + l);
  }
  private cond(c: Cond): string {
    const seq = this.data === "seqs";
    const f = (col: string, fld?: string) => seq ? (fld === "gc" ? (this.help("gc"), "gc_content(r.seq)") : fld === "len" ? "(double)r.seq.size()" : fld === "id" ? "r.id" : "r.seq") : "r[ci]";
    if (c.k === "text") { const x = f(c.col, c.field); return c.how === "contains" ? `${x}.find(${S(c.str)}) != std::string::npos` : c.how === "starts" ? `${x}.rfind(${S(c.str)}, 0) == 0` : `ends_with(${x}, ${S(c.str)})`; }
    if (c.k === "empty") return c.not ? `!(trim(r[ci]).empty() || r[ci] == "NA")` : `trim(r[ci]).empty() || r[ci] == "NA"`;
    const x = f(c.col, c.field);
    if (c.num !== undefined) return seq ? `${x} ${c.op} ${c.num}` : `to_num(${x}) ${c.op} ${c.num}`;
    return `${x} ${c.op} ${S(c.str!)}`;
  }
  assemble(blocks: { header: string; out: BlockOut }[]): { code: string; spans: [number, number][] } {
    const inc = new Set<string>(); for (const h of ORDER) if (this.helpers.has(h)) for (const i of H[h].inc || []) inc.add(i);
    if (this.data === "lines" || this.helpers.has("table")) inc.add("<fstream>");
    if ([...this.decls.values()].includes("Mat")) this.help("mat");
    const out: string[] = ["// Generated by BioPad from plain English. Edit freely.", "// Build: g++ -std=c++17 -O2 program.cpp -o program", ...[...inc].sort().map((i) => `#include ${i}`), ""];
    for (const h of ORDER) if (this.helpers.has(h) && H[h].code) out.push(...H[h].code.split("\n"), "");
    for (const code of this.extra.values()) out.push(...code.split("\n"), "");
    const glob = [...this.decls].map(([n, t]) => `static ${t} ${n}${t === "double" ? " = 0" : ""};`);
    if (glob.length) out.push("// variables", ...glob, "");
    if (this.funcDefs.length) out.push(...this.funcDefs, "");
    out.push(`int main(${this.argv ? "int argc, char** argv" : ""}) {`, `    try {`);
    const spans: [number, number][] = [];
    for (const b of blocks) {
      const start = out.length; out.push(`        // ${b.header}`);
      const lines = "unsupported" in b.out ? [`// TODO: ${b.out.unsupported}`] : [...(b.out.note ? [`// ${b.out.note}`] : []), ...b.out.lines.flatMap((l) => l.split("\n"))];
      out.push(...lines.map((l) => "        " + l), ""); spans.push([start, out.length - 2]);
    }
    out.push(`    } catch (const std::exception& err) {`, `        std::cerr << "Error: " << err.what() << "\\n";`, `        return 1;`, `    }`, `    return 0;`, `}`);
    return { code: out.join("\n") + "\n", spans };
  }
}
