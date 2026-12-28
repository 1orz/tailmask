import { ArrowLeftRightIcon, CloudIcon, LogOutIcon, PlusIcon, ServerIcon, Trash2Icon } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Confirm } from "@/components/confirm"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { useAction, useRestoring } from "@/hooks/use-tailscale"
import { api } from "@/lib/api"
import { accountName, groupByServer, serverName, tailnetName, type ServerGroup } from "@/lib/servers"
import type { LoginProfile, Profiles } from "@/lib/types"

// AccountList lists the accounts this device is logged in to, under the
// server each belongs to: the current one can log out, the others can be
// switched to or removed. onAdd adds another account on a server; onSwitch
// is told of a switch as it starts.
export function AccountList({
  profiles,
  onAdd,
  onSwitch,
}: {
  profiles: Profiles
  onAdd: (server: string) => void
  onSwitch?: () => void
}) {
  const { t } = useTranslation()
  const switchTo = useAction(api.switchProfile, { success: t("settings.account.switched") })
  const remove = useAction(api.removeProfile, { success: t("settings.account.removed") })
  const logout = useAction(api.logout, { success: t("settings.account.loggedOut") })
  const restoring = useRestoring()
  const busy = switchTo.isPending || remove.isPending || logout.isPending || restoring

  const actions = (p: LoginProfile) =>
    p.ID === profiles.current.ID ? (
      <Confirm
        title={t("settings.account.logoutConfirmTitle")}
        description={t("settings.account.logoutConfirmDesc")}
        action={t("settings.account.logout")}
        onConfirm={() => logout.mutate()}
      >
        <Button variant="destructive" size="sm" disabled={busy}>
          {logout.isPending ? <Spinner data-icon="inline-start" /> : <LogOutIcon data-icon="inline-start" />}
          {t("settings.account.logout")}
        </Button>
      </Confirm>
    ) : (
      <>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => {
            onSwitch?.()
            switchTo.mutate(p.ID)
          }}
        >
          {switchTo.isPending && switchTo.variables === p.ID ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <ArrowLeftRightIcon data-icon="inline-start" />
          )}
          {t("settings.account.switch")}
        </Button>
        <Confirm
          title={t("settings.account.removeConfirmTitle")}
          description={t("settings.account.removeConfirmDesc", { account: accountName(p) })}
          action={t("settings.account.remove")}
          onConfirm={() => remove.mutate(p.ID)}
        >
          <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={t("settings.account.remove")}>
            {remove.isPending && remove.variables === p.ID ? <Spinner /> : <Trash2Icon />}
          </Button>
        </Confirm>
      </>
    )

  return groupByServer(profiles.profiles ?? []).map((group) => (
    <section key={group.server} className="flex flex-col gap-2">
      <ServerHeading group={group} disabled={busy} onAdd={() => onAdd(group.server)} />
      <ItemGroup className="gap-2">
        {group.profiles.map((p) => (
          <Item key={p.ID} variant={p.ID === profiles.current.ID ? "muted" : "outline"} size="sm">
            <ItemContent className="min-w-0">
              <ItemTitle className="w-full">
                <span className="truncate">{accountName(p)}</span>
                {p.ID === profiles.current.ID && <Badge>{t("settings.account.current")}</Badge>}
              </ItemTitle>
              <ItemDescription className="truncate">
                {/* One user can be logged in to a server more than once; only
                    the ID then tells the entries apart. */}
                {[tailnetName(p), isAmbiguous(p, group) && `ID ${p.ID}`].filter(Boolean).join(" · ")}
              </ItemDescription>
            </ItemContent>
            <ItemActions>{actions(p)}</ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </section>
  ))
}

function isAmbiguous(p: LoginProfile, group: ServerGroup): boolean {
  return group.profiles.some(
    (o) => o.ID !== p.ID && accountName(o) === accountName(p) && tailnetName(o) === tailnetName(p),
  )
}

function ServerHeading({ group, disabled, onAdd }: { group: ServerGroup; disabled: boolean; onAdd: () => void }) {
  const { t } = useTranslation()
  const { server, profiles } = group
  const name = server ? serverName(server) : t("login.official")
  const Icon = server ? ServerIcon : CloudIcon
  return (
    <div className="flex items-center gap-2 text-sm">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-medium">{name}</h3>
        <p className="truncate text-xs text-muted-foreground">
          {[server && t("settings.account.selfHosted"), t("settings.account.count", { count: profiles.length })]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={t("settings.account.addOn", { server: name })}
        onClick={onAdd}
      >
        <PlusIcon />
      </Button>
    </div>
  )
}
