import { sendProjectNotification } from "@tinypush/sdk";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { unwrap } from "../api.ts";
import { ErrorText, formValues } from "../components.tsx";

const examplePayload = JSON.stringify(
	{ title: "Hello", body: "This is a test notification" },
	null,
	2,
);

type Body = Parameters<typeof sendProjectNotification>[0]["body"];

/** Send form used on the Notifications and Users pages. */
export function SendForm({
	projectId,
	userIds = [],
	onDone,
}: {
	projectId: string;
	userIds?: string[];
	onDone: (sent: number) => void;
}) {
	const qc = useQueryClient();
	const [jsonError, setJsonError] = useState<string | null>(null);
	const send = useMutation({
		mutationFn: (body: Body) =>
			unwrap(sendProjectNotification({ path: { projectId }, body })),
		onSuccess: (res) => {
			for (const key of ["notifications", "stats", "users"])
				qc.invalidateQueries({ queryKey: [key, projectId] });
			onDone(res.data.length);
		},
	});

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const v = formValues(e.currentTarget);
		setJsonError(null);
		let payload: Record<string, unknown>;
		let metadata: Record<string, unknown> | undefined;
		try {
			payload = JSON.parse(v.payload ?? "{}");
			metadata = v.metadata?.trim() ? JSON.parse(v.metadata) : undefined;
		} catch {
			return setJsonError("Payload and metadata must be valid JSON objects.");
		}
		send.mutate({
			userIds: (v.userIds ?? "")
				.split(",")
				.map((s) => s.trim())
				.filter(Boolean),
			payload,
			...(metadata && { metadata }),
			...(v.category?.trim() && { category: v.category.trim() }),
		});
	}

	return (
		<form className="card stack" onSubmit={onSubmit}>
			<div className="row between tight">
				<h3>Send a notification</h3>
				<button type="button" className="ghost small" onClick={() => onDone(0)}>
					Close
				</button>
			</div>
			<div className="grid2">
				<label>
					User ids (comma separated)
					<input
						name="userIds"
						placeholder="user_1, user_2"
						defaultValue={userIds.join(", ")}
						required
					/>
				</label>
				<label>
					Category (optional)
					<input name="category" placeholder="comment" />
				</label>
			</div>
			<div className="grid2">
				<label>
					Payload (JSON)
					<textarea
						name="payload"
						rows={6}
						defaultValue={examplePayload}
						required
					/>
				</label>
				<label>
					Metadata (JSON, optional)
					<textarea
						name="metadata"
						rows={6}
						placeholder='{ "postId": "p_1" }'
					/>
				</label>
			</div>
			{jsonError && <p className="error">{jsonError}</p>}
			<ErrorText error={send.error} />
			<div>
				<button type="submit" disabled={send.isPending}>
					Send
				</button>
			</div>
		</form>
	);
}
