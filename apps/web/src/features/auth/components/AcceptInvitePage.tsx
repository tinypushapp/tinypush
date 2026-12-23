import { useQuery, useQueryClient } from "@tanstack/react-query";
import { me } from "@tinypush/sdk";
import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, unwrap } from "../../../api.ts";
import { ErrorBanner, Skeleton } from "../../../components/shared/index.ts";
import { session } from "../../../session.ts";
import { useJoinOrganization } from "../hooks/useAuthMutation.ts";
import { useLinkToken } from "../hooks/useLinkToken.ts";
import { authService } from "../services/auth.service.ts";
import { AuthShell } from "./AuthShell.tsx";
import { InviteSignupForm } from "./InviteSignupForm.tsx";

/** Opened from the emailed invitation: create an account, log in, or join. */
export function AcceptInvitePage() {
	const token = useLinkToken();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const isSignedIn = !!session.get();
	const join = useJoinOrganization();

	const invitation = useQuery({
		queryKey: ["invitation", token],
		queryFn: () => authService.getInvitation(token ?? ""),
		enabled: !!token,
		staleTime: 0,
	});
	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => unwrap(me()),
		enabled: isSignedIn,
	});

	// Logging in, also through Google or GitHub, comes back here.
	const isOpen = invitation.isSuccess;
	useEffect(() => {
		if (token && isOpen) session.setInvite(token);
	}, [token, isOpen]);

	if (!token || invitation.error) {
		return (
			<AuthShell
				title="Invitation not available"
				subtitle="We couldn’t open this invitation."
			>
				<ErrorBanner
					error={invitation.error ?? new ApiError(400, "invalid_invitation")}
				/>
				<p className="tp-auth-switch">
					<Link to={isSignedIn ? "/home" : "/login"}>
						{isSignedIn ? "Go to my dashboard" : "Go to log in"}
					</Link>
				</p>
			</AuthShell>
		);
	}

	if (!invitation.data || (isSignedIn && user.isLoading)) {
		return (
			<AuthShell title="Join your team" subtitle="Opening your invitation…">
				<Skeleton height={88} />
			</AuthShell>
		);
	}

	const { email, organizationName, hasAccount } = invitation.data;
	const signedInAs = isSignedIn ? user.data?.email : undefined;

	function handleLogout() {
		session.clear();
		queryClient.removeQueries({ queryKey: ["me"] });
		if (hasAccount) navigate("/login");
		else navigate(0); // show the sign-up form for the invited address
	}

	return (
		<AuthShell
			title={`Join ${organizationName}`}
			subtitle={`This invitation is for ${email}.`}
		>
			{signedInAs === email ? (
				<div className="tp-auth-form">
					<ErrorBanner error={join.error} />
					<button
						type="button"
						className="tp-btn tp-btn-accent tp-btn-lg"
						disabled={join.isPending}
						onClick={() => join.mutate(token)}
					>
						{join.isPending ? "Joining…" : "Join organization"}
					</button>
				</div>
			) : signedInAs ? (
				<div className="tp-auth-form">
					<p className="tp-auth-notice">
						You’re signed in as {signedInAs}. Log out to continue as {email}.
					</p>
					<button
						type="button"
						className="tp-btn tp-btn-accent tp-btn-lg"
						onClick={handleLogout}
					>
						Log out and continue
					</button>
				</div>
			) : hasAccount ? (
				<div className="tp-auth-form">
					<p className="tp-auth-notice">
						You already have a tinypush account. Log in, then join.
					</p>
					<Link to="/login" className="tp-btn tp-btn-accent tp-btn-lg">
						Log in to join
					</Link>
				</div>
			) : (
				<InviteSignupForm token={token} />
			)}

			{isSignedIn && (
				<p className="tp-auth-switch">
					<Link to="/home" onClick={() => session.takeInvite()}>
						Not now
					</Link>
				</p>
			)}
		</AuthShell>
	);
}
