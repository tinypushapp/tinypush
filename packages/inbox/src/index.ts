import { defineInbox } from "./element";

export { fetchToken } from "./autoClient";
export { defineInbox, type SelectDetail, TinyPushInbox } from "./element";

// Importing the package registers <tinypush-inbox>.
defineInbox();
