$rows = Import-Csv -Path "samples.csv"
$rows = $rows | Where-Object { [double]$_.reads -gt 1000000 }
$rows | Sort-Object reads -Descending | Select-Object -First 5 | Format-Table
Copy-Item "samples.csv" "backup.csv"
$n = 10
for ($i = 1; $i -le $n; $i++) {
    Write-Output $i
}
Start-Sleep -Seconds 1
Write-Host "done"
