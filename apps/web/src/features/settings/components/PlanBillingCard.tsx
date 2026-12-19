import type {
	GetOrganizationResponse,
	ListBillingHistoryResponse,
} from "@tinypush/sdk";
import { TimeDisplay } from "../../../components/shared/index.ts";
import { PRICING_URL } from "../../../lib/config.ts";

const PLAN_LABELS = {
	free: "Hobby · Free",
	pro: "Pro · $19/mo",
	scale: "Scale · $59/mo",
} as const;

function formatAmount(amountMinor: number, currency: string) {
	try {
		return new Intl.NumberFormat(undefined, {
			style: "currency",
			currency: currency.toUpperCase(),
		}).format(amountMinor / 100);
	} catch {
		return `${(amountMinor / 100).toFixed(2)} ${currency.toUpperCase()}`;
	}
}

function UsageMeterRow({
	label,
	hint,
	used,
	limit,
}: {
	label: string;
	hint?: string;
	used: number;
	limit: number | null;
}) {
	const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
	const tone = limit
		? pct >= 100
			? "is-full"
			: pct >= 80
				? "is-warn"
				: ""
		: "";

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
					<div
						className={`tp-usage-fill ${tone}`}
						style={{ width: `${pct}%` }}
					/>
				</div>
			)}
			{hint && (
				<span className="small muted" style={{ fontSize: 12 }}>
					{hint}
				</span>
			)}
		</div>
	);
}

interface PlanBillingCardProps {
	usage: GetOrganizationResponse["usage"];
	history: ListBillingHistoryResponse["items"] | undefined;
	historyLoading: boolean;
	historyError: unknown;
	onRetryHistory: () => void;
	overagePending: boolean;
	onToggleOverage: (allowOverage: boolean) => void;
	checkoutPendingPlan: "pro" | "scale" | null;
	portalPending: boolean;
	checkoutSuccess: boolean;
	onUpgrade: (plan: "pro" | "scale") => void;
	onManageBilling: () => void;
}

