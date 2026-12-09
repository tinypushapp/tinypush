import { createApiKey, listApiKeys, revokeApiKey } from "@tinypush/sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { unwrap } from "../api.ts";
import {
	CopyCode,
	Empty,
	ErrorText,
	formValues,
	Time,
} from "../components.tsx";
import { useProjectId } from "./ProjectLayout.tsx";

export function ApiKeys() {
	const projectId = useProjectId();
	const qc = useQueryClient();
	const queryKey = ["apiKeys", projectId];
	const [created, setCreated] = useState<string | null>(null);
	const [confirming, setConfirming] = useState<string | null>(null);

	const keys = useQuery({
		queryKey,
		queryFn: () => unwrap(listApiKeys({ path: { projectId } })),
	});
	const create = useMutation({
		mutationFn: (name: string) =>
			unwrap(createApiKey({ path: { projectId }, body: { name } })),
		onSuccess: (key) => {
			setCreated(key.key);
			qc.invalidateQueries({ queryKey });
		},
	});
	const revoke = useMutation({
		mutationFn: (keyId: string) =>
			unwrap(revokeApiKey({ path: { projectId, keyId } })),
		onSuccess: () => {
			setConfirming(null);
			qc.invalidateQueries({ queryKey });
		},
	});

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = e.currentTarget;
		create.mutate(formValues(form).name ?? "", {
			onSuccess: () => form.reset(),
		});
	}

	return (
		<>
			<p className="muted">
				Use a key from your backend to send notifications to this project. Send
				it in the <code>X-API-Key</code> header.
			</p>
			<form className="row" onSubmit={onSubmit}>
				<input
					name="name"
					placeholder="Key name, e.g. production"
					required
					maxLength={100}
				/>
				<button type="submit" disabled={create.isPending}>
					Create key
				</button>
			</form>
			<ErrorText error={create.error ?? revoke.error ?? keys.error} />

			{created && (
				<div className="notice">
					<p>
						<strong>Copy your new key now.</strong> It won't be shown again.
					</p>
					<CopyCode value={created} />
					<pre className="small">{`curl -X POST ${location.origin}/v1/notifications \\
  -H "X-API-Key: ${created}" \\
  -H "Content-Type: application/json" \\
  -d '{"userIds":["user_1"],"payload":{"title":"Hello"}}'`}</pre>
					<button
						type="button"
						className="ghost"
						onClick={() => setCreated(null)}
					>
						Done
					</button>
				</div>
			)}

			{keys.data?.data.length === 0 && <Empty>No API keys yet.</Empty>}
			{!!keys.data?.data.length && (
				<table>
					<thead>
						<tr>
							<th>Name</th>
							<th>Key</th>
							<th>Created</th>
							<th>Last used</th>
							<th />
						</tr>
					</thead>
					<tbody>
						{keys.data.data.map((k) => (
							<tr key={k.id} className={k.revokedAt ? "revoked" : ""}>
								<td>{k.name}</td>
								<td>
									<code>{k.prefix}…</code>
								</td>
								<td>
									<Time value={k.createdAt} />
								</td>
								<td>
									{k.lastUsedAt ? (
										<Time value={k.lastUsedAt} />
									) : (
										<span className="muted">Never</span>
									)}
								</td>
								<td className="right">
									{k.revokedAt ? (
										<span className="muted">Revoked</span>
									) : confirming === k.id ? (
										<>
											<button
												type="button"
												className="danger small"
												disabled={revoke.isPending}
												onClick={() => revoke.mutate(k.id)}
											>
												Confirm revoke
											</button>{" "}
											<button
												type="button"
												className="ghost small"
												onClick={() => setConfirming(null)}
											>
												Cancel
											</button>
										</>
									) : (
										<button
											type="button"
											className="ghost small"
											onClick={() => setConfirming(k.id)}
										>
											Revoke
										</button>
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</>
	);
}
