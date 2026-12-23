import type { FormEvent } from "react";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useAcceptInvitation } from "../hooks/useAuthMutation.ts";
import { authService } from "../services/auth.service.ts";
import { LegalNote } from "./LegalNote.tsx";
import { SocialAuthButtons } from "./SocialAuthButtons.tsx";

/** For someone invited who has no account yet. */
export function InviteSignupForm({ token }: { token: string }) {
	const accept = useAcceptInvitation();

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const { name = "", password = "" } = readFormValues(e.currentTarget);
		accept.mutate({ token, name, password });
	}

	return (
		<>
			<SocialAuthButtons
				onProviderClick={(provider) =>
					window.location.assign(
						authService.getOAuthUrl(
							provider === "Google" ? "google" : "github",
							"signup",
						),
					)
				}
			/>
			<div className="tp-auth-divider" aria-hidden="true">
				<span>or choose a password</span>
			</div>

			<form className="tp-auth-form" onSubmit={handleSubmit}>
				<label className="tp-field">
					<span>Name</span>
					<input
						name="name"
						placeholder="Ada Lovelace"
						autoComplete="name"
						maxLength={100}
						required
					/>
				</label>
				<label className="tp-field">
					<span>Password</span>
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
				<ErrorBanner error={accept.error} />
				<button
					type="submit"
					className="tp-btn tp-btn-accent tp-btn-lg"
					disabled={accept.isPending}
				>
					{accept.isPending ? "Joining…" : "Create account and join"}
				</button>
			</form>
			<LegalNote />
		</>
	);
}
