import { type FormEvent, useState } from "react";
import type { ApiError } from "../../../api.ts";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { TURNSTILE_SITE_KEY } from "../../../lib/config.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useStartSignup } from "../hooks/useAuthMutation.ts";
import { TurnstileWidget } from "./TurnstileWidget.tsx";

interface SignupFormProps {
	oauthError: ApiError | null;
}

/** Name and email, then a link by email to set the password. */
export function SignupForm({ oauthError }: SignupFormProps) {
	const submit = useStartSignup();
	const [sentTo, setSentTo] = useState<string | null>(null);

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const values = readFormValues(e.currentTarget);
		const { name = "", email = "" } = values;
		// Hidden field the Turnstile widget adds inside the form.
		const turnstileToken = values["cf-turnstile-response"] || undefined;
		submit.mutate(
			{ name, email, turnstileToken },
			{ onSuccess: () => setSentTo(email) },
		);
	}

	if (sentTo) {
		return (
			<div className="tp-auth-notice" role="status">
				<strong>Check your email.</strong> We sent a link to {sentTo}. Open it
				to set your password and go to your dashboard. It works for 24 hours.
				Can’t find it? Check your spam folder, or{" "}
				<button
					type="button"
					className="tp-inline-link-btn"
					onClick={() => setSentTo(null)}
				>
					try again
				</button>
				.
			</div>
		);
	}

	return (
		<form className="tp-auth-form" onSubmit={handleSubmit}>
			<label className="tp-field">
				<span>Name</span>
				<input
					name="name"
					type="text"
					placeholder="Ada Lovelace"
					autoComplete="name"
					maxLength={100}
					required
				/>
			</label>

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

			{TURNSTILE_SITE_KEY && (
				<TurnstileWidget
					siteKey={TURNSTILE_SITE_KEY}
					resetSignal={submit.error}
				/>
			)}

			<ErrorBanner error={submit.error ?? oauthError} />

			<button
				type="submit"
				className="tp-btn tp-btn-accent tp-btn-lg"
				disabled={submit.isPending}
			>
				{submit.isPending ? "One moment…" : "Continue"}
			</button>
		</form>
	);
}
