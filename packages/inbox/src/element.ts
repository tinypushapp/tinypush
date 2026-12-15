import type {
	InboxCounts,
	InboxItem,
	InboxList,
	InboxStatus,
	ItemUpdate,
	TinyPush,
} from "@tinypush/js";
import { CLIENT_ATTRIBUTES, clientFromAttributes } from "./autoClient";
import { field, h, safeUrl, timeAgo } from "./dom";
import { type IconName, icon } from "./icons";
import { STYLES } from "./styles";

const TABS: { id: InboxStatus; label: string }[] = [
	{ id: "inbox", label: "Inbox" },
	{ id: "unread", label: "Unread" },
	{ id: "archived", label: "Archived" },
];

export interface SelectDetail {
	item: InboxItem;
}

/**
 * <tinypush-inbox>: a bell with an unread badge that opens the inbox, or the
 * inbox on its own with mode="inline".
 *
 * Either set the `client` property to a client from createTinyPush(), or let
 * the element create one from attributes (no script needed):
 * - api-url="https://api.tinypush.app"
 * - token-url="/api/tinypush-token"  your backend endpoint returning a token
 * - token="..."                      or a token you already have
 * - user-id="..."                    optional, see TinyPushConfig.userId
 *
 * Other attributes:
 * - mode="popover" | "inline"   (default popover)
 * - category="..."              only show one category
 * - limit="20"                  page size
 * - heading="Notifications"     panel title
 * - align="right" | "left"      popover edge (default right)
 *
 * Clicking a notification expands it to its full text and marks it read. If
 * its payload has a url, the expanded view has an "Open" button.
 *
 * Events:
 * - tinypush-select (cancelable, detail { item }): "Open" was clicked.
 *   Unless you call preventDefault(), the browser follows its payload.url.
 */
// Importable during server rendering, where HTMLElement doesn't exist; the
// element itself is only ever constructed in a browser.
const Base = (
	typeof HTMLElement === "undefined" ? class {} : HTMLElement
) as typeof HTMLElement;

export class TinyPushInbox extends Base {
	static observedAttributes = [
		"mode",
		"category",
		"limit",
		"heading",
		...CLIENT_ATTRIBUTES,
	];

	#client: TinyPush | null = null;
	/** Built from attributes when no `client` property is set. */
	#ownClient: TinyPush | null = null;
	#root = this.attachShadow({ mode: "open" });
	#tab: InboxStatus = "inbox";
	#open = false;
	#list: InboxList | null = null;
	#counts: InboxCounts = { unread: 0, unseen: 0 };
	#cleanup: (() => void)[] = [];
	#listCleanup: (() => void) | null = null;
	/** Animate the panel only on the render that opens it, not on every re-render. */
	#justOpened = false;
	/** The notification shown in full, if any. */
	#expanded: string | null = null;
	/** The last action that failed, so the user can retry it. */
	#failed: (() => Promise<unknown>) | null = null;

