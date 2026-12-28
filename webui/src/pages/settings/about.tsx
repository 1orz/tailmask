import { ExternalLinkIcon } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useAction, usePrefs, useService } from "@/hooks/use-tailscale"
import { ADMIN_URL, PROJECT_URL, api } from "@/lib/api"
import { serverOf, TAILSCALE } from "@/lib/servers"

export function AboutCard() {
  const { t } = useTranslation()
  const service = useService()
  const open = useAction(api.openURL)
  const prefs = usePrefs()
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Logo className="size-12 rounded-xl" />
          <div className="min-w-0">
            <p className="font-heading text-base font-semibold">Tailmask</p>
            <p className="truncate text-sm text-muted-foreground">
              {service.data
                ? `${service.data.moduleVersion} · Tailscale ${service.data.tailscaleVersion}`
                : t("settings.about.title")}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {/* Tailscale's console doesn't manage self-hosted servers. */}
          {serverOf(prefs.data?.ControlURL) === TAILSCALE && (
            <Button variant="outline" onClick={() => open.mutate(ADMIN_URL)}>
              <ExternalLinkIcon data-icon="inline-start" />
              {t("settings.about.admin")}
            </Button>
          )}
          <Button variant="outline" onClick={() => open.mutate(PROJECT_URL)}>
            <ExternalLinkIcon data-icon="inline-start" />
            {t("settings.about.project")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
