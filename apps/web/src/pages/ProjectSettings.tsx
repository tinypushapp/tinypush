import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteProject, updateProject } from "@tinypush/sdk";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import { unwrap } from "../api.ts";
import { CopyCode, ErrorText, Field, formValues } from "../components.tsx";
import { useProject, useProjectId } from "./ProjectLayout.tsx";

export function ProjectSettings() {
	const projectId = useProjectId();
	const project = useProject().data;
	const qc = useQueryClient();
	const navigate = useNavigate();
	const [confirmName, setConfirmName] = useState("");

	const rename = useMutation({
		mutationFn: (name: string) =>
			unwrap(updateProject({ path: { projectId }, body: { name } })),
		onSuccess: (p) => {
			qc.setQueryData(["project", projectId], p);
			qc.invalidateQueries({ queryKey: ["projects"] });
		},
	});
	const remove = useMutation({
		mutationFn: () => unwrap(deleteProject({ path: { projectId } })),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["projects"] });
			navigate("/projects");
		},
	});

	if (!project) return null;

	function onRename(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		rename.mutate(formValues(e.currentTarget).name ?? "");
	}

	return (
		<>
			<section className="card stack">
				<h3>General</h3>
				<Field label="Project ID">
					<CopyCode value={project.id} />
				</Field>
				<form className="row" onSubmit={onRename}>
					<input
						name="name"
						defaultValue={project.name}
						required
						maxLength={100}
					/>
					<button type="submit" disabled={rename.isPending}>
						Rename
					</button>
					{rename.isSuccess && <span className="muted small">Saved</span>}
				</form>
				<ErrorText error={rename.error} />
			</section>

			<section className="card stack danger-zone">
				<h3>Delete project</h3>
				<p className="muted">
					This permanently deletes the project, its API keys and all of its
					notifications. Type <strong>{project.name}</strong> to confirm.
				</p>
				<div className="row">
					<input
						value={confirmName}
						onChange={(e) => setConfirmName(e.target.value)}
						placeholder={project.name}
					/>
					<button
						type="button"
						className="danger"
						disabled={confirmName !== project.name || remove.isPending}
						onClick={() => remove.mutate()}
					>
						Delete project
					</button>
				</div>
				<ErrorText error={remove.error} />
			</section>
		</>
	);
}
