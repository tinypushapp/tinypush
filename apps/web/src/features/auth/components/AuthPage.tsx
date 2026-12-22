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
import { AuthShell } from "./AuthShell.tsx";
import { SocialAuthButtons } from "./SocialAuthButtons.tsx";
import { TurnstileWidget } from "./TurnstileWidget.tsx";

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
		<AuthShell
			title={isLogin ? "Welcome back" : "Create your account"}
			subtitle={
				isLogin
					? "Sign in to your tinypush dashboard."
					: "Start sending real-time in-app notifications."
			}
		>
			{isLogin && searchParams.has("reset") && (
				<p className="tp-auth-notice" role="status">
					Your password was changed. Log in with the new one.
				</p>
			)}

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

				{isLogin && (
					<Link className="tp-auth-forgot" to="/forgot-password">
						Forgot password?
					</Link>
				)}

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
		</AuthShell>
	);
}
