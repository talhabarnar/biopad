// C++ for the file, program, system and network sentences.
// C++ has no standard API for zip files, services, WMI or network tests, so those steps write a small PowerShell
// script to a temp file and run it; everything the standard library can do (paths, environment, timing, PATH search) is plain C++.
import { Entry, helper } from "./core";

const R = String.raw;

helper("cpp", "runutil", R`#include <cstdlib>
#include <cstdio>
#include <ctime>
#include <thread>
#include <chrono>
#include <fstream>
#include <sstream>
namespace fs = std::filesystem;
static int exit_code(int rc) {
#ifdef _WIN32
    return rc;
#else
    return rc > 255 ? rc >> 8 : rc;
#endif
}
static std::string psq(const std::string& s) { std::string o = "'"; for (char c : s) { if (c == '\'') o += "''"; else o += c; } return o + "'"; }
// Runs a PowerShell script (Windows PowerShell on Windows, pwsh elsewhere) and returns its exit code.
static int run_ps(const std::string& script) {
    std::error_code ec;
    fs::path f = fs::temp_directory_path(ec) / "biopad_step.ps1";
    { std::ofstream o(f, std::ios::binary); o << "\xEF\xBB\xBF" << script << "\n"; }
#ifdef _WIN32
    std::string cmd = "\"powershell -NoProfile -ExecutionPolicy Bypass -File \"" + f.string() + "\"\"";
#else
    std::string cmd = "pwsh -NoProfile -File '" + f.string() + "'";
#endif
    int rc = exit_code(std::system(cmd.c_str())); fs::remove(f, ec); return rc;
}
static std::string which_path(const std::string& name) {
    const char* pe = std::getenv("PATH"); std::stringstream ss(pe ? pe : ""); std::string dir;
#ifdef _WIN32
    const char sep = ';'; const std::vector<std::string> exts = {"", ".exe", ".cmd", ".bat", ".com"};
#else
    const char sep = ':'; const std::vector<std::string> exts = {""};
#endif
    while (std::getline(ss, dir, sep)) {
        if (dir.empty()) continue;
        for (auto& e : exts) { std::error_code ec; fs::path c = fs::path(dir) / (name + e); if (fs::is_regular_file(c, ec)) return c.string(); }
    }
    return "";
}
static std::string env_value(const std::string& name) { const char* v = std::getenv(name.c_str()); return v ? v : ""; }
static void set_env_var(const std::string& name, const std::string& value) {
#ifdef _WIN32
    _putenv_s(name.c_str(), value.c_str());
    std::system(("setx " + name + " \"" + value + "\" > nul").c_str());   // for new programs from now on
#else
    setenv(name.c_str(), value.c_str(), 1);   // this program only; add it to your shell profile to keep it
#endif
}
static void open_path(const std::string& p) {
#ifdef _WIN32
    std::system(("start \"\" \"" + p + "\"").c_str());
#else
    std::system(("xdg-open '" + p + "' > /dev/null 2>&1").c_str());
#endif
}
static void show_disks() {
    std::cout << "Drive      Used GB   Free GB\n";
    std::vector<fs::path> roots;
#ifdef _WIN32
    for (char d = 'A'; d <= 'Z'; ++d) roots.push_back(fs::path(std::string(1, d) + ":\\"));
#else
    roots.push_back(fs::path("/"));
#endif
    for (auto& r : roots) {
        std::error_code ec; auto sp = fs::space(r, ec);
        if (ec || sp.capacity == 0) continue;
        std::cout << std::left << std::setw(10) << r.string() << std::right << std::fixed << std::setprecision(1) << std::setw(8) << (sp.capacity - sp.free) / 1073741824.0 << std::setw(10) << sp.free / 1073741824.0 << "\n";
    }
}`);

