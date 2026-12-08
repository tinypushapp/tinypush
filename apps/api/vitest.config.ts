import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["test/**/*.test.ts"],
		// Files run in parallel workers; tests inside a file run concurrently.
		// Each test owns its own transaction (see test/helpers/db.ts).
		sequence: { concurrent: true },
		maxConcurrency: 8, // stay under the per-worker pool size (10)
	},
});
