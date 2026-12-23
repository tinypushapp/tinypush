import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import { projectsService } from "../services/projects.service.ts";

export const useProjectId = () => useParams().projectId as string;

export function useProjectsList({ enabled = true } = {}) {
	return useQuery({
		queryKey: ["projects"],
		queryFn: () => projectsService.list(),
		enabled,
	});
}

export function useProject(projectId: string) {
	return useQuery({
		queryKey: ["project", projectId],
		queryFn: () => projectsService.get(projectId),
	});
}

export function useCreateProject() {
	const qc = useQueryClient();
	const navigate = useNavigate();

	return useMutation({
		mutationFn: (name: string) => projectsService.create(name),
		onSuccess: (project) => {
			qc.invalidateQueries({ queryKey: ["projects"] });
			navigate(`/projects/${project.id}/api-keys`);
		},
	});
}

export function useUpdateProject(projectId: string) {
	const qc = useQueryClient();

	return useMutation({
		mutationFn: (name: string) => projectsService.update(projectId, name),
		onSuccess: (project) => {
			qc.setQueryData(["project", projectId], project);
			qc.invalidateQueries({ queryKey: ["projects"] });
		},
	});
}

export function useDeleteProject(projectId: string) {
	const qc = useQueryClient();
	const navigate = useNavigate();

	return useMutation({
		mutationFn: () => projectsService.remove(projectId),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["projects"] });
			navigate("/projects");
		},
	});
}
