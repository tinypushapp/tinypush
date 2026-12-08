import { z } from "zod";

export const project = z.object({
	id: z.uuid(),
	organizationId: z.uuid(),
	name: z.string(),
	createdAt: z.date(),
});
export const projectList = z.object({ data: z.array(project) });
export const projectBody = z.object({ name: z.string().min(1).max(100) });
export const projectParams = z.object({ projectId: z.uuid() });
