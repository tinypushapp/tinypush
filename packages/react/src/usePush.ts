import type { PushState } from "@tinypush/js";
import { useCallback, useEffect, useState } from "react";
import { useTinyPush } from "./context";
import { toError } from "./errors";

/**
 * Web push for this browser: its state, plus enable/disable. Call `enable`
 * from a click handler, since browsers only show the permission prompt then.
 */
export function usePush() {
	const tp = useTinyPush();
	const [state, setState] = useState<PushState | null>(null);
	const [isPending, setIsPending] = useState(false);
	const [error, setError] = useState<Error | null>(null);

	const refresh = useCallback(
		() =>
			tp.push.state().then(setState, (e: unknown) => {
				setError(toError(e));
			}),
		[tp],
	);

	useEffect(() => {
		refresh();
	}, [refresh]);

	const run = useCallback(
		async <T>(action: () => Promise<T>): Promise<T | undefined> => {
			setIsPending(true);
			setError(null);
			try {
				return await action();
			} catch (e) {
				setError(toError(e));
				return undefined;
			} finally {
				setIsPending(false);
				await refresh();
			}
		},
		[refresh],
	);

	return {
		/** null while loading. */
		state,
		isSupported: state?.supported ?? false,
		isSubscribed: state?.supported ? state.subscribed : false,
		/** The user blocked notifications; only they can undo it, in browser settings. */
		isDenied: state?.supported ? state.permission === "denied" : false,
		isPending,
		error,
		/** Resolves true once subscribed; false if unsupported, denied or it failed (see `error`). */
		enable: async () => (await run(tp.push.enable)) ?? false,
		disable: () => run(tp.push.disable),
	};
}
