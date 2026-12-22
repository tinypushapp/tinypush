import { useLocation } from "react-router";

/** Token from an emailed link. It sits in the fragment, so servers never see it. */
export function useLinkToken(): string | null {
	const { hash } = useLocation();
	return new URLSearchParams(hash.slice(1)).get("token");
}
