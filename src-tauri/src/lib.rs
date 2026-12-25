use serde::Serialize;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn cmd(program: &str) -> Command {
    let mut c = Command::new(program);
    #[cfg(windows)]
    c.creation_flags(CREATE_NO_WINDOW);
    c.stdin(Stdio::null());
    c
}

/// Decode bytes to text: UTF-8 (with or without BOM), UTF-16 with BOM, or fall back to Windows-1252.
fn decode(bytes: &[u8]) -> String {
    if let Some((enc, bom)) = encoding_rs::Encoding::for_bom(bytes) {
        let (s, _) = enc.decode_without_bom_handling(&bytes[bom..]);
        return s.into_owned();
    }
    match std::str::from_utf8(bytes) {
        Ok(s) => s.to_owned(),
        Err(_) => {
            let (s, _, _) = encoding_rs::WINDOWS_1252.decode(bytes);
            s.into_owned()
        }
    }
}

/// Returns UTF-8 bytes as a raw IPC response (no JSON encoding: fast for big files).
#[tauri::command]
fn read_text(path: String) -> Result<tauri::ipc::Response, String> {
    read_text_inner(&path).map(|s| tauri::ipc::Response::new(s.into_bytes()))
}

fn read_text_inner(path: &str) -> Result<String, String> {
    let p = Path::new(path);
    let raw = fs::read(p).map_err(|e| e.to_string())?;
    // gzip (e.g. reads.fastq.gz) is opened transparently
    if raw.len() > 2 && raw[0] == 0x1f && raw[1] == 0x8b {
        let mut d = flate2::read::MultiGzDecoder::new(&raw[..]);
        let mut out = Vec::new();
        d.read_to_end(&mut out).map_err(|e| format!("gzip: {e}"))?;
        return Ok(decode(&out));
    }
    if raw.iter().take(8000).filter(|&&b| b == 0).count() > 8 && !raw.starts_with(&[0xff, 0xfe]) && !raw.starts_with(&[0xfe, 0xff]) {
        return Err("this looks like a binary file".into());
    }
    Ok(decode(&raw))
}

#[tauri::command]
fn write_text(path: String, text: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if path.ends_with(".gz") {
        use std::io::Write;
        let f = fs::File::create(&p).map_err(|e| e.to_string())?;
        let mut enc = flate2::write::GzEncoder::new(f, flate2::Compression::default());
        enc.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
        enc.finish().map_err(|e| e.to_string())?;
        return Ok(());
    }
    // write to a temp file next to the target, then rename: a crash never leaves a half-written file
    let tmp = p.with_extension(format!("{}.biopad-tmp", p.extension().and_then(|e| e.to_str()).unwrap_or("txt")));
    fs::write(&tmp, text.as_bytes()).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &p).or_else(|_| { let r = fs::copy(&tmp, &p).map(|_| ()); let _ = fs::remove_file(&tmp); r }).map_err(|e| e.to_string())
}

#[tauri::command]
fn file_sizes(paths: Vec<String>) -> Vec<u64> {
    paths.iter().map(|p| fs::metadata(p).map(|m| m.len()).unwrap_or(0)).collect()
}

#[derive(Serialize)]
struct Entry { path: String, size: u64 }

const SKIP_DIRS: &[&str] = &[".git", "node_modules", "target", "__pycache__", ".venv", "venv", ".idea", ".vscode", "dist", "build"];
const SKIP_EXT: &[&str] = &["exe", "dll", "so", "dylib", "o", "obj", "class", "jar", "zip", "7z", "rar", "png", "jpg", "jpeg", "gif", "bmp", "ico", "pdf",
    "bam", "cram", "bai", "csi", "tbi", "bcf", "sqlite", "db", "pyc", "wasm", "mp3", "mp4", "mov", "avi", "woff", "woff2", "ttf", "otf", "docx", "xlsx", "pptx"];

