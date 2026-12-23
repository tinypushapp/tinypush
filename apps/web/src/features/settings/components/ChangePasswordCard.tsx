import { type FormEvent, useState } from "react";
import { errorMessage } from "../../../api.ts";
import { readFormValues } from "../../../lib/form.ts";

interface ChangePasswordCardProps {
	isPending: boolean;
	isSuccess: boolean;
	error: unknown;
	onSubmit: (v: { currentPassword: string; newPassword: string }) => void;
}

export function ChangePasswordCard({
	isPending,
	isSuccess,
	error,
	onSubmit,
}: ChangePasswordCardProps) {
	const [mismatch, setMismatch] = useState(false);

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = e.currentTarget;
		const v = readFormValues(form);
		if (v.newPassword !== v.confirm) {
			setMismatch(true);
			return;
		}
		setMismatch(false);
		onSubmit({
			currentPassword: v.currentPassword ?? "",
			newPassword: v.newPassword ?? "",
		});
		form.reset();
	}

	return (
		<section className="tp-card">
			<div className="tp-card-head">
				<div>
					<h2 className="tp-card-title">Password</h2>
					<p className="tp-card-desc">
						Use at least 8 characters. You’ll be signed out everywhere else.
					</p>
				</div>
			</div>
			<form className="tp-password-form" onSubmit={handleSubmit}>
				<label className="tp-field">
					<span className="tp-label">Current password</span>
					<input
						name="currentPassword"
						type="password"
						className="tp-input"
						autoComplete="current-password"
						required
					/>
				</label>
				<label className="tp-field">
					<span className="tp-label">New password</span>
					<input
						name="newPassword"
						type="password"
						className="tp-input"
						autoComplete="new-password"
						minLength={8}
						maxLength={128}
						required
					/>
				</label>
				<label className="tp-field">
					<span className="tp-label">Confirm new password</span>
					<input
						name="confirm"
						type="password"
						className="tp-input"
						autoComplete="new-password"
						minLength={8}
						required
					/>
				</label>
				<div className="tp-inline-form">
					<button type="submit" className="tp-btn" disabled={isPending}>
						{isPending ? "Updating..." : "Update password"}
					</button>
					{isSuccess && !mismatch && (
						<span className="tp-saved-note">Password updated</span>
					)}
				</div>
				{mismatch && <p className="error">The new passwords don’t match.</p>}
				{error ? <p className="error">{errorMessage(error)}</p> : null}
			</form>
		</section>
	);
}
