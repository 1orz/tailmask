import type { LoginProfile } from "@/lib/types"

// A control server is identified by its URL; the empty string is
// Tailscale's own.
export const TAILSCALE = ""

// serverOf returns the server a ControlURL refers to.
export function serverOf(controlURL: string | undefined): string {
  return !controlURL || /^https:\/\/(controlplane|login)\.tailscale\.com\/?$/.test(controlURL)
    ? TAILSCALE
    : controlURL
}

// serverName shortens a self-hosted server's URL for display, keeping what
// tells servers apart: "hs.example.com", "http://10.0.0.2:8080".
export function serverName(server: string): string {
  return server.replace(/^https:\/\//, "").replace(/\/+$/, "")
}

// parseServer turns what a user typed as a server's address into its URL,
// or undefined if it isn't one. The scheme may be left out. An address of a
// server in known gives the URL in known: tailscaled compares them as
// strings to recognize an account it already has.
export function parseServer(text: string, known: string[] = []): string | undefined {
  const trimmed = text.trim()
  if (!trimmed || /\s/.test(trimmed)) return undefined
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return undefined
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) {
    return undefined
  }
  const server = (url.origin + url.pathname).replace(/\/+$/, "")
  return serverOf(known.find((k) => k.replace(/\/+$/, "") === server) ?? server)
}

export interface ServerGroup {
  server: string
  profiles: LoginProfile[]
}

// groupByServer groups accounts by control server: Tailscale's first, then
// the self-hosted ones by name.
export function groupByServer(profiles: LoginProfile[]): ServerGroup[] {
  const groups = new Map<string, LoginProfile[]>()
  for (const p of profiles) {
    const server = serverOf(p.ControlURL)
    groups.set(server, [...(groups.get(server) ?? []), p])
  }
  return [...groups]
    .map(([server, profiles]) => ({ server, profiles }))
    .sort((a, b) => serverName(a.server).localeCompare(serverName(b.server)))
}

export function accountName(p: LoginProfile): string {
  return p.UserProfile.LoginName || p.Name
}

export function tailnetName(p: LoginProfile): string {
  return p.NetworkProfile.DisplayName || p.NetworkProfile.DomainName
}

// loginError extracts why the last login attempt failed from the status'
// health messages.
export function loginError(health: string[] | null | undefined): string | undefined {
  for (const h of health ?? []) {
    const m = /last login error was: (.+)/s.exec(h)
    if (m) return m[1]
  }
  return undefined
}
