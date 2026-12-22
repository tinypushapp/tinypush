import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { type Db, schema } from "../src/core/db/index.js";
import {
	currentPeriod,
	HOSTED_PLANS,
	recordAndCheckNotifications,
} from "../src/core/limits.js";
import { test } from "./helpers/db.js";

const FREE_LIMIT = HOSTED_PLANS.free.monthlyNotifications ?? 0;

async function seedOrg(tx: Db, sent?: number) {
	const [org] = await tx
		.insert(schema.organizations)
		.values({ name: "Usage" })
		.returning();
	if (!org) throw new Error("seed failed");
	if (sent !== undefined) {
		await tx.insert(schema.usageMonthly).values({
			organizationId: org.id,
			period: currentPeriod(),
			notificationsSent: sent,
		});
	}
	return org.id;
}

async function sentThisMonth(tx: Db, organizationId: string) {
	const [row] = await tx
		.select()
		.from(schema.usageMonthly)
		.where(eq(schema.usageMonthly.organizationId, organizationId));
	return row?.notificationsSent;
}

describe("usage counter (Postgres)", () => {
	test("adds up sends in one row per month", async ({ tx }) => {
		const org = await seedOrg(tx);
		await recordAndCheckNotifications(tx, org, 3, "hosted");
		await recordAndCheckNotifications(tx, org, 4, "hosted");
		expect(await sentThisMonth(tx, org)).toBe(7);
	});

	test("allows exactly the limit, then rejects without counting", async ({
		tx,
	}) => {
		const org = await seedOrg(tx, FREE_LIMIT - 1);
		await expect(
			recordAndCheckNotifications(tx, org, 2, "hosted"),
		).rejects.toMatchObject({ status: 429 });
		expect(await sentThisMonth(tx, org)).toBe(FREE_LIMIT - 1);

		await recordAndCheckNotifications(tx, org, 1, "hosted");
		expect(await sentThisMonth(tx, org)).toBe(FREE_LIMIT);
		await expect(
			recordAndCheckNotifications(tx, org, 1, "hosted"),
		).rejects.toMatchObject({ status: 429 });
		expect(await sentThisMonth(tx, org)).toBe(FREE_LIMIT);
	});
});
