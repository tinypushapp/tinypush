import type { FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { ApiError } from "../../../api.ts";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useResetPassword } from "../hooks/usePasswordReset.ts";
import { AuthShell } from "./AuthShell.tsx";

export function ResetPasswordPage() {
	const { hash } = useLocation();
	const reset = useResetPassword();
	const token = new URLSearchParams(hash.slice(1)).get("token");
	const error =
		reset.error ?? (token ? null : new ApiError(400, "invalid_reset_token"));
	const isLinkDead =
		error instanceof ApiError && error.code === "invalid_reset_token";

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (!token) return;
		const { password = "" } = readFormValues(e.currentTarget);
		reset.mutate({ token, newPassword: password });
	}

	return (
		<AuthShell
			title="Choose a new password"
			subtitle="Use at least 8 characters."
		>
			<form className="tp-auth-form" onSubmit={handleSubmit}>
				{!isLinkDead && (
					<label className="tp-field">
						<span>New password</span>
						<input
							name="password"
							type="password"
							placeholder="••••••••"
							autoComplete="new-password"
							minLength={8}
							maxLength={128}
							required
						/>
					</label>
				)}

				<ErrorBanner error={error} />

				{!isLinkDead && (
					<button
						type="submit"
						className="tp-auth-submit"
						disabled={reset.isPending}
					>
						{reset.isPending ? "Saving..." : "Save password"}
					</button>
				)}
			</form>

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
