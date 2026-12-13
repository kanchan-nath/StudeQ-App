/* StudeQ Web Push Service Worker */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "StudeQ Workspace Alert",
    message: "You have a new workspace update.",
    link: "/dashboard",
    type: "system",
    tag: "studeq-alert",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = {
        ...data,
        ...(parsed && typeof parsed === "object" ? parsed : {}),
      };
    } catch {
      try {
        const text = event.data.text();
        if (text) data.message = text;
      } catch {
        // fallback to defaults
      }
    }
  }

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      // Avoid duplicate OS notification when user is actively viewing a visible StudeQ tab
      const hasVisibleClient = windowClients.some(
        (client) => client.focused || client.visibilityState === "visible"
      );
      if (hasVisibleClient) {
        return;
      }

      await self.registration.showNotification(data.title || "StudeQ Alert", {
        body: data.message || "",
        icon: "/favicon.svg",
        badge: "/favicon.svg",
        tag: data.tag || data.id || "studeq-alert",
        renotify: false,
        data: {
          link: data.link || "/dashboard",
          type: data.type || "system",
        },
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetLink = event.notification?.data?.link || "/dashboard";
  const targetUrl = new URL(targetLink, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          await client.focus();
          if ("navigate" in client) {
            await client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
