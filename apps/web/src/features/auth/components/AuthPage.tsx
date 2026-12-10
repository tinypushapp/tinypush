import { type FormEvent, useState } from "react";
import { Link, Navigate } from "react-router";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { session } from "../../../session.ts";
import { type AuthMode, useAuthMutation } from "../hooks/useAuthMutation.ts";
import { AuthBrandPanel } from "./AuthBrandPanel.tsx";
import { SocialAuthButtons } from "./SocialAuthButtons.tsx";
import "../auth.css";

interface AuthPageProps {
	mode: AuthMode;
}

export function AuthPage({ mode }: AuthPageProps) {
	const [socialNotice, setSocialNotice] = useState<string | null>(null);
	const submit = useAuthMutation(mode);

	if (session.get()) return <Navigate to="/home" replace />;

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setSocialNotice(null);
		submit.mutate(readFormValues(e.currentTarget));
	}

	function handleSocialClick(provider: "Google" | "GitHub") {
		setSocialNotice(
			`${provider} sign-in is coming soon — please use email and password below.`,
		);
	}

	const isLogin = mode === "login";

	return (
		<div className="tp-auth-shell">
			<AuthBrandPanel />

			<main className="tp-auth-right">
				<div className="tp-auth-form-wrap">
					<div className="tp-auth-mobile-brand">
						<img src="/brand/wordmark-light.svg" alt="tinypush" height="22" />
					</div>

					<header className="tp-auth-header">
						<h1>{isLogin ? "Welcome back" : "Create your account"}</h1>
						<p>
							{isLogin
								? "Sign in to your tinypush dashboard."
								: "Start sending real-time in-app notifications."}
						</p>
					</header>

					<SocialAuthButtons onProviderClick={handleSocialClick} />

					{socialNotice && (
						<p className="tp-auth-notice" role="status">
							{socialNotice}
						</p>
					)}

					<div className="tp-auth-divider" aria-hidden="true">
						<span>or continue with email</span>
					</div>

					<form className="tp-auth-form" onSubmit={handleSubmit}>
						{!isLogin && (
							<label className="tp-field">
								<span>Organization name</span>
								<input
									name="organizationName"
									placeholder="Acme Inc."
									required
									maxLength={100}
								/>
							</label>
						)}

						<label className="tp-field">
							<span>Email</span>
							<input
								name="email"
								type="email"
								placeholder="you@company.com"
								autoComplete="email"
								required
							/>
						</label>

						<label className="tp-field">
							<span>Password</span>
							<input
								name="password"
								type="password"
								placeholder="••••••••"
								autoComplete={isLogin ? "current-password" : "new-password"}
								minLength={8}
								required
							/>
						</label>

						<ErrorBanner error={submit.error} />

						<button
							type="submit"
							className="tp-auth-submit"
							disabled={submit.isPending}
						>
							{submit.isPending
								? isLogin
									? "Signing in..."
									: "Creating account..."
								: isLogin
									? "Log in"
									: "Create account"}
						</button>
					</form>

					<p className="tp-auth-switch">
						{isLogin ? (
							<>
								Don&apos;t have an account? <Link to="/signup">Sign up</Link>
							</>
						) : (
							<>
								Already have an account? <Link to="/login">Log in</Link>
							</>
						)}
					</p>
				</div>
			</main>
		</div>
	);
}