#[tauri::command]
fn list_dir(path: String, max: usize) -> Vec<Entry> {
    let mut out = Vec::new();
    let mut stack = vec![(PathBuf::from(path), 0usize)];
    while let Some((dir, depth)) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        let mut items: Vec<_> = rd.flatten().collect();
        items.sort_by_key(|e| e.file_name());
        for e in items {
            let p = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_dir() {
                if depth < 8 && !name.starts_with('.') && !SKIP_DIRS.contains(&name.as_str()) { stack.push((p, depth + 1)); }
            } else if ft.is_file() {
                let ext = p.extension().and_then(|x| x.to_str()).unwrap_or("").to_lowercase();
                if SKIP_EXT.contains(&ext.as_str()) { continue; }
                out.push(Entry { path: p.to_string_lossy().to_string(), size: e.metadata().map(|m| m.len()).unwrap_or(0) });
                if out.len() >= max { return out; }
            }
        }
    }
    out
}

fn file_args(args: &[String]) -> Vec<String> {
    args.iter().skip(1).filter(|a| !a.starts_with('-') && Path::new(a).is_file()).cloned().collect()
}

#[tauri::command]
fn startup_files() -> Vec<String> {
    file_args(&std::env::args().collect::<Vec<_>>())
}

#[derive(Serialize)]
struct ToolInfo { name: String, found: bool, version: String }

/// Candidate executables for each tool; the first that runs wins.
fn candidates(tool: &str) -> Vec<Vec<&'static str>> {
    match tool {
        "python" => if cfg!(windows) { vec![vec!["py", "-3"], vec!["python"], vec!["python3"]] } else { vec![vec!["python3"], vec!["python"]] },
        "javac" => vec![vec!["javac"]],
        "g++" => vec![vec!["g++"]],
        "clang++" => vec![vec!["clang++"]],
        "gcc" => vec![vec!["gcc"]],
        "clang" => vec![vec!["clang"]],
        "node" => vec![vec!["node"]],
        "gofmt" => vec![vec!["gofmt"]],
        "rustc" => vec![vec!["rustc"]],
        "tsc" => if cfg!(windows) { vec![vec!["tsc.cmd"], vec!["tsc"]] } else { vec![vec!["tsc"]] },
        _ => vec![],
    }
}
fn find_tool(tool: &str) -> Option<(Vec<&'static str>, String)> {
    for c in candidates(tool) {
        let arg = if tool == "gofmt" { "-h" } else { "--version" };
        if let Ok(o) = cmd(c[0]).args(&c[1..]).arg(arg).stdout(Stdio::piped()).stderr(Stdio::piped()).output() {
            let text = format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr));
            let ok = o.status.success() || (tool == "gofmt" && text.contains("usage"));
            // the Windows Store "python" alias prints nothing useful and fails
            if ok && !(tool == "python" && !text.to_lowercase().contains("python")) {
                let v = text.lines().next().unwrap_or("").trim().to_string();
                return Some((c, v));
            }
        }
    }
    None
}

#[tauri::command]
fn detect_tools() -> Vec<ToolInfo> {
    ["python", "javac", "g++", "clang++", "gcc", "clang", "node", "gofmt", "rustc", "tsc"].iter().map(|t| match find_tool(t) {
        Some((_, v)) => ToolInfo { name: if *t == "gofmt" { "go".into() } else { t.to_string() }, found: true, version: v },
        None => ToolInfo { name: if *t == "gofmt" { "go".into() } else { t.to_string() }, found: false, version: String::new() },
    }).collect()
}

#[derive(Serialize)]
struct CheckOutput { tool: String, code: i32, stdout: String, stderr: String, file: String }

