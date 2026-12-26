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
  friedman: [R`$cn = {cols}; $data = @({df} | Where-Object { $r = $_; @($cn | Where-Object { $null -eq (ConvertTo-Number $r.$_) }).Count -eq 0 })
$n = $data.Count; $k = $cn.Count; $RS = New-Object double[] $k; $tie = 0
foreach ($r in $data) { $v = @($cn | ForEach-Object { ConvertTo-Number $r.$_ }); $ord = @(0..($k - 1) | Sort-Object { $v[$_] }); $i = 0
  while ($i -lt $k) { $j = $i; while ($j + 1 -lt $k -and $v[$ord[$j + 1]] -eq $v[$ord[$i]]) { $j++ }; $t = $j - $i + 1; $tie += $t * $t * $t - $t; for ($q = $i; $q -le $j; $q++) { $RS[$ord[$q]] += ($i + $j) / 2 + 1 }; $i = $j + 1 } }
$chi = (12 / ($n * $k * ($k + 1)) * (($RS | ForEach-Object { $_ * $_ } | Measure-Object -Sum).Sum) - 3 * $n * ($k + 1)) / (1 - $tie / ($n * $k * ($k * $k - 1)))
Write-Output ("Friedman chi-square = " + [math]::Round($chi, 4) + "  p = " + [math]::Round((Get-ChiSqP $chi ($k - 1)), 6))`, ["pdist"]],
  fisher: [R`$ra = @({df} | ForEach-Object { [string]$_.({a}) } | Where-Object { $_ -ne '' } | Sort-Object -Unique); $cb = @({df} | ForEach-Object { [string]$_.({b}) } | Where-Object { $_ -ne '' } | Sort-Object -Unique)
$t = @{}; foreach ($r in {df}) { $t["$([string]$r.({a}))|$([string]$r.({b}))"] += 1 }
Write-Output (("{0,-12}" -f '') + (($cb | ForEach-Object { "{0,8}" -f $_ }) -join ''))
foreach ($x in $ra) { Write-Output (("{0,-12}" -f $x) + (($cb | ForEach-Object { "{0,8}" -f [int]$t["$x|$_"] }) -join '')) }
if ($ra.Count -ne 2 -or $cb.Count -ne 2) { Write-Output "Fisher's exact test for tables larger than 2 x 2: switch to Python or R" } else {
  $a = [int]$t["$($ra[0])|$($cb[0])"]; $b = [int]$t["$($ra[0])|$($cb[1])"]; $c = [int]$t["$($ra[1])|$($cb[0])"]; $d = [int]$t["$($ra[1])|$($cb[1])"]
  $r1 = $a + $b; $c1 = $a + $c; $nn = $a + $b + $c + $d
  function Get-LnC($n, $k) { return (Get-LnGamma ($n + 1)) - (Get-LnGamma ($k + 1)) - (Get-LnGamma ($n - $k + 1)) }
  function Get-HyperP($x) { return [math]::Exp((Get-LnC $c1 $x) + (Get-LnC ($nn - $c1) ($r1 - $x)) - (Get-LnC $nn $r1)) }
  $obs = Get-HyperP $a; $pv = 0; for ($x = [math]::Max(0, $r1 + $c1 - $nn); $x -le [math]::Min($r1, $c1); $x++) { $px = Get-HyperP $x; if ($px -le $obs * (1 + 1e-7)) { $pv += $px } }
  $odds = if ($b * $c -eq 0) { [double]::PositiveInfinity } else { $a * $d / ($b * $c) }
  Write-Output ("odds ratio = " + [math]::Round($odds, 4) + "  p = " + [math]::Round([math]::Min(1.0, $pv), 6)) }`, ["pdist"]],
  dunn: [R`$d = @({df} | Where-Object { $null -ne (ConvertTo-Number $_.({y})) -and -not [string]::IsNullOrWhiteSpace([string]$_.({g})) }); $N = $d.Count
$ord = @(0..($N - 1) | Sort-Object { ConvertTo-Number $d[$_].({y}) }); $rk = New-Object double[] $N; $tie = 0; $i = 0
while ($i -lt $N) { $j = $i; $v = ConvertTo-Number $d[$ord[$i]].({y}); while ($j + 1 -lt $N -and (ConvertTo-Number $d[$ord[$j + 1]].({y})) -eq $v) { $j++ }; $t = $j - $i + 1; $tie += $t * $t * $t - $t; for ($q = $i; $q -le $j; $q++) { $rk[$ord[$q]] = ($i + $j) / 2 + 1 }; $i = $j + 1 }
$C = $tie / (12 * ($N - 1)); $info = @{}; for ($q = 0; $q -lt $N; $q++) { $gname = [string]$d[$q].({g}); if (-not $info.ContainsKey($gname)) { $info[$gname] = @(0.0, 0) }; $info[$gname][0] += $rk[$q]; $info[$gname][1] += 1 }
$names = @($info.Keys | Sort-Object); $res = @()
for ($x = 0; $x -lt $names.Count; $x++) { for ($y2 = $x + 1; $y2 -lt $names.Count; $y2++) { $A = $info[$names[$x]]; $B = $info[$names[$y2]]
  $z = ($A[0] / $A[1] - $B[0] / $B[1]) / [math]::Sqrt(($N * ($N + 1) / 12 - $C) * (1 / $A[1] + 1 / $B[1]))
  $res += [pscustomobject]@{ comparison = "$($names[$x]) - $($names[$y2])"; z = $z; p = (Get-GammaQ 0.5 ($z * $z / 2)) } } }
$m = $res.Count; $sorted = @(0..($m - 1) | Sort-Object { $res[$_].p }); $run = 0.0
for ($q = 0; $q -lt $m; $q++) { $run = [math]::Max($run, [math]::Min(1.0, ($m - $q) * $res[$sorted[$q]].p)); $res[$sorted[$q]] | Add-Member -NotePropertyName 'p (Holm)' -NotePropertyValue $run }
$res | ForEach-Object { [pscustomobject]@{ comparison = $_.comparison; z = $_.z.ToString('F4'); p = $_.p.ToString('F4'); 'p (Holm)' = $_.'p (Holm)'.ToString('F4') } } | Format-Table -AutoSize | Out-String -Width 200 | Write-Output`, ["pdist"]],
  icc: [R`$cn = {cols}; $data = @({df} | Where-Object { $r = $_; @($cn | Where-Object { $null -eq (ConvertTo-Number $r.$_) }).Count -eq 0 } | ForEach-Object { $r = $_; ,@($cn | ForEach-Object { ConvertTo-Number $r.$_ }) })
$n = $data.Count; $k = $cn.Count; $grand = 0.0; foreach ($row in $data) { foreach ($v in $row) { $grand += $v } }; $grand /= ($n * $k)
$ssr = 0.0; foreach ($row in $data) { $m = ($row | Measure-Object -Average).Average; $ssr += $k * ($m - $grand) * ($m - $grand) }
$ssc = 0.0; for ($j = 0; $j -lt $k; $j++) { $m = 0.0; foreach ($row in $data) { $m += $row[$j] }; $m /= $n; $ssc += $n * ($m - $grand) * ($m - $grand) }
$sst = 0.0; foreach ($row in $data) { foreach ($v in $row) { $sst += ($v - $grand) * ($v - $grand) } }; $sse = $sst - $ssr - $ssc
$msr = $ssr / ($n - 1); $msc = $ssc / ($k - 1); $mse = $sse / (($n - 1) * ($k - 1)); $msw = ($ssc + $sse) / ($n * ($k - 1))
Write-Output "subjects $n, raters $k"
Write-Output ("ICC(1,1) one-way random, single rater     = {0:F4}" -f (($msr - $msw) / ($msr + ($k - 1) * $msw)))
Write-Output ("ICC(2,1) two-way random, absolute agreement = {0:F4}" -f (($msr - $mse) / ($msr + ($k - 1) * $mse + $k * ($msc - $mse) / $n)))
Write-Output ("ICC(3,1) two-way mixed, consistency       = {0:F4}" -f (($msr - $mse) / ($msr + ($k - 1) * $mse)))`],
  fleiss: [R`$cn = {cols}; $data = @({df} | Where-Object { $r = $_; @($cn | Where-Object { [string]::IsNullOrWhiteSpace([string]$r.$_) -or [string]$r.$_ -eq 'NA' }).Count -eq 0 })
$cats = @($data | ForEach-Object { $r = $_; $cn | ForEach-Object { [string]$r.$_ } } | Sort-Object -Unique); $n = $data.Count; $m = $cn.Count
$tot = @{}; $pbar = 0.0
foreach ($r in $data) { $cnt = @{}; foreach ($c in $cn) { $cnt[[string]$r.$c] += 1; $tot[[string]$r.$c] += 1 }; $sq = 0; foreach ($v in $cnt.Values) { $sq += $v * $v }; $pbar += ($sq - $m) / ($m * ($m - 1)) }
$pbar /= $n; $pe = 0.0; foreach ($c in $cats) { $pj = $tot[$c] / ($n * $m); $pe += $pj * $pj }
Write-Output "subjects $n, raters $m, categories $($cats.Count)"
Write-Output ("Fleiss' kappa = {0:F4}" -f (($pbar - $pe) / (1 - $pe)))`],
  bland_altman: [R`$diff = @({df} | ForEach-Object { $x = ConvertTo-Number $_.({a}); $y = ConvertTo-Number $_.({b}); if ($null -ne $x -and $null -ne $y) { $x - $y } })
$bias = ($diff | Measure-Object -Average).Average; $sd = [math]::Sqrt((($diff | ForEach-Object { ($_ - $bias) * ($_ - $bias) } | Measure-Object -Sum).Sum) / ($diff.Count - 1))
Write-Output ("n = {0}, bias (mean difference) = {1:F4}, sd = {2:F4}" -f $diff.Count, $bias, $sd)
Write-Output ("95% limits of agreement: {0:F4} to {1:F4}" -f ($bias - 1.96 * $sd), ($bias + 1.96 * $sd))
Write-Output "(switch to Python or R for the Bland-Altman plot)"`],
  rm_anova: [R`$cn = {cols}; $data = @({df} | Where-Object { $r = $_; @($cn | Where-Object { $null -eq (ConvertTo-Number $r.$_) }).Count -eq 0 } | ForEach-Object { $r = $_; ,@($cn | ForEach-Object { ConvertTo-Number $r.$_ }) })
$n = $data.Count; $k = $cn.Count; $grand = 0.0; foreach ($row in $data) { foreach ($v in $row) { $grand += $v } }; $grand /= ($n * $k)
$means = @(0..($k - 1) | ForEach-Object { $j = $_; ($data | ForEach-Object { $_[$j] } | Measure-Object -Average).Average })
$ssc = 0.0; foreach ($m in $means) { $ssc += $n * ($m - $grand) * ($m - $grand) }
$sss = 0.0; foreach ($row in $data) { $m = ($row | Measure-Object -Average).Average; $sss += $k * ($m - $grand) * ($m - $grand) }
$sst = 0.0; foreach ($row in $data) { foreach ($v in $row) { $sst += ($v - $grand) * ($v - $grand) } }
$df1 = $k - 1; $df2 = ($n - 1) * ($k - 1); $f = ($ssc / $df1) / (($sst - $ssc - $sss) / $df2)
Write-Output ("{0,-12}{1,10}{2,10}{3,10}{4,12}" -f '', 'F Value', 'Num DF', 'Den DF', 'Pr > F')
Write-Output ("{0,-12}{1,10:F4}{2,10:F1}{3,10:F1}{4,12:F4}" -f 'condition', $f, $df1, $df2, (Get-FP $f $df1 $df2))
for ($j = 0; $j -lt $k; $j++) { Write-Output ("{0,-12}{1,10:F4}" -f $cn[$j], $means[$j]) }`, ["pdist"]],
  trend: [R`$pairs = @({df} | ForEach-Object { $x = ConvertTo-Number $_.({x}); $y = ConvertTo-Number $_.({y}); if ($null -ne $x -and $null -ne $y) { ,@($x, $y) } })
$n = $pairs.Count; $s = 0.0; $tx = 0.0; $ty = 0.0; $slopes = New-Object System.Collections.Generic.List[double]
for ($i = 0; $i -lt $n; $i++) { for ($j = $i + 1; $j -lt $n; $j++) { $dx = $pairs[$j][0] - $pairs[$i][0]; $dy = $pairs[$j][1] - $pairs[$i][1]
  $s += [math]::Sign($dx) * [math]::Sign($dy); if ($dx -eq 0) { $tx++ }; if ($dy -eq 0) { $ty++ }; if ($dx -ne 0) { $slopes.Add($dy / $dx) } } }
function Get-TieSums($vals) { $a = 0.0; $b = 0.0; $c = 0.0; foreach ($grp in ($vals | Group-Object)) { $t = [double]$grp.Count; if ($t -gt 1) { $a += $t * ($t - 1) / 2; $b += $t * ($t - 1) * ($t - 2); $c += $t * ($t - 1) * (2 * $t + 5) } }; return @($a, $b, $c) }
$tiesX = Get-TieSums @($pairs | ForEach-Object { $_[0] }); $tiesY = Get-TieSums @($pairs | ForEach-Object { $_[1] }); $n0 = $n * ($n - 1) / 2
$tau = $s / [math]::Sqrt(($n0 - $tiesX[0]) * ($n0 - $tiesY[0])); $mm = $n * ($n - 1)
$var = ($mm * (2 * $n + 5) - $tiesX[2] - $tiesY[2]) / 18 + (2 * $tiesX[0] * $tiesY[0]) / $mm + $tiesX[1] * $tiesY[1] / (9 * $mm * ($n - 2)); $z = $s / [math]::Sqrt($var)
$sl = @($slopes | Sort-Object); $c = $sl.Count; $sen = if ($c % 2) { $sl[($c - 1) / 2] } else { ($sl[$c / 2 - 1] + $sl[$c / 2]) / 2 }
Write-Output ("Kendall tau = {0:F4}, p = {1:G4} (n = {2}); Sen's slope = {3:G5} per unit of {x:txt}" -f $tau, (Get-GammaQ 0.5 ($z * $z / 2)), $n, $sen)`, ["pdist"]],
  orf: [R`foreach ($r in {df}) { $o = Get-LongestOrf $r.seq; $p = $o[1]; Write-Output ("$($r.id) $($o[0]) length $($p.Length) aa: " + $p.Substring(0, [math]::Min(60, $p.Length)) + $(if ($p.Length -gt 60) { '...' } else { '' })) }`, ["translate", "revcomp", "orfps"]],
  one_orfs: [R`$o = Get-LongestOrf {s}; Write-Output ("longest ORF: $($o[0]) strand, length $($o[1].Length) aa: " + $(if ($o[1]) { $o[1] } else { '(none)' }))`, ["translate", "revcomp", "orfps"]],
  dup_seqs: [R`$groups = [ordered]@{}; foreach ($r in {df}) { $k = $r.seq.ToUpper(); if (-not $groups.Contains($k)) { $groups[$k] = New-Object System.Collections.Generic.List[string] }; $groups[$k].Add($r.id) }
$dups = @($groups.Values | Where-Object { $_.Count -gt 1 }); Write-Output "$($dups.Count) groups of identical sequences"
$dups | Select-Object -First 50 | ForEach-Object { Write-Output ("   " + ($_ -join ', ')) }`],
  length_hist: [R`$len = @({df} | ForEach-Object { $_.seq.Length }); $sl = @($len | Sort-Object); $m = $len | Measure-Object -Minimum -Maximum
Write-Output "lengths: min $($m.Minimum)  median $($sl[[math]::Floor($sl.Count / 2)])  max $($m.Maximum)"
Write-Output "(switch to Python or R for the histogram)"`],
  gc_hist: [R`$gc = @({df} | ForEach-Object { 100 * (Get-GC $_.seq) }); $m = $gc | Measure-Object -Average -Minimum -Maximum
Write-Output ("GC %: mean {0:F2}, min {1:F2}, max {2:F2}" -f $m.Average, $m.Minimum, $m.Maximum)
Write-Output "(switch to Python or R for the histogram)"`, ["gc"]],
  aa_comp: [R`$counts = [ordered]@{}; $total = 0; foreach ($r in {df}) { foreach ($ch in $r.seq.ToUpper().TrimEnd('*').ToCharArray()) { $k = [string]$ch; if ($counts.Contains($k)) { $counts[$k] += 1 } else { $counts[$k] = 1 }; $total++ } }
$keys = @($counts.Keys); @(0..($keys.Count - 1)) | Sort-Object @{ Expression = { $counts[$keys[$_]] }; Descending = $true }, @{ Expression = { $_ } } | ForEach-Object { $k = $keys[$_]; Write-Output ("{0} {1,8} {2,6:F2}%" -f $k, $counts[$k], (100 * $counts[$k] / $total)) }`],
  codon_usage: [R`$codons = @{}; $total = 0; foreach ($r in {df}) { $sq = $r.seq.ToUpper(); for ($i = 0; $i + 2 -lt $sq.Length; $i += 3) { $codons[$sq.Substring($i, 3)] += 1; $total++ } }
$codons.Keys | Sort-Object -CaseSensitive | ForEach-Object { Write-Output ("{0} {1} {2} {3:F1} per 1000" -f $_, (Get-Protein $_), $codons[$_], (1000 * $codons[$_] / $total)) }`, ["translate"]],
  protein_stats: [R`$mass = @{ A = 71.0788; R = 156.1875; N = 114.1038; D = 115.0886; C = 103.1388; E = 129.1155; Q = 128.1307; G = 57.0519; H = 137.1411; I = 113.1594; L = 113.1594; K = 128.1741; M = 131.1926; F = 147.1766; P = 97.1167; S = 87.0782; T = 101.1051; W = 186.2132; Y = 163.1760; V = 99.1326 }
$kd = @{ A = 1.8; R = -4.5; N = -3.5; D = -3.5; C = 2.5; E = -3.5; Q = -3.5; G = -0.4; H = -3.2; I = 4.5; L = 3.8; K = -3.9; M = 1.9; F = 2.8; P = -1.6; S = -0.8; T = -0.7; W = -0.9; Y = -1.3; V = 4.2 }
$pka = @{ Nterm = 7.5; Cterm = 3.55; K = 10.0; R = 12.0; H = 5.98; D = 4.05; E = 4.45; C = 9.0; Y = 10.0 }   # ExPASy / Bjellqvist values
function Get-Charge([string]$sq, [double]$ph) { $cnt = @{}; foreach ($ch in $sq.ToCharArray()) { $cnt[[string]$ch] += 1 }
  $pos = 1 / (1 + [math]::Pow(10, $ph - $pka.Nterm)); foreach ($a in 'K', 'R', 'H') { $pos += [int]$cnt[$a] / (1 + [math]::Pow(10, $ph - $pka[$a])) }
  $neg = 1 / (1 + [math]::Pow(10, $pka.Cterm - $ph)); foreach ($a in 'D', 'E', 'C', 'Y') { $neg += [int]$cnt[$a] / (1 + [math]::Pow(10, $pka[$a] - $ph)) }
  return $pos - $neg }
Write-Output ("{0,-16}{1,8}{2,12}{3,8}{4,8}" -f 'id', 'length', 'MW (Da)', 'pI', 'GRAVY')
foreach ($r in {df}) { $p = -join @($r.seq.ToUpper().TrimEnd('*').ToCharArray() | Where-Object { $mass.ContainsKey([string]$_) })
  $mw = 18.015; $gr = 0.0; foreach ($ch in $p.ToCharArray()) { $mw += $mass[[string]$ch]; $gr += $kd[[string]$ch] }
  $lo = 0.0; $hi = 14.0; for ($i = 0; $i -lt 60; $i++) { $mid = ($lo + $hi) / 2; if ((Get-Charge $p $mid) -gt 0) { $lo = $mid } else { $hi = $mid } }
  Write-Output ("{0,-16}{1,8}{2,12:F1}{3,8:F2}{4,8:F3}" -f $r.id, $p.Length, $mw, (($lo + $hi) / 2), ($gr / $p.Length)) }`],
  primer_check: [R`$p = {s}; $n = $p.Length; $gc = @($p.ToCharArray() | Where-Object { $_ -eq 'G' -or $_ -eq 'C' }).Count
$tm = if ($n -lt 14) { 2 * ($n - $gc) + 4 * $gc } else { 64.9 + 41 * ($gc - 16.4) / $n }; $rc = Get-ReverseComplement $p
$longest = 0; for ($shift = -$n + 1; $shift -lt $n; $shift++) { $run = 0; for ($i = 0; $i -lt $n; $i++) { $j = $i + $shift; if ($j -ge 0 -and $j -lt $n -and $p[$i] -eq $rc[$j]) { $run++; $longest = [math]::Max($longest, $run) } else { $run = 0 } } }
$runs = ([regex]::Matches($p, '(.)\1*') | ForEach-Object { $_.Length } | Measure-Object -Maximum).Maximum
$tail = $p.Substring([math]::Max(0, $n - 5)); $clamp = @($tail.ToCharArray() | Where-Object { $_ -eq 'G' -or $_ -eq 'C' }).Count; $gcp = 100 * $gc / $n
$checks = @(@('length', $n, ($n -ge 18 -and $n -le 25), '18-25'), @('GC %', [math]::Round($gcp, 1), ($gcp -ge 40 -and $gcp -le 60), '40-60'), @('Tm (C)', [math]::Round($tm, 1), ($tm -ge 52 -and $tm -le 65), '52-65'),
  @('GC clamp (G/C in last 5)', $clamp, ($clamp -ge 1 -and $clamp -le 3), '1-3'), @('longest single-base run', $runs, ($runs -le 4), '4 or less'), @('self-complementary stretch', $longest, ($longest -le 4), '4 or less'))
foreach ($c in $checks) { Write-Output ("{0,-28}{1,8}   {2} ({3})" -f $c[0], $c[1], $(if ($c[2]) { 'ok' } else { 'check' }), $c[3]) }`, ["revcomp"]],
  mm_fit: [R`$pts = @({df} | ForEach-Object { $a1 = ConvertTo-Number $_.({s}); $b1 = ConvertTo-Number $_.({v}); if ($null -ne $a1 -and $null -ne $b1) { ,@($a1, $b1) } })
$sv = [double[]]@($pts | ForEach-Object { $_[0] }); $vv = [double[]]@($pts | ForEach-Object { $_[1] }); $ss = @($sv | Sort-Object)
$fit = Invoke-CurveFit { param($x, $p) $p[0] * $x / ($p[1] + $x) } $sv $vv @((($vv | Measure-Object -Maximum).Maximum), $(if ($ss.Count % 2) { $ss[($ss.Count - 1) / 2] } else { ($ss[$ss.Count / 2 - 1] + $ss[$ss.Count / 2]) / 2 }))
Write-Output ("Vmax = {0:F4} (SE {1:F4}), Km = {2:F4} (SE {3:F4})" -f $fit[0][0], $fit[1][0], $fit[0][1], $fit[1][1])`, ["curvefit"]],
  dose_response: [R`$pts = @({df} | ForEach-Object { $a1 = ConvertTo-Number $_.({x}); $b1 = ConvertTo-Number $_.({y}); if ($null -ne $a1 -and $null -ne $b1 -and $a1 -gt 0) { ,@($a1, $b1) } })
$xv = [double[]]@($pts | ForEach-Object { $_[0] }); $yv = [double[]]@($pts | ForEach-Object { $_[1] }); $xs = @($xv | Sort-Object)
$med = if ($xs.Count % 2) { $xs[($xs.Count - 1) / 2] } else { ($xs[$xs.Count / 2 - 1] + $xs[$xs.Count / 2]) / 2 }
$fit = Invoke-CurveFit { param($x, $p) $p[0] + ($p[1] - $p[0]) / (1 + [math]::Pow($x / $p[2], $p[3])) } $xv $yv @((($yv | Measure-Object -Minimum).Minimum), (($yv | Measure-Object -Maximum).Maximum), $med, 1.0)
$names = 'bottom', 'top', 'IC50/EC50', 'Hill slope'
for ($j = 0; $j -lt 4; $j++) { Write-Output ("{0,-11} {1,10:F4}  (SE {2:F4})" -f $names[$j], $fit[0][$j], $fit[1][$j]) }
Write-Output "(switch to Python or R for the plot)"`, ["curvefit"]],
  growth_rate: [R`$d = @({df} | ForEach-Object { $t = ConvertTo-Number $_.({x}); $v = ConvertTo-Number $_.({y}); if ($null -ne $t -and $null -ne $v -and $v -gt 0) { ,@($t, [math]::Log($v)) } } | Sort-Object { $_[0] })
$w = [math]::Min(4, $d.Count); $best = [double]::NegativeInfinity; $at = 0
for ($i = 0; $i + $w -le $d.Count; $i++) { $mx = 0.0; $my = 0.0; for ($j = $i; $j -lt $i + $w; $j++) { $mx += $d[$j][0]; $my += $d[$j][1] }; $mx /= $w; $my /= $w
  $sxy = 0.0; $sxx = 0.0; for ($j = $i; $j -lt $i + $w; $j++) { $sxy += ($d[$j][0] - $mx) * ($d[$j][1] - $my); $sxx += ($d[$j][0] - $mx) * ($d[$j][0] - $mx) }; if ($sxy / $sxx -gt $best) { $best = $sxy / $sxx; $at = $i } }
Write-Output "steepest exponential phase: {x:txt} $($d[$at][0]) to $($d[$at + $w - 1][0])"
Write-Output ("specific growth rate = {0:F4} per unit of {x:txt}; doubling time = {1:F4}" -f $best, ([math]::Log(2) / $best))`],
  km: [R`$d = @({df} | ForEach-Object { $tt = ConvertTo-Number $_.({t}); $ee = ConvertTo-Number $_.({e}); if ($null -ne $tt -and $null -ne $ee) { ,@($tt, $ee) } } | Sort-Object { $_[0] })
$atrisk = $d.Count; $surv = 1.0; $median = $null; Write-Output "time      at risk  events  survival"; $i = 0
while ($i -lt $d.Count) { $j = $i; $ev = 0; while ($j -lt $d.Count -and $d[$j][0] -eq $d[$i][0]) { $ev += $d[$j][1]; $j++ }
  if ($ev -gt 0) { $surv *= 1 - $ev / $atrisk; Write-Output ("{0,-10}{1,8}{2,8}{3,10:F4}" -f $d[$i][0], $atrisk, $ev, $surv); if ($null -eq $median -and $surv -le 0.5) { $median = $d[$i][0] } }
  $atrisk -= $j - $i; $i = $j }
Write-Output ("median survival: " + $(if ($null -eq $median) { 'not reached' } else { $median }))`],
  km_by: [R`$d = @({df} | ForEach-Object { $tt = ConvertTo-Number $_.({t}); $ee = ConvertTo-Number $_.({e}); $gg = [string]$_.({g}); if ($null -ne $tt -and $null -ne $ee -and $gg -ne '') { ,@($tt, $ee, $gg) } } | Sort-Object { $_[0] })
$lv = @($d | ForEach-Object { $_[2] } | Sort-Object -Unique); $K = $lv.Count; $gi = @{}; for ($q = 0; $q -lt $K; $q++) { $gi[$lv[$q]] = $q }
$risk = New-Object double[] $K; $O = New-Object double[] $K; $E = New-Object double[] $K; $S = @(for ($q = 0; $q -lt $K; $q++) { 1.0 }); $median = New-Object object[] $K
$V = @(for ($q = 0; $q -lt $K; $q++) { ,(New-Object double[] $K) }); foreach ($ob in $d) { $risk[$gi[$ob[2]]] += 1 }
$i = 0
while ($i -lt $d.Count) { $j = $i; $ev = New-Object double[] $K; $out = New-Object double[] $K
  while ($j -lt $d.Count -and $d[$j][0] -eq $d[$i][0]) { $ev[$gi[$d[$j][2]]] += $d[$j][1]; $out[$gi[$d[$j][2]]] += 1; $j++ }
  $Ntot = 0.0; $Dev = 0.0; for ($q = 0; $q -lt $K; $q++) { $Ntot += $risk[$q]; $Dev += $ev[$q] }
  if ($Dev -gt 0) { for ($q = 0; $q -lt $K; $q++) { $O[$q] += $ev[$q]; $E[$q] += $Dev * $risk[$q] / $Ntot; if ($risk[$q] -gt 0 -and $ev[$q] -gt 0) { $S[$q] *= 1 - $ev[$q] / $risk[$q]; if ($null -eq $median[$q] -and $S[$q] -le 0.5) { $median[$q] = $d[$i][0] } } }
    if ($Ntot -gt 1) { for ($a1 = 0; $a1 -lt $K; $a1++) { for ($b1 = 0; $b1 -lt $K; $b1++) { $V[$a1][$b1] += $Dev * ($Ntot - $Dev) / ($Ntot - 1) * ($risk[$a1] / $Ntot) * ($(if ($a1 -eq $b1) { 1 } else { 0 }) - $risk[$b1] / $Ntot) } } } }
  for ($q = 0; $q -lt $K; $q++) { $risk[$q] -= $out[$q] }; $i = $j }
for ($q = 0; $q -lt $K; $q++) { Write-Output ("{0}: events {1}, expected {2:F4}, median survival {3}" -f $lv[$q], $O[$q], $E[$q], $(if ($null -eq $median[$q]) { 'not reached' } else { $median[$q] })) }
$m1 = $K - 1; $Vr = @(for ($a1 = 0; $a1 -lt $m1; $a1++) { ,([double[]]@(for ($b1 = 0; $b1 -lt $m1; $b1++) { $V[$a1][$b1] })) }); $chi = 0.0
for ($b1 = 0; $b1 -lt $m1; $b1++) { $e1 = New-Object double[] $m1; $e1[$b1] = 1; $col = Invoke-Solve $Vr $e1; for ($a1 = 0; $a1 -lt $m1; $a1++) { $chi += ($O[$a1] - $E[$a1]) * $col[$a1] * ($O[$b1] - $E[$b1]) } }
Write-Output ("log-rank chi-square = {0:F4}  df = {1}  p = {2:G6}" -f $chi, $m1, (Get-ChiSqP $chi $m1))`, ["pdist", "curvefit"]],
  spearman_matrix: [R`$cn = {cols}; $data = @({df} | Where-Object { $r = $_; @($cn | Where-Object { $null -eq (ConvertTo-Number $r.$_) }).Count -eq 0 })
$rk = @{}; foreach ($c in $cn) { $rk[$c] = (Get-AvgRanks ([double[]]@($data | ForEach-Object { ConvertTo-Number $_.$c })))[0] }
Write-Output (("{0,-12}" -f '') + (($cn | ForEach-Object { "{0,10}" -f $_ }) -join ''))
foreach ($a1 in $cn) { Write-Output (("{0,-12}" -f $a1) + (($cn | ForEach-Object { "{0,10:F4}" -f (Get-PearsonR $rk[$a1] $rk[$_]) }) -join '')) }`, ["pdist", "curvefit", "psstat"]],
  partial_corr: [R`$zs = {zs}; $d = Get-Design ({df} | Where-Object { $null -ne (ConvertTo-Number $_.({y})) }) {x} $zs; $d2 = Get-Design ({df} | Where-Object { $null -ne (ConvertTo-Number $_.({x})) }) {y} $zs
$f1 = Get-OlsFit $d.X $d.Y; $f2 = Get-OlsFit $d2.X $d2.Y; $rx = New-Object double[] $d.X.Count; $ry = New-Object double[] $d2.X.Count
for ($i = 0; $i -lt $rx.Count; $i++) { $fx = 0.0; $fy = 0.0; for ($j = 0; $j -lt $f1.k; $j++) { $fx += $d.X[$i][$j] * $f1.beta[$j]; $fy += $d2.X[$i][$j] * $f2.beta[$j] }; $rx[$i] = $d.Y[$i] - $fx; $ry[$i] = $d2.Y[$i] - $fy }
$r = Get-PearsonR $rx $ry; $dof = $rx.Count - 2 - $zs.Count; $t = $r * [math]::Sqrt($dof / (1 - $r * $r))
Write-Output ("partial r = " + [math]::Round($r, 4) + "  df = $dof  p = " + [math]::Round((Get-TP $t $dof), 6))`, ["pdist", "curvefit", "psstat"]],
  std_regression: [R`$xs = {xs}; Invoke-Ols {df} {y} $xs
$d = Get-Design {df} {y} $xs; $k = $xs.Count; $cols = @(,([double[]]$d.Y)); for ($j = 1; $j -le $k; $j++) { $cols += ,([double[]]@($d.X | ForEach-Object { $_[$j] })) }
$z = @(foreach ($cv in $cols) { $mv = Get-MeanVar $cv; ,([double[]]@($cv | ForEach-Object { ($_ - $mv[0]) / [math]::Sqrt($mv[1]) })) })
$zx = New-Object System.Collections.Generic.List[object]; for ($i = 0; $i -lt $d.Y.Count; $i++) { $row = @(1.0); for ($j = 1; $j -le $k; $j++) { $row += $z[$j][$i] }; $zx.Add([double[]]$row) }
$fz = Get-OlsFit $zx ([System.Collections.Generic.List[double]]$z[0])
Write-Output ''; Write-Output 'standardized coefficients (beta):'
for ($j = 1; $j -le $k; $j++) { Write-Output ("{0,-12}{1,10:F4}" -f $xs[$j - 1], $fz.beta[$j]) }`, ["pdist", "curvefit", "psstat"]],
  vif: [R`$xs = {xs}; $data = @({df} | Where-Object { $r = $_; @($xs | Where-Object { $null -eq (ConvertTo-Number $r.$_) }).Count -eq 0 })
foreach ($c in $xs) { $others = @($xs | Where-Object { $_ -ne $c }); $d = Get-Design $data $c $others; $fit = Get-OlsFit $d.X $d.Y
  Write-Output ("$c  VIF = " + [math]::Round(1 / (1 - $fit.r2), 4)) }`, ["pdist", "curvefit", "psstat"]],
  odds_ratios: [R`$xs = {xs}; $d = Get-Design {df} {y} $xs; $fit = Get-LogitFit $d.X $d.Y; $names = @('(intercept)') + $xs
Write-Output ("{0,-14}{1,12}{2,10}{3,10}{4,10}" -f '', 'odds ratio', '2.5%', '97.5%', 'p')
for ($j = 0; $j -lt $names.Count; $j++) { $b = $fit.beta[$j]; $se = $fit.se[$j]; $zz = $b / $se
  Write-Output ("{0,-14}{1,12:F4}{2,10:F4}{3,10:F4}{4,10:F4}" -f $names[$j], [math]::Exp($b), [math]::Exp($b - 1.959963984540054 * $se), [math]::Exp($b + 1.959963984540054 * $se), (Get-GammaQ 0.5 ($zz * $zz / 2))) }`, ["pdist", "curvefit", "psstat"]],
  meta: [R`$d = @({df} | Where-Object { $null -ne (ConvertTo-Number $_.({es})) -and $null -ne (ConvertTo-Number $_.({se})) })
$y = [double[]]@($d | ForEach-Object { ConvertTo-Number $_.({es}) }); $sv = [double[]]@($d | ForEach-Object { ConvertTo-Number $_.({se}) }); $k = $y.Count
$w = [double[]]@($sv | ForEach-Object { 1 / ($_ * $_) }); $sw = ($w | Measure-Object -Sum).Sum; $sw2 = ($w | ForEach-Object { $_ * $_ } | Measure-Object -Sum).Sum
$fixed = 0.0; for ($i = 0; $i -lt $k; $i++) { $fixed += $w[$i] * $y[$i] }; $fixed /= $sw; $seF = [math]::Sqrt(1 / $sw)
$Qh = 0.0; for ($i = 0; $i -lt $k; $i++) { $Qh += $w[$i] * ($y[$i] - $fixed) * ($y[$i] - $fixed) }
$tau2 = [math]::Max(0.0, ($Qh - ($k - 1)) / ($sw - $sw2 / $sw)); $wr = [double[]]@($sv | ForEach-Object { 1 / ($_ * $_ + $tau2) }); $swr = ($wr | Measure-Object -Sum).Sum
$rand = 0.0; for ($i = 0; $i -lt $k; $i++) { $rand += $wr[$i] * $y[$i] }; $rand /= $swr; $seR = [math]::Sqrt(1 / $swr); $I2 = if ($Qh -gt 0) { [math]::Max(0.0, ($Qh - ($k - 1)) / $Qh) * 100 } else { 0.0 }
Write-Output ("$k studies; heterogeneity Q = {0:F4} (df {1}, p = {2:G4}), I^2 = {3:F1}%, tau^2 = {4:F4}" -f $Qh, ($k - 1), (Get-ChiSqP $Qh ($k - 1)), $I2, $tau2)
foreach ($row in @(@('fixed effect (inverse variance)', $fixed, $seF), @('random effects (DerSimonian-Laird)', $rand, $seR))) { $zz = $row[1] / $row[2]
  Write-Output ("{0,-36} {1:F4}  (95% CI {2:F4} to {3:F4}, p = {4:G4})" -f $row[0], $row[1], ($row[1] - 1.96 * $row[2]), ($row[1] + 1.96 * $row[2]), (Get-GammaQ 0.5 ($zz * $zz / 2))) }
Write-Output "(switch to Python or R for the forest plot)"`, ["pdist"]],
  anova2: [R`$yv = New-Object System.Collections.Generic.List[double]; $av = @(); $bv = @()
foreach ($r in {df}) { $v = ConvertTo-Number $r.({y}); if ($null -ne $v -and [string]$r.({a}) -ne '' -and [string]$r.({b}) -ne '') { $yv.Add($v); $av += [string]$r.({a}); $bv += [string]$r.({b}) } }
$n = $yv.Count; $da = Get-Dummies $av; $db = Get-Dummies $bv; $dab = @(for ($i = 0; $i -lt $n; $i++) { ,([double[]]@(foreach ($u in $da[$i]) { foreach ($w in $db[$i]) { $u * $w } })) })
$my = ($yv | Measure-Object -Average).Average; $tss = 0.0; foreach ($v in $yv) { $tss += ($v - $my) * ($v - $my) }
$r1 = Get-Rss @(,$da) $yv; $r2 = Get-Rss @($da, $db) $yv; $r3 = Get-Rss @($da, $db, $dab) $yv
$dfa = $da[0].Count; $dfb = $db[0].Count; $dfab = $dab[0].Count; $dfe = $n - 1 - $dfa - $dfb - $dfab; $mse = $r3 / $dfe
Write-Output ("{0,-22}{1,6}{2,14}{3,12}{4,14}" -f 'term', 'df', 'sum sq', 'F', 'p')
Show-SsRow '{a:txt}' ($tss - $r1) $dfa $mse $dfe; Show-SsRow '{b:txt}' ($r1 - $r2) $dfb $mse $dfe; Show-SsRow '{a:txt}:{b:txt}' ($r2 - $r3) $dfab $mse $dfe
Write-Output ("{0,-22}{1,6}{2,14:F4}" -f 'residuals', $dfe, $r3); Write-Output "(sequential sums of squares, like R's aov)"`, ["pdist", "curvefit", "psstat", "glmps"]],
  ancova: [R`$yv = New-Object System.Collections.Generic.List[double]; $cv = @(); $gv = @()
foreach ($r in {df}) { $v = ConvertTo-Number $r.({y}); $c = ConvertTo-Number $r.({c}); if ($null -ne $v -and $null -ne $c -and [string]$r.({g}) -ne '') { $yv.Add($v); $cv += ,([double[]]@($c)); $gv += [string]$r.({g}) } }
$n = $yv.Count; $dg = Get-Dummies $gv; $full = Get-Rss @($cv, $dg) $yv; $noG = Get-Rss @(,$cv) $yv; $noC = Get-Rss @(,$dg) $yv
$dfg = $dg[0].Count; $dfe = $n - 2 - $dfg; $mse = $full / $dfe
Write-Output ("{0,-22}{1,6}{2,14}{3,12}{4,14}" -f 'term', 'df', 'sum sq', 'F', 'p')
Show-SsRow '{c:txt}' ($noC - $full) 1 $mse $dfe; Show-SsRow '{g:txt}' ($noG - $full) $dfg $mse $dfe
Write-Output ("{0,-22}{1,6}{2,14:F4}" -f 'residuals', $dfe, $full); Write-Output "(each term adjusted for the other)"`, ["pdist", "curvefit", "psstat", "glmps"]],
  to_date: [R`$ok = 0; foreach ($r in {df}) { $d = ConvertTo-Date $r.({y}); $r.({y}) = $d; if ($null -ne $d) { $ok++ } }
$ds = @({df} | ForEach-Object { $_.({y}) } | Where-Object { $null -ne $_ } | Sort-Object)
Write-Output ("$ok dates read, from " + $ds[0].ToString('yyyy-MM-dd') + " to " + $ds[-1].ToString('yyyy-MM-dd'))`, ["dates"]],
  cpm: [R`$nc = Get-NumericColumns {df}; $lib = [ordered]@{}; foreach ($c in $nc) { $lib[$c] = ({df} | ForEach-Object { ConvertTo-Number $_.$c } | Measure-Object -Sum).Sum }
foreach ($r in {df}) { foreach ($c in $nc) { $v = ConvertTo-Number $r.$c; $r.$c = $(if ($null -eq $v) { $null } else { $v / $lib[$c] * 1e6 }) } }
Write-Output ("library sizes: " + (($lib.Keys | ForEach-Object { "$_ = $([long]$lib[$_])" }) -join ', '))
Show-Head {df}`, ["nummat"]],
  log2: [R`$nc = Get-NumericColumns {df}
foreach ($r in {df}) { foreach ($c in $nc) { $v = ConvertTo-Number $r.$c; $r.$c = $(if ($null -eq $v) { $null } else { [math]::Log($v + 1, 2) }) } }
Write-Output "log2(x + 1) applied to $($nc.Count) columns"
Show-Head {df}`, ["nummat"]],
  zscore_rows: [R`$nc = Get-NumericColumns {df}
foreach ($r in {df}) { $v = @($nc | ForEach-Object { ConvertTo-Number $r.$_ } | Where-Object { $null -ne $_ }); $m = ($v | Measure-Object -Average).Average; $ss = 0.0; foreach ($x in $v) { $ss += ($x - $m) * ($x - $m) }; $sd = [math]::Sqrt($ss / ($v.Count - 1))
  foreach ($c in $nc) { $x = ConvertTo-Number $r.$c; $r.$c = $(if ($null -eq $x -or $sd -eq 0) { $null } else { ($x - $m) / $sd }) } }
Show-Head {df}`, ["nummat"]],
  filter_low: [R`$nc = Get-NumericColumns {df}; $n = @({df}).Count
{df} = @({df} | Where-Object { $r = $_; @($nc | Where-Object { $v = ConvertTo-Number $r.$_; $null -ne $v -and $v -ge {n} }).Count -ge {k} })
Write-Output "$({df}.Count) of $n rows kept"`, ["nummat"]],
  top_var: [R`$nc = Get-NumericColumns {df}; $rowsArr = @({df})
$vars = @(for ($i = 0; $i -lt $rowsArr.Count; $i++) { $v = @($nc | ForEach-Object { ConvertTo-Number $rowsArr[$i].$_ } | Where-Object { $null -ne $_ }); $m = ($v | Measure-Object -Average).Average; $ss = 0.0; foreach ($x in $v) { $ss += ($x - $m) * ($x - $m) }; $ss / ($v.Count - 1) })
$keep = @(0..($rowsArr.Count - 1) | Sort-Object @{ Expression = { $vars[$_] }; Descending = $true }, @{ Expression = { $_ } } | Select-Object -First {n} | Sort-Object)
{df} = @($keep | ForEach-Object { $rowsArr[$_] }); Write-Output "kept the $({df}.Count) rows with the highest variance"`, ["nummat"]],
  alpha_div: [R`$nc = Get-NumericColumns {df}
Write-Output ("{0,-12}{1,10}{2,10}{3,10}{4,10}" -f '', 'richness', 'shannon', 'simpson', 'evenness')
foreach ($c in $nc) { $v = @({df} | ForEach-Object { ConvertTo-Number $_.$c } | Where-Object { $null -ne $_ }); $tot = ($v | Measure-Object -Sum).Sum; $sh = 0.0; $si = 0.0; $rich = 0
  foreach ($x in $v) { $p = $x / $tot; if ($p -gt 0) { $sh -= $p * [math]::Log($p); $rich++ }; $si += $p * $p }
  Write-Output ("{0,-12}{1,10}{2,10:F4}{3,10:F4}{4,10}" -f $c, $rich, $sh, (1 - $si), $(if ($rich -gt 1) { ($sh / [math]::Log($rich)).ToString('F4') } else { 'NaN' })) }`, ["nummat"]],
  bray: [R`$nc = Get-NumericColumns {df}; $col = @{}; foreach ($c in $nc) { $col[$c] = [double[]]@({df} | ForEach-Object { $v = ConvertTo-Number $_.$c; if ($null -eq $v) { 0.0 } else { $v } }) }
Write-Output (("{0,-12}" -f '') + (($nc | ForEach-Object { "{0,10}" -f $_ }) -join ''))
foreach ($a1 in $nc) { $line = "{0,-12}" -f $a1; foreach ($b1 in $nc) { $num = 0.0; $den = 0.0; for ($i = 0; $i -lt $col[$a1].Count; $i++) { $num += [math]::Abs($col[$a1][$i] - $col[$b1][$i]); $den += $col[$a1][$i] + $col[$b1][$i] }; $line += "{0,10:F4}" -f ($num / $den) }; Write-Output $line }`, ["nummat"]],
  sample_corr: [R`$nc = Get-NumericColumns {df}
Write-Output (("{0,-12}" -f '') + (($nc | ForEach-Object { "{0,10}" -f $_ }) -join ''))
foreach ($a1 in $nc) { $line = "{0,-12}" -f $a1; foreach ($b1 in $nc) { $pv = Get-PairedValues {df} $a1 $b1; $line += "{0,10:F3}" -f (Get-PearsonR $pv[0] $pv[1]) }; Write-Output $line }`, ["nummat", "pdist", "psstat"]],
  quantile_norm: [R`$nc = Get-NumericColumns {df}; $rowsArr = @({df}); $n = $rowsArr.Count; $sorted = @{}; $order = @{}
foreach ($c in $nc) { $v = [double[]]@($rowsArr | ForEach-Object { ConvertTo-Number $_.$c }); $order[$c] = @(0..($n - 1) | Sort-Object @{ Expression = { $v[$_] } }, @{ Expression = { $_ } }); $sorted[$c] = @($order[$c] | ForEach-Object { $v[$_] }) }
$mean = @(for ($i = 0; $i -lt $n; $i++) { $s2 = 0.0; foreach ($c in $nc) { $s2 += $sorted[$c][$i] }; $s2 / $nc.Count })
foreach ($c in $nc) { for ($i = 0; $i -lt $n; $i++) { $rowsArr[$order[$c][$i]].$c = $mean[$i] } }
Write-Output "every column now has the same distribution; first rows:"
Show-Head {df}`, ["nummat"]],
  normality_by: [R`$gv = Get-GroupValues {df} {y} {g}
foreach ($name in $gv.Keys) { $x = [double[]]$gv[$name].ToArray(); if ($x.Count -lt 3) { continue }; $sw = Test-ShapiroWilk $x
  Write-Output (("{0}: n = {1}, W = {2:F4}, p = {3:G4}" -f $name, $x.Count, $sw[0], $sw[1]) + $(if ($sw[1] -lt 0.05) { '  (not normal at 0.05)' } else { '' })) }`, ["pdist", "mstat", "swps", "curvefit", "psstat"]],
  pca: [R`$cn = {cols}; $data = @({df} | Where-Object { $r = $_; @($cn | Where-Object { $null -eq (ConvertTo-Number $r.$_) }).Count -eq 0 }); $k = $cn.Count
$colv = @{}; foreach ($c in $cn) { $colv[$c] = [double[]]@($data | ForEach-Object { ConvertTo-Number $_.$c }) }
$corr = @(foreach ($a1 in $cn) { ,([double[]]@($cn | ForEach-Object { Get-PearsonR $colv[$a1] $colv[$_] })) }); $eig = Get-SymEigen $corr; $vals = $eig[0]; $vecs = $eig[1]
$tot = ($vals | Measure-Object -Sum).Sum; $cum = 0.0; Write-Output ("{0,-6}{1,12}{2,15}{3,14}" -f '', 'eigenvalue', '% of variance', 'cumulative %')
for ($j = 0; $j -lt $k; $j++) { $cum += $vals[$j]; Write-Output ("{0,-6}{1,12:F3}{2,15:F3}{3,14:F3}" -f "PC$($j + 1)", $vals[$j], (100 * $vals[$j] / $tot), (100 * $cum / $tot)) }
Write-Output ''; Write-Output 'loadings (signs may be flipped compared with other programs):'
for ($i = 0; $i -lt $k; $i++) { Write-Output (("{0,-14}" -f $cn[$i]) + ((0..($k - 1) | ForEach-Object { "{0,10:F3}" -f ($vecs[$i][$_] * [math]::Sqrt([math]::Max(0.0, $vals[$_]))) }) -join '')) }`, ["pdist", "curvefit", "psstat", "eigsym"]],
  bootstrap: [R`$x = [double[]]@({df} | ForEach-Object { ConvertTo-Number $_.({y}) } | Where-Object { $null -ne $_ }); $n = $x.Count; $stat = '{stat:txt}'
$calc = { param($v) $s2 = @($v | Sort-Object); $c = $s2.Count; switch ($stat) { 'median' { if ($c % 2) { $s2[($c - 1) / 2] } else { ($s2[$c / 2 - 1] + $s2[$c / 2]) / 2 } } 'std' { $m = ($v | Measure-Object -Average).Average; $q = 0.0; foreach ($e in $v) { $q += ($e - $m) * ($e - $m) }; [math]::Sqrt($q / $c) } 'var' { $m = ($v | Measure-Object -Average).Average; $q = 0.0; foreach ($e in $v) { $q += ($e - $m) * ($e - $m) }; $q / $c } default { ($v | Measure-Object -Average).Average } } }
$rng = New-Object System.Random 1; $boots = New-Object double[] 2000; $res = New-Object double[] $n
for ($b1 = 0; $b1 -lt 2000; $b1++) { for ($i = 0; $i -lt $n; $i++) { $res[$i] = $x[$rng.Next($n)] }; $boots[$b1] = & $calc $res }
$sb = @($boots | Sort-Object); function Get-Q7b($p) { $h = ($sb.Count - 1) * $p; $lo = [math]::Floor($h); $hi = [math]::Ceiling($h); return $sb[$lo] + ($h - $lo) * ($sb[$hi] - $sb[$lo]) }
Write-Output ("$stat = {0:F4}, bootstrap 95% CI {1:F4} to {2:F4} (2000 resamples; the last digits vary with the random numbers)" -f (& $calc $x), (Get-Q7b 0.025), (Get-Q7b 0.975))`],
  cox: [R`$xs = {xs}; $tim = New-Object System.Collections.Generic.List[double]; $evt = New-Object System.Collections.Generic.List[double]; $xm = New-Object System.Collections.Generic.List[object]
foreach ($r in {df}) { $tt = ConvertTo-Number $r.({t}); $ee = ConvertTo-Number $r.({e}); if ($null -eq $tt -or $null -eq $ee) { continue }; $row = @(); $ok = $true; foreach ($c in $xs) { $v = ConvertTo-Number $r.$c; if ($null -eq $v) { $ok = $false; break }; $row += $v }; if ($ok) { $tim.Add($tt); $evt.Add($ee); $xm.Add([double[]]$row) } }
$n = $tim.Count; $np = $xs.Count; $ord = @(0..($n - 1) | Sort-Object { $tim[$_] } -Descending); $beta = New-Object double[] $np; $info = $null
for ($it = 0; $it -lt 50; $it++) {
  $grad = New-Object double[] $np; $hess = @(for ($j = 0; $j -lt $np; $j++) { ,(New-Object double[] $np) }); $s0 = 0.0; $s1 = New-Object double[] $np; $s2 = @(for ($j = 0; $j -lt $np; $j++) { ,(New-Object double[] $np) })
  $qa = 0
  while ($qa -lt $n) { $qb = $qa; while ($qb -lt $n -and $tim[$ord[$qb]] -eq $tim[$ord[$qa]]) { $qb++ }
    $d0 = 0.0; $d1 = New-Object double[] $np; $d2 = @(for ($j = 0; $j -lt $np; $j++) { ,(New-Object double[] $np) }); $dcount = 0
    for ($q = $qa; $q -lt $qb; $q++) { $i = $ord[$q]; $xb = 0.0; for ($j = 0; $j -lt $np; $j++) { $xb += $xm[$i][$j] * $beta[$j] }; $rr = [math]::Exp($xb); $s0 += $rr
      for ($j = 0; $j -lt $np; $j++) { $s1[$j] += $rr * $xm[$i][$j]; for ($k = 0; $k -lt $np; $k++) { $s2[$j][$k] += $rr * $xm[$i][$j] * $xm[$i][$k] } }
      if ($evt[$i] -gt 0) { $dcount++; $d0 += $rr; for ($j = 0; $j -lt $np; $j++) { $d1[$j] += $rr * $xm[$i][$j]; $grad[$j] += $xm[$i][$j]; for ($k = 0; $k -lt $np; $k++) { $d2[$j][$k] += $rr * $xm[$i][$j] * $xm[$i][$k] } } } }
    for ($l = 0; $l -lt $dcount; $l++) { $fr = $l / $dcount; $phi = $s0 - $fr * $d0; $mv = New-Object double[] $np; for ($j = 0; $j -lt $np; $j++) { $mv[$j] = ($s1[$j] - $fr * $d1[$j]) / $phi; $grad[$j] -= $mv[$j] }
      for ($j = 0; $j -lt $np; $j++) { for ($k = 0; $k -lt $np; $k++) { $hess[$j][$k] += ($s2[$j][$k] - $fr * $d2[$j][$k]) / $phi - $mv[$j] * $mv[$k] } } }
    $qa = $qb }
  $step = Invoke-Solve $hess $grad; $ch = 0.0; for ($j = 0; $j -lt $np; $j++) { $beta[$j] += $step[$j]; $ch += [math]::Abs($step[$j]) }; $info = $hess; if ($ch -lt 1e-9) { break } }
Write-Output "Cox regression (Efron ties), n = $n"
Write-Output ("{0,-14}{1,12}{2,12}{3,12}{4,10}{5,12}" -f 'term', 'coef', 'HR', 'se', 'z', 'p')
for ($j = 0; $j -lt $np; $j++) { $e1 = New-Object double[] $np; $e1[$j] = 1; $se = [math]::Sqrt((Invoke-Solve $info $e1)[$j]); $z = $beta[$j] / $se
  Write-Output ("{0,-14}{1,12:F4}{2,12:F4}{3,12:F4}{4,10:F3}{5,12:G4}" -f $xs[$j], $beta[$j], [math]::Exp($beta[$j]), $se, $z, (Get-GammaQ 0.5 ($z * $z / 2))) }`, ["pdist", "curvefit"]],
  tukey: [R`$gv = Get-GroupValues {df} {y} {g}; $names = @($gv.Keys); $nTot = 0; $ssw = 0.0; $means = @{}
foreach ($nm in $names) { $v = $gv[$nm]; $nTot += $v.Count; $m = ($v | Measure-Object -Average).Average; $means[$nm] = $m; foreach ($x in $v) { $ssw += ($x - $m) * ($x - $m) } }
$k = $names.Count; $dfe = $nTot - $k; $mse = $ssw / $dfe
Write-Output ("{0,-24}{1,12}{2,12}" -f 'comparison', 'difference', 'p (Tukey)')
for ($a1 = 0; $a1 -lt $k; $a1++) { for ($b1 = $a1 + 1; $b1 -lt $k; $b1++) { $na = $names[$a1]; $nb = $names[$b1]; $d = $means[$nb] - $means[$na]
  $se = [math]::Sqrt($mse / 2 * (1 / $gv[$na].Count + 1 / $gv[$nb].Count)); $pv = 1 - (Get-PTukey ([math]::Abs($d) / $se) $k $dfe)
  Write-Output ("{0,-24}{1,12:F4}{2,12}" -f "$nb - $na", $d, $(if ($pv -lt 1e-10) { '<1e-10' } else { $pv.ToString('G6') })) } }`, ["pdist", "curvefit", "psstat", "tukeyps"]],
  std_curve: [R`$pts = @({df} | ForEach-Object { $xx = ConvertTo-Number $_.({x}); $yy = ConvertTo-Number $_.({y}); if ($null -ne $xx -and $null -ne $yy) { ,@($xx, $yy) } })
$mx = ($pts | ForEach-Object { $_[0] } | Measure-Object -Average).Average; $my = ($pts | ForEach-Object { $_[1] } | Measure-Object -Average).Average; $sxy = 0.0; $sxx = 0.0; $syy = 0.0
foreach ($pt in $pts) { $sxy += ($pt[0] - $mx) * ($pt[1] - $my); $sxx += ($pt[0] - $mx) * ($pt[0] - $mx); $syy += ($pt[1] - $my) * ($pt[1] - $my) }
$slope = $sxy / $sxx; $icpt = $my - $slope * $mx; $lo = ($pts | ForEach-Object { $_[0] } | Measure-Object -Minimum).Minimum; $hi = ($pts | ForEach-Object { $_[0] } | Measure-Object -Maximum).Maximum
Write-Output ("standard curve: {y:txt} = {0:F5} * {x:txt} + {1:F5}  (R^2 = {2:F4}, {3} standards)" -f $slope, $icpt, ($sxy * $sxy / ($sxx * $syy)), $pts.Count)
$unknown = @({df} | Where-Object { $null -eq (ConvertTo-Number $_.({x})) -and $null -ne (ConvertTo-Number $_.({y})) }); $outside = 0
foreach ($r in $unknown) { $pr = ((ConvertTo-Number $r.({y})) - $icpt) / $slope; $r | Add-Member -NotePropertyName '{x:txt}_predicted' -NotePropertyValue $pr -Force; if ($pr -lt $lo -or $pr -gt $hi) { $outside++ } }
$unknown | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
if ($outside) { Write-Output "$outside unknowns fall outside the standards' range $lo to $hi" }`],
  kmeans: [R`$cn = {cols}; $rowsArr = @({df}); $idx = @(); $pts = New-Object System.Collections.Generic.List[object]; $raw = New-Object System.Collections.Generic.List[object]
for ($i = 0; $i -lt $rowsArr.Count; $i++) { $v = @($cn | ForEach-Object { ConvertTo-Number $rowsArr[$i].$_ }); if (@($v | Where-Object { $null -eq $_ }).Count -eq 0) { $idx += $i; $pts.Add([double[]]$v); $raw.Add([double[]]$v) } }
$n = $pts.Count; $d = $cn.Count; $kk = {k}
for ($j = 0; $j -lt $d; $j++) { $col = [double[]]@($pts | ForEach-Object { $_[$j] }); $mv = ($col | Measure-Object -Average).Average; $ss = 0.0; foreach ($x in $col) { $ss += ($x - $mv) * ($x - $mv) }; $sd = [math]::Sqrt($ss / ($n - 1)); $zp = New-Object System.Collections.Generic.List[object]; foreach ($pt in $pts) { $c2 = [double[]]$pt.Clone(); $c2[$j] = ($pt[$j] - $mv) / $sd; $zp.Add($c2) }; $pts = $zp }
function Get-D2($p1, $p2) { $s2 = 0.0; for ($j = 0; $j -lt $p1.Count; $j++) { $s2 += ($p1[$j] - $p2[$j]) * ($p1[$j] - $p2[$j]) }; return $s2 }
$rng = New-Object System.Random 1; $best = [double]::PositiveInfinity; $bestLab = $null
for ($start = 0; $start -lt 25; $start++) {
  # k-means++ starting centres, then Lloyd iterations; keep the tightest solution
  $cen = New-Object System.Collections.Generic.List[object]; $cen.Add($pts[$rng.Next($n)])
  while ($cen.Count -lt $kk) { $w = New-Object double[] $n; $tot = 0.0; for ($i = 0; $i -lt $n; $i++) { $m = [double]::PositiveInfinity; foreach ($ce in $cen) { $m = [math]::Min($m, (Get-D2 $pts[$i] $ce)) }; $w[$i] = $m; $tot += $m }
    $u = $rng.NextDouble() * $tot; $acc = 0.0; $pick = $n - 1; for ($i = 0; $i -lt $n; $i++) { $acc += $w[$i]; if ($acc -ge $u) { $pick = $i; break } }; $cen.Add($pts[$pick]) }
  $lab = New-Object int[] $n; for ($i = 0; $i -lt $n; $i++) { $lab[$i] = -1 }
  for ($it = 0; $it -lt 300; $it++) { $moved = $false
    for ($i = 0; $i -lt $n; $i++) { $b = 0; $bd = Get-D2 $pts[$i] $cen[0]; for ($q = 1; $q -lt $kk; $q++) { $dq = Get-D2 $pts[$i] $cen[$q]; if ($dq -lt $bd) { $bd = $dq; $b = $q } }; if ($b -ne $lab[$i]) { $lab[$i] = $b; $moved = $true } }
    for ($q = 0; $q -lt $kk; $q++) { $mvec = New-Object double[] $d; $cnt = 0; for ($i = 0; $i -lt $n; $i++) { if ($lab[$i] -eq $q) { for ($j = 0; $j -lt $d; $j++) { $mvec[$j] += $pts[$i][$j] }; $cnt++ } }; if ($cnt) { for ($j = 0; $j -lt $d; $j++) { $mvec[$j] /= $cnt }; $cen[$q] = $mvec } }
    if (-not $moved) { break } }
  $wss = 0.0; for ($i = 0; $i -lt $n; $i++) { $wss += Get-D2 $pts[$i] $cen[$lab[$i]] }; if ($wss -lt $best - 1e-9) { $best = $wss; $bestLab = $lab.Clone() } }
$number = @{}; foreach ($l in $bestLab) { if (-not $number.ContainsKey($l)) { $number[$l] = $number.Count + 1 } }
foreach ($r in $rowsArr) { $r | Add-Member -NotePropertyName cluster -NotePropertyValue $null -Force }
$sizes = @{}; $sums = @{}; for ($i = 0; $i -lt $n; $i++) { $cl = $number[$bestLab[$i]]; $rowsArr[$idx[$i]].cluster = $cl; $sizes[$cl] += 1; if (-not $sums.ContainsKey($cl)) { $sums[$cl] = New-Object double[] $d }; for ($j = 0; $j -lt $d; $j++) { $sums[$cl][$j] += $raw[$i][$j] } }
foreach ($cl in ($sizes.Keys | Sort-Object)) { Write-Output ("cluster $($cl): $($sizes[$cl]) rows, means " + ((0..($d - 1) | ForEach-Object { "$($cn[$_])=" + [math]::Round($sums[$cl][$_] / $sizes[$cl], 4) }) -join ' ')) }
Write-Output ("within-cluster sum of squares (z-scores): {0:F4}" -f $best)`],
  poisson_reg: [R`Invoke-Poisson @({df}) {y} {xs}`, ["pdist", "curvefit", "psstat", "glmps"]],
  hclust: [R`$cn = {cols}; $rowsArr = @({df}); $idx = @(); $pts = New-Object System.Collections.Generic.List[object]
for ($i = 0; $i -lt $rowsArr.Count; $i++) { $v = @($cn | ForEach-Object { ConvertTo-Number $rowsArr[$i].$_ }); if (@($v | Where-Object { $null -eq $_ }).Count -eq 0) { $idx += $i; $pts.Add([double[]]$v) } }
$n = $pts.Count; $d = $cn.Count; $kk = {k}
for ($j = 0; $j -lt $d; $j++) { $col = [double[]]@($pts | ForEach-Object { $_[$j] }); $mv = ($col | Measure-Object -Average).Average; $ss = 0.0; foreach ($x in $col) { $ss += ($x - $mv) * ($x - $mv) }; $sd = [math]::Sqrt($ss / ($n - 1)); $zp = New-Object System.Collections.Generic.List[object]; foreach ($pt in $pts) { $c2 = [double[]]$pt.Clone(); $c2[$j] = ($pt[$j] - $mv) / $sd; $zp.Add($c2) }; $pts = $zp }
# Ward linkage with the Lance-Williams update on squared distances
$Dm = New-Object 'object[]' $n
for ($ia = 0; $ia -lt $n; $ia++) { $Dm[$ia] = New-Object double[] $n; for ($ib = 0; $ib -lt $n; $ib++) { $s2 = 0.0; for ($j = 0; $j -lt $d; $j++) { $s2 += ($pts[$ia][$j] - $pts[$ib][$j]) * ($pts[$ia][$j] - $pts[$ib][$j]) }; $Dm[$ia][$ib] = $s2 } }
$csize = New-Object int[] $n; $alive = New-Object bool[] $n; $label = New-Object int[] $n
for ($i = 0; $i -lt $n; $i++) { $csize[$i] = 1; $alive[$i] = $true; $label[$i] = $i }
for ($cc = $n; $cc -gt $kk; $cc--) {
  $best = [double]::PositiveInfinity; $pa = 0; $pb = 0
  for ($ia = 0; $ia -lt $n; $ia++) { if ($alive[$ia]) { for ($ib = $ia + 1; $ib -lt $n; $ib++) { if ($alive[$ib] -and $Dm[$ia][$ib] -lt $best) { $best = $Dm[$ia][$ib]; $pa = $ia; $pb = $ib } } } }
  for ($x = 0; $x -lt $n; $x++) { if ($alive[$x] -and $x -ne $pa -and $x -ne $pb) { $na = [double]$csize[$pa]; $nb = [double]$csize[$pb]; $nx = [double]$csize[$x]; $nv = (($na + $nx) * $Dm[$pa][$x] + ($nb + $nx) * $Dm[$pb][$x] - $nx * $Dm[$pa][$pb]) / ($na + $nb + $nx); $Dm[$pa][$x] = $nv; $Dm[$x][$pa] = $nv } }
  $csize[$pa] += $csize[$pb]; $alive[$pb] = $false
  for ($i = 0; $i -lt $n; $i++) { if ($label[$i] -eq $pb) { $label[$i] = $pa } } }
$number = @{}; foreach ($l in $label) { if (-not $number.ContainsKey($l)) { $number[$l] = $number.Count + 1 } }
foreach ($r in $rowsArr) { $r | Add-Member -NotePropertyName cluster -NotePropertyValue $null -Force }
$sizes = @{}; for ($i = 0; $i -lt $n; $i++) { $cl = $number[$label[$i]]; $rowsArr[$idx[$i]].cluster = $cl; $sizes[$cl] += 1 }
foreach ($cl in ($sizes.Keys | Sort-Object)) { Write-Output "cluster $($cl): $($sizes[$cl]) rows" }
Write-Output '(Ward linkage on z-scores; PowerShell prints the clusters, Python or R also draw the dendrogram)'`],
  mean_qual: [R`$quals = @(foreach ($r in {df}) { $t = 0; foreach ($ch in $r.qual.ToCharArray()) { $t += [int]$ch - 33 }; $(if ($r.qual.Length) { $t / $r.qual.Length } else { 0 }) })
for ($i = 0; $i -lt [math]::Min(20, $quals.Count); $i++) { Write-Output ("$(@({df})[$i].id) " + [math]::Round($quals[$i], 2)) }
Write-Output ("mean of the read means: " + [math]::Round(($quals | Measure-Object -Average).Average, 2) + "  reads below 20: " + @($quals | Where-Object { $_ -lt 20 }).Count)`],
  qual_filter: [R`$n = @({df}).Count
{df} = @({df} | Where-Object { $t = 0; foreach ($ch in $_.qual.ToCharArray()) { $t += [int]$ch - 33 }; $_.qual.Length -and ($t / $_.qual.Length) -ge {q} })
Write-Output "$($n - {df}.Count) reads removed, $({df}.Count) left"`],
  qual_per_pos: [R`$sums = New-Object System.Collections.Generic.List[double]; $counts = New-Object System.Collections.Generic.List[double]
foreach ($r in {df}) { $qs = $r.qual.ToCharArray(); for ($i = 0; $i -lt $qs.Count; $i++) { if ($i -ge $sums.Count) { $sums.Add(0); $counts.Add(0) }; $sums[$i] += [int]$qs[$i] - 33; $counts[$i] += 1 } }
$len = $sums.Count; for ($i = 0; $i -lt $len; $i += [math]::Max(1, [math]::Floor($len / 10))) { Write-Output ("position {0,4}: mean quality {1:F1}" -f ($i + 1), ($sums[$i] / $counts[$i])) }
Write-Output "(switch to Python or R for the plot)"`],
  hwe: [R`$names = @({df}[0].PSObject.Properties.Name); $fi = [array]::IndexOf($names, 'FORMAT')
$samples = @($names[($fi + 1)..($names.Count - 1)] | Where-Object { $c = $_; @({df} | Where-Object { [string]$_.$c -notmatch '[:/|]|^\.$' }).Count -eq 0 })
$res = foreach ($row in {df}) { $rr = 0; $ra = 0; $aa = 0
  foreach ($sm in $samples) { $gt = ([string]$row.$sm).Split(':')[0].Replace('|', '/'); if ($gt.Contains('.')) { continue }; $alt = @($gt.Split('/') | Where-Object { $_ -ne '0' }).Count; if ($alt -eq 0) { $rr++ } elseif ($alt -eq 1) { $ra++ } elseif ($alt -eq 2) { $aa++ } }
  $n = $rr + $ra + $aa; if ($n -eq 0) { continue }; $q = ($ra + 2 * $aa) / (2 * $n); $p = 1 - $q
  $exp = @(($n * $p * $p), (2 * $n * $p * $q), ($n * $q * $q)); $obs = @($rr, $ra, $aa); $chi = 0.0; for ($i = 0; $i -lt 3; $i++) { if ($exp[$i] -gt 0) { $chi += [math]::Pow($obs[$i] - $exp[$i], 2) / $exp[$i] } }
  [pscustomobject]@{ CHROM = $row.CHROM; POS = $row.POS; hom_ref = $rr; het = $ra; hom_alt = $aa; alt_freq = $q.ToString('F4'); chi2 = $chi.ToString('F4'); p_hwe = (Get-ChiSqP $chi 1) } }
$res = @($res); $res | Select-Object -First 20 | ForEach-Object { $_.p_hwe = $_.p_hwe.ToString('G6'); $_ } | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
Write-Output "$(@($res | Where-Object { [double]$_.p_hwe -lt 0.05 }).Count) of $($res.Count) variants deviate from Hardy-Weinberg at p < 0.05 (chi-square, 1 df)"`, ["pdist"]],
  coverage: [R`$cc = Get-ChromColumn {df}; $hasFlag = {df}[0].PSObject.Properties.Name -contains 'FLAG'
$mapped = @({df} | Where-Object { -not $hasFlag -or (([int]$_.FLAG -band 0x904) -eq 0) })
foreach ($grp in ($mapped | Group-Object -Property $cc | Sort-Object Name)) {
  $iv = @($grp.Group | ForEach-Object { ,(Get-Span $_) }); $lo = ($iv | ForEach-Object { $_[0] } | Measure-Object -Minimum).Minimum; $hi = ($iv | ForEach-Object { $_[1] } | Measure-Object -Maximum).Maximum
  $ev = New-Object System.Collections.Generic.List[object]; $bases = 0.0; foreach ($x in $iv) { $ev.Add(@($x[0], 1)); $ev.Add(@($x[1], -1)); $bases += $x[1] - $x[0] }
  $depth = 0; $max = 0; $covered = 0; $last = $lo
  foreach ($e in ($ev | Sort-Object { $_[0] }, { $_[1] })) { if ($depth -gt 0) { $covered += $e[0] - $last }; $depth += $e[1]; $max = [math]::Max($max, $depth); $last = $e[0] }
  $len = $hi - $lo; Write-Output ("{0}: reads {1}, region {2}-{3}, mean depth {4:F2}, max {5}, covered {6:F1}%" -f $grp.Name, $grp.Count, ($lo + 1), $hi, ($bases / $len), $max, (100 * $covered / $len)) }
Write-Output "(switch to Python or R for the coverage plot)"`, ["gcols"]],
  annotate: [R`$genes = @(Get-Content -Path {gff} | Where-Object { $_.Trim() -and -not $_.StartsWith('#') } | ConvertFrom-Csv -Delimiter ([char]9) -Header 'seqid', 'source', 'type', 'start', 'end', 'score', 'strand', 'phase', 'attributes')
if (@($genes | Where-Object { $_.type -eq 'gene' }).Count) { $genes = @($genes | Where-Object { $_.type -eq 'gene' }) }
foreach ($g in $genes) { $nm = $null; foreach ($key in 'Name', 'gene_name', 'gene_id', 'ID') { $m = [regex]::Match([string]$g.attributes, '(?:^|;)\s*' + $key + '[= ]"?([^";]+)'); if ($m.Success) { $nm = $m.Groups[1].Value; break } }
  $g | Add-Member -NotePropertyName name -NotePropertyValue $(if ($nm) { $nm } else { [string]$g.start }) -Force }
$cc = Get-ChromColumn {df}; $tally = [ordered]@{}; $hitRows = 0
foreach ($r in {df}) { $sp = Get-Span $r; $c = [string]$r.$cc
  $hit = @($genes | Where-Object { [string]$_.seqid -eq $c -and [long]$_.start - 1 -lt $sp[1] -and [long]$_.end -gt $sp[0] } | ForEach-Object { $_.name })
  $r | Add-Member -NotePropertyName gene -NotePropertyValue ($hit -join ',') -Force; if ($hit.Count) { $hitRows++; foreach ($h in $hit) { if ($tally.Contains($h)) { $tally[$h] += 1 } else { $tally[$h] = 1 } } } }
Write-Output "$hitRows of $(@({df}).Count) rows overlap a gene"
$keys = @($tally.Keys); @(0..($keys.Count - 1)) | Where-Object { $keys.Count } | Sort-Object @{ Expression = { $tally[$keys[$_]] }; Descending = $true }, @{ Expression = { $_ } } | Select-Object -First 15 | ForEach-Object { Write-Output ("{0,-16}{1,6}" -f $keys[$_], $tally[$keys[$_]]) }`, ["gcols"]],
  nearest_gene: [R`$genes = @(Get-Content -Path {gff} | Where-Object { $_.Trim() -and -not $_.StartsWith('#') } | ConvertFrom-Csv -Delimiter ([char]9) -Header 'seqid', 'source', 'type', 'start', 'end', 'score', 'strand', 'phase', 'attributes')
if (@($genes | Where-Object { $_.type -eq 'gene' }).Count) { $genes = @($genes | Where-Object { $_.type -eq 'gene' }) }
foreach ($g in $genes) { $nm = $null; foreach ($key in 'Name', 'gene_name', 'gene_id', 'ID') { $m = [regex]::Match([string]$g.attributes, '(?:^|;)\s*' + $key + '[= ]"?([^";]+)'); if ($m.Success) { $nm = $m.Groups[1].Value; break } }
  $g | Add-Member -NotePropertyName name -NotePropertyValue $(if ($nm) { $nm } else { [string]$g.start }) -Force
  $g | Add-Member -NotePropertyName tss -NotePropertyValue $(if ($g.strand -eq '-') { [long]$g.end } else { [long]$g.start }) -Force }
$cc = Get-ChromColumn {df}; $within = 0
foreach ($r in {df}) { $sp = Get-Span $r; $mid = [math]::Floor(($sp[0] + $sp[1]) / 2); $best = $null; $bd = 0
  foreach ($g in ($genes | Where-Object { [string]$_.seqid -eq [string]$r.$cc })) { $d = $mid - $g.tss; if ($null -eq $best -or [math]::Abs($d) -lt [math]::Abs($bd)) { $best = $g; $bd = $d } }
  $dist = if ($best) { [long]$(if ($best.strand -eq '-') { -$bd } else { $bd }) } else { $null }
  $r | Add-Member -NotePropertyName nearest_gene -NotePropertyValue $(if ($best) { $best.name } else { '' }) -Force; $r | Add-Member -NotePropertyName distance_to_tss -NotePropertyValue $dist -Force
  if ($null -ne $dist -and [math]::Abs($dist) -le 1000) { $within++ } }
{df} | Select-Object -First 15 $cc, nearest_gene, distance_to_tss | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
Write-Output "$within of $(@({df}).Count) rows lie within 1 kb of a TSS (negative = upstream)"`, ["gcols"]],
};

