import { beforeEach, describe, expect, it, vi } from "vitest";

const proposals = vi.hoisted(() => [] as Array<{ toolName: string; args: unknown }>);
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/google/read", () => ({ googleReadProvider: {} }));
vi.mock("@/lib/actions/service", () => ({ actions: {
  propose: async (toolName: string, args: unknown) => { proposals.push({ toolName, args }); return { id: `a${proposals.length}`, status: "PENDING_APPROVAL" }; },
} }));

import { proposeWrite } from "./registry";

const message = { to: "john@example.com", subject: "Meeting tomorrow", body: "See you at 10." };

describe("write tool proposals", () => {
  beforeEach(() => { proposals.length = 0; });

  it("downgrades send_email to a draft when the user did not ask to send", async () => {
    const result = await proposeWrite("send_email", message, { emailIntent: "draft", userId: "local" });
    expect(proposals).toEqual([{ toolName: "create_email_draft", args: message }]);
    expect(result.actionType).toBe("gmail.create_draft");
    expect(result.downgradedFrom).toBe("gmail.send_email");
  });

  it("keeps send_email as a proposal (still requiring approval) when sending was explicit", async () => {
    const result = await proposeWrite("send_email", message, { emailIntent: "send", userId: "local" });
    expect(proposals[0].toolName).toBe("send_email");
    expect(result.actionType).toBe("gmail.send_email");
    expect(result.status).toBe("PENDING_APPROVAL");
    expect(result.message).toMatch(/approves/);
  });

  it("never turns a draft into a send", async () => {
    await proposeWrite("create_email_draft", message, { emailIntent: "send", userId: "local" });
    expect(proposals[0].toolName).toBe("create_email_draft");
  });

  it("rejects unknown write tools and invalid arguments", async () => {
    await expect(proposeWrite("delete_all_mail", {}, { emailIntent: "draft", userId: "local" })).rejects.toThrow(/Unknown write tool/);
    await expect(proposeWrite("send_email", { ...message, to: "nope" }, { emailIntent: "send", userId: "local" })).rejects.toThrow();
    expect(proposals).toHaveLength(0);
  });
});
