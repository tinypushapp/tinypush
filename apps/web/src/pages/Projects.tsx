import { createProject, listProjects } from "@tinypush/sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { unwrap } from "../api.ts";
import { Empty, ErrorText, formValues, Time } from "../components.tsx";

export function Projects() {
	const qc = useQueryClient();
	const navigate = useNavigate();
	const projects = useQuery({
		queryKey: ["projects"],
		queryFn: () => unwrap(listProjects()),
	});
	const create = useMutation({
		mutationFn: (name: string) => unwrap(createProject({ body: { name } })),
		onSuccess: (project) => {
			qc.invalidateQueries({ queryKey: ["projects"] });
			navigate(`/projects/${project.id}/api-keys`);
		},
	});

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		create.mutate(formValues(e.currentTarget).name ?? "");
	}

	return (
		<>
			<h1>Projects</h1>
			<p className="muted">
				Each project has its own API keys and notifications, e.g. one per app or
				environment.
			</p>
			<form className="row" onSubmit={onSubmit}>
				<input
					name="name"
					placeholder="New project name"
					required
					maxLength={100}
				/>
				<button type="submit" disabled={create.isPending}>
					Create project
				</button>
			</form>
			<ErrorText error={create.error ?? projects.error} />
			{projects.data?.data.length === 0 && <Empty>No projects yet.</Empty>}
			<div className="cards">
				{projects.data?.data.map((p) => (
					<Link key={p.id} to={`/projects/${p.id}`} className="card link-card">
						<strong>{p.name}</strong>
						<span className="muted small">
							Created <Time value={p.createdAt} />
						</span>
					</Link>
				))}
			</div>
		</>
	);
}
