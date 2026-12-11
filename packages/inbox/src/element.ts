import type {
	InboxCounts,
	InboxItem,
	InboxList,
	InboxStatus,
	TinyPush,
} from "@tinypush/js";
import { BELL_SVG, field, h, safeUrl, timeAgo } from "./dom";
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
 * Set the `client` property to a client from createTinyPush(). Attributes:
 * - mode="popover" | "inline"   (default popover)
 * - category="..."              only show one category
 * - limit="20"                  page size
 * - heading="Notifications"     panel title
 * - align="right" | "left"      popover edge (default right)
 *
 * Events:
 * - tinypush-select (cancelable, detail { item }): a notification was clicked.
 *   Unless you call preventDefault(), the browser follows its payload.url.
 */
export class TinyPushInbox extends HTMLElement {
	static observedAttributes = ["mode", "category", "limit", "heading"];

	#client: TinyPush | null = null;
	#root = this.attachShadow({ mode: "open" });
	#tab: InboxStatus = "inbox";
	#open = false;
	#list: InboxList | null = null;
	#counts: InboxCounts = { unread: 0, unseen: 0 };
	#cleanup: (() => void)[] = [];
	#listCleanup: (() => void) | null = null;

	get client(): TinyPush | null {
		return this.#client;
	}
	set client(value: TinyPush | null) {
		this.#client = value;
		if (this.isConnected) this.#start();
	}

	get #inline() {
		return this.getAttribute("mode") === "inline";
	}

	connectedCallback() {
		this.#start();
	}

	disconnectedCallback() {
		this.#stop();
	}

	attributeChangedCallback() {
		if (this.isConnected && this.#client) this.#start();
	}

	#start() {
		this.#stop();
		const tp = this.#client;
		if (!tp) return this.#render();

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
		if (!this.#client) return;
		const limit = Number(this.getAttribute("limit")) || undefined;
		this.#list = this.#client.inbox.createList({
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
		if (open) {
			this.#openList();
			// Opening the inbox counts as having seen everything in it.
			if (this.#counts.unseen > 0) this.#list?.markAll("seen").catch(() => {});
		} else this.#closeList();
		this.#render();
	}

	#select(item: InboxItem) {
		if (!item.readAt)
			this.#list?.update(item.id, { read: true }).catch(() => {});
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
		const focused = root.activeElement?.getAttribute("data-focus-key");
		root.replaceChildren(h("style", {}, STYLES));

		if (!this.#client) return;

		if (!this.#inline) {
			const { unread } = this.#counts;
			const trigger = h("button", {
				class: "trigger",
				part: "trigger",
				"aria-label": `Notifications, ${unread} unread`,
				"aria-expanded": String(this.#open),
				"data-focus-key": "trigger",
				onClick: () => this.#toggle(),
			});
			trigger.innerHTML = BELL_SVG; // static markup
			if (unread > 0)
				trigger.append(
					h(
						"span",
						{ class: "badge", part: "badge" },
						unread > 99 ? "99+" : String(unread),
					),
				);
			root.append(trigger);
		}
		if (this.#inline || this.#open) root.append(this.#panel());

		if (focused)
			(
				root.querySelector(
					`[data-focus-key="${focused}"]`,
				) as HTMLElement | null
			)?.focus();
	}

	#panel(): HTMLElement {
		const state = this.#list?.getState();
		const status = this.#client?.status ?? "idle";
		const heading = this.getAttribute("heading") ?? "Notifications";

		const head = h(
			"div",
			{ class: "head", part: "header" },
			h(
				"span",
				{ class: "title" },
				heading,
				h("span", { class: `dot ${status}`, title: `Live updates: ${status}` }),
			),
			h(
				"button",
				{
					class: "link",
					"data-focus-key": "mark-all",
					disabled: this.#counts.unread === 0 || this.#tab === "archived",
					onClick: () => this.#list?.markAll("read").catch(() => {}),
				},
				"Mark all as read",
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
							this.#tab = t.id;
							this.#openList();
							this.#render();
						},
					},
					t.label,
				),
			);

		return h(
			"div",
			{ class: "panel", part: "panel", role: "dialog", "aria-label": heading },
			head,
			tabs,
			...this.#body(state),
		);
	}

	#body(state: ReturnType<InboxList["getState"]> | undefined): Node[] {
		if (!state || (state.isLoading && state.items.length === 0))
			return [h("div", { class: "state" }, "Loading…")];
		if (state.error && state.items.length === 0)
			return [
				h(
					"div",
					{ class: "state", part: "error" },
					"Couldn't load notifications. ",
					h(
						"button",
						{ class: "link", onClick: () => this.#list?.reload() },
						"Try again",
					),
				),
			];
		if (state.items.length === 0)
			return [
				h(
					"div",
					{ class: "state", part: "empty" },
					this.#tab === "unread"
						? "You're all caught up."
						: "No notifications yet.",
				),
			];

		const list = h("ul", { class: "list", part: "list" });
		for (const item of state.items) list.append(this.#item(item));
		const nodes: Node[] = [list];
		if (state.nextCursor)
			nodes.push(
				h(
					"div",
					{ class: "more" },
					h(
						"button",
						{
							class: "link",
							disabled: state.isLoadingMore,
							onClick: () => this.#list?.loadMore(),
						},
						state.isLoadingMore ? "Loading…" : "Load more",
					),
				),
			);
		return nodes;
	}

	#item(item: InboxItem): HTMLElement {
		const unread = !item.readAt;
		const archived = !!item.archivedAt;
		const actions = h("div", { class: "item-actions" });
		if (!archived)
			actions.append(
				h(
					"button",
					{
						class: "action",
						onClick: () =>
							this.#list?.update(item.id, { read: unread }).catch(() => {}),
					},
					unread ? "Mark read" : "Mark unread",
				),
			);
		actions.append(
			h(
				"button",
				{
					class: "action",
					onClick: () =>
						this.#list
							?.update(item.id, { archived: !archived })
							.catch(() => {}),
				},
				archived ? "Restore" : "Archive",
			),
		);

		return h(
			"li",
			{ class: unread && !archived ? "item unread" : "item", part: "item" },
			h("span", {
				class: "unread-dot",
				hidden: !unread || archived,
				"aria-hidden": "true",
			}),
			h(
				"button",
				{ class: "item-main", onClick: () => this.#select(item) },
				h(
					"span",
					{ class: "item-title" },
					field(item, "title") || "Notification",
				),
				field(item, "body") &&
					h("span", { class: "item-body" }, field(item, "body")),
				h(
					"time",
					{ class: "item-time", datetime: item.createdAt },
					timeAgo(item.createdAt),
				),
			),
			actions,
		);
	}
}

/** Registers <tinypush-inbox> (or another tag name). Safe to call more than once. */
export function defineInbox(tag = "tinypush-inbox") {
	if (!customElements.get(tag))
		customElements.define(tag, class extends TinyPushInbox {});
}

declare global {
	interface HTMLElementTagNameMap {
		"tinypush-inbox": TinyPushInbox;
	}
}
