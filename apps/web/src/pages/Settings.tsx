import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getOrganization, me, updateOrganization } from "@tinypush/sdk";
import type { FormEvent } from "react";
import { unwrap } from "../api.ts";
import {
	CopyCode,
	ErrorText,
	Field,
	formValues,
	Time,
} from "../components.tsx";

export function Settings() {
	const qc = useQueryClient();
	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => unwrap(getOrganization()),
	});
	const user = useQuery({ queryKey: ["me"], queryFn: () => unwrap(me()) });
	const rename = useMutation({
		mutationFn: (name: string) =>
			unwrap(updateOrganization({ body: { name } })),
		onSuccess: (o) => qc.setQueryData(["organization"], o),
	});

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		rename.mutate(formValues(e.currentTarget).name ?? "");
	}

	return (
		<>
			<h1>Settings</h1>
			{org.data && (
				<section className="card stack">
					<h3>Organization</h3>
					<Field label="Organization ID">
						<CopyCode value={org.data.id} />
					</Field>
					<form className="row" onSubmit={onSubmit}>
						<input
							name="name"
							defaultValue={org.data.name}
							required
							maxLength={100}
						/>
						<button type="submit" disabled={rename.isPending}>
							Rename
						</button>
						{rename.isSuccess && <span className="muted small">Saved</span>}
					</form>
					<ErrorText error={rename.error ?? org.error} />
				</section>
			)}
			{user.data && (
				<section className="card stack">
					<h3>Account</h3>
					<dl>
						<dt>Email</dt>
						<dd>{user.data.email}</dd>
						<dt>Member since</dt>
						<dd>
							<Time value={user.data.createdAt} />
						</dd>
					</dl>
				</section>
			)}
		</>
	);
}
