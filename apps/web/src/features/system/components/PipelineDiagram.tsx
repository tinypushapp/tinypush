const PIPELINE_STEPS = [
	{ label: "1. API", detail: "Writes row + job" },
	{ label: "2. Queue", detail: "Persists delivery task" },
	{ label: "3. Worker", detail: "Emits pg_notify" },
	{ label: "4. SSE Hub", detail: "Pushes to open tabs" },
];

export function PipelineDiagram() {
	return (
		<section className="tp-sys-pipeline" aria-label="Delivery pipeline">
			<div className="tp-sys-pipeline-head">
				<h2>Delivery path</h2>
				<span>Shared across all organizations on this server</span>
			</div>
			<div className="tp-sys-pipeline-steps">
				{PIPELINE_STEPS.map((step) => (
					<div key={step.label} className="tp-sys-pipeline-step">
						<strong>{step.label}</strong>
						<span>{step.detail}</span>
					</div>
				))}
			</div>
		</section>
	);
}
