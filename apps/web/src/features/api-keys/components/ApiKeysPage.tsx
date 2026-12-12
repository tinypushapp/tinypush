import { type FormEvent, useState } from "react";
import {
	CopyCode,
	EmptyState,
	ErrorBanner,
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
					<h2 className="tp-card-title">Server API keys</h2>
					<p className="tp-card-desc">
						Authenticate server-to-server requests with the{" "}
						<code className="tp-mono">X-API-Key</code> header. Keys start with{" "}
						<code className="tp-mono">tp_</code>.
					</p>
				</div>

				<form className="tp-keys-form" onSubmit={handleCreate}>
					<input
						name="name"
						className="tp-input"
						placeholder="Key name, e.g. production"
						required
						maxLength={100}
					/>
					<button
						type="submit"
						className="tp-btn tp-btn-accent"
						disabled={create.isPending}
					>
						{create.isPending ? "Creating..." : "Create API key"}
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
							<strong>Copy your new secret key now</strong>
							<p>
								For security, tinypush stores only a hash and will never show
								this key again. The quickstart snippets below are pre-filled
								with this key.
							</p>
						</div>
						<button
							type="button"
							className="tp-btn tp-btn-secondary tp-btn-sm"
							onClick={() => setCreatedKey(null)}
						>
							Dismiss
						</button>
					</div>

					<CopyCode value={createdKey} fullWidth />
				</section>
			)}

			{keys.isLoading ? (
				<div className="tp-card" aria-busy="true">
					<div className="tp-skel" style={{ height: 20, width: "100%" }} />
					<div
						className="tp-skel"
						style={{ height: 20, width: "100%", marginTop: 12 }}
					/>
				</div>
			) : keys.isSuccess && keyList.length === 0 ? (
				<EmptyState
					title="No API keys yet"
					description="Create a server key above to start posting notifications from your backend."
				/>
			) : (
				keyList.length > 0 && (
					<div className="tp-table-wrap">
						<table className="tp-table">
							<thead>
								<tr>
									<th>Name</th>
									<th>Prefix</th>
									<th>Created</th>
									<th>Last used</th>
									<th>Status</th>
									<th className="is-right">Action</th>
								</tr>
							</thead>
							<tbody>
								{keyList.map((k) => (
									<tr key={k.id} className={k.revokedAt ? "is-revoked" : ""}>
										<td>
											<strong>{k.name}</strong>
										</td>
										<td>
											<span className="tp-pill">{k.prefix}…</span>
										</td>
										<td>
											<TimeDisplay value={k.createdAt} />
										</td>
										<td>
											{k.lastUsedAt ? (
												<TimeDisplay value={k.lastUsedAt} />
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
														className="tp-btn tp-btn-ghost tp-btn-sm"
														onClick={() => setConfirmingId(null)}
													>
														Cancel
													</button>
												</div>
											) : (
												<button
													type="button"
													className="tp-btn tp-btn-secondary tp-btn-sm"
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
