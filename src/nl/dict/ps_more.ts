// PowerShell versions of table sentences whose first version was written for Python, R and C++ only.
// Rows are the objects Import-Csv makes (every value is text; an empty cell or NA is missing).
import { Entry, helper } from "./core";

const R = String.raw;
const SHOW = (cols: string, n = "5") => `{df} | Select-Object -First ${n} ${cols} | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`;
const ADD = (name: string, value: string) => `$r | Add-Member -NotePropertyName ${name} -NotePropertyValue (${value}) -Force`;
const VALS = "$vals = @({df} | ForEach-Object { ConvertTo-Number $_.({y}) })";
const MISSING = "([string]::IsNullOrWhiteSpace([string]$_) -or [string]$_ -eq 'NA')";

const PS: Record<string, [string, string[]?]> = {
  fill_stat: [R`${VALS}; $ok = @($vals | Where-Object { $null -ne $_ }); $fill = ($ok | Measure-Object -Average).Average; $n = 0
foreach ($r in {df}) { if ($null -eq (ConvertTo-Number $r.({y}))) { $r.({y}) = $fill; $n++ } }
Write-Output ("$n missing values in {y:txt} filled with the mean " + [math]::Round($fill, 4))`],
  fill_median: [R`${VALS}; $ok = @($vals | Where-Object { $null -ne $_ } | Sort-Object); $c = $ok.Count; $fill = if ($c % 2) { $ok[($c - 1) / 2] } else { ($ok[$c / 2 - 1] + $ok[$c / 2]) / 2 }; $n = 0
foreach ($r in {df}) { if ($null -eq (ConvertTo-Number $r.({y}))) { $r.({y}) = $fill; $n++ } }
Write-Output "$n missing values in {y:txt} filled with the median $fill"`],
  ffill: [R`$n = 0; $last = $null
foreach ($r in {df}) { $v = [string]$r.({y}); if ([string]::IsNullOrWhiteSpace($v) -or $v -eq 'NA') { $n++; if ($null -ne $last) { $r.({y}) = $last } } else { $last = $r.({y}) } }
Write-Output "$n missing values in {y:txt} filled from the row above"`],
  to_number: [R`$before = @({df} | Where-Object { -not ([string]::IsNullOrWhiteSpace([string]$_.({y})) -or [string]$_.({y}) -eq 'NA') }).Count
foreach ($r in {df}) { $r.({y}) = ConvertTo-Number (([string]$r.({y})).Replace(',', '').Trim()) }
$now = @({df} | Where-Object { $null -ne $_.({y}) }).Count
Write-Output "$now of $(@({df}).Count) values are numbers; $($before - $now) could not be read"`],
  dropna: [R`$nBefore = @({df}).Count
{df} = @({df} | Where-Object { $row = $_; @($row.PSObject.Properties | Where-Object { [string]::IsNullOrWhiteSpace([string]$_.Value) -or [string]$_.Value -eq 'NA' }).Count -eq 0 })
Write-Output "$($nBefore - {df}.Count) rows with missing values removed, $({df}.Count) left"`],
  dropna_col: [R`{df} = @({df} | Where-Object { -not ([string]::IsNullOrWhiteSpace([string]$_.({y})) -or [string]$_.({y}) -eq 'NA') })
Write-Output "$({df}.Count) rows left"`],
  rank: [R`$rowsArr = @({df}); $ord = @(0..($rowsArr.Count - 1) | Where-Object { $null -ne (ConvertTo-Number $rowsArr[$_].({y})) } | Sort-Object { ConvertTo-Number $rowsArr[$_].({y}) })
$rk = @{}; $i = 0; while ($i -lt $ord.Count) { $j = $i; $v = ConvertTo-Number $rowsArr[$ord[$i]].({y}); while ($j + 1 -lt $ord.Count -and (ConvertTo-Number $rowsArr[$ord[$j + 1]].({y})) -eq $v) { $j++ }; for ($q = $i; $q -le $j; $q++) { $rk[$ord[$q]] = ($i + $j) / 2 + 1 }; $i = $j + 1 }
for ($ri = 0; $ri -lt $rowsArr.Count; $ri++) { $r = $rowsArr[$ri]; ${ADD("'{y:txt}_rank'", "$rk[$ri]")} }
${SHOW("({y}), '{y:txt}_rank'")}`],
  zcol: [R`${VALS}; $ok = @($vals | Where-Object { $null -ne $_ }); $m = ($ok | Measure-Object -Average).Average; $sd = [math]::Sqrt((($ok | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($ok.Count - 1))
foreach ($r in {df}) { $v = ConvertTo-Number $r.({y}); ${ADD("'z_{y:txt}'", "$(if ($null -eq $v) { $null } else { ($v - $m) / $sd })")} }
${SHOW("({y}), 'z_{y:txt}'")}`],
  keepcols: [R`{df} = @({df} | Select-Object -Property {cols})
Write-Output ("['" + ({cols} -join "', '") + "']")`],
  dropcols: [R`$drop = {cols}; $keep = @({df}[0].PSObject.Properties.Name | Where-Object { $drop -notcontains $_ })
{df} = @({df} | Select-Object -Property $keep)
Write-Output ("['" + ($keep -join "', '") + "']")`],
  rename: [R`$names = @({df}[0].PSObject.Properties.Name); $props = @($names | ForEach-Object { $old = $_; if ($old -eq {y}) { @{ Name = '{name:txt}'; Expression = [scriptblock]::Create('$_.' + "'$old'") } } else { $old } })
{df} = @({df} | Select-Object -Property $props)
Write-Output ("['" + (@({df}[0].PSObject.Properties.Name) -join "', '") + "']")`],
  moving_avg: [R`$win = New-Object System.Collections.Generic.List[object]
foreach ($r in {df}) { $win.Add((ConvertTo-Number $r.({y}))); if ($win.Count -gt {k}) { $win.RemoveAt(0) }
  $ma = if ($win.Count -eq {k} -and @($win | Where-Object { $null -eq $_ }).Count -eq 0) { ($win | Measure-Object -Average).Average } else { $null }
  ${ADD("'{y:txt}_ma{k}'", "$ma")} }
${SHOW("({y}), '{y:txt}_ma{k}'", "({k} + 3)")}`],
  cumsum_col: [R`$tot = 0.0; foreach ($r in {df}) { $v = ConvertTo-Number $r.({y}); if ($null -ne $v) { $tot += $v; ${ADD("'{y:txt}_cumsum'", "$tot")} } else { ${ADD("'{y:txt}_cumsum'", "$null")} } }
{df} | Select-Object -Last 5 ({y}), '{y:txt}_cumsum' | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`],
  minmax: [R`${VALS}; $ok = @($vals | Where-Object { $null -ne $_ }); $lo = ($ok | Measure-Object -Minimum).Minimum; $hi = ($ok | Measure-Object -Maximum).Maximum
foreach ($r in {df}) { $v = ConvertTo-Number $r.({y}); ${ADD("'{y:txt}_01'", "$(if ($null -eq $v) { $null } else { ($v - $lo) / ($hi - $lo) })")} }
$s = @({df} | ForEach-Object { $_.'{y:txt}_01' } | Where-Object { $null -ne $_ }) | Measure-Object -Average -Minimum -Maximum
Write-Output ("count {0}  mean {1:F4}  min {2:F4}  max {3:F4}" -f $s.Count, $s.Average, $s.Minimum, $s.Maximum)`],
  drop_outliers: [R`$ok = @({df} | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ } | Sort-Object)
function Get-Q7($p) { $h = ($ok.Count - 1) * $p; $lo = [math]::Floor($h); $hi = [math]::Ceiling($h); return $ok[$lo] + ($h - $lo) * ($ok[$hi] - $ok[$lo]) }
$q1 = Get-Q7 0.25; $q3 = Get-Q7 0.75; $lo = $q1 - 1.5 * ($q3 - $q1); $hi = $q3 + 1.5 * ($q3 - $q1)
$nBefore = @({df}).Count; {df} = @({df} | Where-Object { $v = ConvertTo-Number $_.({y}); $null -eq $v -or ($v -ge $lo -and $v -le $hi) })
Write-Output "$($nBefore - {df}.Count) outliers removed, $({df}.Count) rows left"`],
  sum_by: [R`$cn = {cols}
$out = foreach ($grp in ({df} | Group-Object -Property {g} | Sort-Object Name)) { $o = [ordered]@{ '{g:txt}' = $grp.Name }; foreach ($c in $cn) { $sm = ($grp.Group | ForEach-Object { ConvertTo-Number $_.$c } | Where-Object { $null -ne $_ } | Measure-Object -Sum).Sum; $o[$c] = $(if ($sm -eq [math]::Floor($sm)) { [long]$sm } else { $sm }) }; [pscustomobject]$o }
$out | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`],
  topn: [R`{df} | Where-Object { $null -ne (ConvertTo-Number $_.({y})) } | Sort-Object { ConvertTo-Number $_.({y}) } -Descending | Select-Object -First {k} | Format-Table -AutoSize | Out-String -Width 250 | Write-Output`],
  bottomn: [R`{df} | Where-Object { $null -ne (ConvertTo-Number $_.({y})) } | Sort-Object { ConvertTo-Number $_.({y}) } | Select-Object -First {k} | Format-Table -AutoSize | Out-String -Width 250 | Write-Output`],
  dedup: [R`$n = @({df}).Count; $seen = @{}
{df} = @({df} | Where-Object { $key = ($_.PSObject.Properties.Value | ForEach-Object { [string]$_ }) -join [char]31; if ($seen.ContainsKey($key)) { $false } else { $seen[$key] = 1; $true } })
Write-Output "$($n - {df}.Count) duplicate rows removed"`],
  dedup_by: [R`$n = @({df}).Count; $seen = @{}
{df} = @({df} | Where-Object { $key = [string]$_.({y}); if ($seen.ContainsKey($key)) { $false } else { $seen[$key] = 1; $true } })
Write-Output "$($n - {df}.Count) rows removed; one row per {y:txt}"`],
  long: [R`$ids = {ids}; $vars = @({df}[0].PSObject.Properties.Name | Where-Object { $ids -notcontains $_ })
$out = foreach ($v in $vars) { foreach ($r in {df}) { $o = [ordered]@{}; foreach ($i in $ids) { $o[$i] = $r.$i }; $o['variable'] = $v; $o['value'] = $r.$v; [pscustomobject]$o } }
{df} = @($out); Write-Output "$({df}.Count) rows in long format"
${SHOW("")}`],
  wide: [R`$ids = @({df}[0].PSObject.Properties.Name | Where-Object { $_ -ne {key} -and $_ -ne {val} }); $keys = @({df} | ForEach-Object { [string]$_.({key}) } | Select-Object -Unique)
$rowsById = [ordered]@{}
foreach ($r in {df}) { $id = ($ids | ForEach-Object { [string]$r.$_ }) -join [char]31
  if (-not $rowsById.Contains($id)) { $o = [ordered]@{}; foreach ($i in $ids) { $o[$i] = $r.$i }; foreach ($k in $keys) { $o[$k] = $null }; $rowsById[$id] = $o }
  if ($null -eq $rowsById[$id][[string]$r.({key})]) { $rowsById[$id][[string]$r.({key})] = $r.({val}) } }
{df} = @($rowsById.Values | ForEach-Object { [pscustomobject]$_ })
Write-Output "$({df}.Count) rows, $($ids.Count + $keys.Count) columns"
${SHOW("")}`],
  sample_rows: [R`$null = Get-Random -SetSeed 1; {df} = @({df} | Get-Random -Count ([math]::Min({k}, @({df}).Count)))
{df} | Format-Table -AutoSize | Out-String -Width 250 | Write-Output`],
  cohen_d: [R`$gs = @({df} | Group-Object -Property {g} | Sort-Object Name | Select-Object -First 2)
$xs = @($gs | ForEach-Object { ,@($_.Group | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ }) })
function Get-MV($v) { $m = ($v | Measure-Object -Average).Average; return @($m, ((($v | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($v.Count - 1))) }
$a = Get-MV $xs[0]; $b = Get-MV $xs[1]; $pooled = [math]::Sqrt((($xs[0].Count - 1) * $a[1] + ($xs[1].Count - 1) * $b[1]) / ($xs[0].Count + $xs[1].Count - 2))
Write-Output ("Cohen's d ( {0} vs {1} ) = {2}" -f $gs[0].Name, $gs[1].Name, [math]::Round(($a[0] - $b[0]) / $pooled, 4))`],
  wilcoxon_paired: [R`$diff = @({df} | ForEach-Object { $x = ConvertTo-Number $_.({a}); $y = ConvertTo-Number $_.({b}); if ($null -ne $x -and $null -ne $y) { $x - $y } })
$sd = @($diff | Sort-Object); $c = $sd.Count; $med = if ($c % 2) { $sd[($c - 1) / 2] } else { ($sd[$c / 2 - 1] + $sd[$c / 2]) / 2 }
Write-Output ("n = $c  median difference = " + [math]::Round($med, 4))
$nz = @($diff | Where-Object { $_ -ne 0 } | Sort-Object { [math]::Abs($_) }); $n = $nz.Count; $rk = New-Object double[] $n; $i = 0; $tie = 0
while ($i -lt $n) { $j = $i; while ($j + 1 -lt $n -and [math]::Abs($nz[$j + 1]) -eq [math]::Abs($nz[$i])) { $j++ }; $t = $j - $i + 1; $tie += $t * $t * $t - $t; for ($q = $i; $q -le $j; $q++) { $rk[$q] = ($i + $j) / 2 + 1 }; $i = $j + 1 }
$v = 0.0; for ($q = 0; $q -lt $n; $q++) { if ($nz[$q] -gt 0) { $v += $rk[$q] } }
$mu = $n * ($n + 1) / 4; $sig = [math]::Sqrt($n * ($n + 1) * (2 * $n + 1) / 24 - $tie / 48); $z = ($v - $mu) / $sig
Write-Output ("Wilcoxon signed-rank: V = {0:F1}, p = {1:G4}" -f $v, (Get-GammaQ 0.5 ($z * $z / 2)))`, ["pdist"]],
  cramers_v: [R`$ra = @({df} | ForEach-Object { [string]$_.({a}) } | Sort-Object -Unique); $cb = @({df} | ForEach-Object { [string]$_.({b}) } | Sort-Object -Unique)
$t = @{}; $rowT = @{}; $colT = @{}; $n = 0; foreach ($r in {df}) { $x = [string]$r.({a}); $y = [string]$r.({b}); $t["$x|$y"] += 1; $rowT[$x] += 1; $colT[$y] += 1; $n++ }
Write-Output (("{0,-12}" -f '') + (($cb | ForEach-Object { "{0,8}" -f $_ }) -join ''))
foreach ($x in $ra) { Write-Output (("{0,-12}" -f $x) + (($cb | ForEach-Object { "{0,8}" -f [int]$t["$x|$_"] }) -join '')) }
$chi = 0; foreach ($x in $ra) { foreach ($y in $cb) { $e = $rowT[$x] * $colT[$y] / $n; $chi += [math]::Pow([int]$t["$x|$y"] - $e, 2) / $e } }
$dof = ($ra.Count - 1) * ($cb.Count - 1); $v = [math]::Sqrt($chi / ($n * ([math]::Min($ra.Count, $cb.Count) - 1)))
Write-Output ("chi-square = {0:F4}, df = {1}, p = {2:G4}, Cramér's V = {3:F4}" -f $chi, $dof, (Get-ChiSqP $chi $dof), $v)`, ["pdist"]],
  ks: [R`$x = @({df} | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ }); $n = $x.Count; $m = ($x | Measure-Object -Average).Average
$sd = [math]::Sqrt((($x | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($n - 1)); $z = @($x | ForEach-Object { ($_ - $m) / $sd } | Sort-Object)
$d = 0.0; for ($i = 0; $i -lt $n; $i++) { $f = Get-NormCdf $z[$i]; $d = [math]::Max($d, [math]::Max(($i + 1) / $n - $f, $f - $i / $n)) }
$p = [math]::Max(0.0, [math]::Min(1.0, 1 - (Get-KsCdf $n $d)))
Write-Output ("Kolmogorov-Smirnov D = {0}  p = {1} (against a normal with the sample mean and sd)" -f [math]::Round($d, 4), [math]::Round($p, 4))`, ["pdist", "ksexact"]],
};

