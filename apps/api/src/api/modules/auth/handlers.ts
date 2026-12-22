import { and, eq, sql } from "drizzle-orm";
import type { Request, Response } from "express";
import type { z } from "zod";
import { TtlCache } from "../../../core/cache.js";
import { type Db, db, schema } from "../../../core/db/index.js";
import { enqueue } from "../../../core/jobs.js";
import { verifyPasswordResetToken } from "../../../core/password-reset.js";
import { verifySignupToken } from "../../../core/signup-link.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { clientIp } from "../../http/rate-limit.js";
import { hashPassword, verifyPassword } from "./crypto.js";
import { signOAuthState, signUserToken, verifyOAuthState } from "./jwt.js";
import { forgetSessionVersion, isSuperAdmin } from "./middleware.js";
import {
	buildAuthorizeUrl,
	buildCallbackUrl,
	exchangeCodeForProfile,
	getProviderCredentials,
	type OAuthProfile,
	type OAuthProvider,
	resolveRedirectUri,
} from "./oauth.js";
import type {
	authResponse,
	changePasswordBody,
	completeSignupBody,
	credentials,
	forgotPasswordBody,
	oauthCallbackQuery,
	oauthProviderParams,
	oauthStartQuery,
	onboardingBody,
	publicUser,
	resetPasswordBody,
	sessionToken,
	startSignupBody,
} from "./schemas.js";
import { verifyTurnstile } from "./turnstile.js";

const { users, organizations, projects, oauthAccounts } = schema;
export const publicUserCols = {
	id: users.id,
	email: users.email,
	name: users.name,
	organizationId: users.organizationId,
	role: users.role,
	termsAcceptedAt: users.termsAcceptedAt,
	onboardingCompletedAt: users.onboardingCompletedAt,
	onboardingProfile: users.onboardingProfile,
	createdAt: users.createdAt,
};
const sessionCols = { ...publicUserCols, sessionVersion: users.sessionVersion };

const toPublicUser = <
	T extends {
		id: string;
		email: string;
		name: string | null;
		organizationId: string;
		role: "member" | "admin";
		termsAcceptedAt: Date | null;
		onboardingCompletedAt: Date | null;
		onboardingProfile: {
			techStack?: string;
			useCase?: string;
			projectStage?: string;
		} | null;
		createdAt: Date;
	},
>(
	u: T,
	organizationSuspended = false,
): z.input<typeof publicUser> => ({
	id: u.id,
	email: u.email,
	name: u.name,
	organizationId: u.organizationId,
	role: u.role,
	isSuperAdmin: isSuperAdmin(u),
	organizationSuspended,
	termsAccepted: !!u.termsAcceptedAt,
	onboardingCompleted: !!u.onboardingCompletedAt,
	onboardingProfile: u.onboardingProfile,
	createdAt: u.createdAt,
});

const isOrgSuspended = async (orgId: string) => {
	const [o] = await db
		.select({ suspendedAt: organizations.suspendedAt })
		.from(organizations)
		.where(eq(organizations.id, orgId));
	return !!o?.suspendedAt;
};
type AuthResponse = z.input<typeof authResponse>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Call only once the owner has proven the address is theirs. */
async function createAccountWithOrg(
	tx: Tx,
	input: {
		email: string;
		name?: string | undefined;
		passwordHash: string | null;
		organizationName: string;
	},
) {
	const org = first(
		await tx
			.insert(organizations)
			.values({ name: input.organizationName })
			.returning(),
	);
	await tx.insert(projects).values({ organizationId: org.id, name: "Default" });
	return first(
		await tx
			.insert(users)
			.values({
				email: input.email,
				name: input.name ?? null,
				passwordHash: input.passwordHash,
				emailVerifiedAt: new Date(),
				organizationId: org.id,
				termsAcceptedAt: new Date(),
			})
			.returning(sessionCols),
	);
}

