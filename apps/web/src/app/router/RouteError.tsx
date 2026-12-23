import { EmptyState } from "../../components/shared/index.ts";

/** Shown when a page crashes or its code can't be downloaded. */
export function RouteError() {
	return (
		<main className="tp-route-error">
			<EmptyState
				title="This page didn’t load"
				description="Check your connection and reload."
				action={
					<button
						type="button"
						className="tp-btn tp-btn-accent"
						onClick={() => window.location.reload()}
					>
						Reload
					</button>
				}
			/>
		</main>
	);
}
