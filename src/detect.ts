/**
 * Pure helpers for recognising the iteration-limit warning emitted by
 * QwenPaw's IterationGate (`Max iterations (N) reached`).
 */

/** Matches "Max iterations (100) reached" and captures the iteration cap. */
export const MAX_ITERATIONS_WARNING_PATTERN =
  /Max iterations\s*\((\d+)\)\s*reached/;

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

/** Return the iteration cap from the warning text, or null when absent. */
export function getMaxIterationsFromText(text: string): number | null {
  const match = text.match(MAX_ITERATIONS_WARNING_PATTERN);
  return match ? Number(match[1]) : null;
}

/**
 * Return the iteration cap when an assistant response card contains an
 * assistant text message with the max-iterations warning, otherwise null.
 *
 * The Console response card shape is:
 *   { status: "completed", output: [{ role: "assistant", type: "message",
 *     content: [{ type: "text", text: "Max iterations (100) reached" }] }] }
 */
export function getMaxIterationsWarning(data: unknown): number | null {
  if (!isRecord(data) || !Array.isArray(data.output)) return null;
  for (const message of data.output) {
    if (!isRecord(message)) continue;
    if (message.role !== "assistant") continue;
    if (typeof message.type === "string" && message.type !== "message") {
      continue;
    }
    const limit = getMaxIterationsFromText(
      extractMessageText(message.content),
    );
    if (limit !== null) return limit;
  }
  return null;
}

export function responseHasMaxIterationsWarning(data: unknown): boolean {
  return getMaxIterationsWarning(data) !== null;
}

/** True while the response is still being generated. */
export function isResponseInProgress(data: unknown): boolean {
  if (!isRecord(data) || typeof data.status !== "string") return false;
  const status = data.status.toLowerCase();
  return status === "created" || status === "in_progress";
}
