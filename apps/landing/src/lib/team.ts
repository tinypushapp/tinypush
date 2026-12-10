export interface TeamMember {
	name: string;
	role: string;
	bio: string;
	/** GitHub username, without the @. Also used for the avatar. */
	github: string;
}

export const TEAM: TeamMember[] = [
	{
		name: "Atul Patare",
		role: "Backend & infrastructure",
		bio: "Built the API, the delivery worker and the live SSE pipeline with catch-up after reconnects.",
		github: "ap-atul",
	},
	{
		name: "Urvish Talaviya",
		role: "Frontend & dashboard",
		bio: "Built the developer dashboard: sign-in, project switching, the live inbox testbed and system health views.",
		github: "urvish667",
	},
];
