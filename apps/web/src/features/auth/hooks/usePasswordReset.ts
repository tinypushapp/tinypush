import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { session } from "../../../session.ts";
import { authService } from "../services/auth.service.ts";

export function useForgotPassword() {
	return useMutation({
		mutationFn: (email: string) => authService.forgotPassword(email),
	});
}

export function useResetPassword() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (v: { token: string; newPassword: string }) =>
			authService.resetPassword(v.token, v.newPassword),
		onSuccess: () => {
			// This browser may be signed in, possibly to another account.
			session.clear();
			queryClient.clear();
			navigate("/login?reset=1", { replace: true });
		},
	});
}
