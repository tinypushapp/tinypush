import { Link } from "react-router";
import { ApiError } from "../../../api.ts";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { useLinkToken } from "../hooks/useLinkToken.ts";
import { useResetPassword } from "../hooks/usePasswordReset.ts";
import { AuthShell } from "./AuthShell.tsx";
import { NewPasswordForm } from "./NewPasswordForm.tsx";

const DEAD_LINK = "invalid_reset_token";

export function ResetPasswordPage() {
	const token = useLinkToken();
	const reset = useResetPassword();
	const isLinkDead =
		!token ||
		(reset.error instanceof ApiError && reset.error.code === DEAD_LINK);

	return (
		<AuthShell
			title="Choose a new password"
			subtitle="Use at least 8 characters."
		>
			{isLinkDead ? (
				<ErrorBanner error={new ApiError(400, DEAD_LINK)} />
			) : (
				<NewPasswordForm
					label="New password"
					submitLabel="Save password"
					error={reset.error}
					isPending={reset.isPending}
					onSubmit={(newPassword) => reset.mutate({ token, newPassword })}
				/>
			)}

			<p className="tp-auth-switch">
				{isLinkDead ? (
					<Link to="/forgot-password">Get a new link</Link>
				) : (
					<Link to="/login">Back to log in</Link>
				)}
			</p>
		</AuthShell>
	);
}
