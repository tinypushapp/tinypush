import { login, signup } from "@tinypush/sdk";
import { useMutation } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { unwrap } from "../api.ts";
import { ErrorText, formValues } from "../components.tsx";
import { session } from "../session.ts";

export function Auth({ mode }: { mode: "login" | "signup" }) {
	const navigate = useNavigate();
	const submit = useMutation({
		mutationFn: (v: Record<string, string>) => {
			const body = { email: v.email ?? "", password: v.password ?? "" };
			return unwrap(
				mode === "login"
					? login({ body })
					: signup({
							body: { ...body, organizationName: v.organizationName ?? "" },
						}),
			);
		},
		onSuccess: (res) => {
			session.set(res.token);
			navigate("/projects");
		},
	});

	if (session.get()) return <Navigate to="/projects" replace />;

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		submit.mutate(formValues(e.currentTarget));
	}

	return (
		<main className="auth">
			<h1 className="brand">tinypush</h1>
			<div className="card">
				<h2>{mode === "login" ? "Log in" : "Create your account"}</h2>
				<form className="stack" onSubmit={onSubmit}>
					{mode === "signup" && (
						<label>
							Organization name
							<input name="organizationName" required maxLength={100} />
						</label>
					)}
					<label>
						Email
						<input name="email" type="email" autoComplete="email" required />
					</label>
					<label>
						Password
						<input
							name="password"
							type="password"
							autoComplete={
								mode === "login" ? "current-password" : "new-password"
							}
							minLength={8}
							required
						/>
					</label>
					<ErrorText error={submit.error} />
					<button type="submit" disabled={submit.isPending}>
						{mode === "login" ? "Log in" : "Sign up"}
					</button>
				</form>
			</div>
			<p className="muted center">
				{mode === "login" ? (
					<>
						No account? <Link to="/signup">Sign up</Link>
					</>
				) : (
					<>
						Have an account? <Link to="/login">Log in</Link>
					</>
				)}
			</p>
		</main>
	);
}
