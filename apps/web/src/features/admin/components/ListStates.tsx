import type { ReactNode } from "react";
import {
	EmptyState,
	ErrorBanner,
	SkeletonTable,
} from "../../../components/shared/index.ts";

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
	if (isLoading) return <SkeletonTable rows={8} columns={5} />;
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
						className="tp-btn"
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
