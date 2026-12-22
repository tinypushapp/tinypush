import { and, eq, sql } from "drizzle-orm";
import type { Express } from "express";
import type { JobHelpers } from "graphile-worker";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, vi } from "vitest";
import { config } from "../src/core/config.js";
import { type Db, dbContext, schema } from "../src/core/db/index.js";
import { signInvitationToken } from "../src/core/invitation-link.js";
import { forgetOrgPlan } from "../src/core/limits.js";
import { signSignupToken } from "../src/core/signup-link.js";
import { sendInvitation } from "../src/worker/tasks/send-invitation.js";
import { test } from "./helpers/db.js";
import {
	authed,
	createKey,
	password,
	signup,
	uniqueEmail,
} from "./helpers/fixtures.js";

const fetchMock = vi.fn<typeof fetch>();
beforeAll(() => {
	config.email = { resendApiKey: "re_test", from: "tinypush <no@test.dev>" };
	vi.stubGlobal("fetch", fetchMock);
});
beforeEach(() => {
	fetchMock.mockImplementation(async () => Response.json({ id: "email" }));
});
afterAll(() => {
	config.email = undefined;
	vi.unstubAllGlobals();
});

type Account = Awaited<ReturnType<typeof signup>>;

const invite = (owner: Account, email: string, role?: "owner" | "member") =>
	owner.as.post("/v1/organization/invitations").send({ email, role });

async function inviteToken(owner: Account, email: string, role?: "owner") {
	const res = await invite(owner, email, role);
	expect(res.status).toBe(201);
	return signInvitationToken(res.body.id);
}

const post = (app: Express, path: string, body: object) =>
	request(app).post(`/v1/auth/invitation${path}`).send(body);

const session = (app: Express, token: string) => authed(app, `Bearer ${token}`);

/** Invites a new address and accepts, as if from the emailed link. */
async function addMember(app: Express, owner: Account, role?: "owner") {
	const email = uniqueEmail();
	const token = await inviteToken(owner, email, role);
	const res = await post(app, "/accept", { token, name: "Grace", password });
	expect(res.status).toBe(201);
	return {
		email,
		user: res.body.user,
		as: session(app, res.body.token),
	};
}

/** Joins with an account that already has its own organization. */
async function join(app: Express, owner: Account, account: Account) {
	const token = await inviteToken(owner, account.email);
	const res = await account.as.post("/v1/auth/invitation/join").send({ token });
	expect(res.status).toBe(200);
	return session(app, res.body.token);
}