export function PlanBillingCard({
	usage,
	history,
	historyLoading,
	historyError,
	onRetryHistory,
	overagePending,
	onToggleOverage,
	checkoutPendingPlan,
	portalPending,
	checkoutSuccess,
	onUpgrade,
	onManageBilling,
}: PlanBillingCardProps) {
	const isHosted = usage.edition === "hosted";

	return (
		<section className="tp-card">
			<div className="tp-card-head">
				<div>
					<h2 className="tp-card-title">Plan &amp; Usage</h2>
					<p className="tp-card-desc">
						{isHosted
							? "Current workspace tier, live resource limits, and billing."
							: "Open-source deployment with no usage limits."}
					</p>
				</div>
				<span className="tp-pill is-accent">
					{isHosted ? PLAN_LABELS[usage.plan] : "Self-Hosted"}
				</span>
			</div>

			{checkoutSuccess && isHosted && (
				<p className="tp-checkout-banner" role="status">
					{usage.plan === "free"
						? "Checkout completed — syncing your updated plan..."
						: `Your ${PLAN_LABELS[usage.plan]} plan is active.`}
				</p>
			)}

			<div className="tp-usage-section" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
				<UsageMeterRow
					label="Notifications this month"
					used={usage.notificationsThisMonth}
					limit={usage.monthlyNotificationLimit}
				/>
				<UsageMeterRow
					label="Live SSE connections (now)"
					hint="Active open streams across all projects — frees up when tabs close."
					used={usage.concurrentSse}
					limit={usage.concurrentSseLimit}
				/>
				<UsageMeterRow
					label="Projects"
					used={usage.projects}
					limit={usage.projectLimit}
				/>
				<UsageMeterRow
					label="Team members"
					used={usage.teamMembers}
					limit={usage.teamMemberLimit}
				/>

				{isHosted && (
					<>
						<p className="small muted" style={{ margin: 0 }}>
							{usage.retentionDays !== null
								? `${usage.retentionDays}-day notification retention`
								: "Unlimited retention"}
							{" · "}
							<a
								href={PRICING_URL}
								target="_blank"
								rel="noopener noreferrer"
								style={{ color: "var(--link)" }}
							>
								Plans &amp; limits →
							</a>
						</p>
						<div className="tp-overage-toggle">
							<div className="tp-overage-toggle-copy">
								<span
									id="tp-overage-label"
									className="tp-overage-toggle-title"
								>
									Pay-as-you-go overages
								</span>
								<span className="small muted">
									{usage.plan === "free"
										? "Hard cap at 25,000/mo on Hobby. Upgrade to Pro or Scale to enable metered overages."
										: usage.allowOverage
											? "Enabled — extra notifications keep sending and are billed at month-end."
											: "Disabled — notifications stop at your monthly limit with no extra charges."}
								</span>
							</div>
							<button
								type="button"
								role="switch"
								aria-checked={usage.allowOverage}
								aria-labelledby="tp-overage-label"
								className={`tp-switch ${usage.allowOverage ? "is-on" : ""}`}
								disabled={usage.plan === "free" || overagePending}
								onClick={() => onToggleOverage(!usage.allowOverage)}
							>
								<span className="tp-switch-thumb" aria-hidden="true" />
							</button>
						</div>
						<div className="tp-inline-form" style={{ marginTop: 4, gap: 8 }}>
							{usage.plan === "free" && (
								<button
									type="button"
									className="tp-btn tp-btn-accent"
									disabled={checkoutPendingPlan !== null}
									onClick={() => onUpgrade("pro")}
								>
									{checkoutPendingPlan === "pro"
										? "Redirecting..."
										: "Upgrade to Pro ($19/mo)"}
								</button>
							)}
							{usage.plan !== "scale" && (
								<button
									type="button"
									className="tp-btn tp-btn-secondary"
									disabled={checkoutPendingPlan !== null}
									onClick={() => onUpgrade("scale")}
								>
									{checkoutPendingPlan === "scale"
										? "Redirecting..."
										: "Upgrade to Scale ($59/mo)"}
								</button>
							)}
							{usage.plan !== "free" && (
								<button
									type="button"
									className="tp-btn tp-btn-secondary"
									disabled={portalPending}
									onClick={onManageBilling}
								>
									{portalPending ? "Opening..." : "Manage billing"}
								</button>
							)}
						</div>
					</>
				)}
			</div>

			{isHosted && (
				<div className="tp-billing-history">
					<h3 className="tp-billing-history-title">Billing history</h3>
					{historyLoading ? (
						<div className="tp-skel" style={{ height: 42, width: "100%" }} />
					) : historyError ? (
						<p className="small muted" style={{ margin: 0 }}>
							Could not load billing history.{" "}
							<button
								type="button"
								className="tp-btn-ghost"
								style={{ padding: "0 4px", height: "auto" }}
								onClick={onRetryHistory}
							>
								Retry
							</button>
						</p>
					) : !history || history.length === 0 ? (
						<p className="small muted" style={{ margin: 0 }}>
							No payments yet.
						</p>
					) : (
						<div className="tp-billing-table-wrap">
							<table className="tp-billing-table">
								<thead>
									<tr>
										<th>Date</th>
										<th>Amount</th>
										<th>Status</th>
										<th>Method</th>
										<th>Invoice</th>
									</tr>
								</thead>
								<tbody>
									{history.map((item) => (
										<tr key={item.id}>
											<td>
												<TimeDisplay value={item.createdAt} />
											</td>
											<td className="tp-mono">
												{formatAmount(item.amount, item.currency)}
											</td>
											<td>
												<span className="tp-pill">
													{item.status ?? "unknown"}
												</span>
											</td>
											<td className="tp-mono">
												{item.cardLastFour
													? `${item.cardNetwork ?? "card"} •••• ${item.cardLastFour}`
													: "—"}
											</td>
											<td className="tp-mono">{item.invoiceId ?? item.id}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</div>
			)}
		</section>
	);
}
