import { describe, expect, it } from "vitest";
import { emailIntentFromEnv, resolveEmailIntent } from "./intent";

describe("draft vs send intent", () => {
  it.each([
    "Prépare-moi un mail pour Jean",
    "Rédige un mail à l'équipe",
    "Écris une réponse à ce message",
    "Prepare an email to John about the meeting",
    "Write a reply to the invoice email",
    "Draft a follow-up",
    "Check what needs my attention today.",
    "",
  ])("treats %j as a draft", (request) => {
    expect(resolveEmailIntent(request)).toBe("draft");
  });

  it.each([
    "Envoie ce mail",
    "Send this email to john@example.com now",
    "Please send the reply",
  ])("treats %j as send", (request) => {
    expect(resolveEmailIntent(request)).toBe("send");
  });

  it("chooses the least dangerous action when the request is ambiguous", () => {
    expect(resolveEmailIntent("Prepare and send a mail")).toBe("draft");
    expect(resolveEmailIntent("Write it but don't send it")).toBe("draft");
    expect(resolveEmailIntent("Rédige le mail sans l'envoyer")).toBe("draft");
  });

  it("reads the intent from the MCP environment with draft as default", () => {
    expect(emailIntentFromEnv({})).toBe("draft");
    expect(emailIntentFromEnv({ DAYPILOT_EMAIL_INTENT: "send" })).toBe("send");
    expect(emailIntentFromEnv({ DAYPILOT_EMAIL_INTENT: "anything" })).toBe("draft");
  });
});