const FREE_EMAIL_DOMAINS = new Set([
	"gmail.com",
	"googlemail.com",
	"outlook.com",
	"hotmail.com",
	"live.com",
	"yahoo.com",
	"icloud.com",
	"me.com",
	"proton.me",
	"protonmail.com",
	"example.com",
]);

const deriveOrganizationName = (name: string | undefined, email: string) => {
	const trimmedName = name?.trim();
	if (trimmedName) {
		return `${trimmedName}'s Workspace`.slice(0, 100);
	}
	const [localPart = "", domain = ""] = email.split("@");
	const cleanDomain = domain.toLowerCase();
	if (cleanDomain && !FREE_EMAIL_DOMAINS.has(cleanDomain)) {
		const company = cleanDomain.split(".")[0]?.replace(/[-_]+/g, " ").trim();
		if (company) {
			const capitalized = company.replace(/\b\w/g, (c) => c.toUpperCase());
			return capitalized.slice(0, 100);
		}
	}
	return (localPart.trim() || "Workspace").slice(0, 100);
};

/**
 * The provider has just proven who owns this address. If nobody had before, the
 * account may have been registered by someone else to wait for its owner, so its
 * password and sessions stop working. The owner can set a password by email.
 */
async function claimAccount(tx: Tx, user: typeof users.$inferSelect) {
	if (user.emailVerifiedAt) return user;
	const claimed = first(
		await tx
			.update(users)
			.set({
				emailVerifiedAt: new Date(),
				passwordHash: null,
				sessionVersion: sql`${users.sessionVersion} + 1`,
			})
			.where(eq(users.id, user.id))
			.returning(sessionCols),
	);
	return claimed;
}

async function findOrCreateOAuthUser(
	provider: OAuthProvider,
	profile: OAuthProfile,
) {
	return db.transaction(async (tx) => {
		const linked = await tx.query.oauthAccounts.findFirst({
			where: and(
				eq(oauthAccounts.provider, provider),
				eq(oauthAccounts.providerAccountId, profile.providerAccountId),
			),
		});
		if (linked) {
			return first(
				await tx
					.select(sessionCols)
					.from(users)
					.where(eq(users.id, linked.userId)),
				new HttpError(401, "user_not_found"),
			);
		}

		const existing = await tx.query.users.findFirst({
			where: eq(users.email, profile.email),
		});
		const user =
			(existing && (await claimAccount(tx, existing))) ??
			(await createAccountWithOrg(tx, {
				email: profile.email,
				name: profile.name?.trim().slice(0, 100) || undefined,
				passwordHash: null,
				organizationName: deriveOrganizationName(profile.name, profile.email),
			}));

		await tx.insert(oauthAccounts).values({
			userId: user.id,
			provider,
			providerAccountId: profile.providerAccountId,
			email: profile.email,
		});
		return user;
	});
}

const sessionTokenFor = (u: {
	id: string;
	organizationId: string;
	sessionVersion: number;
}) => signUserToken({ sub: u.id, org: u.organizationId, sv: u.sessionVersion });

/** One signup email per address a minute, so the form can't flood an inbox. */
const recentSignups = new TtlCache<true>(60_000);

/** Creates nothing yet: the worker emails a link that finishes the signup. */
export async function startSignup({
	body,
	req,
}: {
	body: z.output<typeof startSignupBody>;
	req: Request;
}) {
	await verifyTurnstile(body.turnstileToken, clientIp(req));
	if (recentSignups.get(body.email)) return;
	recentSignups.set(body.email, true);
	await enqueue(
		db,
		"send_signup_link",
		{ email: body.email, name: body.name },
		{ maxAttempts: 5 },
	);
}