	/** Runs an action (already applied optimistically); on failure, offers a retry. */
	#run(action: () => Promise<unknown> | undefined) {
		const attempt = () => action() ?? Promise.resolve();
		attempt().then(
			() => {
				if (this.#failed) {
					this.#failed = null;
					this.#render();
				}
			},
			() => {
				this.#failed = attempt;
				this.#render();
			},
		);
	}

	get client(): TinyPush | null {
		return this.#client;
	}
	set client(value: TinyPush | null) {
		this.#client = value;
		this.#restart();
	}

	get #inline() {
		return this.getAttribute("mode") === "inline";
	}

	connectedCallback() {
		this.#restart();
	}

	disconnectedCallback() {
		this.#stop();
	}

	attributeChangedCallback(name: string) {
		if (CLIENT_ATTRIBUTES.includes(name)) this.#ownClient = null;
		this.#restart();
	}

	#restartQueued = false;
	/** Restarts once, after the current batch of attribute changes. */
	#restart() {
		if (this.#restartQueued) return;
		this.#restartQueued = true;
		queueMicrotask(() => {
			this.#restartQueued = false;
			if (this.isConnected) this.#start();
		});
	}

	/** The client in use: the `client` property, else one built from attributes. */
	get #tp(): TinyPush | null {
		if (this.#client) return this.#client;
		this.#ownClient ??= clientFromAttributes(this);
		return this.#ownClient;
	}

	#start() {
		this.#stop();
		const tp = this.#tp;
		if (!tp) return this.#render();

		if (tp.counts) this.#counts = tp.counts;
		tp.inbox.counts().then(
			(c) => this.#setCounts(c),
			() => {},
		);
		this.#cleanup.push(
			tp.onCounts((c) => this.#setCounts(c)),
			tp.onStatus(() => this.#render()),
		);
		const onDocClick = (e: MouseEvent) => {
			if (this.#open && !e.composedPath().includes(this)) this.#toggle(false);
		};
		const onKey = (e: KeyboardEvent) => {
			if (this.#open && e.key === "Escape") this.#toggle(false);
		};
		document.addEventListener("mousedown", onDocClick);
		document.addEventListener("keydown", onKey);
		this.#cleanup.push(
			() => document.removeEventListener("mousedown", onDocClick),
			() => document.removeEventListener("keydown", onKey),
		);
		if (this.#inline || this.#open) this.#openList();
		this.#render();
	}

	#stop() {
		for (const fn of this.#cleanup) fn();
		this.#cleanup = [];
		this.#closeList();
	}

	#openList() {
		this.#closeList();
		if (!this.#tp) return;
		const limit = Number(this.getAttribute("limit")) || undefined;
		this.#list = this.#tp.inbox.createList({
			status: this.#tab,
			category: this.getAttribute("category") ?? undefined,
			limit,
		});
		this.#listCleanup = this.#list.subscribe(() => this.#render());
	}

	#closeList() {
		this.#listCleanup?.();
		this.#listCleanup = null;
		this.#list = null;
	}

	#setCounts(c: InboxCounts) {
		this.#counts = c;
		this.#render();
	}

	#toggle(open = !this.#open) {
		if (open === this.#open) return;
		this.#open = open;
		this.#justOpened = open;
		if (open) {
			this.#openList();
			// Opening the inbox counts as having seen everything in it.
			// Silent on failure: bookkeeping the user didn't ask for.
			if (this.#counts.unseen > 0) this.#list?.markAll("seen").catch(() => {});
		} else this.#closeList();
		this.#render();
	}

	/** Expands or collapses a notification; expanding marks it read. */
	#toggleItem(item: InboxItem) {
		this.#expanded = this.#expanded === item.id ? null : item.id;
		if (this.#expanded && !item.readAt && !item.archivedAt)
			this.#run(() => this.#list?.update(item.id, { read: true }));
		this.#render();
	}

	/** "Open": lets the page route it (tinypush-select), else follows payload.url. */
	#select(item: InboxItem) {
		const event = new CustomEvent<SelectDetail>("tinypush-select", {
			detail: { item },
			bubbles: true,
			composed: true,
			cancelable: true,
		});
		const url = safeUrl(item);
		if (this.dispatchEvent(event) && url) location.assign(url);
	}

	#render() {
		const root = this.#root;
		// Everything is rebuilt below, so carry focus and scroll position over.
		const focused = root.activeElement?.getAttribute("data-focus-key");
		const scrollTop = root.querySelector(".list")?.scrollTop ?? 0;
		root.replaceChildren(h("style", {}, STYLES));

		if (!this.#tp) return;

		if (!this.#inline) {
			const { unread } = this.#counts;
			root.append(
				h(
					"button",
					{
						class: "trigger",
						part: "trigger",
						"aria-label": `Notifications, ${unread} unread`,
						"aria-expanded": String(this.#open),
						"data-focus-key": "trigger",
						onClick: () => this.#toggle(),
					},
					icon("bell", 20),
					unread > 0 &&
						h(
							"span",
							{ class: "badge", part: "badge" },
							unread > 99 ? "99+" : String(unread),
						),
				),
			);
		}
		if (this.#inline || this.#open) root.append(this.#panel());
		this.#justOpened = false;

		const list = root.querySelector(".list");
		if (list) list.scrollTop = scrollTop;
		if (focused)
			root.querySelector<HTMLElement>(`[data-focus-key="${focused}"]`)?.focus();
	}

	#panel(): HTMLElement {
		const state = this.#list?.getState();
		const status = this.#tp?.status ?? "idle";
		const heading = this.getAttribute("heading") ?? "Notifications";
		const { unread } = this.#counts;

		const head = h(
			"div",
			{ class: "head", part: "header" },
			h(
				"span",
				{ class: "title" },
				h("span", { class: "title-text" }, heading),
				h("span", {
					class: `dot ${status}`,
					title: status === "live" ? "Live" : `Live updates: ${status}`,
				}),
			),
			h(
				"button",
				{
					class: "mark-all",
					"data-focus-key": "mark-all",
					disabled: unread === 0 || this.#tab === "archived",
					onClick: () => this.#run(() => this.#list?.markAll("read")),
				},
				icon("checkAll", 15),
				"Mark all read",
			),
		);

		const tabs = h("div", { class: "tabs", role: "tablist" });
		for (const t of TABS)
			tabs.append(
				h(
					"button",
					{
						class: "tab",
						role: "tab",
						"aria-selected": String(t.id === this.#tab),
						"data-focus-key": `tab-${t.id}`,
						onClick: () => {
							if (t.id === this.#tab) return;
							this.#tab = t.id;
							this.#expanded = null;
							this.#failed = null;
							this.#openList();
							this.#render();
						},
					},
					t.label,
					t.id === "unread" &&
						unread > 0 &&
						h("span", { class: "count" }, unread > 99 ? "99+" : String(unread)),
				),
			);

		return h(
			"div",
			{
				class: this.#justOpened ? "panel enter" : "panel",
				part: "panel",
				role: "dialog",
				"aria-label": heading,
			},
			head,
			tabs,
			this.#failed && this.#failedBar(),
			...this.#body(state),
		);
	}

	#failedBar(): HTMLElement {
		return h(
			"div",
			{ class: "notice", role: "alert", part: "notice" },
			icon("alert", 15),
			h("span", { class: "notice-text" }, "Couldn't save that change."),
			h(
				"button",
				{
					class: "notice-button",
					"data-focus-key": "retry-action",
					onClick: () => {
						const retry = this.#failed;
						this.#failed = null;
						this.#render();
						if (retry) this.#run(retry);
					},
				},
				"Retry",
			),
			h(
				"button",
				{
					class: "notice-close",
					"aria-label": "Dismiss",
					title: "Dismiss",
					onClick: () => {
						this.#failed = null;
						this.#render();
					},
				},
				icon("close", 14),
			),
		);
	}

	/** A centered message with an icon, for empty and error states. */
	#message(
		part: string,
		name: IconName,
		title: string,
		text: string,
		...extra: Node[]
	): HTMLElement {
		return h(
			"div",
			{ class: `state ${part}`, part },
			h("span", { class: "state-icon" }, icon(name, 22)),
			h("p", { class: "state-title" }, title),
			h("p", { class: "state-text" }, text),
			...extra,
		);
	}

	#body(state: ReturnType<InboxList["getState"]> | undefined): Node[] {
		if (!state || (state.isLoading && state.items.length === 0)) {
			const skeleton = h("div", {
				class: "skeleton",
				"aria-busy": "true",
				"aria-label": "Loading notifications",
			});
			for (let i = 0; i < 3; i++)
				skeleton.append(
					h(
						"div",
						{ class: "sk-row" },
						h("span", { class: "sk-line w60" }),
						h("span", { class: "sk-line w90" }),
						h("span", { class: "sk-line w30" }),
					),
				);
			return [skeleton];
		}
		if (state.error && state.items.length === 0)
			return [
				this.#message(
					"error",
					"alert",
					"Couldn't load notifications",
					"Check your connection and try again.",
					h(
						"button",
						{
							class: "button",
							"data-focus-key": "retry",
							onClick: () => this.#list?.reload(),
						},
						icon("refresh", 14),
						"Try again",
					),
				),
			];
		if (state.items.length === 0)
			return [
				this.#tab === "unread"
					? this.#message(
							"empty",
							"party",
							"You're all caught up",
							"Nothing unread right now.",
						)
					: this.#tab === "archived"
						? this.#message(
								"empty",
								"archive",
								"No archived notifications",
								"Notifications you archive end up here.",
							)
						: this.#message(
								"empty",
								"inbox",
								"No notifications yet",
								"When something happens, you'll see it here.",
							),
			];

		const list = h("ul", { class: "list", part: "list" });
		for (const item of state.items) list.append(this.#item(item));
		if (state.nextCursor)
			list.append(
				h(
					"li",
					{ class: "more" },
					h(
						"button",
						{
							class: "button",
							"data-focus-key": "more",
							disabled: state.isLoadingMore,
							onClick: () => this.#list?.loadMore(),
						},
						state.isLoadingMore ? "Loading…" : "Load more",
						!state.isLoadingMore && icon("chevronDown", 14),
					),
				),
			);
		return [list];
	}

	#action(
		key: string,
		label: string,
		name: IconName,
		onClick: () => void,
	): HTMLElement {
		return h(
			"button",
			{
				class: "action",
				"aria-label": label,
				title: label,
				"data-focus-key": key,
				onClick,
			},
			icon(name, 15),
		);
	}

	#item(item: InboxItem): HTMLElement {
		const unread = !item.readAt && !item.archivedAt;
		const archived = !!item.archivedAt;
		const title = field(item, "title") || "Notification";
		const body = field(item, "body");
		const expanded = this.#expanded === item.id;
		const url = safeUrl(item);
		const update = (changes: ItemUpdate) =>
			this.#run(() => this.#list?.update(item.id, changes));

		const actions = h("div", { class: "actions" });
		if (!archived)
			actions.append(
				unread
					? this.#action(`read-${item.id}`, "Mark as read", "check", () =>
							update({ read: true }),
						)
					: this.#action(`read-${item.id}`, "Mark as unread", "mail", () =>
							update({ read: false }),
						),
			);
		actions.append(
			archived
				? this.#action(`archive-${item.id}`, "Restore", "restore", () =>
						update({ archived: false }),
					)
				: this.#action(`archive-${item.id}`, "Archive", "archive", () =>
						update({ archived: true }),
					),
		);

		const classes = ["item", unread && "unread", expanded && "expanded"];
		return h(
			"li",
			{ class: classes.filter(Boolean).join(" "), part: "item" },
			h(
				"button",
				{
					class: "item-main",
					"data-focus-key": `item-${item.id}`,
					"aria-expanded": String(expanded),
					"aria-label": `${unread ? "Unread: " : ""}${title}`,
					onClick: () => this.#toggleItem(item),
				},
				h("span", { class: "unread-dot", "aria-hidden": "true" }),
				h(
					"span",
					{ class: "item-text" },
					h("span", { class: "item-title" }, title),
					body && h("span", { class: "item-body" }, body),
					h(
						"time",
						{
							class: "item-time",
							datetime: item.createdAt,
							title: new Date(item.createdAt).toLocaleString(),
						},
						timeAgo(item.createdAt),
					),
				),
			),
			expanded &&
				url &&
				h(
					"div",
					{ class: "item-footer" },
					h(
						"button",
						{
							class: "button primary",
							"data-focus-key": `open-${item.id}`,
							onClick: () => this.#select(item),
						},
						"Open",
						icon("external", 14),
					),
				),
			actions,
		);
	}
}

/** Registers <tinypush-inbox> (or another tag name). Safe to call more than once. */
export function defineInbox(tag = "tinypush-inbox") {
	if (typeof customElements !== "undefined" && !customElements.get(tag))
		customElements.define(tag, class extends TinyPushInbox {});
}

declare global {
	interface HTMLElementTagNameMap {
		"tinypush-inbox": TinyPushInbox;
	}
}
