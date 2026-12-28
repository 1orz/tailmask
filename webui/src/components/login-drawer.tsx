import { CopyIcon, ExternalLinkIcon, LinkIcon, PencilIcon, ServerIcon, TriangleAlertIcon } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useAction, usePrefs, useProfiles, useRestoreProfile, useStatus } from "@/hooks/use-tailscale"
import { api } from "@/lib/api"
import { copyText } from "@/lib/clipboard"
import { groupByServer, loginError, parseServer, serverName, serverOf, TAILSCALE } from "@/lib/servers"

// LoginTarget is what to open the login drawer with: a server to preselect,
// or the link of a login that is already waiting.
export interface LoginTarget {
  server?: string
  resume?: boolean
}

interface Session {
  // The account to return to if the login is abandoned.
  previous?: string
  // The latest `tsctl login`, which may still be running.
  starting?: Promise<unknown>
}

// LoginDrawer logs in to an account on Tailscale or on a self-hosted
// server: it asks which, then shows the login's URL, as a link and as a QR
// code for logging in from another device.
//
// A login goes to a new, empty profile, so this also adds accounts. That
// disconnects the current account at once; closing the drawer before the
// login is finished switches back to it. Without a current account, a login
// is left waiting instead, to be resumed.
export function LoginDrawer({ target, onClose }: { target: LoginTarget | undefined; onClose: () => void }) {
  const restore = useRestoreProfile()
  const session = useRef<Session>({})
  // Kept while the drawer slides out.
  const [shown, setShown] = useState<LoginTarget>({})
  if (target && target !== shown) setShown(target)

  const abandon = () => {
    const { previous, starting } = session.current
    session.current = {}
    if (previous) restore.mutate({ profile: previous, after: starting })
    onClose()
  }
  const finish = () => {
    session.current = {}
    onClose()
  }

  return (
    <Drawer open={target !== undefined} onOpenChange={(open) => !open && abandon()}>
      {/* Disabling the field being typed in moves the focus here. */}
      <DrawerContent className="mx-auto max-w-xl outline-none">
        <Login
          target={shown}
          onStart={(starting, current) => {
            session.current = { previous: session.current.previous ?? current, starting }
          }}
          onFinish={finish}
        />
      </DrawerContent>
    </Drawer>
  )
}

function Login({
  target,
  onStart,
  onFinish,
}: {
  target: LoginTarget
  onStart: (starting: Promise<unknown>, current: string | undefined) => void
  onFinish: () => void
}) {
  const { t } = useTranslation()
  const status = useStatus()
  const profiles = useProfiles()
  const prefs = usePrefs()
  const login = useAction(api.login)
  // Whether tailscaled is working on, or waiting for, the login shown here.
  const [started, setStarted] = useState(target.resume === true)
  const url = started ? status.data?.AuthURL : undefined

  const current = profiles.data?.current.ID
  // The account in use has no ID until its login is finished.
  const awaiting = useRef(false)
  const finished = useEffectEvent(() => {
    toast.success(t("login.success"), { id: "login" })
    onFinish()
  })
  useEffect(() => {
    if (current === "") {
      awaiting.current = true
    } else if (current && awaiting.current) {
      awaiting.current = false
      finished()
    }
  }, [current])

  const start = (server: string) => {
    setStarted(false)
    // useAction rereads everything before this settles, so from then on the
    // status is this login's, not an earlier one's.
    const starting = login.mutateAsync(server)
    onStart(starting, current || undefined)
    starting.then(
      () => setStarted(true),
      () => undefined, // useAction reported it.
    )
  }

  if (url) {
    return <LoginLink url={url} server={serverOf(prefs.data?.ControlURL)} onChangeServer={() => setStarted(false)} />
  }
  return (
    <ServerForm
      // The server of the login that is waiting, or of the account whose
      // login expired, is the likeliest one to log in to.
      initial={
        target.server ??
        (status.data?.BackendState === "NeedsLogin" ? serverOf(prefs.data?.ControlURL) : TAILSCALE)
      }
      known={groupByServer(profiles.data?.profiles ?? []).flatMap((g) => g.server || [])}
      starting={login.isPending}
      waiting={started}
      error={loginError(status.data?.Health)}
      replaces={!!current}
      onSubmit={start}
      onEdit={() => setStarted(false)}
    />
  )
}

