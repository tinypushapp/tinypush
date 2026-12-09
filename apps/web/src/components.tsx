import { useQuery } from "@tanstack/react-query";
import { getOrganization, me } from "@tinypush/sdk";
import { type ReactNode, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useNavigate } from "react-router";
import { errorMessage, unwrap } from "./api.ts";
import { StatusDot, useSystemHealth } from "./features/system/index.ts";
import { session } from "./session.ts";

export function Layout() {
	const navigate = useNavigate();
	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => unwrap(me()),
		enabled: !!session.get(),
	});
	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => unwrap(getOrganization()),
		enabled: user.isSuccess,
	});
	const health = useSystemHealth();

	if (!session.get()) return <Navigate to="/login" replace />;

	return (
		<div className="app">
			<header className="topbar">
				<Link to="/projects" className="brand" aria-label="tinypush">
					<img
						src="/brand/wordmark-light.svg"
						alt="tinypush"
						height="20"
						className="brand-wordmark"
					/>
				</Link>
				<span className="muted">{org.data?.name}</span>
				<nav>
					<NavLink className="nav-link" to="/projects">
						Projects
					</NavLink>
					<NavLink className="nav-link" to="/settings">
						Settings
					</NavLink>
					<NavLink className="nav-link" to="/system">
						<StatusDot
							status={
								health.error ? "down" : (health.data?.status ?? "unknown")
							}
						/>
						System
					</NavLink>
				</nav>
				<span className="spacer" />
				<span className="muted small">{user.data?.email}</span>
				<button
					type="button"
					className="ghost"
					onClick={() => {
						session.clear();
						navigate("/login");
					}}
				>
					Log out
				</button>
			</header>
			<main className="content">
				{health.data?.worker.status === "down" &&
					health.data.database.status !== "down" && (
						<div className="notice">
							<p>
								<strong>The worker isn't running.</strong> Notifications are
								saved but not delivered live until it starts.{" "}
								<Link to="/system">See System</Link>
							</p>
						</div>
					)}
				<Outlet />
			</main>
		</div>
	);
}

export function ErrorText({ error }: { error: unknown }) {
	if (!error) return null;
	return <p className="error">{errorMessage(error)}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
	return <p className="empty">{children}</p>;
}

export function Time({ value }: { value: string | null | undefined }) {
	if (!value) return <span className="muted">—</span>;
	const d = new Date(value);
	return <time title={d.toISOString()}>{d.toLocaleString()}</time>;
}

export function CopyCode({ value }: { value: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<span className="copy">
			<code>{value}</code>
			<button
				type="button"
				className="ghost small"
				onClick={async () => {
					await navigator.clipboard.writeText(value);
					setCopied(true);
					setTimeout(() => setCopied(false), 1500);
				}}
			>
				{copied ? "Copied" : "Copy"}
			</button>
		</span>
	);
}

/** Reads a form's fields as strings. */
/** A labelled read-only value (a <label> needs a form control). */
export function Field({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="field">
			<span>{label}</span>
			{children}
		</div>
	);
}

export const formValues = (form: HTMLFormElement) =>
	Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]));
