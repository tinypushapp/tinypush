import { useState } from "react";
import { Link } from "react-router";
import { Icon } from "../../../components/shared/index.ts";
import { session } from "../../../session.ts";
import { useSetupProgress } from "../hooks/useSetupProgress.ts";

/** Gone once every step is done, or when dismissed. */
export function SetupChecklist() {
	const { steps, doneCount, isLoaded } = useSetupProgress();
	const [isDismissed, setIsDismissed] = useState(session.isQuickstartDismissed);
	const next = steps.find((s) => !s.isDone);
	if (isDismissed || !isLoaded || !next) return null;

	return (
		<section className="tp-card is-flush" aria-label="Get started">
			<div className="tp-card-head">
				<div>
					<h2 className="tp-card-title">Get started</h2>
					<p className="tp-card-desc">
						{doneCount} of {steps.length} steps done
					</p>
				</div>
				<button
					type="button"
					className="tp-icon-btn"
					aria-label="Hide the getting started steps"
					title="Hide"
					onClick={() => {
						session.dismissQuickstart();
						setIsDismissed(true);
					}}
				>
					<Icon name="close" />
				</button>
			</div>
			<ol className="tp-setup-steps">
				{steps.map((step, i) => (
					<li key={step.id} className={step.isDone ? "is-done" : ""}>
						<span className="tp-setup-mark" aria-hidden="true">
							{step.isDone ? <Icon name="check" size={13} /> : i + 1}
						</span>
						<div>
							<strong>{step.title}</strong>
							<span>{step.description}</span>
						</div>
						{step === next && (
							<Link to={step.to} className="tp-btn tp-btn-accent tp-btn-sm">
								Continue
							</Link>
						)}
					</li>
				))}
			</ol>
		</section>
	);
}
