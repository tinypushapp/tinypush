import {
	acceptInvitation,
	completeOnboarding,
	completeSignup,
	forgotPassword,
	getInvitation,
	joinOrganization,
	login,
	resetPassword,
	startSignup,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";
import { API_BASE_URL } from "../../../lib/config.ts";

export type OAuthProvider = "google" | "github";

export interface LoginInput {
	email: string;
	password: string;
}

export interface StartSignupInput {
	name: string;
	email: string;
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
	startSignup(body: StartSignupInput) {
		return unwrap(startSignup({ body }));
	},
	completeSignup(token: string, password: string) {
		return unwrap(completeSignup({ body: { token, password } }));
	},
	forgotPassword(email: string) {
		return unwrap(forgotPassword({ body: { email } }));
	},
	resetPassword(token: string, newPassword: string) {
		return unwrap(resetPassword({ body: { token, newPassword } }));
	},
	getInvitation(token: string) {
		return unwrap(getInvitation({ body: { token } }));
	},
	acceptInvitation(body: { token: string; name: string; password: string }) {
		return unwrap(acceptInvitation({ body }));
	},
	joinOrganization(token: string) {
		return unwrap(joinOrganization({ body: { token } }));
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

export type AuthResult = Awaited<ReturnType<typeof authService.login>>;
