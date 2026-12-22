import { sql } from "drizzle-orm";
import {
	boolean,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

const createdAt = () =>
	timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const id = () => uuid("id").primaryKey().default(sql`uuidv7()`);
const orgRef = () =>
	uuid("organization_id")
		.notNull()
		.references(() => organizations.id, { onDelete: "cascade" });
const projectRef = () =>
	uuid("project_id")
		.notNull()
		.references(() => projects.id, { onDelete: "cascade" });

export const PLAN_NAMES = ["free", "pro", "scale"] as const;
export type PlanName = (typeof PLAN_NAMES)[number];

export const organizations = pgTable("organizations", {
	id: id(),
	name: text("name").notNull(),
	plan: text("plan", { enum: PLAN_NAMES }).notNull().default("free"),
	// Orgs from the free early preview keep its limits until this date
	// (at least 30 days' notice was promised). Null for newer orgs.
	previewUntil: timestamp("preview_until", { withTimezone: true }),
	allowOverage: boolean("allow_overage").notNull().default(false),
	billingCustomerId: text("billing_customer_id"),
	// The one Dodo subscription that decides `plan`. Kept while it is on hold
	// or paused (it can resume), cleared once it has ended.
	billingSubscriptionId: text("billing_subscription_id"),
	// Dodo's timestamp of the last applied event, to skip late deliveries.
	billingEventAt: timestamp("billing_event_at", { withTimezone: true }),
	// Payment failed: the plan is kept for a grace period from this moment.
	billingOnHoldSince: timestamp("billing_on_hold_since", {
		withTimezone: true,
	}),
	planUpdatedAt: timestamp("plan_updated_at", { withTimezone: true }),
	// Set by a super admin: API keys, inbox tokens and dashboard access are
	// refused until cleared. Data is kept.
	suspendedAt: timestamp("suspended_at", { withTimezone: true }),
	suspendedReason: text("suspended_reason"),
	createdAt: createdAt(),
});

/** Monthly notification usage counter per organization for O(1) quota checks. */
export const usageMonthly = pgTable(
	"usage_monthly",
	{
		organizationId: orgRef(),
		period: text("period").notNull(), // UTC YYYY-MM
		notificationsSent: integer("notifications_sent").notNull().default(0),
		// Sent past the included quota by orgs that allow overage.
		overageUnits: integer("overage_units").notNull().default(0),
		// Units covered by the report in flight, and by reports Dodo accepted.
		// See worker/tasks/report-overage.ts.
		overageClaimed: integer("overage_claimed").notNull().default(0),
		overageReported: integer("overage_reported").notNull().default(0),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [primaryKey({ columns: [t.organizationId, t.period] })],
);

export const users = pgTable(
	"users",
	{
		id: id(),
		// The organization opened at sign-in, always one the user is a member of.
		// The session token says which one is open now.
		organizationId: orgRef(),
		email: text("email").notNull().unique(),
		name: text("name"),
		passwordHash: text("password_hash"),
		// Set once the owner proved the address is theirs: an emailed link, or
		// Google / GitHub. Null for accounts from before links were emailed.
		emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
		// Carried by dashboard tokens. Raising it signs out every session.
		sessionVersion: integer("session_version").notNull().default(0),
		// "admin" users can see and manage every organization (super admin).
		role: text("role", { enum: ["member", "admin"] })
			.notNull()
			.default("member"),
		termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
		onboardingCompletedAt: timestamp("onboarding_completed_at", {
			withTimezone: true,
		}),
		onboardingProfile: jsonb("onboarding_profile").$type<{
			techStack?: string;
			useCase?: string;
			projectStage?: string;
		}>(),
		createdAt: createdAt(),
	},
	(t) => [index().on(t.organizationId)],
);

/** What someone may do in an organization. Unrelated to users.role. */
export const ORG_ROLES = ["owner", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** Who belongs to which organization. Every organization keeps an owner. */
export const memberships = pgTable(
	"memberships",
	{
		organizationId: orgRef(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		role: text("role", { enum: ORG_ROLES }).notNull(),
		createdAt: createdAt(),
	},
	(t) => [
		primaryKey({ columns: [t.organizationId, t.userId] }),
		index().on(t.userId),
	],
);

/** Open invitations. Accepting or cancelling one deletes the row. */
export const invitations = pgTable(
	"invitations",
	{
		id: id(),
		organizationId: orgRef(),
		email: text("email").notNull(),
		role: text("role", { enum: ORG_ROLES }).notNull(),
		invitedBy: uuid("invited_by").references(() => users.id, {
			onDelete: "set null",
		}),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		createdAt: createdAt(),
	},
	(t) => [uniqueIndex().on(t.organizationId, t.email)],
);

export const oauthAccounts = pgTable(
	"oauth_accounts",
	{
		id: id(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		provider: text("provider", { enum: ["google", "github"] }).notNull(),
		providerAccountId: text("provider_account_id").notNull(),
		email: text("email"),
		createdAt: createdAt(),
	},
	(t) => [
		uniqueIndex("oauth_accounts_provider_account_idx").on(
			t.provider,
			t.providerAccountId,
		),
		index("oauth_accounts_user_idx").on(t.userId),
	],
);

export const projects = pgTable(
	"projects",
	{
		id: id(),
		organizationId: orgRef(),
		name: text("name").notNull(),
		// Web push keys. Null for projects created before per-project keys; they
		// are generated on first use (see core/vapid.ts). The private key is
		// encrypted (core/secrets.ts) and must never leave the server.
		vapidPublicKey: text("vapid_public_key"),
		vapidPrivateKey: text("vapid_private_key"),
		createdAt: createdAt(),
	},
	(t) => [index().on(t.organizationId)],
);

// organization_id is denormalized on keys and notifications for cheap tenant scoping.
export const apiKeys = pgTable(
	"api_keys",
	{
		id: id(),
		organizationId: orgRef(),
		projectId: projectRef(),
		name: text("name").notNull(),
		prefix: text("prefix").notNull(), // shown in UI, e.g. "tp_ab12cd34"
		keyHash: text("key_hash").notNull().unique(), // sha256 of full key
		lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
		revokedAt: timestamp("revoked_at", { withTimezone: true }),
		createdAt: createdAt(),
	},
	(t) => [index().on(t.projectId)],
);

export const notifications = pgTable(
	"notifications",
	{
		id: id(),
		organizationId: orgRef(),
		projectId: projectRef(),
		userId: text("user_id").notNull(), // the customer's own user id
		category: text("category"),
		payload: jsonb("payload").notNull(),
		metadata: jsonb("metadata").notNull().default({}),
		webPushSubscriptions: integer("web_push_subscriptions"),
		createdAt: createdAt(),
		seenAt: timestamp("seen_at", { withTimezone: true }),
		readAt: timestamp("read_at", { withTimezone: true }),
		archivedAt: timestamp("archived_at", { withTimezone: true }),
	},
	(t) => [
		index("notifications_inbox_idx").on(t.projectId, t.userId, t.id.desc()),
		index("notifications_project_idx").on(t.projectId, t.id.desc()),
		index("notifications_metadata_idx").using(
			"gin",
			sql`${t.metadata} jsonb_path_ops`,
		),
	],
);

/**
 * Browser push subscriptions, one per browser profile. The endpoint is unique
 * across all users: a browser that switches user moves its row to the new one.
 */
export const pushSubscriptions = pgTable(
	"push_subscriptions",
	{
		id: id(),
		projectId: projectRef(),
		userId: text("user_id").notNull(),
		endpoint: text("endpoint").notNull().unique(),
		p256dh: text("p256dh").notNull(),
		auth: text("auth").notNull(),
		createdAt: createdAt(),
	},
	(t) => [index().on(t.projectId, t.userId)],
);

/** Stored responses for POST /v1/notifications with an Idempotency-Key header. */
export const idempotencyKeys = pgTable(
	"idempotency_keys",
	{
		projectId: projectRef(),
		key: text("key").notNull(),
		requestHash: text("request_hash").notNull(), // sha256 of the canonical request body
		response: jsonb("response"),
		createdAt: createdAt(),
	},
	(t) => [primaryKey({ columns: [t.projectId, t.key] })],
);

/**
 * Open SSE connections, one row per stream, written by every API instance.
 * Rows whose last_seen_at is older than PRESENCE_STALE_SECONDS belong to an
 * instance that died; readers ignore them and the worker deletes them.
 */
export const presence = pgTable(
	"presence",
	{
		connectionId: uuid("connection_id").primaryKey(),
		instanceId: text("instance_id").notNull(),
		projectId: projectRef(),
		userId: text("user_id").notNull(),
		connectedAt: timestamp("connected_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [index().on(t.projectId, t.lastSeenAt), index().on(t.instanceId)],
);

/**
 * Running processes (API servers and workers), one row each, refreshed every
 * INSTANCE_HEARTBEAT_SECONDS. Feeds the dashboard's System card: a worker
 * whose row stopped refreshing is down. Stale rows are deleted by the worker.
 */
export const instances = pgTable(
	"instances",
	{
		id: uuid("id").primaryKey(),
		kind: text("kind", { enum: ["api", "worker"] }).notNull(),
		hostname: text("hostname").notNull(),
		pid: integer("pid").notNull(),
		startedAt: timestamp("started_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [index().on(t.kind, t.lastSeenAt)],
);
