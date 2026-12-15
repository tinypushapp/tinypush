// Theme with CSS custom properties on the element, e.g.
//   tinypush-inbox { --tp-accent: #7c3aed; --tp-radius: 12px; }
// or style parts: tinypush-inbox::part(panel) { ... }
export const STYLES = `
:host {
	--tp-font: inherit;
	--tp-fg: #18181b;
	--tp-muted: #71717a;
	--tp-bg: #ffffff;
	--tp-border: #e4e4e7;
	--tp-accent: #2563eb;
	--tp-unread-bg: color-mix(in srgb, var(--tp-accent) 6%, var(--tp-bg));
	--tp-hover-bg: color-mix(in srgb, var(--tp-fg) 5%, transparent);
	--tp-badge-bg: #ef4444;
	--tp-badge-fg: #ffffff;
	--tp-radius: 12px;
	--tp-width: 400px;
	--tp-max-height: 520px;
	--tp-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 16px 40px -8px rgb(0 0 0 / 0.18);
	position: relative;
	display: inline-block;
	font-family: var(--tp-font);
	font-size: 14px;
	font-weight: 400;
	line-height: 1.45;
	text-align: left;
	color: var(--tp-fg);
	-webkit-font-smoothing: antialiased;
}
:host([mode="inline"]) { display: block; }
* { box-sizing: border-box; }
p { margin: 0; }
svg { display: block; flex: none; }
button {
	font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0;
	cursor: pointer; -webkit-tap-highlight-color: transparent;
}
button:disabled { cursor: default; }
button:focus-visible { outline: 2px solid var(--tp-accent); outline-offset: -2px; border-radius: 6px; }

/* Bell */
.trigger {
	position: relative; display: grid; place-items: center; width: 38px; height: 38px;
	border-radius: 50%; color: var(--tp-fg); transition: background 0.15s;
}
.trigger:hover, .trigger[aria-expanded="true"] { background: var(--tp-hover-bg); }
.trigger:focus-visible { border-radius: 50%; outline-offset: 0; }
.badge {
	position: absolute; top: 1px; right: 0; min-width: 18px; height: 18px; padding: 0 5px;
	border-radius: 9px; background: var(--tp-badge-bg); color: var(--tp-badge-fg);
	box-shadow: 0 0 0 2px var(--tp-bg);
	font-size: 11px; font-weight: 600; line-height: 18px; text-align: center;
	font-variant-numeric: tabular-nums;
}

/* Panel */
.panel {
	display: flex; flex-direction: column; width: var(--tp-width); max-width: calc(100vw - 16px);
	max-height: var(--tp-max-height); background: var(--tp-bg); border: 1px solid var(--tp-border);
	border-radius: var(--tp-radius); overflow: hidden;
}
:host(:not([mode="inline"])) .panel {
	position: absolute; top: calc(100% + 8px); right: 0; z-index: 1000; box-shadow: var(--tp-shadow);
	transform-origin: top right;
}
:host([align="left"]) .panel { right: auto; left: 0; transform-origin: top left; }
:host([mode="inline"]) { --tp-max-height: none; }
:host([mode="inline"]) .panel { width: 100%; max-width: none; }
.panel.enter { animation: tp-in 0.16s ease-out; }
@keyframes tp-in { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }

.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px 6px; }
.title { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 15px; font-weight: 600; }
.title-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--tp-muted); flex: none; opacity: 0.6; }
.dot.live { background: #22c55e; opacity: 1; box-shadow: 0 0 0 3px rgb(34 197 94 / 0.18); }
.dot.reconnecting { background: #f59e0b; opacity: 1; }
.mark-all {
	display: inline-flex; align-items: center; gap: 6px; flex: none; padding: 5px 8px; margin-right: -8px;
	border-radius: 6px; font-size: 13px; font-weight: 500; color: var(--tp-accent); transition: background 0.15s;
}
.mark-all:hover:not(:disabled) { background: var(--tp-hover-bg); }
.mark-all:disabled { color: var(--tp-muted); opacity: 0.6; }

.tabs { display: flex; gap: 18px; padding: 0 16px; border-bottom: 1px solid var(--tp-border); }
.tab {
	display: inline-flex; align-items: center; gap: 6px; padding: 8px 0 9px; margin-bottom: -1px;
	font-size: 13px; font-weight: 500; color: var(--tp-muted);
	border-bottom: 2px solid transparent; transition: color 0.15s;
}
.tab:hover { color: var(--tp-fg); }
.tab[aria-selected="true"] { color: var(--tp-fg); border-bottom-color: var(--tp-accent); }
.count {
	min-width: 18px; padding: 0 6px; border-radius: 9px; font-size: 11px; line-height: 17px; text-align: center;
	background: color-mix(in srgb, var(--tp-accent) 12%, transparent); color: var(--tp-accent);
	font-variant-numeric: tabular-nums;
}

/* A change that failed to save (it was rolled back) */
.notice {
	display: flex; align-items: center; gap: 8px; margin: 8px 12px 0; padding: 7px 8px 7px 10px;
	border-radius: 8px; font-size: 13px;
	background: rgb(239 68 68 / 0.08); color: #b91c1c; border: 1px solid rgb(239 68 68 / 0.2);
}
.notice-text { flex: 1; min-width: 0; }
.notice-button { font-weight: 600; padding: 2px 6px; border-radius: 6px; }
.notice-button:hover, .notice-close:hover { background: rgb(239 68 68 / 0.12); }
.notice-close { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; }

/* List */
.list { list-style: none; margin: 0; padding: 0; overflow-y: auto; overscroll-behavior: contain; flex: 1; }
.item { position: relative; border-bottom: 1px solid var(--tp-border); transition: background 0.15s; }
.item:last-child { border-bottom: 0; }
.item.unread { background: var(--tp-unread-bg); }
.item:hover { background: var(--tp-hover-bg); }
.item.unread:hover { background: color-mix(in srgb, var(--tp-fg) 4%, var(--tp-unread-bg)); }
.item-main { display: flex; gap: 10px; width: 100%; padding: 12px 16px 12px 12px; text-align: left; }
.item-main:focus-visible { outline-offset: -3px; border-radius: 8px; }
.unread-dot { width: 8px; height: 8px; margin-top: 7px; border-radius: 50%; flex: none; background: transparent; }
.item.unread .unread-dot { background: var(--tp-accent); }
.item-text { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.item-title, .item-body {
	display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
}
.item-title { -webkit-line-clamp: 2; line-clamp: 2; font-weight: 500; color: var(--tp-fg); }
.item.unread .item-title { font-weight: 600; }
.item-body { -webkit-line-clamp: 3; line-clamp: 3; font-size: 13px; color: var(--tp-muted); white-space: pre-line; }
.item-time { font-size: 12px; color: var(--tp-muted); margin-top: 2px; padding-right: 72px; }
.item.expanded .item-title, .item.expanded .item-body { -webkit-line-clamp: unset; line-clamp: none; }
.item.expanded .item-body { color: var(--tp-fg); opacity: 0.85; }
.item-footer { display: flex; gap: 8px; padding: 0 16px 12px 30px; margin-top: -2px; }
/* With a footer, the actions move up to its line, beside "Open". */
.item.expanded:has(.item-footer) .actions { bottom: 10px; }

/* Row actions sit on the time line, bottom right: shown on hover or keyboard
   focus, always on touch screens. They never cover the text. */
.actions { position: absolute; right: 10px; bottom: 6px; display: flex; gap: 2px; transition: opacity 0.12s; }
@media (hover: hover) {
	.actions { opacity: 0; }
	.item:hover .actions, .item:focus-within .actions { opacity: 1; }
}
.action {
	display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px;
	color: var(--tp-muted); transition: background 0.15s, color 0.15s;
}
.action:hover { background: color-mix(in srgb, var(--tp-fg) 8%, transparent); color: var(--tp-fg); }

.more { padding: 10px 16px 12px; text-align: center; }

/* Buttons in states and "load more" */
.button {
	display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 12px;
	border: 1px solid var(--tp-border); border-radius: 8px; font-size: 13px; font-weight: 500;
	background: var(--tp-bg); transition: background 0.15s;
}
.button:hover:not(:disabled) { background: var(--tp-hover-bg); }
.button:disabled { color: var(--tp-muted); }
.button.primary { background: var(--tp-accent); border-color: var(--tp-accent); color: #fff; }
.button.primary:hover { background: color-mix(in srgb, var(--tp-accent) 88%, #000); }

/* Empty and error */
.state { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 40px 24px 44px; text-align: center; }
.state-icon {
	display: grid; place-items: center; width: 48px; height: 48px; margin-bottom: 8px; border-radius: 50%;
	background: var(--tp-hover-bg); color: var(--tp-muted);
}
.state.error .state-icon { background: rgb(239 68 68 / 0.1); color: #ef4444; }
.state-title { font-weight: 600; }
.state-text { font-size: 13px; color: var(--tp-muted); max-width: 260px; }
.state .button { margin-top: 12px; }

/* Loading */
.skeleton { padding: 4px 0; }
.sk-row { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px 14px 30px; }
.sk-line { display: block; height: 10px; border-radius: 5px; background: var(--tp-hover-bg); animation: tp-pulse 1.2s ease-in-out infinite; }
.w30 { width: 30%; } .w60 { width: 60%; } .w90 { width: 90%; }
@keyframes tp-pulse { 50% { opacity: 0.5; } }

@media (prefers-reduced-motion: reduce) {
	.panel.enter, .sk-line { animation: none; }
}
[hidden] { display: none !important; }
`;