describe("invitations", () => {
	test("someone new joins from the email with a name and password", async ({
		app,
		tx,
	}) => {
		const owner = await signup(app);
		const email = uniqueEmail();
		const created = await invite(owner, email.toUpperCase());
		expect(created.status).toBe(201);
		expect(created.body).toMatchObject({ email, role: "member" });
		// The inviter must never get the link: it proves the address.
		expect(Object.keys(created.body)).not.toContain("token");

		const jobs = (await tx.execute(
			sql`select j.payload from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where t.identifier = 'send_invitation' and j.payload->>'invitationId' = ${created.body.id}`,
		)) as unknown as { payload: unknown }[];
		expect(jobs).toHaveLength(1);
		await dbContext.run(tx, async () =>
			sendInvitation(jobs[0]?.payload, {} as unknown as JobHelpers),
		);
		const mail = fetchMock.mock.calls
			.map(([, init]) => JSON.parse(String(init?.body)))
			.find((m) => m.to === email);
		expect(mail.text).toContain(owner.email);
		expect(JSON.stringify(mail)).not.toContain("Acme"); // free text
		const link = new URL(mail.text.match(/https?:\S+/)[0]);
		expect(link.pathname).toBe("/accept-invite");
		const token = link.hash.replace("#token=", "");

		const preview = await post(app, "", { token });
		expect(preview.body).toEqual({
			email,
			organizationName: "Acme's Workspace",
			hasAccount: false,
		});

		const body = { token, name: "Grace", password };
		const res = await post(app, "/accept", body);
		expect(res.status).toBe(201);
		expect(res.body.user).toMatchObject({
			email,
			name: "Grace",
			organizationId: owner.user.organizationId,
			organizationRole: "member",
			onboardingCompleted: true,
		});
		const as = session(app, res.body.token);
		expect((await as.get("/v1/projects")).body.data[0].id).toBe(
			owner.projectId,
		);
		expect((await owner.as.get("/v1/organization")).body.usage).toMatchObject({
			teamMembers: 2,
		});
		expect(
			(await owner.as.get("/v1/organization/invitations")).body.data,
		).toEqual([]);

		const again = await post(app, "/accept", body);
		expect(again.status).toBe(400);
		expect(again.body.error).toBe("invalid_invitation");
	});

	test("someone with an account joins and keeps their own organization", async ({
		app,
	}) => {
		const owner = await signup(app);
		const guest = await signup(app);
		const token = await inviteToken(owner, guest.email);
		expect((await post(app, "", { token })).body.hasAccount).toBe(true);

		// The link alone must not open or change an existing account.
		const accept = await post(app, "/accept", { token, name: "X", password });
		expect(accept.status).toBe(409);
		expect(accept.body.error).toBe("email_taken");
		expect((await post(app, "/join", { token })).status).toBe(401);

		const res = await guest.as.post("/v1/auth/invitation/join").send({ token });
		expect(res.status).toBe(200);
		const as = session(app, res.body.token);
		expect((await as.get("/v1/me")).body).toMatchObject({
			organizationId: owner.user.organizationId,
			organizationRole: "member",
		});
		const mine = await as.get("/v1/me/organizations");
		expect(
			mine.body.data.map((o: { id: string; role: string }) => [o.id, o.role]),
		).toEqual(
			expect.arrayContaining([
				[guest.user.organizationId, "owner"],
				[owner.user.organizationId, "member"],
			]),
		);
		// A session opened earlier stays on the organization it was opened for.
		expect((await guest.as.get("/v1/me")).body.organizationId).toBe(
			guest.user.organizationId,
		);

		const back = await as
			.post("/v1/me/organization")
			.send({ organizationId: guest.user.organizationId });
		const home = session(app, back.body.token);
		expect((await home.get("/v1/projects")).body.data[0].id).toBe(
			guest.projectId,
		);
		const stranger = await signup(app);
		const denied = await as
			.post("/v1/me/organization")
			.send({ organizationId: stranger.user.organizationId });
		expect(denied.status).toBe(404);
	});

	test("only the invited address can use it", async ({ app }) => {
		const owner = await signup(app);
		const other = await signup(app);
		const email = uniqueEmail();
		const token = await inviteToken(owner, email);
		const res = await other.as.post("/v1/auth/invitation/join").send({ token });
		expect(res.status).toBe(403);
		expect(res.body.error).toBe("invitation_for_someone_else");
		// The failed attempt didn't use it up.
		expect((await post(app, "", { token })).status).toBe(200);
	});

	test("stops working when cancelled, expired or made for something else", async ({
		app,
		tx,
	}) => {
		const owner = await signup(app);
		const [a, b] = [uniqueEmail(), uniqueEmail()];
		const cancelled = await inviteToken(owner, a);
		const expired = await inviteToken(owner, b);
		const list = await owner.as.get("/v1/organization/invitations");
		const idOf = (email: string) =>
			list.body.data.find((i: { email: string }) => i.email === email).id;

		const stranger = await signup(app);
		const url = `/v1/organization/invitations/${idOf(a)}`;
		expect((await stranger.as.delete(url)).status).toBe(404);
		expect((await owner.as.delete(url)).status).toBe(204);
		await tx
			.update(schema.invitations)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(schema.invitations.id, idOf(b)));

		const signupToken = await signSignupToken({ email: a, name: "A" });
		for (const token of [cancelled, expired, signupToken, "nope"]) {
			const res = await post(app, "/accept", { token, name: "A", password });
			expect(res.status).toBe(400);
			expect(res.body.error).toBe("invalid_invitation");
		}
		expect((await session(app, expired).get("/v1/me")).status).toBe(401);
	});

	test("refuses members and repeats within a minute", async ({ app }) => {
		const owner = await signup(app);
		const self = await invite(owner, owner.email);
		expect(self.body.error).toBe("already_member");
		const email = uniqueEmail();
		expect((await invite(owner, email)).status).toBe(201);
		const again = await invite(owner, email);
		expect(again.status).toBe(429);
		expect(again.body.error).toBe("invitation_just_sent");
	});
});

