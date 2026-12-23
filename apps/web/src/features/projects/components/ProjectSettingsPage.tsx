import { type FormEvent, useState } from "react";
import {
	CopyCode,
	ErrorBanner,
	SkeletonCard,
} from "../../../components/shared/index.ts";
import { useCurrentUser } from "../../../hooks/useCurrentUser.ts";
import { API_REFERENCE_URL } from "../../../lib/config.ts";
import { readFormValues } from "../../../lib/form.ts";
import {
	useDeleteProject,
	useProject,
	useProjectId,
	useUpdateProject,
} from "../hooks/useProjects.ts";
import "../projects.css";

export function ProjectSettingsPage() {
	const projectId = useProjectId();
	const projectQuery = useProject(projectId);
	const project = projectQuery.data;
	const me = useCurrentUser();
	const [confirmName, setConfirmName] = useState("");

	const rename = useUpdateProject(projectId);
	const remove = useDeleteProject(projectId);

	if (!project) return <SkeletonCard />;

	function handleRename(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const name = readFormValues(e.currentTarget).name?.trim() ?? "";
		if (!name) return;
		rename.mutate(name);
	}

	return (
		<div className="tp-settings-stack">
			<section className="tp-card">
				<div className="tp-card-head">
					<div>
						<h2 className="tp-card-title">General</h2>
						<p className="tp-card-desc">
							The project’s name, and the ID used in API calls.
						</p>
					</div>
				</div>

				<div className="tp-field" style={{ marginBottom: 16 }}>
					<span className="tp-label">Project ID</span>
					<div>
						<CopyCode value={project.id} />
					</div>
				</div>

				<form className="tp-field" onSubmit={handleRename}>
					<label htmlFor="tp-project-name" className="tp-label">
						Project name
					</label>
					<div className="tp-inline-form">
						<input
							id="tp-project-name"
							name="name"
							className="tp-input"
							defaultValue={project.name}
							required
							maxLength={100}
						/>
						<button
							type="submit"
							className="tp-btn"
							disabled={rename.isPending}
						>
							{rename.isPending ? "Saving…" : "Rename"}
						</button>
						{rename.isSuccess && <span className="tp-saved-note">Saved</span>}
					</div>
				</form>

				{rename.error && (
					<div style={{ marginTop: 12 }}>
						<ErrorBanner error={rename.error} />
					</div>
				)}
			</section>

			<section className="tp-card">
				<div className="tp-card-head">
					<div>
						<h2 className="tp-card-title">Web Push (VAPID)</h2>
						<p className="tp-card-desc">
							Per-project VAPID keypairs are automatically provisioned by
							tinypush. End-user browsers subscribe using their inbox token.
						</p>
					</div>
					<span className="tp-pill is-ok">Auto-provisioned</span>
				</div>

				<div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
					<div className="tp-field">
						<span className="tp-label">
							Fetch public VAPID key (End-User Token)
						</span>
						<code className="tp-mono">GET /v1/inbox/push/config</code>
					</div>
					<div className="tp-field">
						<span className="tp-label">Register browser push subscription</span>
						<code className="tp-mono">POST /v1/inbox/push/subscriptions</code>
					</div>
				</div>

				<div
					style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}
				>
					<a
						href={API_REFERENCE_URL}
						target="_blank"
						rel="noopener noreferrer"
						className="tp-btn tp-btn-sm"
					>
						Push API docs
					</a>
				</div>
			</section>

			{me.data?.organizationRole === "owner" && (
				<section className="tp-card-danger">
					<div className="tp-card-head">
						<div>
							<h2
								className="tp-card-title"
								style={{ color: "var(--danger-text)" }}
							>
								Delete project
							</h2>
							<p className="tp-card-desc">
								Permanently deletes this project, all API keys, and every
								notification record. Type <strong>{project.name}</strong> to
								confirm.
							</p>
						</div>
					</div>

					<div className="tp-inline-form">
						<input
							className="tp-input"
							value={confirmName}
							onChange={(e) => setConfirmName(e.target.value)}
							placeholder={project.name}
							aria-label="Confirm project name"
						/>
						<button
							type="button"
							className="tp-btn tp-btn-danger"
							disabled={confirmName !== project.name || remove.isPending}
							onClick={() => remove.mutate()}
						>
							{remove.isPending ? "Deleting…" : "Delete project"}
						</button>
					</div>

					{remove.error && (
						<div style={{ marginTop: 12 }}>
							<ErrorBanner error={remove.error} />
						</div>
					)}
				</section>
			)}
		</div>
	);
}
