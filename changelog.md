## v1.106.8-r2

Module update on Tailscale v1.106.8.

Upstream notes: https://tailscale.com/changelog#client

### Changes
- Resolve self-hosted servers' names through netd (5d91c9c)
- Log in to Headscale servers, and never freeze the WebUI (45bc84b)

### Patches on top of upstream
- 0000-paths-android-module-socket.patch
- 0001-distro-android.patch
- 0002-fwmark-android.patch
- 0003-router-android-rules.patch
- 0004-dns-android.patch
- 0005-router-android-forward.patch
- 0006-resolver-android-exit-node.patch
- 0007-dns-forwarder-bypass-android.patch
- 0008-dns-android-vpn-passthrough.patch
- 0009-netmon-fib-rule-events.patch
- 0010-hostinfo-android.patch
- 0011-router-android-vpn-ingress.patch
- 0012-dnscache-android.patch
