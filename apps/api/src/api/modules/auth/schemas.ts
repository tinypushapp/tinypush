import { z } from "zod";

export const credentials = z.object({
	email: z.email().transform((e) => e.toLowerCase()),
	password: z.string().min(8).max(128),
});

export const signupBody = credentials.extend({
	organizationName: z.string().min(1).max(100),
});

export const publicUser = z.object({
	id: z.uuid(),
	email: z.email(),
	organizationId: z.uuid(),
	createdAt: z.date(),
});

export const authResponse = z.object({ user: publicUser, token: z.string() });
