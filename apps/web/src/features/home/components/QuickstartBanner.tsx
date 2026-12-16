import { useState } from "react";
import { Link } from "react-router";
import { session } from "../../../session.ts";

interface QuickstartBannerProps {
	defaultProjectId: string | undefined;
}

export function QuickstartBanner({ defaultProjectId }: QuickstartBannerProps) {
	const [isDismissed, setIsDismissed] = useState(() =>
		session.isQuickstartDismissed(),
	);

	if (isDismissed) return null;

	const target = defaultProjectId
		? `/projects/${defaultProjectId}/api-keys`
		: "/projects";

	return (
		<div className="tp-home-banner">
			<div className="tp-banner-copy">
				<strong>Send your first notification in 60 seconds</strong>
				<p>
					Grab a project API key, post a JSON payload, and watch it stream live
					over SSE.
				</p>
			</div>
			<div className="tp-banner-actions">
				{defaultProjectId && (
					<Link
						to={`/projects/${defaultProjectId}/testbed`}
						className="tp-btn tp-btn-secondary tp-btn-sm"
					>
						Watch it arrive
					</Link>
				)}
				<Link to={target} className="tp-banner-cta">
					Get setup →
				</Link>
				<button
					type="button"
					className="tp-banner-close"
					aria-label="Dismiss banner"
					onClick={() => {
						session.dismissQuickstart();
						setIsDismissed(true);
					}}
				>
					×
				</button>
			</div>
		</div>
	);
}
