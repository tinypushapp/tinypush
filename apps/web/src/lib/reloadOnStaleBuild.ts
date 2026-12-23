const RELOADED_AT_KEY = "tinypush.reloadedAt";
const MIN_INTERVAL_MS = 60_000;

/**
 * A deploy replaces the page chunks, so a tab opened before it can ask for one
 * that is gone. Loading the page afresh picks up the new build. At most once a
 * minute, so a chunk that is really missing shows the error page, not a loop.
 *
 * `getTarget` gives the path being opened, if any: the address bar still shows
 * the page being left.
 */
export function reloadOnStaleBuild(getTarget: () => string | undefined) {
	window.addEventListener("vite:preloadError", () => {
		const last = Number(sessionStorage.getItem(RELOADED_AT_KEY));
		if (!navigator.onLine || Date.now() - last < MIN_INTERVAL_MS) return;
		sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
		const target = getTarget();
		if (target) window.location.assign(target);
		else window.location.reload();
	});
}
