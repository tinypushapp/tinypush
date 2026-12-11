import { defineInbox } from "./element";

export { defineInbox, type SelectDetail, TinyPushInbox } from "./element";

// Importing the package registers <tinypush-inbox>.
if (typeof customElements !== "undefined") defineInbox();
