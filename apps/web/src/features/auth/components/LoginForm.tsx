import type { FormEvent } from "react";
import { Link } from "react-router";
import type { ApiError } from "../../../api.ts";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useLogin } from "../hooks/useAuthMutation.ts";

interface LoginFormProps {
	oauthError: ApiError | null;
}

export function LoginForm({ oauthError }: LoginFormProps) {
	const login = useLogin();

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const { email = "", password = "" } = readFormValues(e.currentTarget);
		login.mutate({ email, password });
	}

	return (
		<form className="tp-auth-form" onSubmit={handleSubmit}>
			<label className="tp-field">
				<span>Email</span>
				<input
					name="email"
					type="email"
					placeholder="you@company.com"
					autoComplete="email"
					required
				/>
			</label>

			<label className="tp-field">
				<span>Password</span>
				<input
					name="password"
					type="password"
					placeholder="••••••••"
					autoComplete="current-password"
					minLength={8}
					required
				/>
			</label>

			<Link className="tp-auth-forgot" to="/forgot-password">
				Forgot password?
			</Link>

			<ErrorBanner error={login.error ?? oauthError} />

			<button
				type="submit"
				className="tp-btn tp-btn-accent tp-btn-lg"
				disabled={login.isPending}
			>
				{login.isPending ? "Signing in…" : "Log in"}
			</button>
		</form>
	);
}