helper("ps", "curvefit", R`function Invoke-Solve($mat, $rhs) {
    # Gauss-Jordan with partial pivoting on copies
    $m = $rhs.Count; $M2 = @(foreach ($row in $mat) { ,([double[]]$row.Clone()) }); $v = [double[]]$rhs.Clone()
    for ($c = 0; $c -lt $m; $c++) { $piv = $c; for ($r = $c + 1; $r -lt $m; $r++) { if ([math]::Abs($M2[$r][$c]) -gt [math]::Abs($M2[$piv][$c])) { $piv = $r } }
        $tmp = $M2[$c]; $M2[$c] = $M2[$piv]; $M2[$piv] = $tmp; $tv = $v[$c]; $v[$c] = $v[$piv]; $v[$piv] = $tv
        for ($r = 0; $r -lt $m; $r++) { if ($r -ne $c) { $fac = $M2[$r][$c] / $M2[$c][$c]; for ($j = $c; $j -lt $m; $j++) { $M2[$r][$j] -= $fac * $M2[$c][$j] }; $v[$r] -= $fac * $v[$c] } } }
    for ($c = 0; $c -lt $m; $c++) { $v[$c] /= $M2[$c][$c] }; return ,$v
}
function Invoke-CurveFit([scriptblock]$model, [double[]]$xs, [double[]]$ys, [double[]]$start) {
    # Levenberg-Marquardt least squares for y = model(x, p); returns @(parameters, standard errors)
    $n = $xs.Count; $k = $start.Count; $lam = 1e-3; $par = [double[]]$start.Clone()
    $sse = { param($q) $tot = 0.0; for ($i = 0; $i -lt $n; $i++) { $res = $ys[$i] - (& $model $xs[$i] $q); $tot += $res * $res }; $tot }
    $normal = { param($q)
        $JtJ = @(for ($a1 = 0; $a1 -lt $k; $a1++) { ,(New-Object double[] $k) }); $grad = New-Object double[] $k
        for ($i = 0; $i -lt $n; $i++) { $f0 = & $model $xs[$i] $q; $res = $ys[$i] - $f0; $jac = New-Object double[] $k
            for ($j = 0; $j -lt $k; $j++) { $hq = [double[]]$q.Clone(); $dd = 1e-6 * [math]::Max(1.0, [math]::Abs($q[$j])); $hq[$j] += $dd; $jac[$j] = ((& $model $xs[$i] $hq) - $f0) / $dd }
            for ($a1 = 0; $a1 -lt $k; $a1++) { $grad[$a1] += $jac[$a1] * $res; for ($b1 = 0; $b1 -lt $k; $b1++) { $JtJ[$a1][$b1] += $jac[$a1] * $jac[$b1] } } }
        return @(,$JtJ) + @(,$grad) }
    $cur = & $sse $par
    for ($it = 0; $it -lt 500; $it++) {
        $ng = & $normal $par; $JtJ = $ng[0]; $grad = $ng[1]
        for ($j = 0; $j -lt $k; $j++) { $JtJ[$j][$j] *= 1 + $lam }
        $step = Invoke-Solve $JtJ $grad; $q = [double[]]$par.Clone(); for ($j = 0; $j -lt $k; $j++) { $q[$j] += $step[$j] }
        $next = & $sse $q
        if ($next -lt $cur) { $gain = $cur - $next; $par = $q; $cur = $next; $lam /= 10; if ($gain -lt 1e-12 * (1 + $cur)) { break } } else { $lam *= 10 }
        if ($lam -gt 1e12) { break } }
    $ng = & $normal $par; $s2 = $cur / ($n - $k); $se = New-Object double[] $k
    for ($j = 0; $j -lt $k; $j++) { $e = New-Object double[] $k; $e[$j] = 1; $se[$j] = [math]::Sqrt($s2 * (Invoke-Solve $ng[0] $e)[$j]) }
    return @(,$par) + @(,$se)
}`);
helper("ps", "dates", R`function ConvertTo-Date($v) {
    # text -> [datetime] (ISO, day.month.year, day/month/year, then month/day/year), or $null
    if ($v -is [datetime]) { return $v }; $t = ([string]$v).Trim(); if (-not $t) { return $null }
    $d = [datetime]::MinValue
    foreach ($f in 'yyyy-MM-dd', 'yyyy-MM-dd HH:mm:ss', 'yyyy-MM-ddTHH:mm:ss', 'dd.MM.yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy/MM/dd') { if ([datetime]::TryParseExact($t, $f, [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::None, [ref]$d)) { return $d } }
    return $null
}`);
helper("cpp", "dates", R`// days since 1970-01-01 for a date written as YYYY-MM-DD, DD.MM.YYYY or DD/MM/YYYY (then MM/DD/YYYY); NAN if it isn't one
static double days_from_civil(int y, int m, int d) { y -= m <= 2; int era = (y >= 0 ? y : y - 399) / 400; unsigned yoe = (unsigned)(y - era * 400), doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1, doe = yoe * 365 + yoe / 4 - yoe / 100 + doy; return era * 146097.0 + doe - 719468; }
static double parse_date(const std::string& s0) {
    std::string s = s0.substr(0, s0.find_first_of(" T")); int a = 0, b = 0, c = 0; char s1 = 0, s2 = 0;
    if (std::sscanf(s.c_str(), "%d%c%d%c%d", &a, &s1, &b, &s2, &c) != 5 || s1 != s2) return NAN;
    int y, m, d; if (a > 31) { y = a; m = b; d = c; } else if (s1 == '/' && b > 12) { m = a; d = b; y = c; } else { d = a; m = b; y = c; }
    if (m < 1 || m > 12 || d < 1 || d > 31) return NAN; return days_from_civil(y, m, d);
}
static void civil_from_days(double z0, int& y, int& m, int& d) { long z = (long)z0 + 719468; long era = (z >= 0 ? z : z - 146096) / 146097; unsigned doe = (unsigned)(z - era * 146097), yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    y = (int)(yoe + era * 400); unsigned doy = doe - (365 * yoe + yoe / 4 - yoe / 100), mp = (5 * doy + 2) / 153; d = doy - (153 * mp + 2) / 5 + 1; m = mp < 10 ? mp + 3 : mp - 9; y += m <= 2; }
static std::string date_text(double z) { int y, m, d; civil_from_days(z, y, m, d); char buf[16]; std::snprintf(buf, sizeof buf, "%04d-%02d-%02d", y, m, d); return buf; }`);
helper("ps", "nummat", R`function Get-NumericColumns($rows) {
    # columns whose filled cells are all numbers (the samples of a count table)
    $names = @($rows[0].PSObject.Properties.Name)
    return @($names | Where-Object { $c = $_; $filled = @($rows | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_.$c) -and [string]$_.$c -ne 'NA' }); $filled.Count -gt 0 -and @($filled | Where-Object { $null -eq (ConvertTo-Number $_.$c) }).Count -eq 0 })
}
function Get-RowLabel($row, $numCols) { $t = @($row.PSObject.Properties | Where-Object { $numCols -notcontains $_.Name }); if ($t.Count) { return [string]$t[0].Value }; return '' }
function Show-Head($rows, [int]$n = 5, [int]$digits = 3) {
    $rows | Select-Object -First $n | ForEach-Object { $o = [ordered]@{}; foreach ($p in $_.PSObject.Properties) { $o[$p.Name] = $(if ($p.Value -is [double]) { $p.Value.ToString('F' + $digits) } else { $p.Value }) }; [pscustomobject]$o } | Format-Table -AutoSize | Out-String -Width 250 | Write-Output
}`);
helper("ps", "orfps", R`function Get-LongestOrf([string]$seq) {
    # longest ATG...stop open reading frame on either strand: @(strand, protein)
    $best = @('+', '')
    foreach ($st in @(@('+', $seq.ToUpper()), @('-', (Get-ReverseComplement $seq.ToUpper())))) {
        for ($frame = 0; $frame -lt 3; $frame++) { if ($st[1].Length -le $frame) { continue }
            foreach ($piece in (Get-Protein $st[1].Substring($frame)).Split('*')) { $m = $piece.IndexOf('M'); if ($m -ge 0 -and $piece.Length - $m -gt $best[1].Length) { $best = @($st[0], $piece.Substring($m)) } } } }
    return ,$best
}`);
helper("cpp", "cstdioinc", "#include <cstdio>");
helper("cpp", "regexinc", "#include <regex>");
helper("cpp", "tupleinc", "#include <tuple>");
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
  insert_size: [R`{ auto flag = {df}.num("FLAG"), tl = {df}.num("TLEN"); std::vector<double> t;
  for (size_t i = 0; i < flag.size(); ++i) { long f = (long)flag[i]; if ((f & 2) && !(f & 0x900) && tl[i] > 0) t.push_back(tl[i]); }
  if (t.empty()) std::cout << "no properly paired reads with an insert size\n"; else {
    double m = 0; for (double x : t) m += x; m /= t.size(); double ss = 0; for (double x : t) ss += (x - m) * (x - m);
    std::printf("pairs %zu\nmean %.1f\nmedian %.1f\nsd %.1f\nmin %.0f\nmax %.0f\n", t.size(), m, quantile(t, 0.5), std::sqrt(ss / std::max<size_t>(1, t.size() - 1)), *std::min_element(t.begin(), t.end()), *std::max_element(t.begin(), t.end())); } }`, ["table"], ["quantile", "cstdioinc"]],
  mapq_dist: [R`{ const char* labels[] = {"0", "1-9", "10-19", "20-29", "30-39", "40+"}; long long c[6] = {0}; double s = 0; auto q = {df}.num("MAPQ");
  for (double v : q) { int b = v == 0 ? 0 : v < 10 ? 1 : v < 20 ? 2 : v < 30 ? 3 : v < 40 ? 4 : 5; c[b]++; s += v; }
  for (int i = 0; i < 6; ++i) std::cout << labels[i] << "\t" << c[i] << "\n";
  std::cout << "mean MAPQ " << std::round(100 * s / q.size()) / 100 << "\n"; }`, ["table"], []],
  gff_attr: [R`{ std::regex re("(?:^|;)\\s*{k:txt}[= ]\"?([^\";]+)\"?"); int ai = {df}.idx("attributes"); {df}.cols.push_back("{k:txt}");
  for (auto& r : {df}.rows) { std::smatch m; r.push_back(std::regex_search(r[ai], m, re) ? m[1].str() : ""); }
  std::cout << "seqid\ttype\tstart\tend\t{k:txt}\n"; int a = {df}.idx("seqid"), b = {df}.idx("type"), c = {df}.idx("start"), d = {df}.idx("end");
  for (size_t i = 0; i < {df}.rows.size() && i < 10; ++i) { auto& r = {df}.rows[i]; std::cout << r[a] << "\t" << r[b] << "\t" << r[c] << "\t" << r[d] << "\t" << r.back() << "\n"; } }`, ["table"], ["regexinc"]],
  info_field: [R`{ std::regex re("(?:^|;){k:txt}=([^;]*)"), flagre("(?:^|;){k:txt}(?:;|$)"); int ii = {df}.idx("INFO"); bool any = false; std::vector<std::string> v;
  for (auto& r : {df}.rows) { std::smatch m; if (std::regex_search(r[ii], m, re)) { v.push_back(m[1].str()); any = true; } else v.push_back(""); }
  if (!any) for (size_t i = 0; i < v.size(); ++i) v[i] = std::regex_search({df}.rows[i][ii], flagre) ? "True" : "False";
  {df}.cols.push_back("{k:txt}"); for (size_t i = 0; i < v.size(); ++i) {df}.rows[i].push_back(v[i]);
  std::string cc = chrom_column({df}); int a = {df}.idx(cc), b = {df}.idx("POS"); std::cout << cc << "\tPOS\t{k:txt}\n";
  for (size_t i = 0; i < {df}.rows.size() && i < 10; ++i) std::cout << {df}.rows[i][a] << "\t" << {df}.rows[i][b] << "\t" << {df}.rows[i].back() << "\n"; }`, ["table"], ["regexinc", "mapinc", "fninc", "gcols"]],
  genotypes: [R`{ int fi = {df}.idx("FORMAT"); std::vector<int> samples; std::regex gtre("[:/|]|^\\.$");
  for (size_t c = fi + 1; c < {df}.cols.size(); ++c) { bool ok = true; for (auto& r : {df}.rows) if (!std::regex_search(r[c], gtre)) { ok = false; break; } if (ok) samples.push_back((int)c); }
  const char* kinds[] = {"het", "hom alt", "hom ref", "missing"}; std::cout << std::left << std::setw(10) << "";
  for (int c : samples) std::cout << std::right << std::setw(12) << {df}.cols[c]; std::cout << "\n";
  std::vector<std::map<std::string, int>> tally(samples.size());
  for (size_t k = 0; k < samples.size(); ++k) for (auto& r : {df}.rows) { std::string gt = r[samples[k]].substr(0, r[samples[k]].find(':')); for (auto& ch : gt) if (ch == '|') ch = '/';
    std::string kind; if (gt.find('.') != std::string::npos) kind = "missing"; else { std::string a = gt.substr(0, gt.find('/')), b = gt.find('/') == std::string::npos ? a : gt.substr(gt.find('/') + 1); kind = a != b ? "het" : a == "0" ? "hom ref" : "hom alt"; }
    tally[k][kind]++; }
  for (const char* kd : kinds) { bool any = false; for (auto& t : tally) if (t.count(kd)) any = true; if (!any) continue;
    std::cout << std::left << std::setw(10) << kd; for (auto& t : tally) std::cout << std::right << std::setw(12) << (t.count(kd) ? t[kd] : 0); std::cout << "\n"; } }`, ["table"], ["regexinc", "mapinc"]],
  merge_iv: [R`{ auto sp = row_span({df}); auto ch = {df}.str(chrom_column({df})); std::vector<std::tuple<std::string, double, double>> iv;
  for (size_t i = 0; i < sp.size(); ++i) iv.emplace_back(ch[i], sp[i].first, sp[i].second); std::sort(iv.begin(), iv.end());
  std::vector<std::tuple<std::string, double, double>> m;
  for (auto& [c, s, e] : iv) { if (!m.empty() && std::get<0>(m.back()) == c && s <= std::get<2>(m.back())) std::get<2>(m.back()) = std::max(std::get<2>(m.back()), e); else m.emplace_back(c, s, e); }
  double bases = 0; for (auto& [c, s, e] : m) bases += e - s;
  std::cout << iv.size() << " intervals merged into " << m.size() << " covering " << (long long)bases << " bases\n";
  {df}.cols = {"chrom", "start", "end"}; {df}.rows.clear(); for (auto& [c, s, e] : m) {df}.rows.push_back({c, std::to_string((long long)s), std::to_string((long long)e)}); }`, ["table"], ["mapinc", "fninc", "tupleinc", "gcols"]],
  to_date: [R`{ int ci = {df}.idx({y}); double lo = INFINITY, hi = -INFINITY; size_t ok = 0;
  for (auto& r : {df}.rows) { double z = parse_date(r[ci]); if (std::isnan(z)) r[ci] = ""; else { r[ci] = date_text(z); ++ok; lo = std::min(lo, z); hi = std::max(hi, z); } }
  std::cout << ok << " dates read, from " << date_text(lo) << " to " << date_text(hi) << "\n"; }`, ["table"], ["cstdioinc", "dates"]],
  codon_usage: [R`{ std::map<std::string, long long> c; long long total = 0; for (auto& r : {df}) { std::string s = r.seq; for (auto& ch : s) ch = (char)std::toupper((unsigned char)ch); for (size_t i = 0; i + 2 < s.size(); i += 3) { c[s.substr(i, 3)]++; ++total; } }
  for (auto& [codon, n] : c) std::printf("%s %s %lld %.1f per 1000\n", codon.c_str(), translate_dna(codon).c_str(), n, 1000.0 * n / total); }`, ["translate"], ["mapinc", "cstdioinc"]],
  aa_comp: [R`{ std::vector<std::pair<char, long long>> order; std::map<char, size_t> at; long long total = 0;
  for (auto& r : {df}) { std::string s = r.seq; while (!s.empty() && s.back() == '*') s.pop_back(); for (char ch : s) { ch = (char)std::toupper((unsigned char)ch); auto it = at.find(ch); if (it == at.end()) { at[ch] = order.size(); order.push_back({ch, 1}); } else order[it->second].second++; ++total; } }
  std::stable_sort(order.begin(), order.end(), [](auto& a, auto& b) { return a.second > b.second; });
  for (auto& [aa, n] : order) std::printf("%c %8lld %6.2f%%\n", aa, n, 100.0 * n / total); }`, [], ["mapinc", "cstdioinc"]],
  length_hist: [R`{ std::vector<size_t> len; for (auto& r : {df}) len.push_back(r.seq.size()); std::vector<size_t> s = len; std::sort(s.begin(), s.end());
  std::cout << "lengths: min " << s.front() << "  median " << s[s.size() / 2] << "  max " << s.back() << "\n(C++ prints the summary; switch to Python or R for the histogram)\n"; }`, [], []],
  gc_hist: [R`{ double sum = 0, lo = INFINITY, hi = -INFINITY; for (auto& r : {df}) { double g = 100 * gc_content(r.seq); sum += g; lo = std::min(lo, g); hi = std::max(hi, g); }
  std::printf("GC %%: mean %.2f, min %.2f, max %.2f\n", sum / {df}.size(), lo, hi); std::cout << "(C++ prints the summary; switch to Python or R for the histogram)\n"; }`, ["gc"], ["cstdioinc"]],
  std_curve: [R`{ auto xv = {df}.num({x}), yv = {df}.num({y}); std::vector<double> sx, sy; for (size_t i = 0; i < xv.size(); ++i) if (!std::isnan(xv[i]) && !std::isnan(yv[i])) { sx.push_back(xv[i]); sy.push_back(yv[i]); }
  double mx = 0, my = 0; for (size_t i = 0; i < sx.size(); ++i) { mx += sx[i]; my += sy[i]; } mx /= sx.size(); my /= sy.size(); double sxy = 0, sxx = 0, syy = 0;
  for (size_t i = 0; i < sx.size(); ++i) { sxy += (sx[i] - mx) * (sy[i] - my); sxx += (sx[i] - mx) * (sx[i] - mx); syy += (sy[i] - my) * (sy[i] - my); }
  double slope = sxy / sxx, icpt = my - slope * mx, r2 = sxy * sxy / (sxx * syy), lo = *std::min_element(sx.begin(), sx.end()), hi = *std::max_element(sx.begin(), sx.end());
  std::printf("standard curve: {y:txt} = %.5f * {x:txt} + %.5f  (R^2 = %.4f, %zu standards)\n", slope, icpt, r2, sx.size());
  {df}.cols.push_back("{x:txt}_predicted"); size_t outside = 0; int xi = {df}.idx({x}), yi = {df}.idx({y});
  for (auto& r : {df}.rows) { double xx = to_num(r[xi]), yy = to_num(r[yi]); if (std::isnan(xx) && !std::isnan(yy)) { double pr = (yy - icpt) / slope; r.push_back(std::to_string(pr)); outside += pr < lo || pr > hi;
      for (size_t c = 0; c < r.size(); ++c) std::cout << (c ? "\t" : "") << r[c]; std::cout << "\n"; } else r.push_back(""); }
  if (outside) std::cout << outside << " unknowns fall outside the standards' range " << lo << " to " << hi << "\n"; }`, ["table"], ["cstdioinc"]],
  normality_by: [R`{ auto g = groups_of({df}, {y}, {g}); std::sort(g.begin(), g.end(), [](auto& a, auto& b) { return a.first < b.first; }); for (auto& [name, v] : g) { if (v.size() < 3) continue; shapiro_wilk(v, name + ": n = " + std::to_string(v.size()) + ", Shapiro-Wilk"); } }`, ["table", "tests"], []],
  hwe: [R`{ int fi = {df}.idx("FORMAT"); std::vector<int> samples; std::regex gtre("[:/|]|^\\.$");
  for (size_t c = fi + 1; c < {df}.cols.size(); ++c) { bool ok = true; for (auto& r : {df}.rows) if (!std::regex_search(r[c], gtre)) { ok = false; break; } if (ok) samples.push_back((int)c); }
  int ci = {df}.idx("CHROM"), pi = {df}.idx("POS"); size_t total = 0, dev = 0; std::printf("%6s %6s %8s %4s %8s %9s %7s %10s\n", "CHROM", "POS", "hom_ref", "het", "hom_alt", "alt_freq", "chi2", "p_hwe");
  for (auto& r : {df}.rows) { double rr = 0, ra = 0, aa = 0; for (int c : samples) { std::string gt = r[c].substr(0, r[c].find(':')); for (auto& ch : gt) if (ch == '|') ch = '/'; if (gt.find('.') != std::string::npos) continue;
      size_t sl = gt.find('/'); std::string a = gt.substr(0, sl), b = sl == std::string::npos ? "" : gt.substr(sl + 1); int alt = (a != "0") + (sl != std::string::npos && b != "0"); if (alt == 0) rr++; else if (alt == 1) ra++; else aa++; }
    double n = rr + ra + aa; if (n == 0) continue; double q = (ra + 2 * aa) / (2 * n), p = 1 - q, e[3] = {n * p * p, 2 * n * p * q, n * q * q}, o[3] = {rr, ra, aa}, chi = 0; for (int i = 0; i < 3; ++i) if (e[i] > 0) chi += (o[i] - e[i]) * (o[i] - e[i]) / e[i];
    double pv = chisq_p_upper(chi, 1); if (total < 20) std::printf("%6s %6s %8.0f %4.0f %8.0f %9.4f %7.4f %10.6f\n", r[ci].c_str(), r[pi].c_str(), rr, ra, aa, q, chi, pv); ++total; dev += pv < 0.05; }
  std::cout << dev << " of " << total << " variants deviate from Hardy-Weinberg at p < 0.05 (chi-square, 1 df)\n"; }`, ["table", "dist"], ["regexinc", "cstdioinc"]],
  coverage: [R`{ auto sp = row_span({df}); auto ch = {df}.str(chrom_column({df})); bool hasFlag = has_col({df}, "FLAG"); auto flag = hasFlag ? {df}.num("FLAG") : std::vector<double>(sp.size(), 0);
  std::map<std::string, std::vector<std::pair<double, double>>> by; for (size_t i = 0; i < sp.size(); ++i) if (((long)flag[i] & 0x904) == 0) by[ch[i]].push_back(sp[i]);
  for (auto& [name, iv] : by) { double lo = INFINITY, hi = -INFINITY, bases = 0; std::vector<std::pair<double, int>> ev; for (auto& [s, e] : iv) { lo = std::min(lo, s); hi = std::max(hi, e); bases += e - s; ev.push_back({s, 1}); ev.push_back({e, -1}); }
    std::sort(ev.begin(), ev.end()); int depth = 0, mx = 0; double covered = 0, last = lo; for (auto& [x, d] : ev) { if (depth > 0) covered += x - last; depth += d; mx = std::max(mx, depth); last = x; }
    std::printf("%s: reads %zu, region %.0f-%.0f, mean depth %.2f, max %d, covered %.1f%%\n", name.c_str(), iv.size(), lo + 1, hi, bases / (hi - lo), mx, 100 * covered / (hi - lo)); }
  std::cout << "(C++ prints the summary; switch to Python or R for the coverage plot)\n"; }`, ["table"], ["mapinc", "fninc", "cstdioinc", "gcols"]],
  annotate: [R`{ auto genes = read_genomic({gff}, "gff"); { std::vector<std::vector<std::string>> only; int ti = genes.idx("type"); for (auto& r : genes.rows) if (r[ti] == "gene") only.push_back(r); if (!only.empty()) genes.rows = only; }
  std::vector<std::string> gname; { int ai = genes.idx("attributes"), si = genes.idx("start"); for (auto& r : genes.rows) { std::string nm; for (const char* key : {"Name", "gene_name", "gene_id", "ID"}) { std::smatch m; std::regex re(std::string("(?:^|;)\\s*") + key + "[= ]\"?([^\";]+)"); if (std::regex_search(r[ai], m, re)) { nm = m[1].str(); break; } } gname.push_back(nm.empty() ? r[si] : nm); } }
  int gs = genes.idx("seqid"), gb = genes.idx("start"), ge = genes.idx("end"), gst = genes.idx("strand");
  auto sp = row_span({df}); auto ch = {df}.str(chrom_column({df})); {df}.cols.push_back("gene"); size_t hit = 0; std::vector<std::pair<std::string, int>> tally; std::map<std::string, size_t> at;
  for (size_t i = 0; i < sp.size(); ++i) { std::string names; for (size_t g = 0; g < genes.rows.size(); ++g) { auto& r = genes.rows[g]; if (r[gs] == ch[i] && to_num(r[gb]) - 1 < sp[i].second && to_num(r[ge]) > sp[i].first) {
        names += (names.empty() ? "" : ",") + gname[g]; auto it = at.find(gname[g]); if (it == at.end()) { at[gname[g]] = tally.size(); tally.push_back({gname[g], 1}); } else tally[it->second].second++; } }
    {df}.rows[i].push_back(names); hit += !names.empty(); }
  (void)gst; std::cout << hit << " of " << sp.size() << " rows overlap a gene\n"; std::stable_sort(tally.begin(), tally.end(), [](auto& a, auto& b) { return a.second > b.second; });
  for (size_t i = 0; i < tally.size() && i < 15; ++i) std::printf("%-16s%6d\n", tally[i].first.c_str(), tally[i].second); }`, ["table", "genomic"], ["regexinc", "mapinc", "fninc", "cstdioinc", "gcols"]],
  nearest_gene: [R`{ auto genes = read_genomic({gff}, "gff"); { std::vector<std::vector<std::string>> only; int ti = genes.idx("type"); for (auto& r : genes.rows) if (r[ti] == "gene") only.push_back(r); if (!only.empty()) genes.rows = only; }
  std::vector<std::string> gname; { int ai = genes.idx("attributes"), si = genes.idx("start"); for (auto& r : genes.rows) { std::string nm; for (const char* key : {"Name", "gene_name", "gene_id", "ID"}) { std::smatch m; std::regex re(std::string("(?:^|;)\\s*") + key + "[= ]\"?([^\";]+)"); if (std::regex_search(r[ai], m, re)) { nm = m[1].str(); break; } } gname.push_back(nm.empty() ? r[si] : nm); } }
  int gs = genes.idx("seqid"), gb = genes.idx("start"), ge = genes.idx("end"), gst = genes.idx("strand");
  auto sp = row_span({df}); std::string cc = chrom_column({df}); auto ch = {df}.str(cc); {df}.cols.push_back("nearest_gene"); {df}.cols.push_back("distance_to_tss"); size_t within = 0;
  std::printf("%6s %13s %16s\n", cc.c_str(), "nearest_gene", "distance_to_tss");
  for (size_t i = 0; i < sp.size(); ++i) { double mid = std::floor((sp[i].first + sp[i].second) / 2); long best = -1; double bd = 0;
    for (size_t g = 0; g < genes.rows.size(); ++g) { auto& r = genes.rows[g]; if (r[gs] != ch[i]) continue; double tss = r[gst] == "-" ? to_num(r[ge]) : to_num(r[gb]), d = mid - tss; if (best < 0 || std::fabs(d) < std::fabs(bd)) { best = (long)g; bd = d; } }
    std::string nm = best < 0 ? "" : gname[best]; long dist = best < 0 ? 0 : (long)(genes.rows[best][gst] == "-" ? -bd : bd);
    {df}.rows[i].push_back(nm); {df}.rows[i].push_back(best < 0 ? "" : std::to_string(dist)); if (best >= 0 && std::labs(dist) <= 1000) ++within;
    if (i < 15) std::printf("%6s %13s %16ld\n", ch[i].c_str(), nm.c_str(), dist); }
  std::cout << within << " of " << sp.size() << " rows lie within 1 kb of a TSS (negative = upstream)\n"; }`, ["table", "genomic"], ["regexinc", "mapinc", "fninc", "cstdioinc", "gcols"]],
  mean_qual: [R`{ std::vector<double> q; for (auto& r : {df}) { double t = 0; for (char c : r.qual) t += c - 33; q.push_back(r.qual.empty() ? 0 : t / r.qual.size()); }
  for (size_t i = 0; i < q.size() && i < 20; ++i) std::cout << {df}[i].id << " " << std::round(q[i] * 100) / 100 << "\n";
  double s = 0; size_t low = 0; for (double x : q) { s += x; low += x < 20; } std::cout << "mean of the read means: " << std::round(s / q.size() * 100) / 100 << "  reads below 20: " << low << "\n"; }`, [], []],
  qual_filter: [R`{ size_t n = {df}.size(); std::vector<Rec> keep; for (auto& r : {df}) { double t = 0; for (char c : r.qual) t += c - 33; if (!r.qual.empty() && t / r.qual.size() >= {q}) keep.push_back(r); }
  {df} = keep; std::cout << n - keep.size() << " reads removed, " << keep.size() << " left\n"; }`, [], []],
};


