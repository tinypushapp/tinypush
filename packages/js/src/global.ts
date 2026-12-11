// Entry for the <script> build: everything lands on window.TinyPush.
//   const tp = TinyPush.init({ apiUrl: "...", getToken: ... });
export {
	createTinyPush as init,
	createTinyPush,
	pushUnsupportedReason,
	TinyPushError,
} from "./index";
