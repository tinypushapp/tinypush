const PIPELINE_STEPS = [
	{ label: "API", detail: "Saves the notification and a job" },
	{ label: "Queue", detail: "Keeps the job until it is done" },
	{ label: "Worker", detail: "Announces the new notification" },
	{ label: "Live stream", detail: "Pushes it to open tabs" },
];

export function PipelineDiagram() {
	return (
		<section className="tp-card" aria-label="Delivery pipeline">
			<div className="tp-card-head">
				<h2 className="tp-card-title">How a notification is delivered</h2>
				<span className="muted small">
					Shared by every organization on this server
				</span>
			</div>
			<ol className="tp-sys-pipeline-steps">
				{PIPELINE_STEPS.map((step) => (
					<li key={step.label} className="tp-sys-pipeline-step">
						<strong>{step.label}</strong>
						<span>{step.detail}</span>
					</li>
				))}
			</ol>
		</section>
	);
}
