import { PRIVACY_URL, TERMS_URL } from "../../../lib/config.ts";

export function LegalNote() {
	return (
		<p className="tp-auth-legal-note">
			By continuing, you agree to our{" "}
			<a href={TERMS_URL} target="_blank" rel="noreferrer">
				Terms of Service
			</a>{" "}
			and{" "}
			<a href={PRIVACY_URL} target="_blank" rel="noreferrer">
				Privacy Policy
			</a>
			.
		</p>
	);
}
