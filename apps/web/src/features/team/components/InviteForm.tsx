import type { FormEvent } from "react";
import { Link } from "react-router";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { PRICING_URL } from "../../../lib/config.ts";
import { readFormValues } from "../../../lib/form.ts";
import type { InviteInput } from "../services/team.service.ts";

interface InviteFormProps {
	isFull: boolean;
	isPending: boolean;
	sentTo: string | undefined;
	error: unknown;
	onInvite: (input: InviteInput) => Promise<unknown>;
}

export function InviteForm({
	isFull,
	isPending,
	sentTo,
	error,
	onInvite,
}: InviteFormProps) {
	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = e.currentTarget;
		const { email = "", role } = readFormValues(form);
		onInvite({ email, role: role === "owner" ? "owner" : "member" }).then(
			() => form.reset(),
			() => {}, // shown through `error`; keep what was typed
		);
	}

	return (
		<div className="tp-team-invite">
			{isFull ? (
				<p className="small muted" style={{ margin: 0 }}>
					Every seat on your plan is taken.{" "}
					<Link to="/settings?tab=billing" className="tp-text-link">
						Upgrade
					</Link>{" "}
					to invite more people, or{" "}
					<a
						className="tp-text-link"
						href={PRICING_URL}
						target="_blank"
						rel="noopener noreferrer"
					>
						compare plans
					</a>
					.
				</p>
			) : (
				<form className="tp-inline-form" onSubmit={handleSubmit}>
					<input
						name="email"
						type="email"
						className="tp-input"
						placeholder="teammate@company.com"
						aria-label="Email address to invite"
						autoComplete="off"
						required
					/>
					<select
						name="role"
						className="tp-select tp-team-role"
						aria-label="Role"
						defaultValue="member"
					>
						<option value="member">Member</option>
						<option value="owner">Owner</option>
					</select>
					<button type="submit" className="tp-btn" disabled={isPending}>
						{isPending ? "Sending…" : "Send invite"}
					</button>
				</form>
			)}
			{sentTo && !isPending && !error && (
				<p className="tp-saved-note" role="status">
					Invitation sent to {sentTo}
				</p>
			)}
			<ErrorBanner error={error} />
		</div>
	);
}