/** Every signup creates its own organization with a default project. */
export async function completeSignup({
	body,
}: {
	body: z.output<typeof completeSignupBody>;
}): Promise<AuthResponse> {
	const { email, name } = await verifySignupToken(body.token).catch(() => {
		throw new HttpError(400, "invalid_signup_token");
	});
	const passwordHash = await hashPassword(body.password);
	const user = await db.transaction(async (tx) => {
		const existing = await tx.query.users.findFirst({
			where: eq(users.email, email),
		});
		if (existing) throw new HttpError(409, "email_taken");
		return createAccountWithOrg(tx, {
			email,
			name,
			passwordHash,
			organizationName: deriveOrganizationName(name, email),
		});
	});
	return { user: toPublicUser(user), token: await sessionTokenFor(user) };
}

export async function login({
	body,
}: {
	body: z.output<typeof credentials>;
}): Promise<AuthResponse> {
	const user = await db.query.users.findFirst({
		where: eq(users.email, body.email),
	});
	if (
		!user?.passwordHash ||
		!(await verifyPassword(body.password, user.passwordHash))
	) {
		throw new HttpError(401, "invalid_credentials");
	}
	const { passwordHash: _, ...publicFields } = user;
	return {
		user: toPublicUser(
			publicFields,
			await isOrgSuspended(publicFields.organizationId),
		),
		token: await sessionTokenFor(user),
	};
}

export async function me({ auth }: { auth: UserAuth }) {
	const { suspendedAt, ...user } = first(
		await db
			.select({ ...publicUserCols, suspendedAt: organizations.suspendedAt })
			.from(users)
			.innerJoin(organizations, eq(organizations.id, users.organizationId))
			.where(eq(users.id, auth.userId)),
		new HttpError(401, "user_not_found"),
	);
	return toPublicUser(user, !!suspendedAt);
}

export async function completeOnboarding({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof onboardingBody>;
}) {
	const user = await db.transaction(async (tx) => {
		const existing = first(
			await tx
				.select(publicUserCols)
				.from(users)
				.where(eq(users.id, auth.userId)),
			new HttpError(401, "user_not_found"),
		);

		if (!existing.termsAcceptedAt && body.acceptedTerms === false) {
			throw new HttpError(400, "terms_required");
		}

		await tx
			.update(organizations)
			.set({ name: body.organizationName })
			.where(eq(organizations.id, auth.organizationId));

		const profile = {
			...(body.techStack ? { techStack: body.techStack } : {}),
			...(body.useCase ? { useCase: body.useCase } : {}),
			...(body.projectStage ? { projectStage: body.projectStage } : {}),
		};

		return first(
			await tx
				.update(users)
				.set({
					termsAcceptedAt: existing.termsAcceptedAt ?? new Date(),
					onboardingCompletedAt: existing.onboardingCompletedAt ?? new Date(),
					onboardingProfile: Object.keys(profile).length > 0 ? profile : null,
				})
				.where(eq(users.id, auth.userId))
				.returning(publicUserCols),
		);
	});

	return toPublicUser(user, await isOrgSuspended(user.organizationId));
}

export async function changePassword({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof changePasswordBody>;
}): Promise<z.input<typeof sessionToken>> {
	const user = first(
		await db
			.select({ passwordHash: users.passwordHash })
			.from(users)
			.where(eq(users.id, auth.userId)),
		new HttpError(401, "user_not_found"),
	);
	if (
		!user.passwordHash ||
		!(await verifyPassword(body.currentPassword, user.passwordHash))
	) {
		throw new HttpError(
			400,
			user.passwordHash ? "wrong_password" : "password_not_set",
		);
	}
	const updated = first(
		await db
			.update(users)
			.set({
				passwordHash: await hashPassword(body.newPassword),
				sessionVersion: sql`${users.sessionVersion} + 1`,
			})
			.where(eq(users.id, auth.userId))
			.returning(sessionCols),
	);
	forgetSessionVersion(auth.userId);
	return { token: await sessionTokenFor(updated) };
}

/** One reset email per address a minute, so the form can't flood an inbox. */
const recentResets = new TtlCache<true>(60_000);

/**
 * Always succeeds, so the answer never reveals which addresses have accounts.
 * The worker looks the user up and sends the email.
 */
