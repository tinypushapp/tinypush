// Entry for the <script> build: window.TinyPush gets the core client plus the
// inbox element, which is registered on load.
//   const tp = TinyPush.init({ apiUrl: "...", getToken: ... });
//   document.querySelector("tinypush-inbox").client = tp;
export * from "../../js/src/global";
export { defineInbox, TinyPushInbox } from "./index";