fn run_with_timeout(mut c: Command, secs: u64) -> Result<(i32, String, String), String> {
    let mut child = c.stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    // read both pipes on their own threads so a chatty program can't fill a pipe and hang
    let mut so = child.stdout.take().unwrap();
    let mut se = child.stderr.take().unwrap();
    let t1 = std::thread::spawn(move || { let mut b = Vec::new(); let _ = so.read_to_end(&mut b); b });
    let t2 = std::thread::spawn(move || { let mut b = Vec::new(); let _ = se.read_to_end(&mut b); b });
    let start = Instant::now();
    let status = loop {
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? { break st; }
        if start.elapsed() > Duration::from_secs(secs) { let _ = child.kill(); let _ = child.wait(); return Err(format!("timed out after {secs} s")); }
        std::thread::sleep(Duration::from_millis(20));
    };
    let out = t1.join().unwrap_or_default();
    let err = t2.join().unwrap_or_default();
    let cap = |v: Vec<u8>| { let s = String::from_utf8_lossy(&v).into_owned(); if s.len() > 2_000_000 { format!("{}\n… (output truncated)", &s[..s.char_indices().take_while(|(i, _)| *i < 2_000_000).last().map(|(i, _)| i).unwrap_or(0)]) } else { s } };
    Ok((status.code().unwrap_or(-1), cap(out), cap(err)))
}

#[tauri::command]
async fn deep_check(lang: String, code: String, file_name: String) -> Result<CheckOutput, String> {
    tauri::async_runtime::spawn_blocking(move || deep_check_blocking(lang, code, file_name)).await.map_err(|e| e.to_string())?
}

fn deep_check_blocking(lang: String, code: String, file_name: String) -> Result<CheckOutput, String> {
    let order: &[&str] = match lang.as_str() {
        "python" => &["python"], "java" => &["javac"], "cpp" => &["g++", "clang++"], "c" => &["gcc", "clang"],
        "javascript" => &["node"], "typescript" => &["tsc"], "go" => &["gofmt"], "rust" => &["rustc"], _ => &[],
    };
    let Some((tool, exe)) = order.iter().find_map(|t| find_tool(t).map(|(c, _)| (*t, c))) else {
        let want = order.first().copied().unwrap_or("a compiler");
        return Ok(CheckOutput { tool: want.into(), code: -1, stdout: String::new(), stderr: format!("No {want} found on PATH. Install it to use Deep check for this language."), file: String::new() });
    };
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let dir = std::env::temp_dir().join(format!("biopad-check-{}-{}", std::process::id(), nanos));
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe: String = Path::new(&file_name).file_name().and_then(|n| n.to_str()).unwrap_or("main.txt").chars().filter(|c| c.is_alphanumeric() || "._-".contains(*c)).collect();
    let file = dir.join(if safe.is_empty() { "main.txt".to_string() } else { safe });
    fs::write(&file, code.as_bytes()).map_err(|e| e.to_string())?;
    let f = file.to_string_lossy().to_string();
    let mut c = cmd(exe[0]); c.args(&exe[1..]);
    match tool {
        "python" => { c.args(["-X", "utf8", "-m", "py_compile", &f]); }
        "javac" => { c.args(["-Xlint:all", "-encoding", "UTF-8", "-d", &dir.join("out").to_string_lossy(), &f]); }
        "g++" | "clang++" => { c.args(["-fsyntax-only", "-std=c++17", "-Wall", "-Wextra", "-fdiagnostics-parseable-fixits", "-fno-diagnostics-color", &f]); }
        "gcc" | "clang" => { c.args(["-fsyntax-only", "-std=c11", "-Wall", "-Wextra", "-fdiagnostics-parseable-fixits", "-fno-diagnostics-color", &f]); }
        "node" => { c.args(["--check", &f]); }
        "tsc" => { c.args(["--noEmit", "--pretty", "false", "--target", "es2022", &f]); }
        "gofmt" => { c.args(["-e", &f]); c.stdout(Stdio::null()); }
        "rustc" => { c.args(["--edition", "2021", "--error-format=short", "--emit=metadata", "-o", &dir.join("out.rmeta").to_string_lossy(), &f]); }
        _ => {}
    }
    c.current_dir(&dir);
    let res = run_with_timeout(c, 25);
    let _ = fs::remove_dir_all(&dir);
    let (code_, stdout, stderr) = res?;
    Ok(CheckOutput { tool: if tool == "gofmt" { "go".into() } else { tool.into() }, code: code_, stdout, stderr, file: f })
}

