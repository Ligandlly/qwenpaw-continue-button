import { describe, expect, it } from "vitest";
import {
  extractMessageText,
  getIterationWarning,
  getMaxIterationsFromText,
  getMaxIterationsWarning,
  getTimeoutWarning,
  isAgentMaxIterationsWarningText,
  isMaxIterationsWarningText,
  isResponseInProgress,
  responseHasIterationWarning,
  responseHasMaxIterationsWarning,
  responseHasTimeoutWarning,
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

describe("agent max-iterations warning detection", () => {
  const envelopeWarning =
    "[Warning] Agent 'default' has reached the maximum number of iterations.";

  it("recognises the envelope warning text in several spellings", () => {
    expect(isAgentMaxIterationsWarningText(envelopeWarning)).toBe(true);
    expect(
      isAgentMaxIterationsWarningText(
        "[warning] Agent xxx has reached the maximum number of iterations",
      ),
    ).toBe(true);
    expect(
      isAgentMaxIterationsWarningText(
        '[WARNING] Agent "my agent" has reached the maximum number of iterations.',
      ),
    ).toBe(true);
    expect(
      isAgentMaxIterationsWarningText("Max iterations (100) reached"),
    ).toBe(false);
    expect(isAgentMaxIterationsWarningText("All done!")).toBe(false);
  });

  it("detects the warning in assistant text messages", () => {
    expect(responseHasIterationWarning(warningOutput(envelopeWarning))).toBe(
      true,
    );
    expect(responseHasMaxIterationsWarning(warningOutput(envelopeWarning))).toBe(
      true,
    );
    expect(getIterationWarning(warningOutput(envelopeWarning))).toEqual({
      kind: "agent_max_iterations",
      limit: null,
    });
    expect(getMaxIterationsWarning(warningOutput(envelopeWarning))).toBeNull();
    expect(
      getIterationWarning(warningOutput("Max iterations (100) reached")),
    ).toEqual({ kind: "max_iterations", limit: 100 });
  });

  it("finds the warning among several output messages", () => {
    expect(
      getIterationWarning({
        id: "resp-envelope",
        status: "completed",
        output: [
          { role: "assistant", type: "message", content: "working" },
          { role: "assistant", type: "message", content: envelopeWarning },
        ],
      }),
    ).toEqual({ kind: "agent_max_iterations", limit: null });
  });

  it("ignores warnings outside assistant text messages", () => {
    expect(
      responseHasIterationWarning(
        warningOutput(envelopeWarning, { role: "tool" }),
      ),
    ).toBe(false);
    expect(
      responseHasIterationWarning({
        ...warningOutput(envelopeWarning),
        output: [
          {
            id: "m",
            role: "assistant",
            type: "function_call",
            content: [{ type: "text", text: envelopeWarning }],
          },
        ],
      }),
    ).toBe(false);
    expect(responseHasIterationWarning(null)).toBe(false);
    expect(responseHasIterationWarning({})).toBe(false);
    expect(responseHasIterationWarning({ output: "nope" })).toBe(false);
  });
});

describe("timeout warning detection", () => {
  const failedResponse = (error: Record<string, unknown>) => ({
    id: "resp-timeout",
    status: "failed",
    output: [],
    error,
  });

  it("recognises a generic LLM timeout", () => {
    const data = failedResponse({
      code: "MODEL_TIMEOUT",
      message: "Model 'qwen3' timed out. Reason: Request timed out.",
    });
    expect(getTimeoutWarning(data)).toBe("llm_timeout");
    expect(responseHasTimeoutWarning(data)).toBe(true);
  });

  it("recognises a first-token stream timeout", () => {
    const data = failedResponse({
      code: "MODEL_TIMEOUT",
      message:
        "Model 'qwen3' timed out. Reason: LLM stream for prov:model produced no content for 30s. Set QWENPAW_LLM_STREAM_FIRST_CONTENT_TIMEOUT to adjust this timeout",
    });
    expect(getTimeoutWarning(data)).toBe("first_token_timeout");
    expect(responseHasTimeoutWarning(data)).toBe(true);
  });

  it("recognises timeouts from error messages in output", () => {
    expect(
      getTimeoutWarning({
        id: "resp-err",
        status: "failed",
        output: [
          {
            id: "err-1",
            role: "assistant",
            type: "error",
            status: "failed",
            code: "MODEL_TIMEOUT",
            message: "Model 'qwen3' timed out",
          },
        ],
      }),
    ).toBe("llm_timeout");
    expect(
      getTimeoutWarning({
        id: "resp-first-token",
        status: "failed",
        output: [
          {
            id: "err-2",
            role: "assistant",
            type: "error",
            code: "MODEL_TIMEOUT",
            message: "首token超时",
          },
        ],
      }),
    ).toBe("first_token_timeout");
  });

  it("recognises raw and Chinese timeout messages", () => {
    expect(
      getTimeoutWarning({
        id: "resp-raw",
        status: "failed",
        error: "Request timeout while waiting for model response",
      }),
    ).toBe("llm_timeout");
    expect(
      getTimeoutWarning({
        id: "resp-zh",
        status: "failed",
        error: { message: "LLM 请求超时" },
      }),
    ).toBe("llm_timeout");
    expect(
      getTimeoutWarning({
        id: "resp-first-content-raw",
        status: "failed",
        error: "LLM stream for prov:model produced no content for 30s",
      }),
    ).toBe("first_token_timeout");
    expect(
      getTimeoutWarning({
        id: "resp-idle",
        status: "failed",
        error:
          "Model 'qwen3' timed out. Reason: LLM stream for prov:model produced no content for 30s. Set QWENPAW_LLM_STREAM_IDLE_TIMEOUT to adjust this timeout",
      }),
    ).toBe("llm_timeout");
  });

  it("recognises timeout text in failed assistant messages", () => {
    expect(
      getTimeoutWarning({
        id: "resp-failed-message",
        status: "failed",
        output: [
          {
            id: "msg-1",
            role: "assistant",
            type: "message",
            content: [{ type: "text", text: "Model 'qwen3' timed out" }],
          },
        ],
      }),
    ).toBe("llm_timeout");
  });

  it("ignores non-timeout errors and ordinary assistant text", () => {
    expect(
      getTimeoutWarning(
        failedResponse({
          code: "MODEL_EXECUTION_ERROR",
          message: "Model 'qwen3' execution failed. Reason: 500",
        }),
      ),
    ).toBeNull();
    expect(
      getTimeoutWarning({
        id: "resp-text",
        status: "completed",
        output: [
          {
            role: "assistant",
            type: "message",
            content: [{ type: "text", text: "The request timed out earlier." }],
          },
        ],
      }),
    ).toBeNull();
    expect(getTimeoutWarning(null)).toBeNull();
    expect(getTimeoutWarning({})).toBeNull();
  });
});
