import { LogInIcon, UserPlusIcon, UserRoundIcon, UserRoundXIcon } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AccountList } from "@/components/account-list"
import { LoginDrawer, type LoginTarget } from "@/components/login-drawer"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useProfiles, useRestoring, useStatus } from "@/hooks/use-tailscale"
import { SettingsCard } from "@/pages/settings/shared"

// AccountCard manages the accounts this device is logged in to, and says so
// when none of them is in use.
export function AccountCard() {
  const { t } = useTranslation()
  const status = useStatus()
  const profiles = useProfiles()
  const restoring = useRestoring()
  const [login, setLogin] = useState<LoginTarget>()

  return (
    <SettingsCard icon={UserRoundIcon} title={t("settings.account.title")}>
      {profiles.isPending && <Skeleton className="h-16 w-full rounded-lg" />}
      {profiles.isError && !profiles.data && <FieldError>{profiles.error.message}</FieldError>}
      {profiles.data && (
        <>
          {!profiles.data.current.ID && !restoring && (
            <NoAccount
              saved={!!profiles.data.profiles?.length}
              pending={!!status.data?.AuthURL}
              onResume={() => setLogin({ resume: true })}
            />
          )}
          <AccountList profiles={profiles.data} onAdd={(server) => setLogin({ server })} />
        </>
      )}
      <Button variant="outline" disabled={restoring || !profiles.data} onClick={() => setLogin({})}>
        {restoring ? <Spinner data-icon="inline-start" /> : <UserPlusIcon data-icon="inline-start" />}
        {restoring ? t("settings.account.restoring") : t("settings.account.add")}
      </Button>
      <LoginDrawer target={login} onClose={() => setLogin(undefined)} />
    </SettingsCard>
  )
}

function NoAccount({ saved, pending, onResume }: { saved: boolean; pending: boolean; onResume: () => void }) {
  const { t } = useTranslation()
  return (
    <Alert className="border-primary/30 bg-primary/5">
      <UserRoundXIcon />
      <AlertTitle>{t("settings.account.noneTitle")}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        {pending
          ? t(saved ? "settings.account.nonePendingSaved" : "settings.account.nonePending")
          : t(saved ? "settings.account.noneSaved" : "settings.account.none")}
        {pending && (
          <Button size="sm" onClick={onResume}>
            <LogInIcon data-icon="inline-start" />
            {t("login.resume")}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}