#[derive(Serialize)]
struct RunOutput { code: i32, stdout: String, stderr: String, tool: String }

/// Runs a generated Python script with the Python found on this PC (Plain English -> Python "Run").
#[tauri::command]
async fn run_python(code: String, cwd: Option<String>) -> Result<RunOutput, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some((exe, version)) = find_tool("python") else {
            return Ok(RunOutput { code: -1, stdout: String::new(), stderr: "Python was not found on this PC. Install it from python.org (tick \"Add to PATH\") and try again.".into(), tool: String::new() });
        };
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("biopad-run-{}-{}", std::process::id(), nanos));
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let script = dir.join("biopad_script.py");
        fs::write(&script, code.as_bytes()).map_err(|e| e.to_string())?;
        let mut c = cmd(exe[0]);
        c.args(&exe[1..]).args(["-X", "utf8", &script.to_string_lossy()]);
        let work = cwd.map(PathBuf::from).filter(|p| p.is_dir()).or_else(|| std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(PathBuf::from));
        if let Some(w) = work { c.current_dir(w); }
        c.env("PYTHONIOENCODING", "utf-8");
        let res = run_with_timeout(c, 300);
        let _ = fs::remove_dir_all(&dir);
        let (code_, stdout, stderr) = res?;
        Ok(RunOutput { code: code_, stdout, stderr, tool: version })
    }).await.map_err(|e| e.to_string())?
}

/// Rscript on PATH, or the newest R under Program Files (the R installer doesn't add itself to PATH).
fn find_rscript() -> Option<(PathBuf, String)> {
    let mut cands: Vec<PathBuf> = vec![PathBuf::from("Rscript")];
    if cfg!(windows) {
        for root in [std::env::var_os("ProgramFiles"), std::env::var_os("ProgramW6432"), std::env::var_os("LOCALAPPDATA").map(|l| PathBuf::from(l).join("Programs").into_os_string())].into_iter().flatten() {
            let r = PathBuf::from(root).join("R");
            if let Ok(rd) = fs::read_dir(&r) {
                let mut vs: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.join("bin").join("Rscript.exe").is_file()).collect();
                vs.sort();
                for v in vs.into_iter().rev() { cands.push(v.join("bin").join("Rscript.exe")); }
            }
        }
    }
    for c in cands {
        if let Ok(o) = cmd(&c.to_string_lossy()).arg("--version").stdout(Stdio::piped()).stderr(Stdio::piped()).output() {
            if o.status.success() {
                let t = format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr));
                return Some((c, t.lines().next().unwrap_or("R").trim().to_string()));
            }
        }
    }
    None
}

/// vcvars64.bat of the newest Visual Studio / Build Tools with the C++ workload, found with vswhere.
fn find_msvc() -> Option<PathBuf> {
    if !cfg!(windows) { return None; }
    let pf86 = std::env::var_os("ProgramFiles(x86)")?;
    let vswhere = PathBuf::from(pf86).join("Microsoft Visual Studio").join("Installer").join("vswhere.exe");
    if !vswhere.is_file() { return None; }
    let o = cmd(&vswhere.to_string_lossy()).args(["-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"]).stdout(Stdio::piped()).output().ok()?;
    let root = String::from_utf8_lossy(&o.stdout).lines().next()?.trim().to_string();
    let bat = PathBuf::from(root).join("VC").join("Auxiliary").join("Build").join("vcvars64.bat");
    bat.is_file().then_some(bat)
}

fn work_dir(cwd: Option<String>) -> Option<PathBuf> {
    cwd.map(PathBuf::from).filter(|p| p.is_dir()).or_else(|| std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(PathBuf::from))
}

