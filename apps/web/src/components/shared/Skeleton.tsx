interface SkeletonProps {
	width?: number | string;
	height?: number;
}

export function Skeleton({ width = "100%", height = 14 }: SkeletonProps) {
	return <div className="tp-skel" style={{ width, height }} />;
}

/** Share of each column's width that its placeholder fills, so rows look uneven like text. */
const FILLS = ["72%", "48%", "60%", "84%", "40%", "56%"];

interface SkeletonTableProps {
	rows?: number;
	columns?: number;
}

export function SkeletonTable({ rows = 6, columns = 5 }: SkeletonTableProps) {
	const cells = Array.from({ length: columns }, (_, i) => i);
	return (
		<div className="tp-table-wrap" aria-busy="true">
			<div className="tp-skel-row is-head">
				{cells.map((c) => (
					<div key={c}>
						<Skeleton width={56} height={10} />
					</div>
				))}
			</div>
			{Array.from({ length: rows }, (_, r) => r).map((r) => (
				<div key={r} className="tp-skel-row">
					{cells.map((c) => (
						<div key={c}>
							<Skeleton width={FILLS[(r + c * 2) % FILLS.length]} height={12} />
						</div>
					))}
				</div>
			))}
		</div>
	);
}

export function SkeletonTiles({ count = 4 }: { count?: number }) {
	return (
		<div className="tp-stats-tiles" aria-busy="true">
			{Array.from({ length: count }, (_, i) => i).map((i) => (
				<div key={i} className="tp-stat-tile">
					<Skeleton width="50%" height={13} />
					<Skeleton width="38%" height={28} />
					<Skeleton width="68%" height={12} />
				</div>
			))}
		</div>
	);
}

/** A card with a heading and a few lines, or one block of `blockHeight`. */
export function SkeletonCard({ blockHeight }: { blockHeight?: number }) {
	return (
		<div className="tp-card tp-skel-stack" aria-busy="true">
			<Skeleton width="28%" height={16} />
			{blockHeight ? (
				<Skeleton height={blockHeight} />
			) : (
				<>
					<Skeleton width="62%" />
					<Skeleton width="46%" />
				</>
			)}
		</div>
	);
}
