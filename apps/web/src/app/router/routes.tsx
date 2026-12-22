import { createBrowserRouter, Navigate } from "react-router";
import {
	AdminLayout,
	AdminLogsPage,
	AdminOrganizationsPage,
	AdminOverviewPage,
	AdminProjectsPage,
	AdminUsersPage,
} from "../../features/admin/index.ts";
import { ApiKeysPage } from "../../features/api-keys/index.ts";
import {
	AcceptInvitePage,
	AuthPage,
	ForgotPasswordPage,
	OAuthCallbackPage,
	OnboardingPage,
	ResetPasswordPage,
	SetPasswordPage,
} from "../../features/auth/index.ts";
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
import {
	TestbedPage,
	TestbedRedirectPage,
} from "../../features/testbed/index.ts";
import { UsersPage } from "../../features/users/index.ts";
import { DashboardLayout } from "../layouts/DashboardLayout.tsx";

export const router = createBrowserRouter([
	{ path: "/login", element: <AuthPage mode="login" /> },
	{ path: "/signup", element: <AuthPage mode="signup" /> },
	{ path: "/forgot-password", element: <ForgotPasswordPage /> },
	{ path: "/set-password", element: <SetPasswordPage /> },
	{ path: "/accept-invite", element: <AcceptInvitePage /> },
	{ path: "/reset-password", element: <ResetPasswordPage /> },
	{ path: "/onboarding", element: <OnboardingPage /> },
	{ path: "/auth/callback", element: <OAuthCallbackPage /> },
	{ path: "*", element: <Navigate to="/home" replace /> },
	{
		element: <DashboardLayout />,
		children: [
			{ index: true, element: <Navigate to="/home" replace /> },
			{ path: "home", element: <HomePage /> },
			{ path: "projects", element: <ProjectsPage /> },
			{ path: "settings", element: <SettingsPage /> },
			{ path: "system", element: <SystemPage /> },
			{ path: "testbed", element: <TestbedRedirectPage /> },
			{
				path: "admin",
				element: <AdminLayout />,
				children: [
					{ index: true, element: <AdminOverviewPage /> },
					{ path: "organizations", element: <AdminOrganizationsPage /> },
					{ path: "projects", element: <AdminProjectsPage /> },
					{ path: "users", element: <AdminUsersPage /> },
					{ path: "logs", element: <AdminLogsPage /> },
				],
			},
			{
				path: "projects/:projectId",
				element: <ProjectLayout />,
				children: [
					{ index: true, element: <Navigate to="overview" replace /> },
					{ path: "overview", element: <OverviewPage /> },
					{ path: "notifications", element: <NotificationsPage /> },
					{ path: "users", element: <UsersPage /> },
					{ path: "testbed", element: <TestbedPage /> },
					{ path: "api-keys", element: <ApiKeysPage /> },
					{ path: "settings", element: <ProjectSettingsPage /> },
				],
			},
		],
	},
]);
