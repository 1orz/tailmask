// Runs shell commands as root through the root manager's WebUI bridge.
//
// KernelSU (and APatch, which implements the same API) expose two calls:
//
//   ksu.exec(cmd, optionsJson, callbackName) calls
//   window[callbackName](errno, stdout, stderr) once cmd is done. But it is
//   synchronous on the manager's side: the page can neither repaint nor
//   react until cmd finishes, so no progress can be shown for it.
//
//   ksu.spawn(cmd, argsJson, optionsJson, callbackName) returns at once and
//   emits events on window[callbackName]: "data" on its stdout and stderr
//   for each line, then "exit".
//
// So spawn is used, with exec only for managers too old to have it. During
// `vite dev` the commands go to the dev server instead (see dev/bridge.ts).

export interface ExecResult {
  errno: number
  stdout: string
  stderr: string
}

interface KsuBridge {
  exec(cmd: string, options: string, callback: string): void
  spawn?(cmd: string, args: string, options: string, callback: string): void
}

declare global {
  interface Window {
    ksu?: KsuBridge
  }
}

type ExecCallback = (errno: number, stdout: string, stderr: string) => void

interface SpawnCallback {
  stdout: { emit(event: string, data: string): void }
  stderr: { emit(event: string, data: string): void }
  emit(event: string, arg: unknown): void
}

type Callbacks = Record<string, ExecCallback | SpawnCallback>

let seq = 0

// NEWLINE stands in for the line breaks of spawned commands' stdout. Each
// line is a separate round trip through the manager's UI thread, too slow
// for the thousands of lines of a large tailnet's status. A vertical tab
// is a character that tr on every Android can write, that the manager
// doesn't split lines at, and that isn't found in tsctl's output.
const NEWLINE = "\v"

// spawn runs cmd without blocking the page. cmd's own exit status is
// appended to its output, since the pipeline's is that of its last part.
function spawn(ksu: Required<KsuBridge>, cmd: string): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const callbacks = window as unknown as Callbacks
    const name = `__tsnext_spawn_${Date.now()}_${seq++}`
    let out = ""
    const err: string[] = []
    callbacks[name] = {
      stdout: { emit: (_, data) => (out += data) },
      stderr: { emit: (_, data) => err.push(data) },
      emit: (event, arg) => {
        if (event !== "exit") return
        delete callbacks[name]
        const end = out.lastIndexOf(NEWLINE)
        resolve({
          // Without a status, the shell itself died: use its status.
          errno: end < 0 ? Number(arg) || 1 : Number(out.slice(end + 1)),
          stdout: out.slice(0, Math.max(end, 0)).replaceAll(NEWLINE, "\n"),
          stderr: err.join("\n"),
        })
      },
    }
    try {
      ksu.spawn(`{ ${cmd}; printf '\\n%s' "$?"; } | tr '\\n' '\\v'; echo`, "[]", "{}", name)
    } catch (e) {
      delete callbacks[name]
      reject(e)
    }
  })
}

export function hasBridge(): boolean {
  return window.ksu !== undefined || import.meta.env.DEV
}

export function exec(cmd: string): Promise<ExecResult> {
  const ksu = window.ksu
  if (ksu?.spawn) return spawn(ksu as Required<KsuBridge>, cmd)
  if (ksu) {
    return new Promise((resolve) => {
      const name = `__tsnext_exec_${Date.now()}_${seq++}`
      const callbacks = window as unknown as Callbacks
      callbacks[name] = (errno, stdout, stderr) => {
        delete callbacks[name]
        resolve({ errno, stdout, stderr })
      }
      ksu.exec(cmd, "{}", name)
    })
  }
  if (import.meta.env.DEV) {
    return fetch("/__exec", {
      method: "POST",
      headers: { "X-Tsnext-Dev": "1" },
      body: JSON.stringify({ cmd }),
    }).then(
      (r) => r.json() as Promise<ExecResult>,
    )
  }
  return Promise.reject(new BridgeMissingError())
}

export class BridgeMissingError extends Error {
  constructor() {
    super("No root manager WebUI bridge (window.ksu) is available.")
  }
}

export class CommandError extends Error {
  readonly errno: number
  readonly stderr: string

  constructor(cmd: string, result: ExecResult) {
    const detail = result.stderr.trim() || result.stdout.trim()
    super(detail || `${cmd.split(" ")[0]} exited with status ${result.errno}`)
    this.errno = result.errno
    this.stderr = result.stderr
  }
}

// run executes cmd and returns its stdout, throwing CommandError on a
// non-zero exit status.
export async function run(cmd: string): Promise<string> {
  const result = await exec(cmd)
  if (result.errno !== 0) {
    throw new CommandError(cmd, result)
  }
  return result.stdout
}

// quote returns s as a single shell word.
export function quote(s: string): string {
  return `'${s.replaceAll("'", `'\\''`)}'`
}
