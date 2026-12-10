import { createBrowserRouter, Navigate } from "react-router";
import { ApiKeysPage } from "../../features/api-keys/index.ts";
import { AuthPage } from "../../features/auth/index.ts";
import { HomePage } from "../../features/home/index.ts";
import { NotificationsPage } from "../../features/notifications/index.ts";
import {
	ProjectLayout,
	ProjectSettingsPage,
	ProjectsPage,
} from "../../features/projects/index.ts";
import { SettingsPage } from "../../features/settings/index.ts";
import { OverviewPage } from "../../features/stats/index.ts";
import { SystemPage } from "../../features/system/index.ts";
import { UsersPage } from "../../features/users/index.ts";
import { DashboardLayout } from "../layouts/DashboardLayout.tsx";

export const router = createBrowserRouter([
	{ path: "/login", element: <AuthPage mode="login" /> },
	{ path: "/signup", element: <AuthPage mode="signup" /> },
	{
		element: <DashboardLayout />,
		children: [
			{ index: true, element: <Navigate to="/home" replace /> },
			{ path: "home", element: <HomePage /> },
			{ path: "projects", element: <ProjectsPage /> },
			{ path: "settings", element: <SettingsPage /> },
			{ path: "system", element: <SystemPage /> },
			{
				path: "projects/:projectId",
				element: <ProjectLayout />,
				children: [
					{ index: true, element: <Navigate to="overview" replace /> },
					{ path: "overview", element: <OverviewPage /> },
					{ path: "notifications", element: <NotificationsPage /> },
					{ path: "users", element: <UsersPage /> },
					{ path: "api-keys", element: <ApiKeysPage /> },
					{ path: "settings", element: <ProjectSettingsPage /> },
				],
			},
		],
	},
]);
