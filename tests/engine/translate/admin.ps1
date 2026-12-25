Get-Process | Sort-Object CPU -Descending | Select-Object -First 10
Get-PSDrive -PSProvider FileSystem
$env:OMP_NUM_THREADS = "8"
$env:PATH
Write-Output "done"