helper("cpp", "cstdioinc", "#include <cstdio>");
helper("ps", "ksexact", R`function Get-KsCdf([int]$n, [double]$d) {
    # P(D_n < d), two-sided one-sample Kolmogorov statistic (Marsaglia, Tsang & Wang 2003)
    $k = [int][math]::Floor($n * $d) + 1; $m = 2 * $k - 1; $h = $k - $n * $d
    $Hm = New-Object 'double[,]' $m, $m
    for ($i = 0; $i -lt $m; $i++) { for ($j = 0; $j -lt $m; $j++) { $Hm[$i, $j] = $(if ($i - $j + 1 -lt 0) { 0 } else { 1 }) } }
    for ($i = 0; $i -lt $m; $i++) { $Hm[$i, 0] -= [math]::Pow($h, $i + 1); $Hm[($m - 1), $i] -= [math]::Pow($h, $m - $i) }
    if (2 * $h - 1 -gt 0) { $Hm[($m - 1), 0] += [math]::Pow(2 * $h - 1, $m) }
    for ($i = 0; $i -lt $m; $i++) { for ($j = 0; $j -lt $m; $j++) { if ($i - $j + 1 -gt 0) { for ($g = 1; $g -le $i - $j + 1; $g++) { $Hm[$i, $j] /= $g } } } }
    function Mul($A, $B, $m) { $C = New-Object 'double[,]' $m, $m; for ($i = 0; $i -lt $m; $i++) { for ($l = 0; $l -lt $m; $l++) { $av = $A[$i, $l]; if ($av -ne 0) { for ($j = 0; $j -lt $m; $j++) { $C[$i, $j] += $av * $B[$l, $j] } } } }; return ,$C }
    $Q = New-Object 'double[,]' $m, $m; for ($i = 0; $i -lt $m; $i++) { $Q[$i, $i] = 1 }
    $eQ = 0; $eH = 0; $pw = $n; $P = $Hm
    while ($pw -gt 0) {
        if ($pw -band 1) { $Q = Mul $Q $P $m; $eQ += $eH; if ($Q[($k - 1), ($k - 1)] -gt 1e140) { for ($i = 0; $i -lt $m; $i++) { for ($j = 0; $j -lt $m; $j++) { $Q[$i, $j] *= 1e-140 } }; $eQ += 140 } }
        $pw = $pw -shr 1
        if ($pw) { $P = Mul $P $P $m; $eH *= 2; if ($P[($k - 1), ($k - 1)] -gt 1e140) { for ($i = 0; $i -lt $m; $i++) { for ($j = 0; $j -lt $m; $j++) { $P[$i, $j] *= 1e-140 } }; $eH += 140 } }
    }
    $s = $Q[($k - 1), ($k - 1)]
    for ($i = 1; $i -le $n; $i++) { $s = $s * $i / $n; if ($s -lt 1e-140) { $s *= 1e140; $eQ -= 140 } }
    return $s * [math]::Pow(10, $eQ)
}`);
helper("cpp", "ksexact", R`static double ks_cdf(int n, double d) {
    // P(D_n < d), two-sided one-sample Kolmogorov statistic (Marsaglia, Tsang & Wang 2003)
    int k = (int)(n * d) + 1, m = 2 * k - 1; double h = k - n * d;
    std::vector<std::vector<double>> H(m, std::vector<double>(m));
    for (int i = 0; i < m; ++i) for (int j = 0; j < m; ++j) H[i][j] = (i - j + 1 < 0) ? 0 : 1;
    for (int i = 0; i < m; ++i) { H[i][0] -= std::pow(h, i + 1); H[m - 1][i] -= std::pow(h, m - i); }
    H[m - 1][0] += (2 * h - 1 > 0) ? std::pow(2 * h - 1, m) : 0;
    for (int i = 0; i < m; ++i) for (int j = 0; j < m; ++j) if (i - j + 1 > 0) for (int g = 1; g <= i - j + 1; ++g) H[i][j] /= g;
    auto mul = [m](const std::vector<std::vector<double>>& A, const std::vector<std::vector<double>>& B) { std::vector<std::vector<double>> C(m, std::vector<double>(m)); for (int i = 0; i < m; ++i) for (int l = 0; l < m; ++l) if (A[i][l] != 0) for (int j = 0; j < m; ++j) C[i][j] += A[i][l] * B[l][j]; return C; };
    std::vector<std::vector<double>> Q(m, std::vector<double>(m)); for (int i = 0; i < m; ++i) Q[i][i] = 1;
    int eQ = 0, eH = 0, p = n; auto P = H;
    while (p > 0) { if (p & 1) { Q = mul(Q, P); eQ += eH; if (Q[k - 1][k - 1] > 1e140) { for (auto& r : Q) for (auto& x : r) x *= 1e-140; eQ += 140; } }
        p >>= 1; if (p) { P = mul(P, P); eH *= 2; if (P[k - 1][k - 1] > 1e140) { for (auto& r : P) for (auto& x : r) x *= 1e-140; eH += 140; } } }
    double s = Q[k - 1][k - 1];
    for (int i = 1; i <= n; ++i) { s = s * i / n; if (s < 1e-140) { s *= 1e140; eQ -= 140; } }
    return s * std::pow(10.0, eQ);
}`);
// C++ versions, checked against the Python output
const CPP: Record<string, [string, string[], string[]]> = {
  drop_outliers: [R`{ std::vector<double> ok; for (double v : {df}.num({y})) if (!std::isnan(v)) ok.push_back(v);
  double q1 = quantile(ok, 0.25), q3 = quantile(ok, 0.75), lo = q1 - 1.5 * (q3 - q1), hi = q3 + 1.5 * (q3 - q1);
  int ci = {df}.idx({y}); size_t n = {df}.rows.size(); std::vector<std::vector<std::string>> keep;
  for (auto& r : {df}.rows) { double v = to_num(r[ci]); if (std::isnan(v) || (v >= lo && v <= hi)) keep.push_back(r); }
  {df}.rows = keep; std::cout << n - keep.size() << " outliers removed, " << keep.size() << " rows left\n"; }`, ["table"], ["quantile"]],
  wilcoxon_paired: [R`{ auto xa = {df}.num({a}), xb = {df}.num({b}); std::vector<double> d;
  for (size_t i = 0; i < xa.size(); ++i) if (!std::isnan(xa[i]) && !std::isnan(xb[i])) d.push_back(xa[i] - xb[i]);
  std::cout << "n = " << d.size() << "  median difference = " << std::round(quantile(d, 0.5) * 1e4) / 1e4 << "\n";
  std::vector<double> nz; for (double x : d) if (x != 0) nz.push_back(x);
  std::sort(nz.begin(), nz.end(), [](double p, double q) { return std::fabs(p) < std::fabs(q); });
  size_t n = nz.size(); std::vector<double> rk(n); double tie = 0;
  for (size_t i = 0; i < n;) { size_t j = i; while (j + 1 < n && std::fabs(nz[j + 1]) == std::fabs(nz[i])) ++j; double t = j - i + 1; tie += t * t * t - t; for (size_t q = i; q <= j; ++q) rk[q] = (i + j) / 2.0 + 1; i = j + 1; }
  double v = 0; for (size_t q = 0; q < n; ++q) if (nz[q] > 0) v += rk[q];
  double mu = n * (n + 1) / 4.0, sig = std::sqrt(n * (n + 1) * (2.0 * n + 1) / 24 - tie / 48), z = (v - mu) / sig;
  std::printf("Wilcoxon signed-rank: V = %.1f, p = %.4g\n", v, gammq(0.5, z * z / 2)); }`, ["table", "dist"], ["quantile", "cstdioinc"]],
  ks: [R`{ std::vector<double> x; for (double v : {df}.num({y})) if (!std::isnan(v)) x.push_back(v);
  double n = x.size(), m = 0, ss = 0; for (double v : x) m += v; m /= n; for (double v : x) ss += (v - m) * (v - m); double sd = std::sqrt(ss / (n - 1));
  for (double& v : x) v = (v - m) / sd; std::sort(x.begin(), x.end());
  double d = 0; for (size_t i = 0; i < x.size(); ++i) { double f = norm_cdf(x[i]); d = std::max(d, std::max((i + 1) / n - f, f - i / n)); }
  double p = std::min(1.0, std::max(0.0, 1 - ks_cdf((int)n, d)));
  std::cout << "Kolmogorov-Smirnov D = " << std::round(d * 1e4) / 1e4 << "  p = " << std::round(p * 1e4) / 1e4 << " (against a normal with the sample mean and sd)\n"; }`, ["table", "dist"], ["ksexact"]],
  sample_rows: [R`{ std::mt19937 rng(1); auto rows = {df}.rows; std::shuffle(rows.begin(), rows.end(), rng); rows.resize(std::min<size_t>({k}, rows.size())); {df}.rows = rows;
  print_rows({df}, 0, {df}.rows.size()); }`, ["table"], ["randominc"]],
  pct_control: [R`{ auto v = {df}.num({y}); auto g = {df}.str({g}); double s = 0; int c = 0;
  for (size_t i = 0; i < v.size(); ++i) if (g[i] == "{c:txt}" && !std::isnan(v[i])) { s += v[i]; ++c; }
  double ref = s / c; std::cout << "mean of {c:txt}: " << std::round(ref * 1e4) / 1e4 << "\n";
  {df}.cols.push_back("{y:txt}_pct_of_{c:txt}"); std::map<std::string, std::vector<double>> by;
  for (size_t i = 0; i < v.size(); ++i) { double p = 100 * v[i] / ref; {df}.rows[i].push_back(std::isnan(p) ? "" : std::to_string(p)); by[g[i]].push_back(p); }
  std::printf("%-12s %8s %8s %6s\n", "", "mean", "std", "size");
  for (auto& [name, xs] : by) { double m = 0, q = 0; int k = 0; for (double x : xs) if (!std::isnan(x)) { m += x; ++k; } m /= k; for (double x : xs) if (!std::isnan(x)) q += (x - m) * (x - m);
    std::printf("%-12s %8.2f %8.2f %6zu\n", name.c_str(), m, std::sqrt(q / (k - 1)), xs.size()); } }`, ["table"], ["mapinc", "cstdioinc"]],
};

export function addPowerShell(dict: Entry[]) {
  for (const e of dict) {
    const c = CPP[e.id]; if (!c || e.cpp || e.fn?.cpp) continue;
    e.cpp = c[0]; e.cppNeeds = [...new Set([...(e.cppNeeds || []), ...c[1]])]; e.cppHelpers = [...new Set([...(e.cppHelpers || []), ...c[2]])]; delete e.why;
  }
  for (const e of dict) {
    const m = PS[e.id]; if (!m || e.ps || e.fn?.ps) continue;
    e.ps = m[0]; e.psHelpers = [...new Set([...(e.psHelpers || []), "num", ...(m[1] || [])])];
  }
}
