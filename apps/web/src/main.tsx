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
import { DashboardLayout } from "./app/layouts/DashboardLayout.tsx";
import { AuthPage } from "./features/auth/index.ts";
import { HomePage } from "./features/home/index.ts";
import { SystemPage } from "./features/system/index.ts";
import { ApiKeys } from "./pages/ApiKeys.tsx";
import { Notifications } from "./pages/Notifications.tsx";
import { Overview } from "./pages/Overview.tsx";
import { ProjectLayout } from "./pages/ProjectLayout.tsx";
import { ProjectSettings } from "./pages/ProjectSettings.tsx";
import { Projects } from "./pages/Projects.tsx";
import { Settings } from "./pages/Settings.tsx";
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
	{ path: "/login", element: <AuthPage mode="login" /> },
	{ path: "/signup", element: <AuthPage mode="signup" /> },
	{
		element: <DashboardLayout />,
		children: [
			{ index: true, element: <Navigate to="/home" replace /> },
			{ path: "home", element: <HomePage /> },
			{ path: "projects", element: <Projects /> },
			{ path: "settings", element: <Settings /> },
			{ path: "system", element: <SystemPage /> },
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
