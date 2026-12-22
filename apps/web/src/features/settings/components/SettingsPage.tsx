import { type FormEvent, useEffect } from "react";
import { useSearchParams } from "react-router";
import {
	CopyCode,
	ErrorBanner,
	PageHeader,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { TeamCard } from "../../team/index.ts";
import { useOrgSettings } from "../hooks/useOrgSettings.ts";
import { ChangePasswordCard } from "./ChangePasswordCard.tsx";
import { PlanBillingCard } from "./PlanBillingCard.tsx";
import "../settings.css";

export function SettingsPage() {
	const [searchParams] = useSearchParams();
	const checkoutSuccess = searchParams.get("checkout") === "success";
	const {
		org,
		billingHistory,
		user,
		isOwner,
		renameOrg,
		toggleOverage,
		updatePassword,
		startCheckout,
		changePlan,
		openPortal,
	} = useOrgSettings();

	const plan = org.data?.usage.plan;
	const isAwaitingPlan =
		(checkoutSuccess && plan === "free") ||
		(changePlan.isSuccess && plan !== changePlan.variables);

	// The plan changes when Dodo's webhook arrives, so poll briefly to show it
	// without a manual refresh.
	useEffect(() => {
		if (!isAwaitingPlan) return;
		const timer = setInterval(() => {
			void org.refetch();
		}, 1_500);
		const stop = setTimeout(() => clearInterval(timer), 6_000);
		return () => {
			clearInterval(timer);
			clearTimeout(stop);
		};
	}, [isAwaitingPlan, org.refetch]);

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
				error={
					org.error ??
					user.error ??
					renameOrg.error ??
					toggleOverage.error ??
					startCheckout.error ??
					changePlan.error ??
					openPortal.error
				}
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
										disabled={!isOwner}
									/>
									<button
										type="submit"
										className="tp-btn"
										disabled={renameOrg.isPending || !isOwner}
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

				{org.data && user.data && (
					<TeamCard
						organizationName={org.data.name}
						memberLimit={org.data.usage.teamMemberLimit}
						currentUserId={user.data.id}
						isOwner={isOwner}
					/>
				)}

				{org.data?.usage && (
					<PlanBillingCard
						canManage={isOwner}
						usage={org.data.usage}
						history={billingHistory.data?.items}
						historyLoading={billingHistory.isLoading}
						historyError={billingHistory.error}
						onRetryHistory={() => void billingHistory.refetch()}
						overagePending={toggleOverage.isPending}
						onToggleOverage={(allow) => toggleOverage.mutate(allow)}
						changePlanPending={changePlan.isPending}
						isAwaitingPlan={isAwaitingPlan}
						onChangePlan={(plan) => changePlan.mutate(plan)}
						checkoutPendingPlan={
							startCheckout.isPending ? (startCheckout.variables ?? null) : null
						}
						portalPending={openPortal.isPending}
						checkoutSuccess={checkoutSuccess}
						onUpgrade={(plan) => startCheckout.mutate(plan)}
						onManageBilling={() => openPortal.mutate()}
					/>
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
									<h2 className="tp-card-title">Account</h2>
									<p className="tp-card-desc">
										Your signed-in developer credentials.
									</p>
								</div>
								{user.data.isSuperAdmin && (
									<span className="tp-pill is-accent">Super admin</span>
								)}
							</div>

							<dl className="tp-kv-list">
								<dt>Email</dt>
								<dd className="tp-mono">{user.data.email}</dd>
								<dt>Role</dt>
								<dd>{isOwner ? "Owner" : "Member"}</dd>
								<dt>Member since</dt>
								<dd>
									<TimeDisplay value={user.data.createdAt} />
								</dd>
							</dl>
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