// id -> [template, helpers]
const CPP: Record<string, string> = {
  fs_zip: R`{ std::string p = {p}, z = {z};
  run_ps("$p = " + psq(p) + "; $z = " + psq(z) + "\n" + R"PS(Compress-Archive -Path $p -DestinationPath $z -Force
Write-Output "Created $z")PS"); }`,
  fs_unzip: R`{ std::string z = {z}, d = {d};
  run_ps("$z = " + psq(z) + "; $d = " + psq(d) + "\n" + R"PS(Expand-Archive -Path $z -DestinationPath $d -Force
Write-Output "Extracted to $d")PS"); }`,
  fs_gunzip: R`{ std::string f = {f};
  run_ps("$f = " + psq(f) + "\n" + R"PS($in = [System.IO.File]::OpenRead((Resolve-Path $f))
$outPath = $f -replace '\.gz$', ''
$out = [System.IO.File]::Create($outPath)
$gz = New-Object System.IO.Compression.GZipStream($in, [System.IO.Compression.CompressionMode]::Decompress)
$gz.CopyTo($out); $gz.Close(); $out.Close(); $in.Close()
Write-Output "Wrote $outPath")PS"); }`,
  fs_gzip: R`{ std::string f = {f};
  run_ps("$f = " + psq(f) + "\n" + R"PS($in = [System.IO.File]::OpenRead((Resolve-Path $f))
$out = [System.IO.File]::Create((Resolve-Path $f).Path + '.gz')
$gz = New-Object System.IO.Compression.GZipStream($out, [System.IO.Compression.CompressionLevel]::Optimal)
$in.CopyTo($gz); $gz.Close(); $out.Close(); $in.Close()
Write-Output "Wrote $f.gz")PS"); }`,
  fs_watch: R`{ std::string path = {f}; auto lines = read_lines(path);
  for (size_t i = lines.size() > 10 ? lines.size() - 10 : 0; i < lines.size(); ++i) std::cout << lines[i] << "\n";
  std::ifstream in(path, std::ios::binary); in.seekg(0, std::ios::end); std::string l;
  while (true) { if (std::getline(in, l)) std::cout << l << std::endl; else { in.clear(); std::this_thread::sleep_for(std::chrono::milliseconds(500)); } } }`,
  fs_backup: R`{ fs::path src = {src}, dst = {dst}; std::time_t t = std::time(nullptr); char stamp[32]; std::strftime(stamp, sizeof stamp, "%Y-%m-%d_%H%M", std::localtime(&t));
  fs::path target = dst / (src.filename().string() + "_" + stamp);
  fs::create_directories(dst); fs::copy(src, target, fs::copy_options::recursive);
  std::cout << "Backed up to " << target.string() << "\n"; }`,
  fs_open: `open_path({p});`,
  run_cmd: R`{ int rc = exit_code(std::system(std::string({cmd}).c_str())); std::cout << "exit code: " << rc << "\n"; }`,
  run_save: R`{ std::string out = {f}; int rc = exit_code(std::system(("(" + std::string({cmd}) + ") > \"" + out + "\" 2>&1").c_str()));
  std::cout << "exit code " << rc << "; output saved to " << out << "\n"; }`,
  run_time: R`{ auto t0 = std::chrono::steady_clock::now(); std::system(std::string({cmd}).c_str());
  double s = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  std::cout << "took " << std::fixed << std::setprecision(2) << s << " seconds\n"; }`,
  run_py: R`{ int rc = exit_code(std::system(("python \"" + std::string({f}) + "\"").c_str())); std::cout << "exit code: " << rc << "\n"; }`,
  run_r: R`{ int rc = exit_code(std::system(("Rscript \"" + std::string({f}) + "\"").c_str())); std::cout << "exit code: " << rc << "\n"; }`,
  pip_install: R`std::system(("python -m pip install --user \"" + std::string({name}) + "\"").c_str());`,
  r_install: R`std::system(("Rscript -e \"install.packages('" + std::string({name}) + "', repos = 'https://cloud.r-project.org')\"").c_str());`,
  winget: R`std::system(("winget install --id " + std::string({name}) + " -e --accept-source-agreements").c_str());`,
  sleep: `std::this_thread::sleep_for(std::chrono::duration<double>({k}));`,
  which: R`{ std::string name = {name}, found = which_path(name);
  if (!found.empty()) std::cout << name << " is installed: " << found << "\n"; else std::cout << name << " was not found on PATH\n"; }`,
  sys_kill: R`{ std::string n = {name}; run_ps("$n = " + psq(n) + "\n" + R"PS(Stop-Process -Name ($n -replace '\.exe$', '') -Confirm
Write-Output "Stopped $n")PS"); }`,
  sys_running: R`{ std::string n = {name}; run_ps("$n = " + psq(n) + "\n" + R"PS($p = Get-Process -Name ($n -replace '\.exe$', '') -ErrorAction SilentlyContinue
if ($p) { Write-Output "$n is running ($($p.Count) process(es))" } else { Write-Output "$n is not running" })PS"); }`,
  sys_disk: `show_disks();`,
  sys_mem: R`run_ps(R"PS($os = Get-CimInstance Win32_OperatingSystem
Write-Output ("RAM: {0:F1} GB used of {1:F1} GB ({2:F1} GB free)" -f (($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB), ($os.TotalVisibleMemorySize / 1MB), ($os.FreePhysicalMemory / 1MB)))PS");`,
  sys_cpu: R`run_ps(R"PS($load = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
Write-Output "CPU load: $load %")PS");`,
  sys_info: R`run_ps(R"PS($os = Get-CimInstance Win32_OperatingSystem; $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$gpu = (Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join ', '
Write-Output "Computer: $env:COMPUTERNAME"
Write-Output "OS:       $($os.Caption) $($os.Version)"
Write-Output "CPU:      $($cpu.Name.Trim()) ($($cpu.NumberOfCores) cores, $($cpu.NumberOfLogicalProcessors) threads)"
Write-Output ("RAM:      {0:F1} GB" -f ($os.TotalVisibleMemorySize / 1MB))
Write-Output "GPU:      $gpu"
Write-Output "Uptime:   $((Get-Date) - $os.LastBootUpTime)")PS");`,
  sys_gpu: R`run_ps(R"PS(Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, @{n = 'VRAM GB'; e = { [math]::Round($_.AdapterRAM / 1GB, 1) } } | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) { nvidia-smi })PS");`,
  sys_temp: R`run_ps(R"PS(if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) { nvidia-smi --query-gpu=name,temperature.gpu,utilization.gpu --format=csv }
try { Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | ForEach-Object { Write-Output ("thermal zone: {0:F1} C" -f ($_.CurrentTemperature / 10 - 273.15)) } }
catch { Write-Output 'Windows does not expose the CPU temperature here without admin rights or a vendor tool.' })PS");`,
  sys_uptime: R`run_ps(R"PS($boot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime
Write-Output "Booted $boot (up $((Get-Date) - $boot))")PS");`,
  sys_user: R`{ std::string domain = env_value("USERDOMAIN"), user = env_value("USERNAME"); if (user.empty()) user = env_value("USER");
  std::cout << (domain.empty() ? "" : domain + "\\") << user << "\n"; }`,
  sys_services: R`run_ps(R"PS(Get-Service | Where-Object Status -eq 'Running' | Sort-Object DisplayName | Format-Table Name, DisplayName -AutoSize | Out-String -Width 200 | Write-Output)PS");`,
  sys_programs: R`run_ps(R"PS($keys = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object DisplayName | Sort-Object DisplayName -Unique | Format-Table DisplayName, DisplayVersion, Publisher -AutoSize | Out-String -Width 220 | Write-Output)PS");`,
  env_get: R`std::cout << env_value({name}) << "\n";`,
  env_set: R`{ std::string name = {name}, value = {value}; set_env_var(name, value); std::cout << name << " = " << value << "\n"; }`,
  path_show: R`{ std::stringstream ss(env_value("PATH")); std::string dir;
#ifdef _WIN32
  const char sep = ';';
#else
  const char sep = ':';
#endif
  while (std::getline(ss, dir, sep)) if (!dir.empty()) std::cout << dir << "\n"; }`,
  path_add: R`{ std::string p = {p}; run_ps("$p = " + psq(p) + "\n" + R"PS($user = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($user -split ';') -notcontains $p) { [Environment]::SetEnvironmentVariable('Path', ($user.TrimEnd(';') + ';' + $p), 'User') }
Write-Output "Added $p to your PATH (open a new terminal to see it everywhere)")PS"); }`,
  net_ip: R`run_ps(R"PS(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' } | Select-Object InterfaceAlias, IPAddress | Format-Table -AutoSize | Out-String -Width 200 | Write-Output)PS");`,
  net_ping: R`{ std::string h = {host}; run_ps("$h = " + psq(h) + "; $k = " + std::to_string({k}) + "\n" + R"PS(Test-Connection -ComputerName $h -Count $k | Format-Table -AutoSize | Out-String -Width 200 | Write-Output)PS"); }`,
  net_port: R`{ std::string h = {host}; run_ps("$h = " + psq(h) + "; $port = " + std::to_string({port}) + "\n" + R"PS($ok = (Test-NetConnection -ComputerName $h -Port $port -WarningAction SilentlyContinue).TcpTestSucceeded
Write-Output "port $port on $($h): $(if ($ok) { 'open' } else { 'closed or filtered' })")PS"); }`,
  net_up: R`{ std::string u = {url}; run_ps("$u = " + psq(u) + "\n" + R"PS(try { $r = Invoke-WebRequest -Uri $u -Method Head -UseBasicParsing -TimeoutSec 15; Write-Output "$u is up (HTTP $($r.StatusCode))" }
catch { Write-Output "$u is not reachable: $($_.Exception.Message)" })PS"); }`,
  net_conns: R`run_ps(R"PS(Get-NetTCPConnection -State Listen, Established | Select-Object LocalPort, RemoteAddress, RemotePort, State, @{n = 'Process'; e = { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).Name } } | Sort-Object State, LocalPort | Format-Table -AutoSize | Out-String -Width 200 | Write-Output)PS");`,
};

export function addSystemCpp(dict: Entry[]) {
  for (const e of dict) {
    const c = CPP[e.id]; if (!c || e.cpp || e.fn?.cpp) continue;
    e.cpp = c;
    e.cppNeeds = [...new Set([...(e.cppNeeds || []), "files"])];
    e.cppHelpers = [...new Set([...(e.cppHelpers || []), "fsutil", "runutil"])];
    if (e.r) delete e.why; else e.why = "This is available in PowerShell, Python and C++.";
  }
}
