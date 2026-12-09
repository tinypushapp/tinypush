import { listProjectUsers } from "@tinypush/sdk";
import { useInfiniteQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { unwrap } from "../api.ts";
import { Empty, ErrorText, formValues, Time } from "../components.tsx";
import { FilterBar, useFilters } from "../filters.tsx";
import { OnlineNow } from "../ui/OnlineNow.tsx";
import { SendForm } from "../ui/SendForm.tsx";
import { usePresence } from "../usePresence.ts";
import { useProjectId } from "./ProjectLayout.tsx";

export function Users() {
	const projectId = useProjectId();
	const f = useFilters();
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [sendTo, setSendTo] = useState<string[] | null>(null);
	const [flash, setFlash] = useState<string | null>(null);

	const presence = usePresence(projectId);
	const { userId: _, ...filters } = f.query;
	const query = { limit: 50, ...filters, ...(search && { search }) };
	const list = useInfiniteQuery({
		queryKey: ["users", projectId, query],
		queryFn: ({ pageParam }) =>
			unwrap(
				listProjectUsers({
					path: { projectId },
					query: pageParam ? { ...query, cursor: pageParam } : query,
				}),
			),
		initialPageParam: "",
		getNextPageParam: (last) => last.nextCursor ?? undefined,
	});
	const users = list.data?.pages.flatMap((p) => p.data) ?? [];
	const allSelected =
		users.length > 0 && users.every((u) => selected.has(u.userId));

	const toggle = (id: string) => {
		const next = new Set(selected);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		setSelected(next);
	};

	function onSearch(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setSearch(formValues(e.currentTarget).search?.trim() ?? "");
	}

	const openSend = (ids: string[]) => {
		setFlash(null);
		setSendTo(ids);
		window.scrollTo({ top: 0, behavior: "smooth" });
	};

	return (
		<>
			<FilterBar />
			<div className="row between">
				<form className="row" onSubmit={onSearch}>
					<input
						name="search"
						placeholder="Search user id (prefix)"
						defaultValue={search}
					/>
					<button type="submit" className="secondary">
						Search
					</button>
				</form>
				<div className="row">
					{selected.size > 0 && (
						<button
							type="button"
							className="ghost"
							onClick={() => setSelected(new Set())}
						>
							Clear selection
						</button>
					)}
					<button
						type="button"
						disabled={selected.size === 0}
						onClick={() => openSend([...selected])}
						title={selected.size === 0 ? "Select users below" : undefined}
					>
						Send to {selected.size || ""} selected
					</button>
				</div>
			</div>

			<OnlineNow presence={presence.data} onSend={(id) => openSend([id])} />

			{flash && <p className="notice">{flash}</p>}
			{sendTo && (
				<SendForm
					key={sendTo.join(",")}
					projectId={projectId}
					userIds={sendTo}
					onDone={(sent) => {
						setSendTo(null);
						if (sent) {
							setFlash(`Sent ${sent} notification${sent === 1 ? "" : "s"}.`);
							setSelected(new Set());
						}
					}}
				/>
			)}

			<ErrorText error={list.error} />
			{list.isSuccess && users.length === 0 && (
				<Empty>
					No users{" "}
					{search
						? `matching “${search}”`
						: "received notifications in this range"}
					.
				</Empty>
			)}
			{users.length > 0 && (
				<table>
					<thead>
						<tr>
							<th className="check">
								<input
									type="checkbox"
									aria-label="Select all"
									checked={allSelected}
									onChange={() =>
										setSelected(
											allSelected
												? new Set()
												: new Set(users.map((u) => u.userId)),
										)
									}
								/>
							</th>
							<th>User id</th>
							<th className="num">Sent</th>
							<th className="num">Unread</th>
							<th>Last notified</th>
							<th />
						</tr>
					</thead>
					<tbody>
						{users.map((u) => (
							<tr
								key={u.userId}
								className={selected.has(u.userId) ? "selected" : ""}
							>
								<td className="check">
									<input
										type="checkbox"
										aria-label={`Select ${u.userId}`}
										checked={selected.has(u.userId)}
										onChange={() => toggle(u.userId)}
									/>
								</td>
								<td>
									{presence.online.has(u.userId) && (
										<span
											className="live-dot"
											title="Online now"
											role="img"
											aria-label="Online now"
										/>
									)}{" "}
									<code>{u.userId}</code>
								</td>
								<td className="num">{u.sent.toLocaleString()}</td>
								<td className="num">{u.unread.toLocaleString()}</td>
								<td>
									<Time value={u.lastSentAt} />
								</td>
								<td className="right nowrap">
									<Link
										className="small"
										to={`../notifications?userId=${encodeURIComponent(u.userId)}&range=${f.range}`}
									>
										History
									</Link>{" "}
									<button
										type="button"
										className="secondary small"
										onClick={() => openSend([u.userId])}
									>
										Send
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
			{list.hasNextPage && (
				<button
					type="button"
					className="secondary load-more"
					disabled={list.isFetchingNextPage}
					onClick={() => list.fetchNextPage()}
				>
					Load more
				</button>
			)}
		</>
	);
}
