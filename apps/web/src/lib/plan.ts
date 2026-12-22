import type { GetOrganizationResponse } from "@tinypush/sdk";

const PLAN_NAMES = { free: "Hobby", pro: "Pro", scale: "Scale" } as const;

/** Short name of the plan an organization is on right now. */
export function planName(usage: GetOrganizationResponse["usage"]): string {
	if (usage.edition === "self-hosted") return "Self-hosted";
	return usage.previewUntil ? "Early preview" : PLAN_NAMES[usage.plan];
}
