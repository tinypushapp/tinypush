import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { session } from "../../../session.ts";
import {
	type AuthResult,
	authService,
	type LoginInput,
	type StartSignupInput,
} from "../services/auth.service.ts";

export type AuthMode = "login" | "signup";

/** Stores the session and opens the dashboard, or setup for a new account. */
function useEnterDashboard() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	return (res: AuthResult) => {
		// This browser may have been signed in to another account.
		session.clear();
		queryClient.clear();
		session.set(res.token);
		queryClient.setQueryData(["me"], res.user);
		navigate(res.user.onboardingCompleted ? "/home" : "/onboarding", {
			replace: true,
		});
	};
}

export function useLogin() {
	return useMutation({
		mutationFn: (input: LoginInput) => authService.login(input),
		onSuccess: useEnterDashboard(),
	});
}

export function useStartSignup() {
	return useMutation({
		mutationFn: (input: StartSignupInput) => authService.startSignup(input),
	});
}

export function useCompleteSignup() {
	return useMutation({
		mutationFn: (v: { token: string; password: string }) =>
			authService.completeSignup(v.token, v.password),
		onSuccess: useEnterDashboard(),
	});
}