function ServerForm({
  initial,
  known,
  starting,
  waiting,
  error,
  replaces,
  onSubmit,
  onEdit,
}: {
  initial: string
  known: string[]
  starting: boolean
  waiting: boolean
  error: string | undefined
  replaces: boolean
  onSubmit: (server: string) => void
  onEdit: () => void
}) {
  const { t } = useTranslation()
  const [selfHosted, setSelfHosted] = useState(initial !== TAILSCALE)
  const [address, setAddress] = useState(initial)
  const [invalid, setInvalid] = useState(false)
  // Still worth saying once the login has disconnected that account.
  const [warn] = useState(replaces)
  const patience = usePatience(waiting)

  // tailscaled keeps retrying by itself, so a failure is only a hint; give
  // it a moment to succeed before showing one.
  const problem =
    patience === "none" ? undefined : (error ?? (patience === "over" ? t("login.noResponse") : undefined))
  const busy = starting || (waiting && !problem)

  const edit = (change: () => void) => {
    change()
    setInvalid(false)
    onEdit()
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const server = selfHosted ? parseServer(address, known) : TAILSCALE
    if (server === undefined) setInvalid(true)
    else onSubmit(server)
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-col">
      <DrawerHeader>
        <DrawerTitle>{t("login.serverTitle")}</DrawerTitle>
        <DrawerDescription>{t("login.serverDesc")}</DrawerDescription>
      </DrawerHeader>
      <FieldGroup className="min-h-0 overflow-y-auto px-4 py-1">
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          aria-label={t("login.serverTitle")}
          value={selfHosted ? "self-hosted" : "tailscale"}
          disabled={busy}
          onValueChange={(v) => v && edit(() => setSelfHosted(v === "self-hosted"))}
        >
          <ToggleGroupItem value="tailscale" className="flex-1">
            {t("login.official")}
          </ToggleGroupItem>
          <ToggleGroupItem value="self-hosted" className="flex-1">
            {t("login.selfHosted")}
          </ToggleGroupItem>
        </ToggleGroup>
        {selfHosted && (
          <Field data-invalid={invalid || undefined}>
            <FieldLabel htmlFor="login-server">{t("login.address")}</FieldLabel>
            <Input
              id="login-server"
              value={address}
              onChange={(e) => edit(() => setAddress(e.target.value))}
              placeholder="https://headscale.example.com"
              inputMode="url"
              enterKeyHint="go"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={invalid || undefined}
              disabled={busy}
            />
            {known.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {known.map((server) => (
                  <Button
                    key={server}
                    type="button"
                    variant={server === address ? "secondary" : "outline"}
                    size="sm"
                    className="max-w-full"
                    disabled={busy}
                    onClick={() => edit(() => setAddress(server))}
                  >
                    <ServerIcon data-icon="inline-start" />
                    <span className="truncate">{serverName(server)}</span>
                  </Button>
                ))}
              </div>
            )}
            {invalid ? (
              <FieldError>{t("login.addressInvalid")}</FieldError>
            ) : (
              <FieldDescription>{t("login.addressDesc")}</FieldDescription>
            )}
          </Field>
        )}
        {problem ? (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{t("login.failed")}</AlertTitle>
            <AlertDescription className="break-words">{problem}</AlertDescription>
          </Alert>
        ) : (
          warn && <p className="text-sm text-muted-foreground">{t("login.replaces")}</p>
        )}
      </FieldGroup>
      <DrawerFooter>
        <Button type="submit" disabled={busy || (selfHosted && !address.trim())}>
          {busy ? <Spinner data-icon="inline-start" /> : <LinkIcon data-icon="inline-start" />}
          {busy ? t("login.waiting") : problem ? t("common.retry") : t("login.getLink")}
        </Button>
      </DrawerFooter>
    </form>
  )
}

// usePatience tells how long waiting has been true: "none" at first, "some"
// once an error is worth showing, "over" once silence is.
function usePatience(waiting: boolean): "none" | "some" | "over" {
  const [patience, setPatience] = useState<"none" | "some" | "over">("none")
  useEffect(() => {
    if (!waiting) return
    const some = setTimeout(() => setPatience("some"), 3_000)
    const over = setTimeout(() => setPatience("over"), 20_000)
    return () => {
      clearTimeout(some)
      clearTimeout(over)
      setPatience("none")
    }
  }, [waiting])
  return patience
}

function LoginLink({
  url,
  server,
  onChangeServer,
}: {
  url: string
  server: string
  onChangeServer: () => void
}) {
  const { t } = useTranslation()
  const openURL = useAction(api.openURL)

  const copy = async () => {
    try {
      await copyText(url)
      toast.success(t("common.copied"))
    } catch {
      toast.error(t("common.copyFailed"))
    }
  }

  return (
    <>
      <DrawerHeader>
        <DrawerTitle>{t("login.drawerTitle")}</DrawerTitle>
        <DrawerDescription>{t("login.drawerDesc")}</DrawerDescription>
      </DrawerHeader>
      <div className="flex min-h-0 flex-col items-center gap-3 overflow-y-auto px-4">
        <div className="flex max-w-full items-center gap-1.5 text-sm">
          <ServerIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{server ? serverName(server) : t("login.official")}</span>
          <Button variant="ghost" size="xs" onClick={onChangeServer}>
            <PencilIcon data-icon="inline-start" />
            {t("login.changeServer")}
          </Button>
        </div>
        {/* QR codes scan reliably only as dark modules on light. */}
        <div className="rounded-lg bg-white p-3">
          <QRCodeSVG value={url} size={192} bgColor="#ffffff" fgColor="#000000" />
        </div>
        <p className="w-full font-mono text-xs break-all text-muted-foreground">{url}</p>
      </div>
      <DrawerFooter>
        <Button disabled={openURL.isPending} onClick={() => openURL.mutate(url)}>
          {openURL.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <ExternalLinkIcon data-icon="inline-start" />
          )}
          {t("login.openBrowser")}
        </Button>
        <Button variant="outline" onClick={copy}>
          <CopyIcon data-icon="inline-start" />
          {t("login.copyLink")}
        </Button>
      </DrawerFooter>
    </>
  )
}