export async function forgotPassword({
	body,
}: {
	body: z.output<typeof forgotPasswordBody>;
}) {
	if (recentResets.get(body.email)) return;
	recentResets.set(body.email, true);
	// Few attempts: a link that arrives an hour late is no use to anyone.
	await enqueue(
		db,
		"send_password_reset",
		{ email: body.email },
		{ maxAttempts: 5 },
	);
}

/**
 * Also gives accounts that signed up with Google or GitHub a first password.
 * Signs out every session, in case someone else had the old password.
 */
export async function resetPassword({
	body,
}: {
	body: z.output<typeof resetPasswordBody>;
}) {
	const invalid = new HttpError(400, "invalid_reset_token");
	const reset = await verifyPasswordResetToken(body.token).catch(() => {
		throw invalid;
	});
	const user = first(
		await db
			.select({ id: users.id, passwordHash: users.passwordHash })
			.from(users)
			.where(eq(users.id, reset.userId)),
		invalid,
	);
	if (!reset.matchesPassword(user)) throw invalid;
	const passwordHash = await hashPassword(body.newPassword);
	// Rechecks the old hash, so two requests can't both use the same token.
	first(
		await db
			.update(users)
			.set({
				passwordHash,
				emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
				sessionVersion: sql`${users.sessionVersion} + 1`,
			})
			.where(
				and(
					eq(users.id, user.id),
					sql`${users.passwordHash} is not distinct from ${user.passwordHash}`,
				),
			)
			.returning({ id: users.id }),
		invalid,
	);
	forgetSessionVersion(user.id);
}

const redirectWithQuery = (
	res: Response,
	baseUrl: string,
	params: Record<string, string>,
) => {
	const target = new URL(baseUrl);
	for (const [k, v] of Object.entries(params)) {
		target.searchParams.set(k, v);
	}
	res.redirect(302, target.toString());
};

export async function oauthStart({
	params,
	query,
	req,
	res,
}: {
	params: z.output<typeof oauthProviderParams>;
	query: z.output<typeof oauthStartQuery>;
	req: Request;
	res: Response;
}) {
	getProviderCredentials(params.provider);
	const redirectUri = resolveRedirectUri(query.redirect_uri);
	const callbackUrl = buildCallbackUrl(req, params.provider);
	const state = await signOAuthState({
		provider: params.provider,
		redirectUri,
		callbackUrl,
	});
	res.redirect(302, buildAuthorizeUrl(params.provider, { callbackUrl, state }));
}

export async function oauthCallback({
	params,
	query,
	res,
}: {
	params: z.output<typeof oauthProviderParams>;
	query: z.output<typeof oauthCallbackQuery>;
	res: Response;
}) {
	if (!query.state) throw new HttpError(400, "invalid_oauth_state");
	let state: Awaited<ReturnType<typeof verifyOAuthState>>;
	try {
		state = await verifyOAuthState(query.state);
	} catch {
		throw new HttpError(400, "invalid_oauth_state");
	}
	if (state.provider !== params.provider) {
		throw new HttpError(400, "invalid_oauth_state");
	}

	if (query.error) {
		const code =
			query.error === "access_denied"
				? "oauth_access_denied"
				: "oauth_provider_error";
		return redirectWithQuery(res, state.redirectUri, { error: code });
	}
	if (!query.code) {
		return redirectWithQuery(res, state.redirectUri, {
			error: "oauth_missing_code",
		});
	}

	try {
		const profile = await exchangeCodeForProfile(params.provider, {
			code: query.code,
			callbackUrl: state.callbackUrl,
		});
		const user = await findOrCreateOAuthUser(params.provider, profile);
		forgetSessionVersion(user.id); // after the commit: it may have changed
		const token = await sessionTokenFor(user);
		return redirectWithQuery(res, state.redirectUri, { token });
	} catch (err) {
		if (err instanceof HttpError) {
			return redirectWithQuery(res, state.redirectUri, { error: err.message });
		}
		throw err;
	}
}
