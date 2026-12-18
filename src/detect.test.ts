import { describe, expect, it } from "vitest";
import {
  extractMessageText,
  getMaxIterationsFromText,
  getMaxIterationsWarning,
  isMaxIterationsWarningText,
  isResponseInProgress,
  responseHasMaxIterationsWarning,
} from "./detect";

const warningOutput = (text: string, overrides: Record<string, unknown> = {}) => ({
  id: "resp-1",
  status: "completed",
  output: [
    {
      id: "msg-1",
      role: "assistant",
      type: "message",
      content: [{ type: "text", text }],
      ...overrides,
    },
  ],
});

describe("max-iterations warning detection", () => {
  it("recognises the default 100-iteration warning", () => {
    expect(
      responseHasMaxIterationsWarning(warningOutput("Max iterations (100) reached")),
    ).toBe(true);
  });

  it("recognises warnings for any iteration cap", () => {
    expect(
      responseHasMaxIterationsWarning(warningOutput("Max iterations (7) reached")),
    ).toBe(true);
    expect(isMaxIterationsWarningText("Max iterations (2) reached")).toBe(true);
  });

  it("ignores ordinary assistant messages", () => {
    expect(
      responseHasMaxIterationsWarning(warningOutput("All done!")),
    ).toBe(false);
  });

  it("ignores warnings outside assistant text messages", () => {
    expect(
      responseHasMaxIterationsWarning(warningOutput("Max iterations (100) reached", { role: "tool" })),
    ).toBe(false);
    expect(
      responseHasMaxIterationsWarning({
        ...warningOutput("Max iterations (100) reached"),
        output: [
          {
            id: "m",
            role: "assistant",
            type: "function_call",
            content: [{ type: "text", text: "Max iterations (100) reached" }],
          },
        ],
      }),
    ).toBe(false);
  });

  it("finds the warning among several messages", () => {
    expect(
      responseHasMaxIterationsWarning({
        id: "resp-2",
        status: "completed",
        output: [
          { role: "assistant", type: "message", content: [{ type: "text", text: "working" }] },
          { role: "assistant", type: "message", content: [{ type: "text", text: "Max iterations (100) reached" }] },
        ],
      }),
    ).toBe(true);
  });

  it("handles string and malformed content safely", () => {
    expect(
      responseHasMaxIterationsWarning({
        id: "resp-3",
        status: "completed",
        output: [
          {
            role: "assistant",
            type: "message",
            content: "Max iterations (100) reached",
          },
        ],
      }),
    ).toBe(true);
    expect(responseHasMaxIterationsWarning(null)).toBe(false);
    expect(responseHasMaxIterationsWarning({})).toBe(false);
    expect(responseHasMaxIterationsWarning({ output: "nope" })).toBe(false);
    expect(extractMessageText([{ type: "image" }, null, { text: "hi" }])).toBe("hi");
  });

  it("extracts the iteration cap from the warning", () => {
    expect(
      getMaxIterationsWarning(warningOutput("Max iterations (100) reached")),
    ).toBe(100);
    expect(
      getMaxIterationsWarning(warningOutput("Max iterations (3) reached")),
    ).toBe(3);
    expect(getMaxIterationsWarning(warningOutput("All done!"))).toBeNull();
    expect(
      getMaxIterationsWarning(
        warningOutput("Max iterations (100) reached", { role: "tool" }),
      ),
    ).toBeNull();
    expect(getMaxIterationsFromText("Max iterations (7) reached")).toBe(7);
    expect(getMaxIterationsFromText("no warning here")).toBeNull();
  });

  it("detects in-progress responses", () => {
    expect(isResponseInProgress({ status: "created" })).toBe(true);
    expect(isResponseInProgress({ status: "in_progress" })).toBe(true);
    expect(isResponseInProgress({ status: "completed" })).toBe(false);
    expect(isResponseInProgress({})).toBe(false);
  });
});