describe("members", () => {
	test("can use projects but not billing, settings or the team", async ({
		app,
	}) => {
		const owner = await signup(app);
		const member = await addMember(app, owner);
		const keys = `/v1/projects/${owner.projectId}/api-keys`;
		expect((await member.as.post(keys).send({ name: "k" })).status).toBe(201);
		const members = await member.as.get("/v1/organization/members");
		expect(members.body.data).toMatchObject([
			{ email: owner.email, role: "owner" },
			{ email: member.email, role: "member", name: "Grace" },
		]);

		const { as } = member;
		const self = `/v1/organization/members/${member.user.id}`;
		for (const attempt of [
			as.patch("/v1/organization").send({ name: "Mine" }),
			as.patch(self).send({ role: "owner" }),
			as.delete(`/v1/organization/members/${owner.user.id}`),
			as.get("/v1/organization/invitations"),
			as.post("/v1/organization/invitations").send({ email: uniqueEmail() }),
			as.delete(`/v1/projects/${owner.projectId}`),
			as.get("/v1/billing/history"),
			as.post("/v1/billing/checkout").send({ plan: "pro" }),
			as.post("/v1/billing/change-plan").send({ plan: "pro" }),
			as.post("/v1/billing/portal"),
			as.post("/v1/me/onboarding").send({ organizationName: "Mine" }),
		]) {
			const res = await attempt;
			expect(res.status).toBe(403);
			expect(res.body.error).toBe("owner_only");
		}
	});

	test("lose access at once when removed, and keep an account", async ({
		app,
	}) => {
		const owner = await signup(app);
		const member = await addMember(app, owner);
		expect((await member.as.get("/v1/projects")).status).toBe(200);
		const url = `/v1/organization/members/${member.user.id}`;
		expect((await owner.as.delete(url)).status).toBe(204);
		expect((await owner.as.delete(url)).status).toBe(404);
		expect((await member.as.get("/v1/projects")).status).toBe(401);

		const login = await request(app)
			.post("/v1/auth/login")
			.send({ email: member.email, password });
		expect(login.body.user.organizationRole).toBe("owner");
		expect(login.body.user.organizationId).not.toBe(owner.user.organizationId);
		const as = session(app, login.body.token);
		expect((await as.get("/v1/projects")).body.data).toMatchObject([
			{ name: "Default" },
		]);
	});

	test("an organization always keeps an owner", async ({ app }) => {
		const owner = await signup(app);
		const url = `/v1/organization/members/${owner.user.id}`;
		const member = await addMember(app, owner);
		for (const attempt of [
			owner.as.post("/v1/organization/leave"),
			owner.as.delete(url),
			owner.as.patch(url).send({ role: "member" }),
		]) {
			const res = await attempt;
			expect(res.status).toBe(409);
			expect(res.body.error).toBe("last_owner");
		}
		expect((await owner.as.get("/v1/me")).status).toBe(200);

		const promoted = await owner.as
			.patch(`/v1/organization/members/${member.user.id}`)
			.send({ role: "owner" });
		expect(promoted.status).toBe(204);
		expect((await member.as.get("/v1/organization/invitations")).status).toBe(
			200,
		);
		const left = await owner.as.post("/v1/organization/leave");
		expect(left.status).toBe(200);
		expect((await owner.as.get("/v1/me")).status).toBe(401);
		const next = await session(app, left.body.token).get("/v1/me");
		expect(next.body.organizationId).not.toBe(owner.user.organizationId);
	});

	test("leaving goes back to the user's own organization", async ({ app }) => {
		const owner = await signup(app);
		const guest = await signup(app);
		const as = await join(app, owner, guest);
		const left = await as.post("/v1/organization/leave");
		const me = await session(app, left.body.token).get("/v1/me");
		expect(me.body.organizationId).toBe(guest.user.organizationId);
	});

	test("changing the password keeps the open organization", async ({ app }) => {
		const owner = await signup(app);
		const guest = await signup(app);
		await join(app, owner, guest); // now opens the team at sign-in
		const res = await guest.as
			.post("/v1/me/password")
			.send({ currentPassword: password, newPassword: "another-pass" });
		const me = await session(app, res.body.token).get("/v1/me");
		expect(me.body.organizationId).toBe(guest.user.organizationId);
	});

	test("deleting an organization keeps accounts that belong elsewhere", async ({
		app,
		tx,
	}) => {
		const admin = await signup(app);
		await tx
			.update(schema.users)
			.set({ role: "admin" })
			.where(eq(schema.users.id, admin.user.id));
		const owner = await signup(app);
		const guest = await signup(app);
		await join(app, owner, guest);
		await createKey(app, owner.token, owner.projectId);
		const found = await admin.as.get(
			`/v1/admin/organizations?search=${encodeURIComponent(guest.email)}`,
		);
		expect(found.body.data).toHaveLength(2);
		expect(
			found.body.data.find(
				(o: { id: string }) => o.id === owner.user.organizationId,
			),
		).toMatchObject({ users: 2, ownerEmail: owner.email });

		const url = `/v1/admin/organizations/${owner.user.organizationId}`;
		expect((await admin.as.delete(url)).status).toBe(204);
		const login = await request(app)
			.post("/v1/auth/login")
			.send({ email: guest.email, password });
		expect(login.body.user.organizationId).toBe(guest.user.organizationId);
	});
});

