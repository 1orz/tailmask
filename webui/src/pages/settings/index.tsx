import { Frozen } from "@/components/require-service"
import { usePrefs, useService, useServiceOp, useStatus } from "@/hooks/use-tailscale"
import { cn } from "@/lib/utils"
import { AboutCard } from "@/pages/settings/about"
import { AccountCard } from "@/pages/settings/account"
import { AdvertiseCard } from "@/pages/settings/advertise"
import { AppearanceCard } from "@/pages/settings/appearance"
import { DeviceNameCard } from "@/pages/settings/device-name"
import { ExitNodeCard } from "@/pages/settings/exit-node"
import { NetworkCard } from "@/pages/settings/network"
import { ServiceCard } from "@/pages/settings/service"

export function SettingsPage() {
  const service = useService()
  const status = useStatus()
  const prefs = usePrefs()
  const op = useServiceOp()
  // During a start, stop or restart the daemon briefly isn't running; keep
  // its cards, frozen with their last values, instead of letting the page
  // collapse and come back.
  const running = service.data?.running || op !== undefined
  const loggedIn = running && status.data?.BackendState !== "NeedsLogin"

  return (
    <div className="flex flex-col gap-4">
      {loggedIn && status.data && prefs.data && (
        <Frozen frozen={op !== undefined}>
          <div className="flex flex-col gap-4">
            <ExitNodeCard status={status.data} prefs={prefs.data} />
            <AdvertiseCard prefs={prefs.data} />
            <NetworkCard prefs={prefs.data} />
            <DeviceNameCard status={status.data} prefs={prefs.data} />
          </div>
        </Frozen>
      )}
      <ServiceCard running={running} />
      <AppearanceCard />
      {/* Kept while running, not just logged in: adding an account passes
          through NeedsLogin, and its login drawer lives here. Logged out, it
          is what matters most, so it goes first; moving it with CSS keeps
          that drawer open. */}
      {running && (
        <div className={cn(!loggedIn && "order-first")}>
          <Frozen frozen={op !== undefined}>
            <AccountCard />
          </Frozen>
        </div>
      )}
      <AboutCard />
    </div>
  )
}
