/** SDK reference pages, rendered from each package's README.md. */
export const SDK_PAGES = [
	{
		slug: "js",
		title: "@tinypush/js",
		description:
			"The browser client: inbox, live updates and opt-in web push. No dependencies, no framework.",
	},
	{
		slug: "react",
		title: "@tinypush/react",
		description:
			"React hooks for the inbox, live counts, toasts and a web push enable/disable button.",
	},
	{
		slug: "inbox",
		title: "@tinypush/inbox",
		description:
			"<tinypush-inbox>: a drop-in notification bell and inbox that works with any framework.",
	},
	{
		slug: "node",
		title: "@tinypush/node",
		description:
			"The server client: send notifications and add the inbox token endpoint in one line.",
	},
] as const;
