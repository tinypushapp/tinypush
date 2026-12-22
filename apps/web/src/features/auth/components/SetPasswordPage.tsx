import { Link } from "react-router";
import { ApiError } from "../../../api.ts";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { useCompleteSignup } from "../hooks/useAuthMutation.ts";
import { useLinkToken } from "../hooks/useLinkToken.ts";
import { AuthShell } from "./AuthShell.tsx";
import { NewPasswordForm } from "./NewPasswordForm.tsx";

/** Last step of signing up, opened from the emailed link. */
export function SetPasswordPage() {
	const token = useLinkToken();
	const signup = useCompleteSignup();
	const code = signup.error instanceof ApiError ? signup.error.code : null;
	const isLinkDead = !token || code === "invalid_signup_token";
	// The link was already used, so the account is there: log in instead.
	const hasAccount = code === "email_taken";

	return (
		<AuthShell
			title="Set your password"
			subtitle="Your email is confirmed. This is the last step."
		>
			{isLinkDead || hasAccount ? (
				<ErrorBanner
					error={signup.error ?? new ApiError(400, "invalid_signup_token")}
				/>
			) : (
				<NewPasswordForm
					label="Password"
					submitLabel="Open my dashboard"
					error={signup.error}
					isPending={signup.isPending}
					onSubmit={(password) => signup.mutate({ token, password })}
				/>
			)}

			<p className="tp-auth-switch">
				{isLinkDead && !hasAccount ? (
					<Link to="/signup">Sign up again</Link>
				) : (
					<Link to="/login">Go to log in</Link>
				)}
			</p>
		</AuthShell>
	);
}
