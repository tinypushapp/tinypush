import { Link, Navigate, useSearchParams } from "react-router";
import { ApiError } from "../../../api.ts";
import { PRIVACY_URL, TERMS_URL } from "../../../lib/config.ts";
import { session } from "../../../session.ts";
import type { AuthMode } from "../hooks/useAuthMutation.ts";
import { authService, type OAuthProvider } from "../services/auth.service.ts";
import { AuthShell } from "./AuthShell.tsx";
import { LoginForm } from "./LoginForm.tsx";
import { SignupForm } from "./SignupForm.tsx";
import { SocialAuthButtons } from "./SocialAuthButtons.tsx";

interface AuthPageProps {
	mode: AuthMode;
}

export function AuthPage({ mode }: AuthPageProps) {
	const [searchParams] = useSearchParams();

	if (session.get()) return <Navigate to="/home" replace />;

	const oauthErrorCode = searchParams.get("error");
	const oauthError = oauthErrorCode ? new ApiError(400, oauthErrorCode) : null;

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

			{isLogin ? (
				<LoginForm oauthError={oauthError} />
			) : (
				<SignupForm oauthError={oauthError} />
			)}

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
