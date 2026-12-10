import type { ReactNode } from "react";

interface PageHeaderProps {
	eyebrow?: string;
	title: string;
	subtitle?: string;
	actions?: ReactNode;
}

export function PageHeader({
	eyebrow,
	title,
	subtitle,
	actions,
}: PageHeaderProps) {
	return (
		<header className="tp-page-head">
			<div>
				{eyebrow && <span className="tp-eyebrow">{eyebrow}</span>}
				<h1>{title}</h1>
				{subtitle && <p className="tp-page-sub">{subtitle}</p>}
			</div>
			{actions && <div className="tp-page-actions">{actions}</div>}
		</header>
	);
}
