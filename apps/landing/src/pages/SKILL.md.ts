import type { APIRoute } from "astro";
import { buildSkillMarkdown } from "../lib/skill";

export const GET: APIRoute = ({ site }) => {
	return new Response(buildSkillMarkdown(site), {
		headers: { "Content-Type": "text/markdown; charset=utf-8" },
	});
};
