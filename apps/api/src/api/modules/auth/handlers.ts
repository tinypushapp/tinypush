import { eq } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../../../core/db/index.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { hashPassword, verifyPassword } from "./crypto.js";
import { signUserToken } from "./jwt.js";
import type { authResponse, credentials, signupBody } from "./schemas.js";

const { users, organizations, projects } = schema;
export const publicUserCols = {
	id: users.id,
	email: users.email,
	organizationId: users.organizationId,
	createdAt: users.createdAt,
};
type AuthResponse = z.input<typeof authResponse>;

/** Every signup creates its own organization with a default project. */
export async function signup({
	body,
}: {
	body: z.output<typeof signupBody>;
}): Promise<AuthResponse> {
	const passwordHash = await hashPassword(body.password);
	const user = await db.transaction(async (tx) => {
		const existing = await tx.query.users.findFirst({
			where: eq(users.email, body.email),
		});
		if (existing) throw new HttpError(409, "email_taken");
		const org = first(
			await tx
				.insert(organizations)
				.values({ name: body.organizationName })
				.returning(),
		);
		await tx
			.insert(projects)
			.values({ organizationId: org.id, name: "Default" });
		return first(
			await tx
				.insert(users)
				.values({ email: body.email, passwordHash, organizationId: org.id })
				.returning(publicUserCols),
		);
	});
	return {
		user,
		token: await signUserToken({ sub: user.id, org: user.organizationId }),
	};
}

export async function login({
	body,
}: {
	body: z.output<typeof credentials>;
}): Promise<AuthResponse> {
	const user = await db.query.users.findFirst({
		where: eq(users.email, body.email),
	});
	if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
		throw new HttpError(401, "invalid_credentials");
	}
	const { passwordHash: _, ...publicFields } = user;
	return {
		user: publicFields,
		token: await signUserToken({ sub: user.id, org: user.organizationId }),
	};
}

export async function me({ auth }: { auth: UserAuth }) {
	return first(
		await db
			.select(publicUserCols)
			.from(users)
			.where(eq(users.id, auth.userId)),
		new HttpError(401, "user_not_found"),
	);
}
