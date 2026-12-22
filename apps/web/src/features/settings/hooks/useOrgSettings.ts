import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { session } from "../../../session.ts";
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
	const isOwner = user.data?.organizationRole === "owner";

	const billingHistory = useQuery({
		queryKey: ["billing-history"],
		queryFn: () => settingsService.getBillingHistory(),
		enabled: isOwner && org.data?.usage.edition === "hosted",
	});

	const renameOrg = useMutation({
		mutationFn: (name: string) => settingsService.updateOrganization({ name }),
		onSuccess: (updated) => {
			qc.setQueryData(["organization"], updated);
		},
	});

	const toggleOverage = useMutation({
		mutationFn: (allowOverage: boolean) =>
			settingsService.updateOrganization({ allowOverage }),
		onSuccess: (updated) => {
			qc.setQueryData(["organization"], updated);
		},
	});

	const updatePassword = useMutation({
		mutationFn: (v: { currentPassword: string; newPassword: string }) =>
			settingsService.changePassword(v.currentPassword, v.newPassword),
		// Every other session is signed out; this one continues on a new token.
		onSuccess: ({ token }) => session.set(token),
	});

	const startCheckout = useMutation({
		mutationFn: (plan: "pro" | "scale") => settingsService.createCheckout(plan),
		onSuccess: ({ url }) => {
			window.location.assign(url);
		},
	});

	const changePlan = useMutation({
		mutationFn: (plan: "pro" | "scale") => settingsService.changePlan(plan),
	});

	const openPortal = useMutation({
		mutationFn: () => settingsService.createPortal(),
		onSuccess: ({ url }) => {
			window.location.assign(url);
		},
	});

	return {
		org,
		billingHistory,
		user,
		isOwner,
		renameOrg,
		toggleOverage,
		updatePassword,
		startCheckout,
		changePlan,
		openPortal,
	};
}
