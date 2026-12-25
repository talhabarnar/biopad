$x = @(4, 8, 15, 16, 23, 42)
Write-Output ($x | Measure-Object -Sum).Sum
$m = ($x | Measure-Object -Average).Average
Write-Output ($x | Measure-Object -Maximum).Maximum
$sorted = $x | Sort-Object -Descending
