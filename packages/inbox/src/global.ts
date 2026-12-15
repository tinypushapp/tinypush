// Entry for the <script> build: window.TinyPush gets the core client plus the
// inbox element, which is registered on load.
//   const tp = TinyPush.init({ apiUrl: "...", getToken: ... });
//   document.querySelector("tinypush-inbox").client = tp;
import { defineInbox } from "./element";

export * from "../../js/src/global";
export { defineInbox, TinyPushInbox } from "./element";

// Called here, not only via ./index: package.json's sideEffects doesn't cover
// src/, so the bundler would drop index.ts's registration from this build.
defineInbox();
