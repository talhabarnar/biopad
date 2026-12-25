// Platform layer: Tauri desktop (Windows first) or plain browser (web demo / tests).
export const isTauri = typeof (window as any).__TAURI_INTERNALS__ !== "undefined";

export interface PickedFile { path?: string; name: string; size: number; read: () => Promise<string>; handle?: any }

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export function baseName(p: string) { return p.split(/[\\/]/).pop() || p; }

export async function openFiles(): Promise<PickedFile[]> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const sel = await open({ multiple: true, directory: false });
    if (!sel) return [];
    const paths = (Array.isArray(sel) ? sel : [sel]) as string[];
    const sizes = await tauriInvoke<number[]>("file_sizes", { paths });
    return paths.map((p, i) => ({ path: p, name: baseName(p), size: sizes[i] ?? 0, read: () => readPath(p) }));
  }
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.multiple = true;
    inp.onchange = () => resolve([...(inp.files || [])].map((f) => ({ name: f.name, size: f.size, read: () => f.text() })));
    inp.click();
  });
}

export async function openFolder(): Promise<PickedFile[]> {
  if (!isTauri) return openFiles();
  const { open } = await import("@tauri-apps/plugin-dialog");
  const dir = await open({ directory: true });
  if (!dir) return [];
  const list = await tauriInvoke<{ path: string; size: number }[]>("list_dir", { path: dir, max: 100000 });
  return list.map((f) => ({ path: f.path, name: baseName(f.path), size: f.size, read: () => readPath(f.path) }));
}

export async function readPath(path: string): Promise<string> {
  const buf = await tauriInvoke<ArrayBuffer | number[]>("read_text", { path });
  return new TextDecoder("utf-8").decode(buf instanceof ArrayBuffer ? buf : new Uint8Array(buf));
}

export async function writePath(path: string, text: string): Promise<void> {
  await tauriInvoke("write_text", { path, text });
}

export async function saveAs(suggested: string, text: string): Promise<string | null> {
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const p = await save({ defaultPath: suggested });
    if (!p) return null;
    await writePath(p, text);
    return p;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = suggested; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return null;
}

export async function startupFiles(): Promise<string[]> {
  if (!isTauri) return [];
  try { return await tauriInvoke<string[]>("startup_files"); } catch { return []; }
}

export interface ToolInfo { name: string; found: boolean; version: string }
export async function detectTools(): Promise<ToolInfo[]> {
  if (!isTauri) return [];
  try { return await tauriInvoke<ToolInfo[]>("detect_tools"); } catch { return []; }
}
export interface CheckOutput { tool: string; code: number; stdout: string; stderr: string; file: string }
export async function deepCheck(lang: string, code: string, fileName: string): Promise<CheckOutput | null> {
  if (!isTauri) return null;
  return tauriInvoke<CheckOutput>("deep_check", { lang, code, fileName });
}

export interface RunOutput { code: number; stdout: string; stderr: string; tool: string }
export async function runCode(lang: "python" | "r" | "cpp" | "ps", code: string, cwd?: string, packages: string[] = []): Promise<RunOutput> {
  return tauriInvoke<RunOutput>("run_code", { lang, code, cwd: cwd ?? null, packages });
}
export async function runPython(code: string, cwd?: string): Promise<RunOutput> {
  return tauriInvoke<RunOutput>("run_python", { code, cwd: cwd ?? null });
}
