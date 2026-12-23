import type { FormEvent } from "react";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";

interface NewPasswordFormProps {
	label: string;
	submitLabel: string;
	error: unknown;
	isPending: boolean;
	onSubmit: (password: string) => void;
}

/** One new-password field, for the pages opened from an emailed link. */
export function NewPasswordForm({
	label,
	submitLabel,
	error,
	isPending,
	onSubmit,
}: NewPasswordFormProps) {
	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		onSubmit(readFormValues(e.currentTarget).password ?? "");
	}

	return (
		<form className="tp-auth-form" onSubmit={handleSubmit}>
			<label className="tp-field">
				<span>{label}</span>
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

			<ErrorBanner error={error} />

			<button
				type="submit"
				className="tp-btn tp-btn-accent tp-btn-lg"
				disabled={isPending}
			>
				{isPending ? "Saving…" : submitLabel}
			</button>
		</form>
	);
}
