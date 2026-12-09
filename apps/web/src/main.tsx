import {
	MutationCache,
	QueryCache,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import { configure } from "@tinypush/sdk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { ApiError } from "./api.ts";
import { Layout } from "./components.tsx";
import { ApiKeys } from "./pages/ApiKeys.tsx";
import { Auth } from "./pages/Auth.tsx";
import { Notifications } from "./pages/Notifications.tsx";
import { Overview } from "./pages/Overview.tsx";
import { ProjectLayout } from "./pages/ProjectLayout.tsx";
import { ProjectSettings } from "./pages/ProjectSettings.tsx";
import { Projects } from "./pages/Projects.tsx";
import { Settings } from "./pages/Settings.tsx";
import { System } from "./pages/System.tsx";
import { Users } from "./pages/Users.tsx";
import { session } from "./session.ts";
import "./styles.css";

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
	defaultOptions: { queries: { retry: false } },
});

const router = createBrowserRouter([
	{ path: "/login", element: <Auth mode="login" /> },
	{ path: "/signup", element: <Auth mode="signup" /> },
	{
		element: <Layout />,
		children: [
			{ index: true, element: <Navigate to="/projects" replace /> },
			{ path: "projects", element: <Projects /> },
			{ path: "settings", element: <Settings /> },
			{ path: "system", element: <System /> },
			{
				path: "projects/:projectId",
				element: <ProjectLayout />,
				children: [
					{ index: true, element: <Navigate to="overview" replace /> },
					{ path: "overview", element: <Overview /> },
					{ path: "users", element: <Users /> },
					{ path: "notifications", element: <Notifications /> },
					{ path: "api-keys", element: <ApiKeys /> },
					{ path: "settings", element: <ProjectSettings /> },
				],
			},
		],
	},
]);

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	</StrictMode>,
);
