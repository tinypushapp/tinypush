import { useMutation } from "@tanstack/react-query";
import { createTinyPush } from "@tinypush/js";
import {
	Inbox,
	type PushMessage,
	TinyPushProvider,
	type Toast,
	useConnectionStatus,
	useInboxCounts,
	useNotificationEvents,
	usePush,
	useTinyPush,
	useToastEvents,
} from "@tinypush/react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
	API_URL,
	broadcastToast,
	connect,
	issueToken,
	sendTest,
} from "./api.ts";
import { clearSession, loadSession, type Session } from "./session.ts";

export function App() {
	const [session, setSession] = useState(loadSession());
	if (!session) return <Connect onConnect={setSession} />;
	return (
		<Demo
			// A new user gets a fresh client (and live connection).
			key={`${session.apiKey}:${session.userId}`}
			session={session}
			onDisconnect={() => {
				clearSession();
				setSession(null);
			}}
		/>
	);
}

const field = (form: HTMLFormElement, name: string) =>
	String(new FormData(form).get(name) ?? "").trim();

function Connect({ onConnect }: { onConnect: (s: Session) => void }) {
	const login = useMutation({
		mutationFn: ({ apiKey, userId }: Session) => connect(apiKey, userId),
		onSuccess: onConnect,
	});

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		login.mutate({
			apiKey: field(e.currentTarget, "apiKey"),
			userId: field(e.currentTarget, "userId"),
		});
	}

	return (
		<main className="connect">
			<h1>tinypush client demo</h1>
			<p className="muted">
				Acts as one of your end users, using <code>@tinypush/react</code>. Paste
				a project API key from the dashboard and pick any user id. The key is
				only used to issue inbox tokens and send test notifications. In a real
				app it stays on your backend.
			</p>
			<form onSubmit={handleSubmit}>
				<label>
					Project API key
					<input
						name="apiKey"
						placeholder="tp_..."
						required
						autoComplete="off"
					/>
				</label>
				<label>
					User id
					<input name="userId" defaultValue="user_1" required />
				</label>
				{login.error && (
					<p className="error">Could not connect: {login.error.message}</p>
				)}
				<button type="submit" disabled={login.isPending}>
					Connect
				</button>
			</form>
		</main>
	);
}

function Demo({
	session,
	onDisconnect,
}: {
	session: Session;
	onDisconnect: () => void;
}) {
	// Exactly what an app does: one client, with a getToken that calls your
	// backend. It is called again whenever a token expires.
	const client = useMemo(
		() =>
			createTinyPush({
				apiUrl: API_URL,
				getToken: () => issueToken(session.apiKey, session.userId),
				userId: session.userId,
				serviceWorkerUrl: "/tinypush-sw.js",
			}),
		[session.apiKey, session.userId],
	);

	return (
		<TinyPushProvider client={client}>
			<header className="appbar">
				<strong>Acme App</strong>
				<span className="spacer" />
				<Inbox />
				<span className="avatar" title={session.userId}>
					{session.userId.slice(0, 2).toUpperCase()}
				</span>
			</header>
			<main className="page">
				<section className="hero">
					<h1>Welcome back, {session.userId}</h1>
					<p className="muted">
						This stands in for your product. The bell is{" "}
						<code>&lt;Inbox /&gt;</code> from <code>@tinypush/react</code>. Send
						yourself a notification below and watch it arrive live.
					</p>
					<LiveStatus />
				</section>
				<TestPanel userId={session.userId} onDisconnect={onDisconnect} />
				<WebPushPanel userId={session.userId} />
			</main>
			<Toasts />
		</TinyPushProvider>
	);
}

/** useConnectionStatus + useInboxCounts, as you'd use them in your own UI. */
function LiveStatus() {
	const status = useConnectionStatus();
	const { unread, unseen, error } = useInboxCounts();
	return (
		<p className="small muted">
			<span className={`status ${status}`} />
			Live connection: {status} · {unread} unread · {unseen} unseen
			{error && <span className="error"> · counts failed to load</span>}
		</p>
	);
}

