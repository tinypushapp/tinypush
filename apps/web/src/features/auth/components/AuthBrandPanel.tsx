export function AuthBrandPanel() {
	return (
		<aside className="tp-auth-left" aria-label="tinypush overview">
			<div className="tp-auth-left-dots" aria-hidden="true" />
			<div className="tp-auth-left-inner">
				<a href="/" className="tp-auth-wordmark-link" aria-label="tinypush">
					<img
						src="/brand/wordmark-dark.svg"
						alt="tinypush"
						height="24"
						className="tp-auth-wordmark"
					/>
				</a>

				<div className="tp-auth-left-copy">
					<span className="tp-auth-eyebrow">Developer Dashboard</span>
					<h2>
						In-app notifications.
						<br />
						<span className="tp-auth-accent">Built to ship in minutes.</span>
					</h2>
					<p>
						Manage projects, rotate API keys, inspect delivery stats, and stream
						live updates to every open browser tab.
					</p>
				</div>

				<div className="tp-auth-preview" aria-hidden="true">
					<div className="tp-auth-preview-bar">
						<span className="tp-preview-dot" />
						<span className="tp-preview-channel">event: notification</span>
						<span className="tp-preview-time">just now</span>
					</div>
					<div className="tp-auth-preview-title">Invoice #2049 paid</div>
					<div className="tp-auth-preview-body">
						Delivered to 2 open tabs via SSE · 14 ms
					</div>
				</div>
			</div>
		</aside>
	);
}
