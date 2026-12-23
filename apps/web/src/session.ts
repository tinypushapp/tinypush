const TOKEN_KEY = "tinypush.token";
const INVITE_KEY = "tinypush.invite";
const PROJECT_KEY = "tinypush.projectId";
const SETUP_WIDGET_DISMISSED_KEY = "tinypush.setupWidgetDismissed";
const QUICKSTART_DISMISSED_KEY = "tinypush.quickstartDismissed";
const SIDEBAR_COLLAPSED_KEY = "tinypush.sidebarCollapsed";

export const session = {
	get: () => localStorage.getItem(TOKEN_KEY),
	set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
	clear: () => {
		localStorage.removeItem(TOKEN_KEY);
		localStorage.removeItem(PROJECT_KEY);
	},
	/** Continues in another organization, dropping everything loaded so far. */
	reopen: (token: string) => {
		session.clear();
		session.set(token);
		window.location.assign("/home");
	},
	/** An invitation opened in this tab, to come back to after logging in. */
	setInvite: (token: string) => sessionStorage.setItem(INVITE_KEY, token),
	takeInvite: () => {
		const token = sessionStorage.getItem(INVITE_KEY);
		sessionStorage.removeItem(INVITE_KEY);
		return token;
	},
	getProjectId: () => localStorage.getItem(PROJECT_KEY),
	setProjectId: (id: string) => localStorage.setItem(PROJECT_KEY, id),
	isQuickstartDismissed: () =>
		localStorage.getItem(QUICKSTART_DISMISSED_KEY) === "1",
	dismissQuickstart: () => localStorage.setItem(QUICKSTART_DISMISSED_KEY, "1"),
	isSetupWidgetDismissed: () =>
		localStorage.getItem(SETUP_WIDGET_DISMISSED_KEY) === "1",
	dismissSetupWidget: () =>
		localStorage.setItem(SETUP_WIDGET_DISMISSED_KEY, "1"),
	isSidebarCollapsed: () => localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1",
	setSidebarCollapsed: (isCollapsed: boolean) =>
		localStorage.setItem(SIDEBAR_COLLAPSED_KEY, isCollapsed ? "1" : "0"),
};
