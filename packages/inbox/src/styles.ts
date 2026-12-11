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
	--tp-unread-bg: #eff6ff;
	--tp-hover-bg: #f4f4f5;
	--tp-badge-bg: #ef4444;
	--tp-badge-fg: #ffffff;
	--tp-radius: 10px;
	--tp-width: 380px;
	--tp-max-height: 480px;
	--tp-shadow: 0 12px 32px rgb(0 0 0 / 0.12);
	position: relative;
	display: inline-block;
	font-family: var(--tp-font);
	color: var(--tp-fg);
}
:host([mode="inline"]) { display: block; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; }
button:focus-visible { outline: 2px solid var(--tp-accent); outline-offset: 2px; border-radius: 4px; }
.trigger { position: relative; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; }
.trigger:hover { background: var(--tp-hover-bg); }
.badge {
	position: absolute; top: 2px; right: 0; min-width: 18px; height: 18px; padding: 0 5px;
	border-radius: 9px; background: var(--tp-badge-bg); color: var(--tp-badge-fg);
	font-size: 11px; font-weight: 600; line-height: 18px; text-align: center;
}
.panel {
	display: flex; flex-direction: column; width: var(--tp-width); max-width: calc(100vw - 16px);
	max-height: var(--tp-max-height); background: var(--tp-bg); border: 1px solid var(--tp-border);
	border-radius: var(--tp-radius); overflow: hidden;
}
:host(:not([mode="inline"])) .panel { position: absolute; top: calc(100% + 8px); right: 0; z-index: 1000; box-shadow: var(--tp-shadow); }
:host([align="left"]) .panel { right: auto; left: 0; }
:host([mode="inline"]) .panel { width: 100%; }
.head { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px 8px; }
.title { font-weight: 600; display: flex; align-items: center; gap: 8px; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--tp-muted); }
.dot.live { background: #22c55e; }
.dot.reconnecting { background: #f59e0b; }
.link { color: var(--tp-accent); font-size: 13px; }
.link:disabled { color: var(--tp-muted); cursor: default; }
.tabs { display: flex; gap: 16px; padding: 0 14px; border-bottom: 1px solid var(--tp-border); }
.tab { padding: 6px 0; font-size: 13px; color: var(--tp-muted); border-bottom: 2px solid transparent; margin-bottom: -1px; }
.tab[aria-selected="true"] { color: var(--tp-fg); border-bottom-color: var(--tp-fg); }
.list { list-style: none; margin: 0; padding: 0; overflow-y: auto; flex: 1; }
.item { display: flex; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--tp-border); }
.item.unread { background: var(--tp-unread-bg); }
.item-main { flex: 1; min-width: 0; text-align: left; }
.item-title { display: block; font-weight: 500; font-size: 14px; }
.item-body { display: block; font-size: 13px; color: var(--tp-muted); margin-top: 2px; overflow-wrap: anywhere; }
.item-time { display: block; font-size: 12px; color: var(--tp-muted); margin-top: 4px; }
.item-actions { display: flex; flex-direction: column; gap: 4px; align-items: flex-end; }
.action { font-size: 12px; color: var(--tp-muted); }
.action:hover { color: var(--tp-fg); }
.unread-dot { width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: var(--tp-accent); flex: none; }
.state { padding: 32px 14px; text-align: center; color: var(--tp-muted); font-size: 14px; }
.more { padding: 10px; text-align: center; border-top: 1px solid var(--tp-border); }
[hidden] { display: none !important; }
`;
