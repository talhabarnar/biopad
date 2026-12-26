// PowerShell for the core statistics sentences (correlation, t-tests, rank tests, ANOVA, chi-square, regression).
// The numbers match SciPy / statsmodels; the printed layout is shorter than a statsmodels summary.
import type { Op } from "./ops";
import { helper } from "./dict/core";

const R = String.raw;
helper("ps", "psstat", R`function Get-PairedValues($rows, [string]$a, [string]$b) {
    # numbers from two columns, keeping only rows where both are present
    $xs = New-Object System.Collections.Generic.List[double]; $ys = New-Object System.Collections.Generic.List[double]
    foreach ($r in $rows) { $x = ConvertTo-Number $r.$a; $y = ConvertTo-Number $r.$b; if ($null -ne $x -and $null -ne $y) { $xs.Add($x); $ys.Add($y) } }
    return @(,$xs.ToArray()) + @(,$ys.ToArray())
}
function Get-GroupValues($rows, [string]$col, [string]$grp) {
    # numbers of one column split by a category column, groups in sorted order
    $out = [ordered]@{}
    foreach ($r in ($rows | Sort-Object { [string]$_.$grp })) { $g = [string]$r.$grp; $v = ConvertTo-Number $r.$col; if ($g -eq '' -or $null -eq $v) { continue }; if (-not $out.Contains($g)) { $out[$g] = New-Object System.Collections.Generic.List[double] }; $out[$g].Add($v) }
    return $out
}
function Get-MeanVar([double[]]$v) { $m = ($v | Measure-Object -Average).Average; $s = 0.0; foreach ($x in $v) { $s += ($x - $m) * ($x - $m) }; return @($m, ($s / ($v.Count - 1))) }
function Get-AvgRanks([double[]]$v) {
    # ranks 1..n, ties get their average rank; also returns the tie term sum(t^3 - t)
    $n = $v.Count; $ord = @(0..($n - 1) | Sort-Object { $v[$_] }); $rk = New-Object double[] $n; $tie = 0.0; $i = 0
    while ($i -lt $n) { $j = $i; while ($j + 1 -lt $n -and $v[$ord[$j + 1]] -eq $v[$ord[$i]]) { $j++ }; $t = $j - $i + 1; $tie += $t * $t * $t - $t; for ($q = $i; $q -le $j; $q++) { $rk[$ord[$q]] = ($i + $j) / 2 + 1 }; $i = $j + 1 }
    return @(,$rk) + @($tie)
}
function Get-PearsonR([double[]]$x, [double[]]$y) {
    $mx = ($x | Measure-Object -Average).Average; $my = ($y | Measure-Object -Average).Average; $sxy = 0.0; $sxx = 0.0; $syy = 0.0
    for ($i = 0; $i -lt $x.Count; $i++) { $dx = $x[$i] - $mx; $dy = $y[$i] - $my; $sxy += $dx * $dy; $sxx += $dx * $dx; $syy += $dy * $dy }
    return $sxy / [math]::Sqrt($sxx * $syy)
}
function Get-CorrP([double]$r, [int]$n) { $rr = [math]::Min(0.9999999999999, [math]::Abs($r)); return Get-TP ($rr * [math]::Sqrt(($n - 2) / (1 - $rr * $rr))) ($n - 2) }
function Get-KendallTau([double[]]$x, [double[]]$y) {
    # tau-b with the normal approximation SciPy uses
    $n = $x.Count; $s = 0.0
    for ($i = 0; $i -lt $n; $i++) { for ($j = $i + 1; $j -lt $n; $j++) { $s += [math]::Sign($x[$j] - $x[$i]) * [math]::Sign($y[$j] - $y[$i]) } }
    $ties = { param($vals) $a1 = 0.0; $b1 = 0.0; $c1 = 0.0; foreach ($grp in ($vals | Group-Object)) { $t = [double]$grp.Count; if ($t -gt 1) { $a1 += $t * ($t - 1) / 2; $b1 += $t * ($t - 1) * ($t - 2); $c1 += $t * ($t - 1) * (2 * $t + 5) } }; @($a1, $b1, $c1) }
    $tx = & $ties $x; $ty = & $ties $y; $n0 = $n * ($n - 1) / 2; $mm = $n * ($n - 1)
    $tau = $s / [math]::Sqrt(($n0 - $tx[0]) * ($n0 - $ty[0]))
    $var = ($mm * (2 * $n + 5) - $tx[2] - $ty[2]) / 18 + (2 * $tx[0] * $ty[0]) / $mm + $tx[1] * $ty[1] / (9 * $mm * ($n - 2)); $z = $s / [math]::Sqrt($var)
    return @($tau, (Get-GammaQ 0.5 ($z * $z / 2)))
}
function Get-WelchT([double[]]$a, [double[]]$b) {
    $ma = Get-MeanVar $a; $mb = Get-MeanVar $b; $va = $ma[1] / $a.Count; $vb = $mb[1] / $b.Count
    $t = ($ma[0] - $mb[0]) / [math]::Sqrt($va + $vb); $df = ($va + $vb) * ($va + $vb) / ($va * $va / ($a.Count - 1) + $vb * $vb / ($b.Count - 1))
    return @($t, $df, (Get-TP $t $df))
}
function Get-OneSampleT([double[]]$v, [double]$mu) { $mv = Get-MeanVar $v; $t = ($mv[0] - $mu) / [math]::Sqrt($mv[1] / $v.Count); return @($t, ($v.Count - 1), (Get-TP $t ($v.Count - 1))) }
function Get-MannWhitney([double[]]$a, [double[]]$b) {
    # U of the first sample; two-sided p from the normal approximation with tie and continuity corrections (SciPy's asymptotic method)
    $n1 = $a.Count; $n2 = $b.Count; $rk = Get-AvgRanks ([double[]]($a + $b)); $r1 = 0.0; for ($i = 0; $i -lt $n1; $i++) { $r1 += $rk[0][$i] }
    $u1 = $r1 - $n1 * ($n1 + 1) / 2; $u = [math]::Max($u1, $n1 * $n2 - $u1); $n = $n1 + $n2
    $sd = [math]::Sqrt($n1 * $n2 / 12 * (($n + 1) - $rk[1] / ($n * ($n - 1)))); $z = ($u - $n1 * $n2 / 2 - 0.5) / $sd
    return @($u1, [math]::Min(1.0, (Get-GammaQ 0.5 ($z * $z / 2))))
}
function Get-SignedRank([double[]]$d) {
    # Wilcoxon signed-rank on differences: W = smaller rank sum; zero differences dropped; normal approximation with tie correction
    $nz = [double[]]@($d | Where-Object { $_ -ne 0 }); $n = $nz.Count; $rk = Get-AvgRanks ([double[]]@($nz | ForEach-Object { [math]::Abs($_) }))
    $wp = 0.0; $wm = 0.0; for ($i = 0; $i -lt $n; $i++) { if ($nz[$i] -gt 0) { $wp += $rk[0][$i] } else { $wm += $rk[0][$i] } }
    $w = [math]::Min($wp, $wm); $sd = [math]::Sqrt($n * ($n + 1) * (2 * $n + 1) / 24 - $rk[1] / 48); $z = ($w - $n * ($n + 1) / 4) / $sd
    return @($w, (Get-GammaQ 0.5 ($z * $z / 2)))
}
function Show-Coefficients([string[]]$names, [double[]]$b, [double[]]$se, [double]$df, [bool]$useZ) {
    Write-Output ("{0,-16}{1,12}{2,12}{3,10}{4,12}" -f '', 'coef', 'std err', $(if ($useZ) { 'z' } else { 't' }), $(if ($useZ) { 'P>|z|' } else { 'P>|t|' }))
    for ($j = 0; $j -lt $b.Count; $j++) { $t = $b[$j] / $se[$j]; $p = if ($useZ) { Get-GammaQ 0.5 ($t * $t / 2) } else { Get-TP $t $df }
        Write-Output ("{0,-16}{1,12:F4}{2,12:F4}{3,10:F3}{4,12:F4}" -f $names[$j], $b[$j], $se[$j], $t, $p) }
}
function Get-Design($rows, [string]$ycol, [string[]]$xcols, [int]$degree = 1) {
    # complete rows as a design matrix with an intercept column, and the outcome
    $dm = New-Object System.Collections.Generic.List[object]; $yv = New-Object System.Collections.Generic.List[double]
    foreach ($r in $rows) { $y = ConvertTo-Number $r.$ycol; if ($null -eq $y) { continue }; $row = @(1.0); $ok = $true
        if ($degree -gt 1) { $x = ConvertTo-Number $r.($xcols[0]); if ($null -eq $x) { continue }; for ($p = 1; $p -le $degree; $p++) { $row += [math]::Pow($x, $p) } }
        else { foreach ($c in $xcols) { $x = ConvertTo-Number $r.$c; if ($null -eq $x) { $ok = $false; break }; $row += $x } }
        if ($ok) { $dm.Add([double[]]$row); $yv.Add($y) } }
    return @{ X = $dm; Y = $yv }
}
function Get-OlsFit($dm, $yv) {
    $n = $dm.Count; $k = $dm[0].Count
    $xtx = @(for ($a1 = 0; $a1 -lt $k; $a1++) { ,(New-Object double[] $k) }); $xty = New-Object double[] $k
    for ($i = 0; $i -lt $n; $i++) { for ($a1 = 0; $a1 -lt $k; $a1++) { $xty[$a1] += $dm[$i][$a1] * $yv[$i]; for ($b1 = 0; $b1 -lt $k; $b1++) { $xtx[$a1][$b1] += $dm[$i][$a1] * $dm[$i][$b1] } } }
    $beta = Invoke-Solve $xtx $xty; $my = ($yv | Measure-Object -Average).Average; $sse = 0.0; $sst = 0.0
    for ($i = 0; $i -lt $n; $i++) { $fit = 0.0; for ($a1 = 0; $a1 -lt $k; $a1++) { $fit += $dm[$i][$a1] * $beta[$a1] }; $sse += ($yv[$i] - $fit) * ($yv[$i] - $fit); $sst += ($yv[$i] - $my) * ($yv[$i] - $my) }
    $df = $n - $k; $s2 = $sse / $df; $se = New-Object double[] $k
    for ($j = 0; $j -lt $k; $j++) { $e = New-Object double[] $k; $e[$j] = 1; $se[$j] = [math]::Sqrt($s2 * (Invoke-Solve $xtx $e)[$j]) }
    return @{ beta = $beta; se = $se; n = $n; k = $k; df = $df; sse = $sse; sst = $sst; r2 = (1 - $sse / $sst) }
}
function Invoke-Ols($rows, [string]$ycol, [string[]]$xcols, [int]$degree = 1) {
    # ordinary least squares with an intercept; a single predictor can be raised to powers 2..degree
    $names = @('Intercept'); if ($degree -gt 1) { $names += $xcols[0]; for ($p = 2; $p -le $degree; $p++) { $names += "$($xcols[0])^$p" } } else { $names += $xcols }
    $d = Get-Design $rows $ycol $xcols $degree; $fit = Get-OlsFit $d.X $d.Y; $s2 = $fit.sse / $fit.df; $f = (($fit.sst - $fit.sse) / ($fit.k - 1)) / $s2
    Write-Output ("OLS regression of $ycol   n = $($fit.n)   R-squared = {0:F4}   adj. R-squared = {1:F4}" -f $fit.r2, (1 - (1 - $fit.r2) * ($fit.n - 1) / $fit.df))
    Write-Output ("F = {0:F4} on {1} and {2} df, p = {3:G4}" -f $f, ($fit.k - 1), $fit.df, (Get-FP $f ($fit.k - 1) $fit.df))
    Show-Coefficients $names $fit.beta $fit.se $fit.df $false
}
function Get-LogitFit($dm, $yv) {
    # logistic regression by Newton-Raphson
    $n = $dm.Count; $k = $dm[0].Count; $beta = New-Object double[] $k; $ll = 0.0
    for ($it = 0; $it -lt 100; $it++) {
        $info = @(for ($a1 = 0; $a1 -lt $k; $a1++) { ,(New-Object double[] $k) }); $grad = New-Object double[] $k; $ll = 0.0
        for ($i = 0; $i -lt $n; $i++) { $eta = 0.0; for ($a1 = 0; $a1 -lt $k; $a1++) { $eta += $dm[$i][$a1] * $beta[$a1] }; $pr = 1 / (1 + [math]::Exp(-$eta)); $w = $pr * (1 - $pr)
            $ll += $yv[$i] * [math]::Log([math]::Max($pr, 1e-300)) + (1 - $yv[$i]) * [math]::Log([math]::Max(1 - $pr, 1e-300))
            for ($a1 = 0; $a1 -lt $k; $a1++) { $grad[$a1] += $dm[$i][$a1] * ($yv[$i] - $pr); for ($b1 = 0; $b1 -lt $k; $b1++) { $info[$a1][$b1] += $w * $dm[$i][$a1] * $dm[$i][$b1] } } }
        $step = Invoke-Solve $info $grad; $mx = 0.0; for ($a1 = 0; $a1 -lt $k; $a1++) { $beta[$a1] += $step[$a1]; $mx = [math]::Max($mx, [math]::Abs($step[$a1])) }
        if ($mx -lt 1e-10) { break } }
    $se = New-Object double[] $k; for ($j = 0; $j -lt $k; $j++) { $e = New-Object double[] $k; $e[$j] = 1; $se[$j] = [math]::Sqrt((Invoke-Solve $info $e)[$j]) }
    $p0 = ($yv | Measure-Object -Average).Average; $ll0 = $n * ($p0 * [math]::Log($p0) + (1 - $p0) * [math]::Log(1 - $p0))
    return @{ beta = $beta; se = $se; n = $n; ll = $ll; ll0 = $ll0 }
}
function Invoke-Logit($rows, [string]$ycol, [string[]]$xcols) {
    $d = Get-Design $rows $ycol $xcols; $fit = Get-LogitFit $d.X $d.Y
    Write-Output ("Logit regression of $ycol   n = $($fit.n)   log-likelihood = {0:F4}   pseudo R-squared = {1:F4}" -f $fit.ll, (1 - $fit.ll / $fit.ll0))
    Show-Coefficients (@('Intercept') + $xcols) $fit.beta $fit.se 0 $true
}
function Invoke-Poisson($rows, [string]$ycol, [string[]]$xcols) {
    # Poisson regression (log link) by Newton-Raphson, starting from the log of the mean count
    $d = Get-Design $rows $ycol $xcols; $dm = $d.X; $yv = $d.Y; $n = $dm.Count; $k = $dm[0].Count; $beta = New-Object double[] $k
    $beta[0] = [math]::Log([math]::Max(1e-8, ($yv | Measure-Object -Average).Average))
    for ($it = 0; $it -lt 100; $it++) {
        $info = @(for ($a1 = 0; $a1 -lt $k; $a1++) { ,(New-Object double[] $k) }); $grad = New-Object double[] $k
        for ($i = 0; $i -lt $n; $i++) { $eta = 0.0; for ($a1 = 0; $a1 -lt $k; $a1++) { $eta += $dm[$i][$a1] * $beta[$a1] }; $mu = [math]::Exp($eta)
            for ($a1 = 0; $a1 -lt $k; $a1++) { $grad[$a1] += $dm[$i][$a1] * ($yv[$i] - $mu); for ($b1 = 0; $b1 -lt $k; $b1++) { $info[$a1][$b1] += $mu * $dm[$i][$a1] * $dm[$i][$b1] } } }
        $step = Invoke-Solve $info $grad; $mx = 0.0; for ($a1 = 0; $a1 -lt $k; $a1++) { $beta[$a1] += $step[$a1]; $mx = [math]::Max($mx, [math]::Abs($step[$a1])) }
        if ($mx -lt 1e-10) { break } }
    $se = New-Object double[] $k; for ($j = 0; $j -lt $k; $j++) { $e = New-Object double[] $k; $e[$j] = 1; $se[$j] = [math]::Sqrt((Invoke-Solve $info $e)[$j]) }
    $dev = 0.0; for ($i = 0; $i -lt $n; $i++) { $eta = 0.0; for ($a1 = 0; $a1 -lt $k; $a1++) { $eta += $dm[$i][$a1] * $beta[$a1] }; $mu = [math]::Exp($eta); $t1 = 0.0; if ($yv[$i] -gt 0) { $t1 = $yv[$i] * [math]::Log($yv[$i] / $mu) }; $dev += 2 * ($t1 - ($yv[$i] - $mu)) }
    Write-Output ("Poisson regression (log link) of $ycol   n = $n   residual deviance = {0:F4} on {1} df" -f $dev, ($n - $k))
    Show-Coefficients (@('Intercept') + $xcols) $beta $se 0 $true
    Write-Output ('rate ratios: ' + ((0..($k - 1) | ForEach-Object { (@('Intercept') + $xcols)[$_] + ' ' + ('{0:F4}' -f [math]::Exp($beta[$_])) }) -join ', '))
}`);

