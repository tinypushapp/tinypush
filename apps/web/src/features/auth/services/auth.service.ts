import { login, signup } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export interface LoginInput {
	email: string;
	password: string;
}

export interface SignupInput extends LoginInput {
	organizationName: string;
}

export const authService = {
	login(body: LoginInput) {
		return unwrap(login({ body }));
	},
	signup(body: SignupInput) {
		return unwrap(signup({ body }));
	},
};
