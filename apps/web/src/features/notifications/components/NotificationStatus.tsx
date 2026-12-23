interface NotificationStatusProps {
	item: {
		archivedAt: string | null;
		readAt: string | null;
		seenAt: string | null;
	};
}

/** The furthest step the notification has reached. */
export function NotificationStatus({ item }: NotificationStatusProps) {
	if (item.archivedAt) return <span className="tp-pill">Archived</span>;
	if (item.readAt) return <span className="tp-pill is-ok">Read</span>;
	if (item.seenAt) return <span className="tp-pill is-accent">Viewed</span>;
	return <span className="tp-pill">Sent</span>;
}
