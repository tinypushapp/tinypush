import type { FormEvent } from "react";
import { Link } from "react-router";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useForgotPassword } from "../hooks/usePasswordReset.ts";
import { AuthShell } from "./AuthShell.tsx";

export function ForgotPasswordPage() {
	const request = useForgotPassword();

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		request.mutate(readFormValues(e.currentTarget).email ?? "");
	}

	return (
		<AuthShell
			title="Reset your password"
			subtitle="We’ll email you a link to choose a new one."
		>
			{request.isSuccess ? (
				<p className="tp-auth-notice" role="status">
					If <strong>{request.variables}</strong> has an account, a reset link
					is on its way. It works for 30 minutes. Check your spam folder if you
					don’t see it.
				</p>
			) : (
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

					<ErrorBanner error={request.error} />

					<button
						type="submit"
						className="tp-btn tp-btn-accent tp-btn-lg"
						disabled={request.isPending}
					>
						{request.isPending ? "Sending…" : "Send reset link"}
					</button>
				</form>
			)}

			<p className="tp-auth-switch">
				<Link to="/login">Back to log in</Link>
			</p>
		</AuthShell>
	);
}
