import type { ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import { RouteError } from "./RouteError.tsx";

/*
 * Three downloads: signing in, the console, and the admin area. Finer splits cost
 * more in requests than they save, and would make moving between pages wait.
 * Import these only here: a static import elsewhere undoes the split.
 */
const auth = () => import("../../features/auth/index.ts");
const pages = () => import("./consolePages.ts");
const admin = () => import("../../features/admin/index.ts");

/** `lazy` for the page that `pick` takes from one of the downloads. */
const page = <M,>(load: () => Promise<M>, pick: (m: M) => ComponentType) => ({
	Component: async () => pick(await load()),
});

export const router = createBrowserRouter([
	{
		ErrorBoundary: RouteError,
		// The page's background shows for the moment its code takes to arrive.
		HydrateFallback: () => null,
		children: [
			{
				path: "/login",
				lazy: {
					element: async () => {
						const { AuthPage } = await auth();
						return <AuthPage mode="login" />;
					},
				},
			},
			{
				path: "/signup",
				lazy: {
					element: async () => {
						const { AuthPage } = await auth();
						return <AuthPage mode="signup" />;
					},
				},
			},
			{
				path: "/forgot-password",
				lazy: page(auth, (m) => m.ForgotPasswordPage),
			},
			{ path: "/set-password", lazy: page(auth, (m) => m.SetPasswordPage) },
			{ path: "/accept-invite", lazy: page(auth, (m) => m.AcceptInvitePage) },
			{ path: "/reset-password", lazy: page(auth, (m) => m.ResetPasswordPage) },
			{ path: "/onboarding", lazy: page(auth, (m) => m.OnboardingPage) },
			{ path: "/auth/callback", lazy: page(auth, (m) => m.OAuthCallbackPage) },
			{ path: "*", element: <Navigate to="/home" replace /> },
			{
				lazy: page(pages, (m) => m.DashboardLayout),
				children: [
					{ index: true, element: <Navigate to="/home" replace /> },
					{ path: "home", lazy: page(pages, (m) => m.HomePage) },
					{ path: "projects", lazy: page(pages, (m) => m.ProjectsPage) },
					{ path: "settings", lazy: page(pages, (m) => m.SettingsPage) },
					{ path: "system", lazy: page(pages, (m) => m.SystemPage) },
					{ path: "testbed", lazy: page(pages, (m) => m.TestbedRedirectPage) },
					{
						path: "admin",
						lazy: page(admin, (m) => m.AdminLayout),
						children: [
							{ index: true, lazy: page(admin, (m) => m.AdminOverviewPage) },
							{
								path: "organizations",
								lazy: page(admin, (m) => m.AdminOrganizationsPage),
							},
							{
								path: "projects",
								lazy: page(admin, (m) => m.AdminProjectsPage),
							},
							{ path: "users", lazy: page(admin, (m) => m.AdminUsersPage) },
							{ path: "logs", lazy: page(admin, (m) => m.AdminLogsPage) },
						],
					},
					{
						path: "projects/:projectId",
						lazy: page(pages, (m) => m.ProjectLayout),
						children: [
							{ index: true, element: <Navigate to="overview" replace /> },
							{ path: "overview", lazy: page(pages, (m) => m.OverviewPage) },
							{
								path: "notifications",
								lazy: page(pages, (m) => m.NotificationsPage),
							},
							{ path: "users", lazy: page(pages, (m) => m.UsersPage) },
							{ path: "testbed", lazy: page(pages, (m) => m.TestbedPage) },
							{ path: "api-keys", lazy: page(pages, (m) => m.ApiKeysPage) },
							{
								path: "settings",
								lazy: page(pages, (m) => m.ProjectSettingsPage),
							},
						],
					},
				],
			},
		],
	},
]);
