import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsService } from "../services/settings.service.ts";

export function useOrgSettings() {
	const qc = useQueryClient();

	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => settingsService.getOrganization(),
	});

	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => settingsService.getMe(),
	});

	const renameOrg = useMutation({
		mutationFn: (name: string) => settingsService.updateOrganization(name),
		onSuccess: (updated) => {
			qc.setQueryData(["organization"], updated);
		},
	});

	const updatePassword = useMutation({
		mutationFn: (v: { currentPassword: string; newPassword: string }) =>
			settingsService.changePassword(v.currentPassword, v.newPassword),
	});

	return { org, user, renameOrg, updatePassword };
}
