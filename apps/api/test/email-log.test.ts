import { expect, test, vi } from "vitest";
import { sendEmail } from "../src/core/email.js";

test("without Resend, an email is logged instead of sent", async () => {
	const log = vi.spyOn(console, "log").mockImplementation(() => {});
	const error = vi.spyOn(console, "error");
	const fetchMock = vi.spyOn(globalThis, "fetch");
	await sendEmail({
		to: "ada@example.com",
		subject: "Hello",
		text: "https://app.test/set-password#token=abc",
		html: "<p>Hello</p>",
	});
	const line = String(log.mock.calls[0]?.[0]);
	expect(line).toContain("not sent");
	expect(line).toContain("ada@example.com");
	expect(line).toContain("https://app.test/set-password#token=abc");
	expect(fetchMock).not.toHaveBeenCalled();
	// Error lines go to Discord; links must not.
	expect(error).not.toHaveBeenCalled();
});
