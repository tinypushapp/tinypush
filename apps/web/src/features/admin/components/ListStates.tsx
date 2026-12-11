import type { ReactNode } from "react";
import { EmptyState, ErrorBanner } from "../../../components/shared/index.ts";

interface ListStatesProps {
	isLoading: boolean;
	error: unknown;
	onRetry: () => void;
	isEmpty: boolean;
	emptyTitle: string;
	hasNextPage: boolean;
	isFetchingNextPage: boolean;
	onLoadMore: () => void;
	children: ReactNode;
}

/** Loading / error / empty / table + "load more" for the admin lists. */
export function ListStates({
	isLoading,
	error,
	onRetry,
	isEmpty,
	emptyTitle,
	hasNextPage,
	isFetchingNextPage,
	onLoadMore,
	children,
}: ListStatesProps) {
	if (isLoading)
		return (
			<div className="tp-card" aria-busy="true">
				{[100, 92, 96, 88].map((w) => (
					<div
						key={w}
						className="tp-skel"
						style={{ height: 18, width: `${w}%`, marginBottom: 12 }}
					/>
				))}
			</div>
		);
	return (
		<>
			<ErrorBanner error={error} onRetry={onRetry} />
			{isEmpty && !error ? (
				<EmptyState title={emptyTitle} />
			) : (
				<div className="tp-table-wrap">{children}</div>
			)}
			{hasNextPage && (
				<div className="tp-admin-more">
					<button
						type="button"
						className="tp-btn tp-btn-secondary"
						disabled={isFetchingNextPage}
						onClick={onLoadMore}
					>
						{isFetchingNextPage ? "Loading..." : "Load more"}
					</button>
				</div>
			)}
		</>
	);
}
