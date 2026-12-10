export function readFormValues(form: HTMLFormElement): Record<string, string> {
	return Object.fromEntries(
		[...new FormData(form)].map(([k, v]) => [k, String(v)]),
	);
}
