const reloadKey = "ojt:chunk-reload";

export function isChunkLoadError(error: unknown) {
  return error instanceof Error &&
    /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css/i.test(error.message);
}

export function registerChunkRecovery(entryUrl: string) {
  window.addEventListener("vite:preloadError", (event: Event & { payload?: unknown }) => {
    if (!isChunkLoadError(event.payload) || !navigator.onLine) return;

    try {
      // The entry URL includes the build hash and sessionStorage survives a reload.
      if (sessionStorage.getItem(reloadKey) === entryUrl) return;
      sessionStorage.setItem(reloadKey, entryUrl);
    } catch {
      // Without storage, let the route boundary offer a manual retry.
      return;
    }

    window.location.reload();
  });
}
