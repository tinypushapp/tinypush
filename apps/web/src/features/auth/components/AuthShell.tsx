import type { ReactNode } from "react";
import { AuthBrandPanel } from "./AuthBrandPanel.tsx";
import "../auth.css";

interface AuthShellProps {
	title: string;
	subtitle: string;
	children: ReactNode;
}

/** Two-column frame shared by the sign-in, sign-up and password pages. */
export function AuthShell({ title, subtitle, children }: AuthShellProps) {
	return (
		<div className="tp-auth-shell">
			<AuthBrandPanel />

			<main className="tp-auth-right">
				<div className="tp-auth-form-wrap">
					<div className="tp-auth-mobile-brand">
						<img
							src="/brand/wordmark-light.svg"
							alt="tinypush"
							height="22"
							className="tp-logo-light"
						/>
						<img
							src="/brand/wordmark-dark.svg"
							alt="tinypush"
							height="22"
							className="tp-logo-dark"
						/>
					</div>

					<header className="tp-auth-header">
						<h1>{title}</h1>
						<p>{subtitle}</p>
					</header>

					{children}
				</div>
			</main>
		</div>
	);
}
