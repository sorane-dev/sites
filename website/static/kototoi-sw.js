function threadIdFromPayload(data) {
  if (!data) return null;
  if (data.tag) {
    const m = String(data.tag).match(/^thread-([0-9a-f-]{36})$/i);
    if (m) return m[1];
  }
  const url = data.url;
  if (!url) return null;
  try {
    const u = new URL(url);
    const hash = u.hash.replace(/^#/, '');
    const hm = hash.match(/^thread-([0-9a-f-]{36})$/i);
    if (hm) return hm[1];
    const q = u.searchParams.get('thread');
    if (q && /^[0-9a-f-]{36}$/i.test(q)) return q;
  } catch {
    /* ignore */
  }
  return null;
}

function notifyOpenClients(data) {
  const threadId = threadIdFromPayload(data);
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const client of list) {
      client.postMessage({
        type: 'kototoi-open-thread',
        url: data.url,
        tag: data.tag,
        threadId,
        title: data.title,
        body: data.body,
      });
    }
  });
}

function safeSameOriginUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = new URL(raw, self.location.origin);
    if (parsed.origin !== self.location.origin) return null;
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    data = {};
  }
  const safeUrl = safeSameOriginUrl(data.url);
  const safeData = { ...data, url: safeUrl ?? undefined };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(safeData.title ?? 'kototoi', {
        body: safeData.body ?? '',
        data: { url: safeUrl, tag: safeData.tag },
        tag: safeData.tag,
      }),
      notifyOpenClients(safeData),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = safeSameOriginUrl(event.notification.data?.url);
  const tag = event.notification.data?.tag;
  if (!url) return;
  const threadId = threadIdFromPayload({ url, tag });
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        try {
          const target = new URL(url);
          const current = new URL(client.url);
          if (target.origin === current.origin && target.pathname === current.pathname) {
            client.postMessage({
              type: 'kototoi-open-thread',
              url,
              tag,
              threadId,
            });
            if ('focus' in client) return client.focus();
          }
        } catch {
          /* try next */
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    }),
  );
});