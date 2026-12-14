import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	deletePushSubscription,
	getPushConfig,
	savePushSubscription,
	sendNotification,
} from "@tinypush/sdk";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { connect, unwrap, withFreshToken } from "./api.ts";
import { Bell } from "./Bell.tsx";
import {
	currentPushSubscription,
	onPush,
	type PushMessage,
	pushSupported,
	pushUnsupportedReason,
	registerPush,
	unregisterPush,
} from "./push.ts";
import { clearSession, loadSession, type Session } from "./session.ts";

export function App() {
	const [session, setSession] = useState(loadSession());
	if (!session) return <Connect onConnect={setSession} />;
	return (
		<Shell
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
		mutationFn: ({ apiKey, userId }: { apiKey: string; userId: string }) =>
			connect(apiKey, userId),
		onSuccess: onConnect,
	});

	function onSubmit(e: FormEvent<HTMLFormElement>) {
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
				Acts as one of your end users. Paste a project API key from the
				dashboard and pick any user id. The key is only used to issue an inbox
				token and to send test notifications. In a real app it stays on your
				backend.
			</p>
			<form onSubmit={onSubmit}>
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

function Shell({
	session,
	onDisconnect,
}: {
	session: Session;
	onDisconnect: () => void;
}) {
	return (
		<>
			<header className="appbar">
				<strong>Acme App</strong>
				<span className="spacer" />
				<Bell />
				<span className="avatar" title={session.userId}>
					{session.userId.slice(0, 2).toUpperCase()}
				</span>
			</header>
			<main className="page">
				<section className="hero">
					<h1>Welcome back, {session.userId}</h1>
					<p className="muted">
						This stands in for your product. The bell in the top bar is the
						notification inbox. It updates live over Server-Sent Events (the dot
						in its header is green while connected).
					</p>
				</section>
				<TestPanel session={session} onDisconnect={onDisconnect} />
				<WebPushPanel userId={session.userId} />
			</main>
		</>
	);
}

function TestPanel({
	session,
	onDisconnect,
}: {
	session: Session;
	onDisconnect: () => void;
}) {
	const qc = useQueryClient();
	const send = useMutation({
		mutationFn: (body: { title: string; body: string; category: string }) =>
			unwrap(
				sendNotification({
					body: {
						userIds: [session.userId],
						payload: { title: body.title, body: body.body },
						...(body.category && { category: body.category }),
						webPush: true,
					},
				}),
			),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["inbox"] }),
	});

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const f = e.currentTarget;
		send.mutate({
			title: field(f, "title"),
			body: field(f, "body"),
			category: field(f, "category"),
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
				Sends to <code>{session.userId}</code> through{" "}
				<code>POST /v1/notifications</code> (normally your backend does this).
				You can also send from the dashboard's Users tab.
			</p>
			<form onSubmit={onSubmit}>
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
				<button type="submit" disabled={send.isPending}>
					Send to myself
				</button>
				{send.isSuccess && <span className="muted small">Sent ✓</span>}
				{send.error && (
					<span className="error small">{send.error.message}</span>
				)}
			</form>
		</section>
	);
}

type PushBody = { endpoint: string; keys: { p256dh: string; auth: string } };
/** PushSubscriptionJSON types every field optional; a live subscription has them all. */
const asBody = (sub: PushSubscriptionJSON) => sub as PushBody;
const savePush = (sub: PushSubscriptionJSON) =>
	withFreshToken(() => unwrap(savePushSubscription({ body: asBody(sub) })));

function WebPushPanel({ userId }: { userId: string }) {
	const qc = useQueryClient();
	const [lastPush, setLastPush] = useState<PushMessage | null>(null);
	useEffect(() => onPush(setLastPush), []);

	const config = useQuery({
		queryKey: ["push-config"],
		queryFn: () => withFreshToken(() => unwrap(getPushConfig())),
	});
	const publicKey = config.data?.publicKey;

	const status = useQuery({
		queryKey: ["push-status", userId],
		enabled: config.isSuccess,
		queryFn: async () => {
			const sub = await currentPushSubscription();
			console.log(sub);
			// Re-save on load, so this browser's pushes follow the current user.
			if (sub && publicKey) await savePush(sub);
			return { subscribed: sub !== null };
		},
	});
	const refresh = () => qc.invalidateQueries({ queryKey: ["push-status"] });

	const enable = useMutation({
		mutationFn: async () => {
			if (!publicKey) throw new Error("push config not loaded yet");
			const sub = await registerPush(publicKey);
			if (!sub) throw new Error("notification permission was not granted");
			await savePush(sub);
		},
		onSettled: refresh,
	});
	const disable = useMutation({
		mutationFn: async () => {
			const endpoint = await unregisterPush();
			if (endpoint)
				await withFreshToken(() =>
					unwrap(deletePushSubscription({ body: { endpoint } })),
				);
		},
		onSettled: refresh,
	});
	const error = config.error ?? status.error ?? enable.error ?? disable.error;

	let state: ReactNode;
	const unsupported = pushUnsupportedReason();
	if (unsupported) {
		state = unsupported;
	} else if (Notification.permission === "denied") {
		state =
			"Notifications are blocked for this site. Allow them in the browser's site settings.";
	} else if (status.data?.subscribed) {
		state = (
			<>
				This browser gets push notifications for <code>{userId}</code>, even
				when the tab is closed.
			</>
		);
	} else {
		state =
			"Get system notifications on this device, even when the tab is closed.";
	}

	const busy = enable.isPending || disable.isPending || status.isFetching;
	return (
		<section className="panel">
			<div className="panel-head">
				<h2>Web push</h2>
				{publicKey &&
					pushSupported() &&
					Notification.permission !== "denied" &&
					status.isSuccess &&
					(status.data.subscribed ? (
						<button
							type="button"
							className="ghost"
							disabled={busy}
							onClick={() => disable.mutate()}
						>
							Turn off
						</button>
					) : (
						<button
							type="button"
							disabled={busy}
							onClick={() => enable.mutate()}
						>
							Turn on
						</button>
					))}
			</div>
			<p className="muted small">{state}</p>
			{lastPush && (
				<p className="small">
					Last push: <strong>{lastPush.title}</strong>
					{lastPush.body && <> &middot; {lastPush.body}</>}
				</p>
			)}
			{error && <p className="error small">{error.message}</p>}
		</section>
	);
}