/// Installs the Python packages a generated script imports, when they are missing (pip --user).
fn ensure_python_packages(exe: &[&str], packages: &[String], log: &mut String) {
    if packages.is_empty() { return; }
    let import_name = |p: &str| match p { "scikit-learn" => "sklearn", "pyyaml" => "yaml", "pillow" => "PIL", other => other }.to_string();
    let pairs: Vec<String> = packages.iter().map(|p| format!("('{}','{}')", p.replace('\'', ""), import_name(p).replace('\'', ""))).collect();
    let probe = format!("import importlib.util as u\nprint(' '.join(p for p, m in [{}] if u.find_spec(m) is None))", pairs.join(","));
    let mut c = cmd(exe[0]); c.args(&exe[1..]).args(["-c", &probe]);
    let missing = match run_with_timeout(c, 60) { Ok((0, out, _)) => out.split_whitespace().map(|x| x.to_string()).collect::<Vec<_>>(), _ => vec![] };
    if missing.is_empty() { return; }
    log.push_str(&format!("Installing Python packages: {} …\n", missing.join(", ")));
    let mut c = cmd(exe[0]); c.args(&exe[1..]).args(["-m", "pip", "install", "--user", "--disable-pip-version-check", "--no-input"]).args(&missing);
    match run_with_timeout(c, 900) {
        Ok((0, _, _)) => log.push_str("Packages installed.\n\n"),
        Ok((code, out, err)) => log.push_str(&format!("pip failed (exit {code}):\n{}{}\n\n", tail(&out, 1500), tail(&err, 1500))),
        Err(e) => log.push_str(&format!("pip failed: {e}\n\n")),
    }
}
fn tail(s: &str, n: usize) -> String { if s.len() <= n { s.to_string() } else { let mut i = s.len() - n; while !s.is_char_boundary(i) { i += 1; } format!("…{}", &s[i..]) } }

