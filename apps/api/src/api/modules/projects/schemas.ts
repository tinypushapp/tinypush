import { z } from "zod";

export const project = z.object({
	id: z.uuid(),
	organizationId: z.uuid(),
	name: z.string(),
	createdAt: z.date(),
});
export const projectSummary = project.extend({
	activeApiKeys: z.number().int(),
	sentLast24h: z.number().int(),
	lastNotificationAt: z.date().nullable(),
});
export const projectList = z.object({ data: z.array(projectSummary) });
export const projectBody = z.object({ name: z.string().min(1).max(100) });
export const projectParams = z.object({ projectId: z.uuid() });
