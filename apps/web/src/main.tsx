import {
	MutationCache,
	QueryCache,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import { configure } from "@tinypush/sdk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { ApiError } from "./api.ts";
import { router } from "./app/router/routes.tsx";
import "./components/shared/shared.css";
import "./fonts.css";
import { reloadOnStaleBuild } from "./lib/reloadOnStaleBuild.ts";
import { session } from "./session.ts";
import "./styles.css";

reloadOnStaleBuild(() => {
	const { location } = router.state.navigation;
	return location && location.pathname + location.search + location.hash;
});
configure({ baseUrl: import.meta.env.VITE_API_URL ?? "", token: session.get });

// Any 401 means the token is gone or expired: drop it and go to login.
const onError = (e: unknown) => {
	if (e instanceof ApiError && e.status === 401 && session.get()) {
		session.clear();
		window.location.assign("/login");
	}
};

const queryClient = new QueryClient({
	queryCache: new QueryCache({ onError }),
	mutationCache: new MutationCache({ onError }),
	defaultOptions: {
		queries: {
			// Serve cached data instantly on navigation; refresh in the background.
			staleTime: 30_000,
			gcTime: 10 * 60_000,
			// Retry network blips and 5xx once; client errors won't change on retry.
			retry: (count, e) =>
				count < 1 &&
				!(e instanceof ApiError && e.status >= 400 && e.status < 500),
		},
	},
});

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");

createRoot(root).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	</StrictMode>,
);
