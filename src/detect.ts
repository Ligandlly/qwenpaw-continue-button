/**
 * Pure helpers for recognising terminal response conditions that offer a
 * "继续" button: the iteration-limit warnings emitted by QwenPaw's
 * IterationGate (`Max iterations (N) reached`) and response envelope
 * (`[Warning] Agent '<name>' has reached the maximum number of iterations.`),
 * plus LLM timeout errors.
 */

/** Matches "Max iterations (100) reached" and captures the iteration cap. */
export const MAX_ITERATIONS_WARNING_PATTERN =
  /Max iterations\s*\((\d+)\)\s*reached/;

/**
 * Matches the envelope warning for `EXCEED_MAX_ITERS`, e.g.
 * "[Warning] Agent 'default' has reached the maximum number of iterations."
 * The agent name may be quoted (possibly with spaces) or bare.
 */
export const AGENT_MAX_ITERATIONS_WARNING_PATTERN =
  /\[\s*warning\s*\]\s*Agent\s+(?:'[^']*'|"[^"]*"|`[^`]*`|\S+)\s+has\s+reached\s+the\s+maximum\s+number\s+of\s+iterations/i;

/** Error kinds shown on a failed response card for timeout failures. */
export type TimeoutWarningKind = "llm_timeout" | "first_token_timeout";

const FIRST_TOKEN_TIMEOUT_PATTERN =
  /QWENPAW_LLM_STREAM_FIRST_CONTENT_TIMEOUT|FIRST[_\s-]*(?:CONTENT|TOKEN)[_\s-]*TIMEOUT|first\s+(?:content|token|chunk)\s+(?:timeout|timed\s+out)|stream\s+startup\s+timed\s+out|首\s*(?:个|段|字|包)?\s*(?:token|词元|内容|响应)?\s*(?:响应|输出)?\s*超时/i;

const STREAM_IDLE_TIMEOUT_PATTERN = /QWENPAW_LLM_STREAM_IDLE_TIMEOUT/i;

const TIMEOUT_CODE_PATTERN = /timeout|timed[\s_-]*out|deadline/i;

const TIMEOUT_MESSAGE_PATTERN =
  /timed?\s*out|time\s*out|timeout|deadline\s+exceeded|超时/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Flatten a message content field (string, text blocks, ...) into text. */
export function extractMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (!isRecord(part)) return "";
        // Text blocks carry `text`; ignore images, files, tool calls, etc.
        return typeof part.text === "string" ? part.text : "";
      })
      .filter(Boolean)
      .join("\n");
  }
  if (isRecord(content) && typeof content.text === "string") {
    return content.text;
  }
  return "";
}

export function isMaxIterationsWarningText(text: string): boolean {
  return MAX_ITERATIONS_WARNING_PATTERN.test(text);
}

export function isAgentMaxIterationsWarningText(text: string): boolean {
  return AGENT_MAX_ITERATIONS_WARNING_PATTERN.test(text);
}

/** Return the iteration cap from the warning text, or null when absent. */
export function getMaxIterationsFromText(text: string): number | null {
  const match = text.match(MAX_ITERATIONS_WARNING_PATTERN);
  return match ? Number(match[1]) : null;
}

export interface IterationWarning {
  kind: "max_iterations" | "agent_max_iterations";
  /** Iteration cap when stated by the warning, otherwise null. */
  limit: number | null;
}

/**
 * Return the iteration-limit warning when an assistant response card contains
 * an assistant text message with either warning format, otherwise null.
 *
 * The Console response card shape is:
 *   { status: "completed", output: [{ role: "assistant", type: "message",
 *     content: [{ type: "text", text: "Max iterations (100) reached" }] }] }
 *
 * The response envelope emits:
 *   "[Warning] Agent '<name>' has reached the maximum number of iterations."
 */
export function getIterationWarning(data: unknown): IterationWarning | null {
  if (!isRecord(data) || !Array.isArray(data.output)) return null;
  for (const message of data.output) {
    if (!isRecord(message)) continue;
    if (message.role !== "assistant") continue;
    if (typeof message.type === "string" && message.type !== "message") {
      continue;
    }
    const text = extractMessageText(message.content);
    const limit = getMaxIterationsFromText(text);
    if (limit !== null) return { kind: "max_iterations", limit };
    if (isAgentMaxIterationsWarningText(text)) {
      return { kind: "agent_max_iterations", limit: null };
    }
  }
  return null;
}

