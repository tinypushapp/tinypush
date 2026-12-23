const rtf = new Intl.RelativeTimeFormat(undefined, {
	numeric: "auto",
	style: "short",
});

export function relativeTime(value: string): string {
	const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60_000);
	if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	if (Math.abs(hours) < 48) return rtf.format(hours, "hour");
	return rtf.format(Math.round(hours / 24), "day");
}

/** "Dec 23, 11:36 AM", with the year only when it isn't this one. */
export function shortDateTime(value: string): string {
	const d = new Date(value);
	const isThisYear = d.getFullYear() === new Date().getFullYear();
	return d.toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		...(!isThisYear && { year: "numeric" }),
	});
}