const dateOp = (sl: Record<string, any>) => { const w = sl.__sentence?.k === "text" ? String(sl.__sentence.s).toLowerCase() : ""; return /on or after|\bfrom\b/.test(w) ? ">=" : /on or before|\buntil\b/.test(w) ? "<=" : /\bbefore\b/.test(w) ? "<" : ">"; };
const datePart = (sl: Record<string, any>) => { const w = sl.__sentence?.k === "text" ? String(sl.__sentence.s).toLowerCase() : ""; return /month/.test(w) ? "month" : /week/.test(w) ? "weekday" : "year"; };
const PS_OP: Record<string, string> = { ">": "-gt", ">=": "-ge", "<": "-lt", "<=": "-le" };
const FN: Record<string, { ps: (sl: Record<string, any>) => string; cpp: (sl: Record<string, any>) => string; psHelpers: string[]; cppHelpers: string[] }> = {
  date_filter: {
    ps: (sl) => `$n = @({df}).Count; $lim = ConvertTo-Date '{d:txt}'\n{df} = @({df} | Where-Object { $d = ConvertTo-Date $_.({y}); $null -ne $d -and $d ${PS_OP[dateOp(sl)]} $lim })\nWrite-Output "$({df}.Count) of $n rows kept"`,
    cpp: (sl) => `{ int ci = {df}.idx({y}); double lim = parse_date("{d:txt}"); size_t n = {df}.rows.size(); std::vector<std::vector<std::string>> keep;\n  for (auto& r : {df}.rows) { double z = parse_date(r[ci]); if (!std::isnan(z) && z ${dateOp(sl)} lim) keep.push_back(r); }\n  {df}.rows = keep; std::cout << keep.size() << " of " << n << " rows kept\\n"; }`,
    psHelpers: ["dates"], cppHelpers: ["cstdioinc", "dates"] },
  date_part: {
    ps: (sl) => { const p = datePart(sl); const expr = p === "month" ? "$d.Month" : p === "weekday" ? "$d.DayOfWeek.ToString()" : "$d.Year";
      return `foreach ($r in {df}) { $d = ConvertTo-Date $r.({y}); $r | Add-Member -NotePropertyName '{y:txt}_${p}' -NotePropertyValue $(if ($null -eq $d) { $null } else { ${expr} }) -Force }\n{df} | Where-Object { $null -ne $_.'{y:txt}_${p}' } | Group-Object -Property '{y:txt}_${p}' | Sort-Object { ${p === "weekday" ? "$_.Name" : "[int]$_.Name"} } | ForEach-Object { Write-Output ("{0,-12}{1,6}" -f $_.Name, $_.Count) }`; },
    cpp: (sl) => { const p = datePart(sl); const names = `static const char* wd[] = {"Thursday", "Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday"};`;
      const val = p === "month" ? "std::to_string(m)" : p === "weekday" ? "std::string(wd[((long)z % 7 + 7) % 7])" : "std::to_string(y)";
      return `{ ${names} int ci = {df}.idx({y}); {df}.cols.push_back("{y:txt}_${p}"); std::map<${p === "weekday" ? "std::string" : "int"}, int> tally;\n  for (auto& r : {df}.rows) { double z = parse_date(r[ci]); if (std::isnan(z)) { r.push_back(""); continue; } int y, m, d; civil_from_days(z, y, m, d); (void)d; std::string v = ${val}; r.push_back(v); tally[${p === "weekday" ? "v" : "std::stoi(v)"}]++; }\n  for (auto& [k, c] : tally) std::cout << k << "\\t" << c << "\\n"; }`; },
    psHelpers: ["dates"], cppHelpers: ["cstdioinc", "dates", "mapinc"] },
};

export function addPowerShell(dict: Entry[]) {
  for (const e of dict) {
    const f = FN[e.id]; if (!f) continue;
    e.fn = { ...(e.fn || {}) }; if (!e.fn.ps) { e.fn.ps = f.ps; e.psHelpers = [...new Set([...(e.psHelpers || []), "num", ...f.psHelpers])]; }
    if (!e.fn.cpp) { e.fn.cpp = f.cpp; e.cppNeeds = [...new Set([...(e.cppNeeds || []), "table"])]; e.cppHelpers = [...new Set([...(e.cppHelpers || []), ...f.cppHelpers])]; }
  }
  for (const e of dict) {
    const c = CPP[e.id]; if (!c || e.cpp || e.fn?.cpp) continue;
    e.cpp = c[0]; e.cppNeeds = [...new Set([...(e.cppNeeds || []), ...c[1]])]; e.cppHelpers = [...new Set([...(e.cppHelpers || []), ...c[2]])]; delete e.why;
  }
  for (const e of dict) {
    const m = PS[e.id]; if (!m || e.ps || e.fn?.ps) continue;
    e.ps = m[0]; e.psHelpers = [...new Set([...(e.psHelpers || []), "num", ...(m[1] || [])])];
  }
}
