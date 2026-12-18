/**
 * Pure helpers for recognising the iteration-limit warning emitted by
 * QwenPaw's IterationGate (`Max iterations (N) reached`).
 */

/** Matches "Max iterations (100) reached" for any configured iteration cap. */
export const MAX_ITERATIONS_WARNING_PATTERN =
  /Max iterations\s*\(\d+\)\s*reached/;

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

/**
 * Return true when an assistant response card contains an assistant text
 * message with the max-iterations warning.
 *
 * The Console response card shape is:
 *   { status: "completed", output: [{ role: "assistant", type: "message",
 *     content: [{ type: "text", text: "Max iterations (100) reached" }] }] }
 */
export function responseHasMaxIterationsWarning(data: unknown): boolean {
  if (!isRecord(data) || !Array.isArray(data.output)) return false;
  return data.output.some((message) => {
    if (!isRecord(message)) return false;
    if (message.role !== "assistant") return false;
    if (typeof message.type === "string" && message.type !== "message") {
      return false;
    }
    return isMaxIterationsWarningText(extractMessageText(message.content));
  });
}

/** True while the response is still being generated. */
export function isResponseInProgress(data: unknown): boolean {
  if (!isRecord(data) || typeof data.status !== "string") return false;
  const status = data.status.toLowerCase();
  return status === "created" || status === "in_progress";
}
