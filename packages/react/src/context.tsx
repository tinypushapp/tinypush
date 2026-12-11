import type { TinyPush } from "@tinypush/js";
import { createContext, type ReactNode, useContext } from "react";

const TinyPushContext = createContext<TinyPush | null>(null);

interface TinyPushProviderProps {
	/** A client from createTinyPush(). Create it once, outside render. */
	client: TinyPush;
	children: ReactNode;
}

export function TinyPushProvider({ client, children }: TinyPushProviderProps) {
	return (
		<TinyPushContext.Provider value={client}>
			{children}
		</TinyPushContext.Provider>
	);
}

/** The client passed to <TinyPushProvider>. */
export function useTinyPush(): TinyPush {
	const client = useContext(TinyPushContext);
	if (!client)
		throw new Error("useTinyPush must be used inside <TinyPushProvider>");
	return client;
}
