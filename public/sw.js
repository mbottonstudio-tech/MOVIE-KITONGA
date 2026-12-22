const DEFAULT_ICON = "/logo.png";

function normalizeTargetUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return "/";
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/")) return trimmed;

  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}` || "/";
    }
  } catch {
    // Ignore invalid URLs
  }
  return "/";
}

self.addEventListener("push", (event) => {
  let payload = {
    title: "MOVIE KITONGA",
    body: "Kuna post mpya imewekwa sasa hivi.",
    url: "/",
    icon: DEFAULT_ICON,
    tag: "movie-kitonga-update",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title:
            typeof parsed.title === "string" && parsed.title.trim()
              ? parsed.title.trim()
              : payload.title,
          body:
            typeof parsed.body === "string" && parsed.body.trim()
              ? parsed.body.trim()
              : payload.body,
          url: normalizeTargetUrl(parsed.url),
          icon:
            typeof parsed.icon === "string" && parsed.icon.trim()
              ? parsed.icon.trim()
              : payload.icon,
          tag:
            typeof parsed.tag === "string" && parsed.tag.trim()
              ? parsed.tag.trim()
              : payload.tag,
        };
      }
    } catch {
      const text = event.data.text();
      if (text && text.trim()) {
        payload.body = text.trim();
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.icon,
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = normalizeTargetUrl(event.notification?.data?.url);

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            try {
              if (typeof client.navigate === "function") {
                await client.navigate(targetUrl);
              }
            } catch {
              // Fallback to focus if navigation is blocked
            }
            return client.focus();
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
