import { sendNotification } from "@tinypush/sdk";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { connect, unwrap } from "./api.ts";
import { Bell } from "./Bell.tsx";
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
						placeholder="nk_..."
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
