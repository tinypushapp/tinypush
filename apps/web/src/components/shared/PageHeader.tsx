import type { ReactNode } from "react";

interface PageHeaderProps {
	title: string;
	subtitle?: ReactNode;
	/** Shown next to the title, e.g. a status badge. */
	badge?: ReactNode;
	actions?: ReactNode;
}

export function PageHeader({
	title,
	subtitle,
	badge,
	actions,
}: PageHeaderProps) {
	return (
		<header className="tp-page-head">
			<div>
				<div className="tp-page-title-row">
					<h1>{title}</h1>
					{badge}
				</div>
				{subtitle && <p className="tp-page-sub">{subtitle}</p>}
			</div>
			{actions && <div className="tp-page-actions">{actions}</div>}
		</header>
	);
}