/** Return the iteration cap from the "Max iterations (N) reached" warning. */
export function getMaxIterationsWarning(data: unknown): number | null {
  return getIterationWarning(data)?.limit ?? null;
}

export function responseHasIterationWarning(data: unknown): boolean {
  return getIterationWarning(data) !== null;
}

export function responseHasMaxIterationsWarning(data: unknown): boolean {
  return responseHasIterationWarning(data);
}

interface ErrorDetail {
  code: string;
  message: string;
}

function firstString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function addErrorDetail(
  details: ErrorDetail[],
  code: string,
  message: string,
): void {
  if (code || message) details.push({ code, message });
}

function collectResponseErrorDetails(data: unknown): ErrorDetail[] {
  if (!isRecord(data)) return [];
  const details: ErrorDetail[] = [];

  const addFromErrorValue = (value: unknown): void => {
    if (typeof value === "string") {
      addErrorDetail(details, "", value);
      return;
    }
    if (!isRecord(value)) return;
    const code = firstString(value.code, value.error_code, value.type);
    const message =
      firstString(value.message, value.detail, value.description) ||
      extractMessageText(value.content);
    addErrorDetail(details, code, message);
  };

  if ("error" in data) addFromErrorValue(data.error);

  // Some Console paths surface the error fields directly on the response.
  if (
    typeof data.status === "string" &&
    data.status.toLowerCase() === "failed"
  ) {
    addErrorDetail(
      details,
      firstString(data.code, data.error_code),
      firstString(data.message, data.detail),
    );
  }

  if (Array.isArray(data.output)) {
    const responseFailed =
      typeof data.status === "string" &&
      data.status.toLowerCase() === "failed";
    for (const message of data.output) {
      if (!isRecord(message)) continue;
      const type =
        typeof message.type === "string" ? message.type.toLowerCase() : "";
      const status =
        typeof message.status === "string" ? message.status.toLowerCase() : "";
      const role =
        typeof message.role === "string" ? message.role.toLowerCase() : "";
      const isExplicitError =
        type === "error" ||
        status === "failed" ||
        status === "error" ||
        message.is_error === true;
      const hasErrorFields =
        role === "assistant" &&
        (typeof message.code === "string" ||
          typeof message.error_code === "string");
      const failedAssistantMessage =
        responseFailed && role === "assistant" && type === "message";
      if (!isExplicitError && !hasErrorFields && !failedAssistantMessage) {
        continue;
      }

      const code = firstString(message.code, message.error_code);
      const messageParts = [
        firstString(message.message, message.detail),
        typeof message.error === "string" ? message.error : "",
        extractMessageText(message.content),
      ].filter(Boolean);
      addErrorDetail(details, code, messageParts.join("\n"));
    }
  }

  return details;
}

/**
 * Return the timeout kind when a failed response card reports an LLM timeout
 * or a first-token (first-content) stream timeout, otherwise null.
 *
 * QwenPaw normalises both failures to `MODEL_TIMEOUT`; the first-token timeout
 * reason mentions `QWENPAW_LLM_STREAM_FIRST_CONTENT_TIMEOUT`.
 */
export function getTimeoutWarning(data: unknown): TimeoutWarningKind | null {
  const details = collectResponseErrorDetails(data);
  if (details.length === 0) return null;

  const combined = details
    .map((detail) => `${detail.code}\n${detail.message}`)
    .join("\n");
  if (
    FIRST_TOKEN_TIMEOUT_PATTERN.test(combined) ||
    (/produced no content/i.test(combined) &&
      !STREAM_IDLE_TIMEOUT_PATTERN.test(combined))
  ) {
    return "first_token_timeout";
  }

  const isTimeout = details.some(
    (detail) =>
      TIMEOUT_CODE_PATTERN.test(detail.code) ||
      TIMEOUT_MESSAGE_PATTERN.test(detail.message),
  );
  return isTimeout ? "llm_timeout" : null;
}

export function responseHasTimeoutWarning(data: unknown): boolean {
  return getTimeoutWarning(data) !== null;
}

/** True while the response is still being generated. */
export function isResponseInProgress(data: unknown): boolean {
  if (!isRecord(data) || typeof data.status !== "string") return false;
  const status = data.status.toLowerCase();
  return status === "created" || status === "in_progress";
}
