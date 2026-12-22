import { adminRoutes } from "./modules/admin/routes.js";
import { apiKeyRoutes } from "./modules/api-keys/routes.js";
import { authRoutes } from "./modules/auth/routes.js";
import { billingRoutes } from "./modules/billing/routes.js";
import { inboxRoutes } from "./modules/inbox/routes.js";
import { notificationRoutes } from "./modules/notifications/routes.js";
import { organizationRoutes } from "./modules/organizations/routes.js";
import { projectRoutes } from "./modules/projects/routes.js";
import { statsRoutes } from "./modules/stats/routes.js";
import { systemRoutes } from "./modules/system/routes.js";
import { teamRoutes } from "./modules/team/routes.js";

/** Every public route. Used both to mount Express and to build the OpenAPI spec. */
export const routes = [
	...authRoutes,
	...organizationRoutes,
	...teamRoutes,
	...billingRoutes,
	...projectRoutes,
	...apiKeyRoutes,
	...notificationRoutes,
	...statsRoutes,
	...inboxRoutes,
	...systemRoutes,
	...adminRoutes,
];
