import type { FormEvent } from "react";
import {
	CopyCode,
	ErrorBanner,
	PageHeader,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { PRICING_URL } from "../../../lib/config.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useOrgSettings } from "../hooks/useOrgSettings.ts";
import { ChangePasswordCard } from "./ChangePasswordCard.tsx";
import "../settings.css";

function UsageMeterRow({
	label,
	used,
	limit,
}: {
	label: string;
	used: number;
	limit: number | null;
}) {
	const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
	return (
		<div className="tp-usage-row">
			<div className="tp-usage-head">
				<span>{label}</span>
				<span className="tp-mono small">
					{used.toLocaleString()}
					{limit !== null ? ` / ${limit.toLocaleString()}` : " · Unlimited"}
				</span>
			</div>
			{limit !== null && (
				<div
					className="tp-usage-track"
					role="progressbar"
					aria-valuenow={used}
					aria-valuemin={0}
					aria-valuemax={limit}
				>
					<div className="tp-usage-fill" style={{ width: `${pct}%` }} />
				</div>
			)}
		</div>
	);
}

export function SettingsPage() {
	const { org, user, renameOrg, updatePassword } = useOrgSettings();

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const name = readFormValues(e.currentTarget).name?.trim() ?? "";
		if (!name) return;
		renameOrg.mutate(name);
	}

	return (
		<div className="tp-page">
			<PageHeader
				eyebrow="Workspace"
				title="Organization settings"
				subtitle="Manage your workspace name, identifier, and account profile."
			/>

			<ErrorBanner
				error={org.error ?? user.error ?? renameOrg.error}
				onRetry={
					org.error || user.error
						? () => {
								void org.refetch();
								void user.refetch();
							}
						: undefined
				}
			/>

			<div className="tp-settings-grid">
				{org.isLoading ? (
					<div className="tp-card" aria-busy="true">
						<div className="tp-skel" style={{ height: 22, width: "35%" }} />
						<div
							className="tp-skel"
							style={{ height: 36, width: "70%", marginTop: 14 }}
						/>
					</div>
				) : (
					org.data && (
						<section className="tp-card">
							<div className="tp-card-head">
								<div>
									<h2 className="tp-card-title">Organization</h2>
									<p className="tp-card-desc">
										Shared workspace across all of your notification projects.
									</p>
								</div>
							</div>

							<div className="tp-field" style={{ marginBottom: 16 }}>
								<span className="tp-label">Organization ID</span>
								<div>
									<CopyCode value={org.data.id} />
								</div>
							</div>

							<form className="tp-field" onSubmit={handleSubmit}>
								<label htmlFor="tp-org-name" className="tp-label">
									Organization name
								</label>
								<div className="tp-inline-form">
									<input
										id="tp-org-name"
										name="name"
										className="tp-input"
										defaultValue={org.data.name}
										required
										maxLength={100}
									/>
									<button
										type="submit"
										className="tp-btn"
										disabled={renameOrg.isPending}
									>
										{renameOrg.isPending ? "Saving..." : "Rename"}
									</button>
									{renameOrg.isSuccess && (
										<span className="tp-saved-note">Saved</span>
									)}
								</div>
							</form>
						</section>
					)
				)}

				{user.isLoading ? (
					<div className="tp-card" aria-busy="true">
						<div className="tp-skel" style={{ height: 22, width: "30%" }} />
						<div
							className="tp-skel"
							style={{ height: 18, width: "55%", marginTop: 14 }}
						/>
					</div>
				) : (
					user.data && (
						<section className="tp-card">
							<div className="tp-card-head">
								<div>
									<h2 className="tp-card-title">Account &amp; Plan</h2>
									<p className="tp-card-desc">
										Your signed-in developer credentials and deployment tier.
									</p>
								</div>
								<span className="tp-pill is-accent">
									{user.data.isSuperAdmin
										? "Super admin"
										: org.data?.usage.edition === "hosted"
											? "Early preview · Free"
											: "Self-Hosted"}
								</span>
							</div>

							<dl className="tp-kv-list">
								<dt>Email</dt>
								<dd className="tp-mono">{user.data.email}</dd>
								<dt>Role</dt>
								<dd>{user.data.isSuperAdmin ? "Super admin" : "Owner"}</dd>
								<dt>Member since</dt>
								<dd>
									<TimeDisplay value={user.data.createdAt} />
								</dd>
							</dl>

							{org.data?.usage && (
								<div className="tp-usage-section">
									<UsageMeterRow
										label="Notifications this month"
										used={org.data.usage.notificationsThisMonth}
										limit={org.data.usage.monthlyNotificationLimit}
									/>
									<UsageMeterRow
										label="Projects"
										used={org.data.usage.projects}
										limit={org.data.usage.projectLimit}
									/>
									{org.data.usage.edition === "hosted" && (
										<p className="small muted" style={{ margin: 0 }}>
											Early preview limits · At least 30 days’ notice before
											paid plans.{" "}
											<a
												href={PRICING_URL}
												target="_blank"
												rel="noopener noreferrer"
												style={{ color: "var(--link)" }}
											>
												Pricing &amp; terms →
											</a>
										</p>
									)}
								</div>
							)}
						</section>
					)
				)}

				<ChangePasswordCard
					isPending={updatePassword.isPending}
					isSuccess={updatePassword.isSuccess}
					error={updatePassword.error}
					onSubmit={(v) => updatePassword.mutate(v)}
				/>
			</div>
		</div>
	);
}