/// Runs generated code: Python (installing missing packages first), R via Rscript, or C++ compiled with g++/clang++.
#[tauri::command]
async fn run_code(lang: String, code: String, cwd: Option<String>, packages: Option<Vec<String>>) -> Result<RunOutput, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("biopad-run-{}-{}", std::process::id(), nanos));
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let work = work_dir(cwd);
        let mut log = String::new();
        let result = (|| -> Result<RunOutput, String> {
            match lang.as_str() {
                "python" => {
                    let Some((exe, version)) = find_tool("python") else {
                        return Ok(RunOutput { code: -1, stdout: String::new(), stderr: "Python was not found on this PC. Install it from python.org (tick \"Add to PATH\") and try again.".into(), tool: String::new() });
                    };
                    ensure_python_packages(&exe, &packages.unwrap_or_default(), &mut log);
                    let script = dir.join("biopad_script.py");
                    fs::write(&script, code.as_bytes()).map_err(|e| e.to_string())?;
                    let mut c = cmd(exe[0]); c.args(&exe[1..]).args(["-X", "utf8", &script.to_string_lossy()]);
                    if let Some(w) = &work { c.current_dir(w); }
                    c.env("PYTHONIOENCODING", "utf-8").env("MPLBACKEND", "Agg");
                    let (code_, stdout, stderr) = run_with_timeout(c, 1800)?;
                    Ok(RunOutput { code: code_, stdout: log + &stdout, stderr, tool: version })
                }
                "r" => {
                    let Some((rs, version)) = find_rscript() else {
                        return Ok(RunOutput { code: -1, stdout: String::new(), stderr: "R was not found on this PC. Install it from https://cran.r-project.org (Download R for Windows → base) and try again.".into(), tool: String::new() });
                    };
                    let script = dir.join("biopad_script.R");
                    fs::write(&script, code.as_bytes()).map_err(|e| e.to_string())?;
                    let mut c = cmd(&rs.to_string_lossy()); c.args(["--vanilla", &script.to_string_lossy()]);
                    if let Some(w) = &work { c.current_dir(w); }
                    let (code_, stdout, stderr) = run_with_timeout(c, 1800)?;
                    Ok(RunOutput { code: code_, stdout, stderr, tool: version })
                }
                "cpp" => {
                    let found = find_tool("g++").map(|t| (t, "g++")).or_else(|| find_tool("clang++").map(|t| (t, "clang++")));
                    let src = dir.join("program.cpp");
                    let bin = dir.join(if cfg!(windows) { "program.exe" } else { "program" });
                    fs::write(&src, code.as_bytes()).map_err(|e| e.to_string())?;
                    let (version, c) = if let Some(((exe, version), _)) = found {
                        let mut c = cmd(exe[0]); c.args(&exe[1..]).args(["-std=c++17", "-O2", &src.to_string_lossy(), "-o", &bin.to_string_lossy()]);
                        (version, c)
                    } else if let Some(vcvars) = find_msvc() {
                        // Microsoft's compiler (Visual Studio or Build Tools): set up its environment, then cl.exe
                        let mut c = cmd("cmd");
                        c.current_dir(&dir).args(["/C", &format!("call \"{}\" >nul && cl /nologo /EHsc /std:c++17 /O2 /utf-8 program.cpp /Fe:program.exe", vcvars.display())]);
                        ("Microsoft C++ (cl.exe)".to_string(), c)
                    } else {
                        return Ok(RunOutput { code: -1, stdout: String::new(), stderr: "No C++ compiler was found on this PC. Install Visual Studio Build Tools (\"Desktop development with C++\"), or MinGW with:  winget install BrechtSanders.WinLibs.POSIX.UCRT  then restart BioPad.".into(), tool: String::new() });
                    };
                    let (cc, cout, cerr) = run_with_timeout(c, 300)?;
                    if cc != 0 { return Ok(RunOutput { code: cc, stdout: cout, stderr: format!("Compiling failed:\n{cerr}"), tool: version }); }
                    let mut r = cmd(&bin.to_string_lossy());
                    if let Some(w) = &work { r.current_dir(w); }
                    let (code_, stdout, stderr) = run_with_timeout(r, 1800)?;
                    Ok(RunOutput { code: code_, stdout, stderr, tool: version })
                }
                "ps" => {
                    // PowerShell 7 (pwsh) if installed, else Windows PowerShell 5.1
                    let exe = ["pwsh", "powershell"].into_iter().find(|e| cmd(e).args(["-NoProfile", "-Command", "$PSVersionTable.PSVersion.ToString()"]).stdout(Stdio::piped()).stderr(Stdio::null()).output().map(|o| o.status.success()).unwrap_or(false));
                    let Some(exe) = exe else {
                        return Ok(RunOutput { code: -1, stdout: String::new(), stderr: "PowerShell was not found on this PC.".into(), tool: String::new() });
                    };
                    let script = dir.join("biopad_script.ps1");
                    // a UTF-8 BOM so Windows PowerShell 5.1 reads non-ASCII text correctly
                    let mut bytes = vec![0xEF, 0xBB, 0xBF]; bytes.extend_from_slice(code.as_bytes());
                    fs::write(&script, bytes).map_err(|e| e.to_string())?;
                    let mut c = cmd(exe); c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", &script.to_string_lossy()]);
                    if let Some(w) = &work { c.current_dir(w); }
                    let (code_, stdout, stderr) = run_with_timeout(c, 1800)?;
                    Ok(RunOutput { code: code_, stdout, stderr, tool: if exe == "pwsh" { "PowerShell 7".into() } else { "Windows PowerShell".into() } })
                }
                other => Err(format!("can't run {other} code")),
            }
        })();
        let _ = fs::remove_dir_all(&dir);
        result
    }).await.map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // a second launch (e.g. double-clicking a file) opens it in the running window
            let files = file_args(&args);
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.set_focus();
                if !files.is_empty() { let _ = w.emit("open-files", files); }
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_text, write_text, file_sizes, list_dir, startup_files, detect_tools, deep_check, run_python, run_code])
        .run(tauri::generate_context!())
        .expect("error while running BioPad");
}
