import { expect, it, vi } from "vitest";
import { parseDraft, polishReply } from "../lib/polishReply";

const create = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { messages = { create }; },
}));
const draft = { reply: "草稿", userMessage: "请问" };

it("validates draft field types before a paid request", () => {
  for (const invalid of [null, [], { ...draft, reply: " " }, { ...draft, userMessage: [] }, { ...draft, intentLabel: {} }]) {
    expect(parseDraft(invalid)).toBeNull();
  }
  expect(parseDraft({ ...draft, extra: 42 })).toEqual(draft);
});

it("uses model text only on success", async () => {
  const content = [{ type: "text", text: " 哈喽 " }];
  create.mockResolvedValueOnce({ content }).mockResolvedValueOnce({ content, stop_reason: "refusal" })
    .mockRejectedValueOnce(new Error("timeout"));
  expect(await polishReply(draft, "fake")).toEqual({ enhanced: true, reply: "哈喽" });
  expect(await polishReply(draft, "fake")).toEqual({ enhanced: false, reason: "empty_or_refused" });
  expect(await polishReply(draft, "fake")).toEqual({ enhanced: false, reason: "llm_error" });
});
