import { Link } from "react-router";
import { Icon } from "../../components/shared/index.ts";
import type { SetupProgress } from "../../features/home/index.ts";

interface SetupWidgetProps {
	setup: SetupProgress;
	onNavigate: () => void;
	onDismiss: () => void;
}

export function SetupWidget({
	setup,
	onNavigate,
	onDismiss,
}: SetupWidgetProps) {
	const next = setup.steps.find((s) => !s.isDone);
	const total = setup.steps.length;
	if (!next) return null;
	return (
		<div className="tp-setup-wrap">
			<Link to={next.to} className="tp-setup-widget" onClick={onNavigate}>
				<span className="tp-setup-top">
					Setup · {setup.doneCount} of {total}
				</span>
				<span className="tp-setup-next">Next: {next.title}</span>
				<span className="tp-meter">
					<span style={{ width: `${(setup.doneCount / total) * 100}%` }} />
				</span>
			</Link>
			<button
				type="button"
				className="tp-icon-btn tp-setup-close"
				aria-label="Hide setup progress"
				title="Hide"
				onClick={onDismiss}
			>
				<Icon name="close" size={12} />
			</button>
		</div>
	);
}
