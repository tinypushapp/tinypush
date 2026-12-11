import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { session } from "../../../session.ts";
import { authService, type LoginInput } from "../services/auth.service.ts";

export type AuthMode = "login" | "signup";

export function useAuthMutation(mode: AuthMode) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (values: Record<string, string>) => {
			const credentials: LoginInput = {
				email: values.email ?? "",
				password: values.password ?? "",
			};

			if (mode === "login") {
				return authService.login(credentials);
			}

			return authService.signup({
				...credentials,
				// Hidden field the Turnstile widget adds inside the form.
				turnstileToken: values["cf-turnstile-response"] || undefined,
			});
		},
		onSuccess: (res) => {
			session.set(res.token);
			queryClient.setQueryData(["me"], res.user);
			navigate(res.user.onboardingCompleted ? "/home" : "/onboarding", {
				replace: true,
			});
		},
	});
}
