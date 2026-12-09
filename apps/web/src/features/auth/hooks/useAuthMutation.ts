import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { session } from "../../../session.ts";
import {
	authService,
	type LoginInput,
	type SignupInput,
} from "../services/auth.service.ts";

export type AuthMode = "login" | "signup";

export function useAuthMutation(mode: AuthMode) {
	const navigate = useNavigate();

	return useMutation({
		mutationFn: (values: Record<string, string>) => {
			const credentials: LoginInput = {
				email: values.email ?? "",
				password: values.password ?? "",
			};

			if (mode === "login") {
				return authService.login(credentials);
			}

			const signupBody: SignupInput = {
				...credentials,
				organizationName: values.organizationName ?? "",
			};
			return authService.signup(signupBody);
		},
		onSuccess: (res) => {
			session.set(res.token);
			navigate("/projects");
		},
	});
}
