/** Error thrown by `unwrap` for non-2xx responses. */
export class ApiError extends Error {
	constructor(
		public status: number,
		public code: string,
	) {
		super(code);
	}
}

const messages: Record<string, string> = {
	invalid_credentials: "Wrong email or password.",
	email_taken: "An account with this email already exists.",
	validation_error: "Some fields are invalid.",
	terms_required: "Please accept the Terms of Service and Privacy Policy.",
	captcha_required: "Please complete the verification check.",
	captcha_failed: "Verification failed. Please try again.",
	captcha_unavailable:
		"Verification is temporarily unavailable. Please try again shortly.",
	not_found: "Not found.",
	invalid_token: "Your session expired. Please log in again.",
	rate_limited: "Too many requests. Please wait a minute and try again.",
	wrong_password: "Your current password is incorrect.",
	password_not_set:
		"This account has no password yet. To add one, log out and choose “Forgot password?”.",
	invalid_reset_token:
		"This reset link has expired or was already used. Please get a new one.",
	invalid_signup_token:
		"This sign-up link has expired or isn’t valid. Please sign up again.",
	oauth_not_configured: "This sign-in provider isn’t configured yet.",
	oauth_access_denied: "Sign-in was cancelled.",
	oauth_email_unverified:
		"Your provider account doesn’t have a verified email.",
	oauth_provider_error: "Couldn’t complete sign-in with the provider.",
	oauth_missing_code: "Sign-in response was missing an authorization code.",
	invalid_oauth_state: "Your sign-in session expired. Please try again.",
	invalid_redirect_uri: "Invalid redirect URL.",
	forbidden: "You don’t have access to this.",
	organization_suspended: "This organization is suspended.",
	cannot_suspend_own_organization: "You can’t suspend your own organization.",
	cannot_delete_own_organization: "You can’t delete your own organization.",
	cannot_demote_yourself: "You can’t remove your own admin role.",
	billing_not_configured:
		"Billing isn’t available yet. Please try again later.",
	billing_product_not_configured:
		"This plan isn’t available yet. Please try again later.",
	subscription_exists:
		"You already have a subscription. Use Manage billing to change it.",
	no_active_subscription: "There is no active subscription to change.",
	subscription_on_hold:
		"Your last payment failed. Update your payment method first.",
	already_on_plan: "You’re already on this plan.",
	owner_only: "Only an owner of this organization can do that.",
	last_owner:
		"An organization needs an owner. Make someone else an owner first.",
	already_member: "This person is already on your team.",
	team_limit_exceeded:
		"This organization has reached its plan’s team size. An owner can upgrade in Settings.",
	invitation_just_sent:
		"An invitation was just sent to this address. Wait a minute before sending another.",
	too_many_invitations: "Too many invitations sent. Try again in an hour.",
	invalid_invitation:
		"This invitation has expired, was cancelled or was already used. Ask for a new one.",
	invitation_for_someone_else:
		"This invitation was sent to a different email address.",
	project_limit_exceeded:
		"You’ve reached your plan’s project limit. Upgrade in Settings to add more.",
	request_failed: "Couldn’t reach the server. Check your connection.",
};

export const errorMessage = (e: unknown) =>
	e instanceof ApiError
		? (messages[e.code] ?? e.code)
		: "Something went wrong.";

interface Result<T> {
	data?: T;
	error?: unknown;
	response?: Response;
}

/** Turns an SDK result into data, or throws ApiError. */
export async function unwrap<T>(promise: Promise<Result<T>>): Promise<T> {
	const { data, error, response } = await promise;
	if (error !== undefined || !response?.ok) {
		const code =
			(error as { error?: string } | undefined)?.error ?? "request_failed";
		throw new ApiError(response?.status ?? 0, code);
	}
	return data as T;
}
