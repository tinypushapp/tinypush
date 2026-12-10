import { errorMessage } from "../../api.ts";

interface ErrorBannerProps {
	error: unknown;
	onRetry?: () => void;
}

export function ErrorBanner({ error, onRetry }: ErrorBannerProps) {
	if (!error) return null;
	return (
		<div className="tp-error-banner" role="alert">
			<span className="tp-error-banner-text">{errorMessage(error)}</span>
			{onRetry && (
				<button
					type="button"
					className="tp-btn tp-btn-secondary tp-btn-sm"
					onClick={onRetry}
				>
					Retry
				</button>
			)}
		</div>
	);
}
