import type { NotificationPayload, TinyPush } from "@tinypush/js";
import { createContext, type ReactNode, useContext } from "react";

// React context can't carry a type parameter: the provider stores the client
// untyped and useTinyPush<P>() reads it back as the type the app asks for.
const TinyPushContext = createContext<unknown>(null);

interface TinyPushProviderProps<P> {
	/**
	 * A client from createTinyPush(), one per signed-in user. Create it with
	 * useMemo keyed on the user (or outside render); when it changes, every
	 * hook switches to the new client and its live connection.
	 */
	client: TinyPush<P>;
	children: ReactNode;
}

export function TinyPushProvider<P>({
	client,
	children,
}: TinyPushProviderProps<P>) {
	return (
		<TinyPushContext.Provider value={client}>
			{children}
		</TinyPushContext.Provider>
	);
}

/** The client passed to <TinyPushProvider>, typed with your payload type. */
export function useTinyPush<P = NotificationPayload>(): TinyPush<P> {
	const client = useContext(TinyPushContext);
	if (!client)
		throw new Error("useTinyPush must be used inside <TinyPushProvider>");
	return client as TinyPush<P>;
}
