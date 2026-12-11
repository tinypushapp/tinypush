import type { FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { ApiError } from "../../../api.ts";
import { ErrorBanner } from "../../../components/shared/index.ts";
import {
	PRIVACY_URL,
	TERMS_URL,
	TURNSTILE_SITE_KEY,
} from "../../../lib/config.ts";
import { readFormValues } from "../../../lib/form.ts";
import { session } from "../../../session.ts";
import { type AuthMode, useAuthMutation } from "../hooks/useAuthMutation.ts";
import { authService, type OAuthProvider } from "../services/auth.service.ts";
import { AuthBrandPanel } from "./AuthBrandPanel.tsx";
import { SocialAuthButtons } from "./SocialAuthButtons.tsx";
import { TurnstileWidget } from "./TurnstileWidget.tsx";
import "../auth.css";

interface AuthPageProps {
	mode: AuthMode;
}

export function AuthPage({ mode }: AuthPageProps) {
	const [searchParams] = useSearchParams();
	const submit = useAuthMutation(mode);

	if (session.get()) return <Navigate to="/home" replace />;

	const oauthErrorCode = searchParams.get("error");
	const authError =
		submit.error ?? (oauthErrorCode ? new ApiError(400, oauthErrorCode) : null);

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		submit.mutate(readFormValues(e.currentTarget));
	}

	function handleSocialClick(provider: "Google" | "GitHub") {
		const target = provider.toLowerCase() as OAuthProvider;
		window.location.assign(authService.getOAuthUrl(target, mode));
	}

	const isLogin = mode === "login";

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
						<h1>{isLogin ? "Welcome back" : "Create your account"}</h1>
						<p>
							{isLogin
								? "Sign in to your tinypush dashboard."
								: "Start sending real-time in-app notifications."}
						</p>
					</header>

					<SocialAuthButtons onProviderClick={handleSocialClick} />

					<div className="tp-auth-divider" aria-hidden="true">
						<span>or continue with email</span>
					</div>

					<form className="tp-auth-form" onSubmit={handleSubmit}>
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

						{!isLogin && TURNSTILE_SITE_KEY && (
							<TurnstileWidget
								siteKey={TURNSTILE_SITE_KEY}
								resetSignal={submit.error}
							/>
						)}

						<ErrorBanner error={authError} />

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

					{!isLogin && (
						<p className="tp-auth-legal-note">
							By continuing, you agree to our{" "}
							<a href={TERMS_URL} target="_blank" rel="noreferrer">
								Terms of Service
							</a>{" "}
							and{" "}
							<a href={PRIVACY_URL} target="_blank" rel="noreferrer">
								Privacy Policy
							</a>
							.
						</p>
					)}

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
