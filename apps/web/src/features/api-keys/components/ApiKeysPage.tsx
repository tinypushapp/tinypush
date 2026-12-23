import { type FormEvent, useState } from "react";
import {
	CopyCode,
	EmptyState,
	ErrorBanner,
	SkeletonTable,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useProjectId } from "../../projects/index.ts";
import { useApiKeys } from "../hooks/useApiKeys.ts";
import { IntegrationGuide } from "./IntegrationGuide.tsx";
import "../api-keys.css";

export function ApiKeysPage() {
	const projectId = useProjectId();
	const { keys, create, revoke } = useApiKeys(projectId);
	const [createdKey, setCreatedKey] = useState<string | null>(null);
	const [confirmingId, setConfirmingId] = useState<string | null>(null);

	function handleCreate(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = e.currentTarget;
		const name = readFormValues(form).name?.trim() ?? "";
		if (!name) return;
		create.mutate(name, {
			onSuccess: (created) => {
				setCreatedKey(created.key);
				form.reset();
			},
		});
	}

	const keyList = keys.data?.data ?? [];

	return (
		<div className="tp-page">
			<section className="tp-card tp-keys-create">
				<div>
					<h2 className="tp-card-title">Create a key</h2>
					<p className="tp-card-desc">
						Your backend sends it in the{" "}
						<code className="tp-mono">X-API-Key</code> header. Never put it in a
						browser or mobile app.
					</p>
				</div>

				<form className="tp-keys-form" onSubmit={handleCreate}>
					<input
						name="name"
						className="tp-input"
						placeholder="Name, e.g. production"
						aria-label="Key name"
						required
						maxLength={100}
					/>
					<button
						type="submit"
						className="tp-btn tp-btn-accent"
						disabled={create.isPending}
					>
						{create.isPending ? "Creating…" : "Create key"}
					</button>
				</form>
			</section>

			<ErrorBanner
				error={create.error ?? revoke.error ?? keys.error}
				onRetry={keys.error ? () => void keys.refetch() : undefined}
			/>

			{createdKey && (
				<section className="tp-secret-reveal" aria-live="polite">
					<div className="tp-secret-head">
						<div>
							<strong>Copy your new key now</strong>
							<p>
								You won’t be able to see it again. The examples below already
								use it.
							</p>
						</div>
						<button
							type="button"
							className="tp-btn tp-btn-sm"
							onClick={() => setCreatedKey(null)}
						>
							Dismiss
						</button>
					</div>

					<CopyCode value={createdKey} fullWidth />
				</section>
			)}

			{keys.isLoading ? (
				<SkeletonTable rows={2} columns={5} />
			) : keys.isSuccess && keyList.length === 0 ? (
				<EmptyState
					title="No API keys yet"
					description="Create one above to send notifications from your backend."
				/>
			) : (
				keyList.length > 0 && (
					<div className="tp-table-wrap">
						<table className="tp-table">
							<thead>
								<tr>
									<th>Name</th>
									<th>Key</th>
									<th>Created</th>
									<th>Last used</th>
									<th>Status</th>
									<th className="is-right" aria-label="Actions" />
								</tr>
							</thead>
							<tbody>
								{keyList.map((k) => (
									<tr key={k.id} className={k.revokedAt ? "is-revoked" : ""}>
										<td>
											<strong>{k.name}</strong>
										</td>
										<td>
											<code className="tp-mono">{k.prefix}…</code>
										</td>
										<td>
											<TimeDisplay value={k.createdAt} />
										</td>
										<td>
											{k.lastUsedAt ? (
												<TimeDisplay value={k.lastUsedAt} relative />
											) : (
												<span className="muted">Never</span>
											)}
										</td>
										<td>
											{k.revokedAt ? (
												<span className="tp-pill">Revoked</span>
											) : (
												<span className="tp-pill is-ok">Active</span>
											)}
										</td>
										<td className="is-right">
											{k.revokedAt ? (
												<span className="muted small">—</span>
											) : confirmingId === k.id ? (
												<div className="tp-revoke-confirm">
													<button
														type="button"
														className="tp-btn tp-btn-danger tp-btn-sm"
														disabled={revoke.isPending}
														onClick={() =>
															revoke.mutate(k.id, {
																onSuccess: () => setConfirmingId(null),
															})
														}
													>
														Confirm revoke
													</button>
													<button
														type="button"
														className="tp-btn tp-btn-sm"
														onClick={() => setConfirmingId(null)}
													>
														Cancel
													</button>
												</div>
											) : (
												<button
													type="button"
													className="tp-btn tp-btn-sm"
													onClick={() => setConfirmingId(k.id)}
												>
													Revoke
												</button>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)
			)}

			<IntegrationGuide activeKey={createdKey} />
		</div>
	);
}
