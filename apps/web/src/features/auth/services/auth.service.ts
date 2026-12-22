import {
	completeOnboarding,
	forgotPassword,
	login,
	resetPassword,
	signup,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";
import { API_BASE_URL } from "../../../lib/config.ts";

export type OAuthProvider = "google" | "github";

export interface LoginInput {
	email: string;
	password: string;
}

export interface SignupInput extends LoginInput {
	turnstileToken?: string;
}

export interface OnboardingInput {
	organizationName: string;
	techStack?: string;
	useCase?: string;
	projectStage?: string;
}

export const authService = {
	login(body: LoginInput) {
		return unwrap(login({ body }));
	},
	signup(body: SignupInput) {
		return unwrap(signup({ body }));
	},
	forgotPassword(email: string) {
		return unwrap(forgotPassword({ body: { email } }));
	},
	resetPassword(token: string, newPassword: string) {
		return unwrap(resetPassword({ body: { token, newPassword } }));
	},
	completeOnboarding(body: OnboardingInput) {
		return unwrap(completeOnboarding({ body }));
	},
	getOAuthUrl(provider: OAuthProvider, mode: "login" | "signup"): string {
		const redirectUri = `${window.location.origin}/auth/callback`;
		const params = new URLSearchParams({
			mode,
			redirect_uri: redirectUri,
		});
		return `${API_BASE_URL}/v1/auth/oauth/${provider}?${params.toString()}`;
	},
};
