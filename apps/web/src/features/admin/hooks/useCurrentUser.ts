import { useQuery } from "@tanstack/react-query";
import { me } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

/** Reads the shared ["me"] query; undefined while loading. */
export function useCurrentUser() {
	return useQuery({ queryKey: ["me"], queryFn: () => unwrap(me()) });
}