describe("team size on hosted plans", { concurrent: false }, () => {
	const edition = config.edition;
	beforeAll(() => {
		config.edition = "hosted";
	});
	afterAll(() => {
		config.edition = edition;
	});

	const setPlan = async (tx: Db, orgId: string, plan: "free" | "pro") => {
		await tx
			.update(schema.organizations)
			.set({ plan })
			.where(eq(schema.organizations.id, orgId));
		forgetOrgPlan(orgId);
	};

	test("open invitations count, and a seat is checked again on joining", async ({
		app,
		tx,
	}) => {
		const owner = await signup(app);
		const orgId = owner.user.organizationId;
		const refused = await invite(owner, uniqueEmail());
		expect(refused.status).toBe(403);
		expect(refused.body.error).toBe("team_limit_exceeded");

		await setPlan(tx, orgId, "pro"); // 5 seats, one taken by the owner
		const emails = [1, 2, 3, 4].map(uniqueEmail);
		const tokens = [];
		for (const email of emails) tokens.push(await inviteToken(owner, email));
		expect((await invite(owner, uniqueEmail())).status).toBe(403);
		// An expired invitation frees its seat.
		await tx
			.update(schema.invitations)
			.set({ expiresAt: new Date(0) })
			.where(
				and(
					eq(schema.invitations.organizationId, orgId),
					eq(schema.invitations.email, emails[3] as string),
				),
			);
		expect((await invite(owner, uniqueEmail())).status).toBe(201);

		const accept = (token?: string) =>
			post(app, "/accept", { token, name: "Grace", password });
		expect((await accept(tokens[0])).status).toBe(201);
		await setPlan(tx, orgId, "free");
		const late = await accept(tokens[1]);
		expect(late.status).toBe(403);
		expect(late.body.error).toBe("team_limit_exceeded");
	});
});