function TestPanel({
	userId,
	onDisconnect,
}: {
	userId: string;
	onDisconnect: () => void;
}) {
	const formRef = useRef<HTMLFormElement>(null);
	const send = useMutation({ mutationFn: sendTest });
	const toast = useMutation({
		mutationFn: (form: HTMLFormElement) =>
			broadcastToast(field(form, "title"), field(form, "body")),
	});

	const handleToast = () => {
		if (formRef.current?.reportValidity()) toast.mutate(formRef.current);
	};

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const f = e.currentTarget;
		send.mutate({
			userId,
			title: field(f, "title"),
			body: field(f, "body"),
			category: field(f, "category"),
			url: field(f, "url"),
		});
	}

	return (
		<section className="panel">
			<div className="panel-head">
				<h2>Test panel</h2>
				<button type="button" className="ghost" onClick={onDisconnect}>
					Switch user
				</button>
			</div>
			<p className="muted small">
				Sends to <code>{userId}</code> through{" "}
				<code>POST /v1/notifications</code> (normally your backend does this).
				Add a URL to get an <strong>Open</strong> button when the notification
				is expanded. <strong>Toast everyone online</strong> broadcasts the title
				and body: it pops up for connected users but never lands in the inbox.
			</p>
			<form ref={formRef} onSubmit={handleSubmit}>
				<input
					name="title"
					placeholder="Title"
					defaultValue="New comment on your post"
					required
				/>
				<input
					name="body"
					placeholder="Body"
					defaultValue="Sam: looks great!"
				/>
				<input
					name="category"
					placeholder="Category (optional)"
					defaultValue="comment"
				/>
				<input name="url" placeholder="URL (optional)" type="url" />
				<button type="submit" disabled={send.isPending}>
					Send to myself
				</button>
				<button
					type="button"
					className="ghost"
					disabled={toast.isPending}
					onClick={handleToast}
				>
					Toast everyone online
				</button>
				{send.isSuccess && <span className="muted small">Sent ✓</span>}
				{send.error && (
					<span className="error small">{send.error.message}</span>
				)}
				{toast.error && (
					<span className="error small">{toast.error.message}</span>
				)}
			</form>
		</section>
	);
}

/** Pop-ups for live notifications and for toasts, which exist only here. */
function Toasts() {
	const [toasts, setToasts] = useState<Toast[]>([]);
	const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

	useEffect(() => {
		const pending = timers.current;
		return () => {
			for (const t of pending) clearTimeout(t);
		};
	}, []);

	const show = (item: Toast) => {
		setToasts((list) => [item, ...list].slice(0, 3));
		const timer = setTimeout(() => {
			timers.current.delete(timer);
			setToasts((list) => list.filter((t) => t.id !== item.id));
		}, 5000);
		timers.current.add(timer);
	};
	useNotificationEvents(show);
	useToastEvents(show);

	const handleDismiss = (id: string) =>
		setToasts((list) => list.filter((t) => t.id !== id));

	return (
		<div className="toasts" aria-live="polite">
			{toasts.map((item) => (
				<button
					key={item.id}
					type="button"
					className="toast"
					onClick={() => handleDismiss(item.id)}
				>
					<strong>{item.payload.title ?? "New notification"}</strong>
					{item.payload.body && <span>{item.payload.body}</span>}
				</button>
			))}
		</div>
	);
}

function WebPushPanel({ userId }: { userId: string }) {
	const tp = useTinyPush();
	const push = usePush();
	const [lastPush, setLastPush] = useState<PushMessage | null>(null);
	useEffect(() => tp.push.onMessage(setLastPush), [tp]);

	let description: string;
	if (!push.state) description = "Checking…";
	else if (!push.state.supported) description = push.state.reason;
	else if (push.isDenied)
		description =
			"Notifications are blocked for this site. Allow them in the browser's site settings.";
	else if (push.isSubscribed)
		description = `This browser gets push notifications for ${userId}, even when the tab is closed.`;
	else
		description =
			"Get system notifications on this device, even when the tab is closed.";

	const canToggle = push.isSupported && !push.isDenied;
	return (
		<section className="panel">
			<div className="panel-head">
				<h2>Web push</h2>
				{canToggle &&
					(push.isSubscribed ? (
						<button
							type="button"
							className="ghost"
							disabled={push.isPending}
							onClick={push.disable}
						>
							Turn off
						</button>
					) : (
						<button
							type="button"
							disabled={push.isPending}
							onClick={push.enable}
						>
							Turn on
						</button>
					))}
			</div>
			<p className="muted small">
				<code>usePush()</code>. {description}
			</p>
			{lastPush && (
				<p className="small">
					Last push: <strong>{lastPush.title}</strong>
					{lastPush.body && <> &middot; {lastPush.body}</>}
				</p>
			)}
			{push.error && <p className="error small">{push.error.message}</p>}
		</section>
	);
}
