import { route } from "../../http/route.js";
import { login, me, signup } from "./handlers.js";
import {
	authResponse,
	credentials,
	publicUser,
	signupBody,
} from "./schemas.js";

const tags = ["Auth"];

export const authRoutes = [
	route({
		method: "post",
		path: "/v1/auth/signup",
		summary: "Sign up: creates an organization, a default project and the user",
		tags,
		auth: "none",
		body: signupBody,
		response: authResponse,
		status: 201,
		handler: signup,
	}),
	route({
		method: "post",
		path: "/v1/auth/login",
		summary: "Log in with email and password",
		tags,
		auth: "none",
		body: credentials,
		response: authResponse,
		handler: login,
	}),
	route({
		method: "get",
		path: "/v1/me",
		summary: "Current user",
		tags,
		auth: "user",
		response: publicUser,
		handler: me,
	}),
];
