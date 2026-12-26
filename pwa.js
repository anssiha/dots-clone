// Registers the service worker and tells the page when a new version is waiting.

export function registerServiceWorker(onUpdateReady) {
  if (!('serviceWorker' in navigator)) return;

  // The first install also fires controllerchange (clients.claim); only reload
  // when we are replacing a version that was already running.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const announce = (worker) => onUpdateReady(() => worker.postMessage({ type: 'SKIP_WAITING' }));

    if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);

    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) announce(worker);
      });
    });

    // An installed app can stay open for days, so check whenever it is shown again.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update();
    });
    setInterval(() => reg.update(), 60 * 60 * 1000);
  });
}
