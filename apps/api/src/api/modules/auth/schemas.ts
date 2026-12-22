import { z } from "zod";
import { ORG_ROLES } from "../../../core/db/schema.js";

export const credentials = z.object({
	email: z.email().transform((e) => e.toLowerCase()),
	password: z.string().min(8).max(128),
});

export const personName = z.string().trim().min(1).max(100);

export const startSignupBody = z.object({
	name: personName,
	email: credentials.shape.email,
	/** Cloudflare Turnstile token; required when the server has a Turnstile key. */
	turnstileToken: z.string().max(2048).optional(),
});

export const completeSignupBody = z.object({
	token: z.string().min(1).max(2048),
	password: credentials.shape.password,
});

export const onboardingProfile = z.object({
	techStack: z.string().trim().min(1).max(60).optional(),
	useCase: z.string().trim().min(1).max(80).optional(),
	projectStage: z.string().trim().min(1).max(60).optional(),
});

export const onboardingBody = onboardingProfile.extend({
	organizationName: z.string().trim().min(1).max(100),
	acceptedTerms: z.boolean().optional(),
});

export const publicUser = z.object({
	id: z.uuid(),
	email: z.email(),
	name: z.string().nullable(),
	organizationId: z.uuid().describe("The organization open in this session"),
	organizationRole: z.enum(ORG_ROLES),
	role: z.enum(["member", "admin"]),
	isSuperAdmin: z.boolean().describe("Can open the admin console"),
	organizationSuspended: z
		.boolean()
		.describe("The organization is suspended: other routes answer 403"),
	termsAccepted: z.boolean(),
	onboardingCompleted: z.boolean(),
	onboardingProfile: onboardingProfile.nullable(),
	createdAt: z.date(),
});

export const changePasswordBody = z.object({
	currentPassword: z.string().min(1).max(128),
	newPassword: z.string().min(8).max(128),
});

export const forgotPasswordBody = credentials.pick({ email: true });

export const resetPasswordBody = z.object({
	token: z.string().min(1).max(2048),
	newPassword: z.string().min(8).max(128),
});

/** Other sessions are signed out; this token keeps the caller signed in. */
export const sessionToken = z.object({ token: z.string() });

export const authResponse = z.object({ user: publicUser, token: z.string() });

export const oauthProviderParams = z.object({
	provider: z.enum(["google", "github"]),
});

export const oauthStartQuery = z.object({
	redirect_uri: z.string().url().optional(),
	mode: z.enum(["login", "signup"]).optional(),
});

export const oauthCallbackQuery = z.object({
	code: z.string().min(1).optional(),
	state: z.string().min(1).optional(),
	error: z.string().min(1).optional(),
});
