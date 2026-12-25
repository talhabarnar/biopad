# Builds dist-msix/BioPad.msix from the Tauri release build.
param([string]$IdentityName = "BioPad.Dev", [string]$Publisher = "CN=BioPadDev", [string]$PublisherName = "Talha Barnar")
$ErrorActionPreference = "Stop"
$version = (Get-Content src-tauri/tauri.conf.json | ConvertFrom-Json).version
$layout = "msix-layout"
Remove-Item -Recurse -Force $layout -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$layout/assets", "dist-msix" | Out-Null
Copy-Item src-tauri/target/release/biopad.exe $layout/
Copy-Item src-tauri/icons/StoreLogo.png, src-tauri/icons/Square150x150Logo.png, src-tauri/icons/Square44x44Logo.png "$layout/assets/"
(Get-Content packaging/msix/AppxManifest.xml -Raw).Replace("__IDENTITY_NAME__", $IdentityName).Replace("__PUBLISHER__", $Publisher).Replace("__PUBLISHER_NAME__", $PublisherName).Replace("__VERSION__", $version) | Set-Content "$layout/AppxManifest.xml" -Encoding utf8
$makeappx = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\makeappx.exe" | Sort-Object FullName -Descending | Select-Object -First 1
& $makeappx.FullName pack /d $layout /p "dist-msix/BioPad_${version}_x64.msix" /o
if ($LASTEXITCODE -ne 0) { throw "makeappx failed" }
