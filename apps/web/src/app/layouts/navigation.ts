import type { IconName } from "../../components/shared/index.ts";
import { API_REFERENCE_URL, INTEGRATION_DOCS_URL } from "../../lib/config.ts";

interface NavItem {
	label: string;
	icon: IconName;
	to: string;
	/** Active only on this exact path, not the ones below it. */
	end?: boolean;
}

export const WORKSPACE_NAV: NavItem[] = [
	{ label: "Home", icon: "home", to: "/home" },
	{ label: "Projects", icon: "projects", to: "/projects", end: true },
];

export const ORGANIZATION_NAV: NavItem[] = [
	{ label: "Organization", icon: "building", to: "/settings" },
	{ label: "System health", icon: "activity", to: "/system" },
];

export const PLATFORM_NAV: NavItem[] = [
	{ label: "Admin console", icon: "shield", to: "/admin", end: true },
	{ label: "Logs", icon: "terminal", to: "/admin/logs" },
];

/** Pages of one project; `to` is relative to /projects/:projectId. */
export const PROJECT_NAV: NavItem[] = [
	{ label: "Overview", icon: "overview", to: "overview" },
	{ label: "Notifications", icon: "bell", to: "notifications" },
	{ label: "Users", icon: "users", to: "users" },
	{ label: "Live testbed", icon: "play", to: "testbed" },
	{ label: "API keys", icon: "key", to: "api-keys" },
	{ label: "Project settings", icon: "sliders", to: "settings" },
];

export const DOC_LINKS: { label: string; icon: IconName; href: string }[] = [
	{ label: "Integration docs", icon: "doc", href: INTEGRATION_DOCS_URL },
	{ label: "API reference", icon: "external", href: API_REFERENCE_URL },
];
