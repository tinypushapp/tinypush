import type { ReactNode } from "react";

interface EmptyStateProps {
	title: string;
	description?: string;
	action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
	return (
		<div className="tp-empty-state">
			<p className="tp-empty-title">{title}</p>
			{description && <p className="tp-empty-desc">{description}</p>}
			{action}
		</div>
	);
}
