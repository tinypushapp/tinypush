const TOKEN_KEY = "tinypush.token";
const PROJECT_KEY = "tinypush.projectId";
const SETUP_WIDGET_DISMISSED_KEY = "tinypush.setupWidgetDismissed";
const QUICKSTART_DISMISSED_KEY = "tinypush.quickstartDismissed";

export const session = {
	get: () => localStorage.getItem(TOKEN_KEY),
	set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
	clear: () => {
		localStorage.removeItem(TOKEN_KEY);
		localStorage.removeItem(PROJECT_KEY);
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
};