helper("ps", "glmps", R`function Get-Dummies([string[]]$v) {
    # treatment coding: one 0/1 column per level after the first (levels sorted)
    $lv = @($v | Sort-Object -Unique | Select-Object -Skip 1)
    return @(foreach ($x in $v) { ,([double[]]@($lv | ForEach-Object { if ($x -eq $_) { 1.0 } else { 0.0 } })) })
}
function Get-Rss($blocks, $yv) {
    # residual sum of squares of y on an intercept plus the given column blocks (each block: one double[] per row)
    $n = $yv.Count; $dm = New-Object System.Collections.Generic.List[object]
    for ($i = 0; $i -lt $n; $i++) { $row = @(1.0); foreach ($bk in $blocks) { $row += $bk[$i] }; $dm.Add([double[]]$row) }
    return (Get-OlsFit $dm $yv).sse
}
function Show-SsRow([string]$term, [double]$ss, [double]$df, [double]$mse, [double]$dfe) {
    $f = ($ss / $df) / $mse; Write-Output ("{0,-22}{1,6}{2,14:F4}{3,12:F4}{4,14:G6}" -f $term, $df, $ss, $f, (Get-FP $f $df $dfe))
}`);

const Q = (s: string) => "'" + s.replace(/'/g, "''") + "'";

/** Lines for one statistics op, or null if this op/kind has no PowerShell version. tbl is the rows variable (e.g. "$rows") or null for loose vectors. */
export function psStatOp(o: Op, tbl: string | null, vec: (c: string) => string): string[] | null {
  const vals = (c: string) => `([double[]]@(${vec(c)}))`;
  switch (o.t) {
    case "corr": {
      const pair = tbl ? `$pv = Get-PairedValues ${tbl} ${Q(o.x)} ${Q(o.y)}; $cx = $pv[0]; $cy = $pv[1]` : `$cx = ${vals(o.x)}; $cy = ${vals(o.y)}`;
      const sym = o.method === "pearson" ? "r" : o.method === "spearman" ? "rho" : "tau";
      if (o.method === "kendall") return [pair, `$kt = Get-KendallTau $cx $cy`, `Write-Output ("${o.method} correlation between ${o.x} and ${o.y}: ${sym} = {0:F4}, p = {1:G4}" -f $kt[0], $kt[1])`];
      const r = o.method === "spearman" ? `Get-PearsonR (Get-AvgRanks $cx)[0] (Get-AvgRanks $cy)[0]` : `Get-PearsonR $cx $cy`;
      return [pair, `$cr = ${r}`, `Write-Output ("${o.method} correlation between ${o.x} and ${o.y}: ${sym} = {0:F4}, p = {1:G4}" -f $cr, (Get-CorrP $cr $cx.Count))`];
    }
    case "ttest": {
      if (o.group && tbl) return [`$gv = Get-GroupValues ${tbl} ${Q(o.a)} ${Q(o.group)}`, `if ($gv.Count -ne 2) { Write-Output "A t-test needs exactly 2 groups; found $($gv.Count)" } else {`,
        `    $tt = Get-WelchT $gv[0].ToArray() $gv[1].ToArray()`, `    Write-Output ("Welch t-test of ${o.a} by ${o.group}: t = {0:F4}, p = {1:G4}" -f $tt[0], $tt[2]) }`];
      if (o.b) {
        if (o.paired) return [tbl ? `$pv = Get-PairedValues ${tbl} ${Q(o.a)} ${Q(o.b)}` : `$pv = @(,${vals(o.a)}) + @(,${vals(o.b)})`, `$dd = [double[]]@(for ($i = 0; $i -lt $pv[0].Count; $i++) { $pv[0][$i] - $pv[1][$i] })`,
          `$tt = Get-OneSampleT $dd 0`, `Write-Output ("paired t-test ${o.a} vs ${o.b}: t = {0:F4}, p = {1:G4}" -f $tt[0], $tt[2])`];
        return [`$tt = Get-WelchT ${vals(o.a)} ${vals(o.b)}`, `Write-Output ("Welch t-test ${o.a} vs ${o.b}: t = {0:F4}, p = {1:G4}" -f $tt[0], $tt[2])`];
      }
      return [`$tt = Get-OneSampleT ${vals(o.a)} ${o.mu ?? 0}`, `Write-Output ("one-sample t-test of ${o.a} against ${o.mu ?? 0}: t = {0:F4}, p = {1:G4}" -f $tt[0], $tt[2])`];
    }
    case "wilcox": {
      if (o.group && tbl) return [`$gv = Get-GroupValues ${tbl} ${Q(o.a)} ${Q(o.group)}`, `$mw = Get-MannWhitney $gv[0].ToArray() $gv[1].ToArray()`, `Write-Output ("Mann-Whitney U of ${o.a} by ${o.group}: U = {0:F1}, p = {1:G4}" -f $mw[0], $mw[1])`];
      if (o.paired) return [tbl ? `$pv = Get-PairedValues ${tbl} ${Q(o.a)} ${Q(o.b!)}` : `$pv = @(,${vals(o.a)}) + @(,${vals(o.b!)})`, `$sr = Get-SignedRank ([double[]]@(for ($i = 0; $i -lt $pv[0].Count; $i++) { $pv[0][$i] - $pv[1][$i] }))`,
        `Write-Output ("Wilcoxon signed-rank ${o.a} vs ${o.b}: W = {0:F1}, p = {1:G4}" -f $sr[0], $sr[1])`];
      return [`$mw = Get-MannWhitney ${vals(o.a)} ${vals(o.b!)}`, `Write-Output ("Mann-Whitney U ${o.a} vs ${o.b}: U = {0:F1}, p = {1:G4}" -f $mw[0], $mw[1])`];
    }
    case "anova": {
      if (!tbl) return null;
      return [`$gv = Get-GroupValues ${tbl} ${Q(o.y)} ${Q(o.group)}; $all = @($gv.Values | ForEach-Object { $_ }); $grand = ($all | Measure-Object -Average).Average; $ssb = 0.0; $ssw = 0.0`,
        `foreach ($g in $gv.Values) { $m = ($g | Measure-Object -Average).Average; $ssb += $g.Count * ($m - $grand) * ($m - $grand); foreach ($x in $g) { $ssw += ($x - $m) * ($x - $m) } }`,
        `$k = $gv.Count; $f = ($ssb / ($k - 1)) / ($ssw / ($all.Count - $k))`, `Write-Output ("one-way ANOVA of ${o.y} by ${o.group}: F = {0:F4}, p = {1:G4}" -f $f, (Get-FP $f ($k - 1) ($all.Count - $k)))`];
    }
    case "chisq": {
      if (!tbl) return null;
      return [`$ra = @(${tbl} | ForEach-Object { [string]$_.${psp(o.a)} } | Where-Object { $_ -ne '' } | Sort-Object -Unique); $cb = @(${tbl} | ForEach-Object { [string]$_.${psp(o.b)} } | Where-Object { $_ -ne '' } | Sort-Object -Unique)`,
        `$ct = @{}; $rowT = @{}; $colT = @{}; $n = 0; foreach ($r in ${tbl}) { $x = [string]$r.${psp(o.a)}; $y = [string]$r.${psp(o.b)}; if ($x -eq '' -or $y -eq '') { continue }; $ct["$x|$y"] += 1; $rowT[$x] += 1; $colT[$y] += 1; $n++ }`,
        `Write-Output (("{0,-12}" -f '') + (($cb | ForEach-Object { "{0,8}" -f $_ }) -join ''))`,
        `foreach ($x in $ra) { Write-Output (("{0,-12}" -f $x) + (($cb | ForEach-Object { "{0,8}" -f [int]$ct["$x|$_"] }) -join '')) }`,
        `$dof = ($ra.Count - 1) * ($cb.Count - 1); $chi = 0.0`,
        `foreach ($x in $ra) { foreach ($y in $cb) { $e = $rowT[$x] * $colT[$y] / $n; $dv = [int]$ct["$x|$y"] - $e; if ($dof -eq 1) { $dv = [math]::Sign($dv) * [math]::Max(0.0, [math]::Abs($dv) - 0.5) }; $chi += $dv * $dv / $e } }`,
        `Write-Output ("chi-square = {0:F4}, df = {1}, p = {2:G4}" -f $chi, $dof, (Get-ChiSqP $chi $dof))`];
    }
    case "regress": {
      if (!tbl) return null;
      const xs = `@(${o.xs.map(Q).join(", ")})`;
      const lines = o.kind === "logistic" ? [`Invoke-Logit ${tbl} ${Q(o.y)} ${xs}`] : [`Invoke-Ols ${tbl} ${Q(o.y)} ${xs} ${o.kind === "poly" ? o.degree || 2 : 1}`];
      if (o.guessed) lines.unshift(`# assumed: ${o.y} is the outcome, ${o.xs.join(", ")} are the predictors`);
      return lines;
    }
  }
  return null;
}
const psp = (c: string) => (/^[A-Za-z_]\w*$/.test(c) ? c : Q(c));

// ---------------------------------------------------------------- matrices (jagged arrays of doubles)
helper("ps", "matps", R`function New-Matrix([int]$r, [int]$c) { return ,@(for ($i = 0; $i -lt $r; $i++) { ,(New-Object double[] $c) }) }
function Copy-Matrix($M) { return ,@(foreach ($row in $M) { ,([double[]]$row.Clone()) }) }
function Show-Matrix($M) { foreach ($row in $M) { Write-Output ('[' + (($row | ForEach-Object { '{0,10:G6}' -f $_ }) -join ' ') + ' ]') } }
function Get-MatMul($L1, $L2) { $n = $L1.Count; $mc = $L2[0].Count; $k = $L2.Count; $out = New-Matrix $n $mc
    for ($i = 0; $i -lt $n; $i++) { for ($j = 0; $j -lt $mc; $j++) { $s = 0.0; for ($l = 0; $l -lt $k; $l++) { $s += $L1[$i][$l] * $L2[$l][$j] }; $out[$i][$j] = $s } }; return ,$out }
function Get-Transpose($M) { $out = New-Matrix $M[0].Count $M.Count; for ($i = 0; $i -lt $M.Count; $i++) { for ($j = 0; $j -lt $M[0].Count; $j++) { $out[$j][$i] = $M[$i][$j] } }; return ,$out }
function Get-Det($M) { $a = Copy-Matrix $M; $n = $a.Count; $det = 1.0
    for ($c = 0; $c -lt $n; $c++) { $p = $c; for ($r = $c + 1; $r -lt $n; $r++) { if ([math]::Abs($a[$r][$c]) -gt [math]::Abs($a[$p][$c])) { $p = $r } }
        if ([math]::Abs($a[$p][$c]) -lt 1e-300) { return 0.0 }; if ($p -ne $c) { $t = $a[$p]; $a[$p] = $a[$c]; $a[$c] = $t; $det = -$det }; $det *= $a[$c][$c]
        for ($r = $c + 1; $r -lt $n; $r++) { $f = $a[$r][$c] / $a[$c][$c]; for ($k = $c; $k -lt $n; $k++) { $a[$r][$k] -= $f * $a[$c][$k] } } }
    return $det }
function Get-Inverse($M) { $n = $M.Count; $out = New-Matrix $n $n
    for ($j = 0; $j -lt $n; $j++) { $e = New-Object double[] $n; $e[$j] = 1; $col = Invoke-Solve $M $e; for ($i = 0; $i -lt $n; $i++) { $out[$i][$j] = $col[$i] } }; return ,$out }
function Get-Rank($M) { $a = Copy-Matrix $M; $rows = $a.Count; $cols = $a[0].Count; $rk = 0
    for ($c = 0; $c -lt $cols -and $rk -lt $rows; $c++) { $p = $rk; for ($r = $rk; $r -lt $rows; $r++) { if ([math]::Abs($a[$r][$c]) -gt [math]::Abs($a[$p][$c])) { $p = $r } }
        if ([math]::Abs($a[$p][$c]) -lt 1e-10) { continue }; $t = $a[$p]; $a[$p] = $a[$rk]; $a[$rk] = $t
        for ($r = $rk + 1; $r -lt $rows; $r++) { $f = $a[$r][$c] / $a[$rk][$c]; for ($k = $c; $k -lt $cols; $k++) { $a[$r][$k] -= $f * $a[$rk][$k] } }; $rk++ }
    return $rk }
function Get-QR($M) {
    # Gram-Schmidt: returns @(Q, R)
    $n = $M.Count; $mc = $M[0].Count; $qm = New-Matrix $n $mc; $rm = New-Matrix $mc $mc
    for ($j = 0; $j -lt $mc; $j++) { $v = New-Object double[] $n; for ($i = 0; $i -lt $n; $i++) { $v[$i] = $M[$i][$j] }
        for ($k = 0; $k -lt $j; $k++) { $d = 0.0; for ($i = 0; $i -lt $n; $i++) { $d += $qm[$i][$k] * $M[$i][$j] }; $rm[$k][$j] = $d; for ($i = 0; $i -lt $n; $i++) { $v[$i] -= $d * $qm[$i][$k] } }
        $nn = 0.0; foreach ($x in $v) { $nn += $x * $x }; $nn = [math]::Sqrt($nn); $rm[$j][$j] = $nn; for ($i = 0; $i -lt $n; $i++) { $qm[$i][$j] = $(if ($nn -gt 1e-300) { $v[$i] / $nn } else { 0.0 }) } }
    return @(,$qm) + @(,$rm) }
function Get-Eigenvalues($M) {
    # unshifted QR iterations; fine for small matrices with real eigenvalues
    $a = Copy-Matrix $M; for ($it = 0; $it -lt 500; $it++) { $qr = Get-QR $a; $a = Get-MatMul $qr[1] $qr[0] }
    return @(0..($a.Count - 1) | ForEach-Object { $a[$_][$_] } | Sort-Object -Descending) }`);

/** PowerShell for "A = [[1, 2], [3, 4]]" and the matrix operations; null when not handled. */
export function psMatrixOp(o: Op): string[] | null {
  if (o.t === "matrix") {
    const rows = o.rows.map((r) => `,([double[]]@(${r.join(", ")}))`).join("; ");
    return [`$${o.name} = @(${rows})`, `Write-Output '${o.name} ='`, `Show-Matrix $${o.name}`];
  }
  if (o.t === "matop") {
    const a = `$${o.a}`, b = o.b ? `$${o.b}` : "";
    switch (o.op) {
      case "det": return [`Write-Output ("determinant: " + (Get-Det ${a}))`];
      case "rank": return [`Write-Output ("rank: " + (Get-Rank ${a}))`];
      case "eigen": return [`Write-Output ("eigenvalues: " + ((Get-Eigenvalues ${a}) -join ', '))`];
      case "solve": return [`Write-Output ("solution: " + ((Invoke-Solve ${a} ([double[]]@(${b}))) -join ', '))`];
      case "inverse": return [`Write-Output 'inverse:'`, `Show-Matrix (Get-Inverse ${a})`];
      case "transpose": return [`Write-Output 'transpose:'`, `Show-Matrix (Get-Transpose ${a})`];
      case "mul": return [`Write-Output '${o.a} x ${o.b} ='`, `Show-Matrix (Get-MatMul ${a} ${b})`];
    }
  }
  return null;
}

helper("ps", "swps", R`function Test-ShapiroWilk([double[]]$v) {
    # Royston (1992) approximation, valid for 4 <= n <= 5000; returns @(W, p)
    $x = @($v | Sort-Object); $n = $x.Count; if ($n -lt 4) { return @([double]::NaN, [double]::NaN) }
    $mm = New-Object double[] $n; $ms = 0.0; for ($i = 0; $i -lt $n; $i++) { $mm[$i] = Get-NormInv (($i + 1 - 0.375) / ($n + 0.25)); $ms += $mm[$i] * $mm[$i] }
    $u = 1 / [math]::Sqrt($n); $an = -2.706056 * [math]::Pow($u, 5) + 4.434685 * [math]::Pow($u, 4) - 2.07119 * [math]::Pow($u, 3) - 0.147981 * $u * $u + 0.221157 * $u + $mm[$n - 1] / [math]::Sqrt($ms)
    $wt = New-Object double[] $n
    if ($n -gt 5) { $an1 = -3.582633 * [math]::Pow($u, 5) + 5.682633 * [math]::Pow($u, 4) - 1.752461 * [math]::Pow($u, 3) - 0.293762 * $u * $u + 0.042981 * $u + $mm[$n - 2] / [math]::Sqrt($ms)
        $phi = ($ms - 2 * $mm[$n - 1] * $mm[$n - 1] - 2 * $mm[$n - 2] * $mm[$n - 2]) / (1 - 2 * $an * $an - 2 * $an1 * $an1)
        for ($i = 0; $i -lt $n; $i++) { $wt[$i] = $mm[$i] / [math]::Sqrt($phi) }; $wt[$n - 1] = $an; $wt[0] = -$an; $wt[$n - 2] = $an1; $wt[1] = -$an1 }
    else { $phi = ($ms - 2 * $mm[$n - 1] * $mm[$n - 1]) / (1 - 2 * $an * $an); for ($i = 0; $i -lt $n; $i++) { $wt[$i] = $mm[$i] / [math]::Sqrt($phi) }; $wt[$n - 1] = $an; $wt[0] = -$an }
    $mean = ($x | Measure-Object -Average).Average; $num = 0.0; $den = 0.0; for ($i = 0; $i -lt $n; $i++) { $num += $wt[$i] * $x[$i]; $den += ($x[$i] - $mean) * ($x[$i] - $mean) }
    $w = $num * $num / $den
    if ($n -le 11) { $g = 0.459 * $n - 2.273; $mu = 0.544 - 0.39978 * $n + 0.025054 * $n * $n - 0.0006714 * $n * $n * $n; $sg = [math]::Exp(1.3822 - 0.77857 * $n + 0.062767 * $n * $n - 0.0020322 * $n * $n * $n); $z = (-[math]::Log($g - [math]::Log(1 - $w)) - $mu) / $sg }
    else { $ln = [math]::Log($n); $mu = 0.0038915 * $ln * $ln * $ln - 0.083751 * $ln * $ln - 0.31082 * $ln - 1.5861; $sg = [math]::Exp(0.0030302 * $ln * $ln - 0.082676 * $ln - 0.4803); $z = ([math]::Log(1 - $w) - $mu) / $sg }
    return @($w, (1 - (Get-NormCdf $z)))
}`);

helper("ps", "eigsym", R`function Get-SymEigen($Sym) {
    # Jacobi rotations for a symmetric matrix: @(eigenvalues largest first, eigenvectors as columns)
    $n = $Sym.Count; $am = @(foreach ($row in $Sym) { ,([double[]]$row.Clone()) }); $vm = @(for ($i = 0; $i -lt $n; $i++) { $row = New-Object double[] $n; $row[$i] = 1; ,$row })
    for ($sweep = 0; $sweep -lt 100; $sweep++) { $off = 0.0; for ($p = 0; $p -lt $n; $p++) { for ($q = $p + 1; $q -lt $n; $q++) { $off += $am[$p][$q] * $am[$p][$q] } }; if ($off -lt 1e-22) { break }
        for ($p = 0; $p -lt $n; $p++) { for ($q = $p + 1; $q -lt $n; $q++) { if ([math]::Abs($am[$p][$q]) -lt 1e-300) { continue }
            $theta = ($am[$q][$q] - $am[$p][$p]) / (2 * $am[$p][$q]); $t = [math]::Sign($theta) / ([math]::Abs($theta) + [math]::Sqrt($theta * $theta + 1)); if ($theta -eq 0) { $t = 1.0 }
            $c = 1 / [math]::Sqrt($t * $t + 1); $s = $t * $c
            for ($k = 0; $k -lt $n; $k++) { $akp = $am[$k][$p]; $akq = $am[$k][$q]; $am[$k][$p] = $c * $akp - $s * $akq; $am[$k][$q] = $s * $akp + $c * $akq }
            for ($k = 0; $k -lt $n; $k++) { $apk = $am[$p][$k]; $aqk = $am[$q][$k]; $am[$p][$k] = $c * $apk - $s * $aqk; $am[$q][$k] = $s * $apk + $c * $aqk }
            for ($k = 0; $k -lt $n; $k++) { $vkp = $vm[$k][$p]; $vkq = $vm[$k][$q]; $vm[$k][$p] = $c * $vkp - $s * $vkq; $vm[$k][$q] = $s * $vkp + $c * $vkq } } } }
    $ord = @(0..($n - 1) | Sort-Object { $am[$_][$_] } -Descending); $vals = [double[]]@($ord | ForEach-Object { $am[$_][$_] })
    $vecs = @(for ($i = 0; $i -lt $n; $i++) { ,([double[]]@($ord | ForEach-Object { $vm[$i][$_] })) })
    return @(,$vals) + @(,$vecs)
}`);

helper("ps", "tukeyps", R`function Get-GaussLegendre([int]$n) {
    # nodes and weights on [-1, 1]
    $xs = New-Object double[] $n; $ws = New-Object double[] $n
    for ($i = 0; $i -lt [math]::Ceiling($n / 2); $i++) { $z = [math]::Cos([math]::PI * ($i + 0.75) / ($n + 0.5))
        for ($it = 0; $it -lt 100; $it++) { $p1 = 1.0; $p2 = 0.0; for ($j = 1; $j -le $n; $j++) { $p3 = $p2; $p2 = $p1; $p1 = ((2 * $j - 1) * $z * $p2 - ($j - 1) * $p3) / $j }
            $pp = $n * ($z * $p1 - $p2) / ($z * $z - 1); $z1 = $z; $z = $z1 - $p1 / $pp; if ([math]::Abs($z - $z1) -lt 1e-15) { break } }
        $xs[$i] = -$z; $xs[$n - 1 - $i] = $z; $ws[$i] = 2 / ((1 - $z * $z) * $pp * $pp); $ws[$n - 1 - $i] = $ws[$i] }
    return @(,$xs) + @(,$ws)
}
$script:GL = Get-GaussLegendre 64
function Get-PRangeInf([double]$q, [double]$k) {
    # P(range of k standard normals < q)
    $s = 0.0; for ($i = 0; $i -lt 64; $i++) { $z = 8 * $script:GL[0][$i]; $inner = (Get-NormCdf $z) - (Get-NormCdf ($z - $q)); if ($inner -gt 0) { $s += $script:GL[1][$i] * [math]::Exp(-$z * $z / 2) / [math]::Sqrt(2 * [math]::PI) * [math]::Pow($inner, $k - 1) } }
    return $k * $s * 8
}
function Get-PTukey([double]$q, [double]$k, [double]$df) {
    # studentized range distribution P(Q < q) for k means and df degrees of freedom
    if ($df -gt 100000) { return Get-PRangeInf $q $k }
    $sd = 1 / [math]::Sqrt(2 * $df); $lo = [math]::Max(1e-6, 1 - 10 * $sd); $hi = 1 + 10 * $sd; if ($df -lt 30) { $lo = 1e-6; $hi = 4 }
    $lc = $df / 2 * [math]::Log($df) - (Get-LnGamma ($df / 2)) - ($df / 2 - 1) * [math]::Log(2.0); $half = ($hi - $lo) / 2; $mid = ($hi + $lo) / 2; $s = 0.0
    for ($i = 0; $i -lt 64; $i++) { $x = $mid + $half * $script:GL[0][$i]; $s += $script:GL[1][$i] * [math]::Exp($lc + ($df - 1) * [math]::Log($x) - $df * $x * $x / 2) * (Get-PRangeInf ($q * $x) $k) }
    return [math]::Min(1.0, $s * $half)
}`);
