import { eq } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../../../core/db/index.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import type { updateOrganizationBody } from "./schemas.js";

const { organizations } = schema;

export async function getOrganization({ auth }: { auth: UserAuth }) {
	return first(
		await db
			.select()
			.from(organizations)
			.where(eq(organizations.id, auth.organizationId)),
	);
}

export async function updateOrganization({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof updateOrganizationBody>;
}) {
	return first(
		await db
			.update(organizations)
			.set({ name: body.name })
			.where(eq(organizations.id, auth.organizationId))
			.returning(),
	);
}
