import { useQueryClient } from "@tanstack/react-query";
import { me } from "@tinypush/sdk";
import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ApiError, unwrap } from "../../../api.ts";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { session } from "../../../session.ts";
import { entryPath } from "../hooks/useAuthMutation.ts";
import { AuthBrandPanel } from "./AuthBrandPanel.tsx";
import "../auth.css";

export function OAuthCallbackPage() {
	const [searchParams] = useSearchParams();
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const token = searchParams.get("token");
	const errorCode = searchParams.get("error");

	useEffect(() => {
		if (!token || errorCode) return;
		session.set(token);
		let isCancelled = false;
		unwrap(me())
			.then((user) => {
				if (isCancelled) return;
				queryClient.setQueryData(["me"], user);
				navigate(entryPath(user), { replace: true });
			})
			.catch(() => {
				if (!isCancelled) navigate("/home", { replace: true });
			});
		return () => {
			isCancelled = true;
		};
	}, [token, errorCode, navigate, queryClient]);

	const error = errorCode
		? new ApiError(400, errorCode)
		: !token
			? new ApiError(400, "invalid_token")
			: null;

	return (
		<div className="tp-auth-shell">
			<AuthBrandPanel />

			<main className="tp-auth-right">
				<div className="tp-auth-form-wrap">
					<header className="tp-auth-header">
						<h1>{error ? "Sign-in failed" : "Completing sign-in"}</h1>
						<p>
							{error
								? "We couldn’t complete your OAuth sign-in."
								: "Redirecting you to your tinypush dashboard..."}
						</p>
					</header>

					<ErrorBanner error={error} />

					{error && (
						<p className="tp-auth-switch">
							<Link to="/login">Back to log in</Link>
						</p>
					)}
				</div>
			</main>
		</div>
	);
}
