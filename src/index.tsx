/**
 * QwenPaw Continue Button plugin.
 *
 * When an assistant response contains an iteration-limit warning emitted by
 * QwenPaw ("Max iterations (N) reached" or
 * "[Warning] Agent '<name>' has reached the maximum number of iterations.")
 * or fails with an LLM / first-token timeout, this plugin renders a hint and a
 * "继续" button below the response. Clicking it submits "继续" to the current
 * agent through the public `window.QwenPaw.chat.submit` API.
 */
import {
  getIterationWarning,
  getTimeoutWarning,
  isResponseInProgress,
  type IterationWarning,
  type TimeoutWarningKind,
} from "./detect";

const PLUGIN_ID = "qwenpaw-continue-button";
const CONTINUE_TEXT = "继续";

function iterationHint(warning: IterationWarning): string {
  return warning.limit !== null
    ? `已达到单次回复最大工具调用上限（${warning.limit}次），点击按钮以继续：`
    : "已达到单次回复最大迭代次数，点击按钮以继续：";
}

function timeoutHint(kind: TimeoutWarningKind): string {
  return kind === "first_token_timeout"
    ? "首 token 超时，点击按钮以继续："
    : "LLM 超时，点击按钮以继续：";
}

type SendStatus = "idle" | "sending" | "sent" | "error";

function responseKey(data: Record<string, unknown>): string {
  return typeof data.id === "string" && data.id ? data.id : "unknown";
}

export function registerContinueButton(): { dispose(): void } | undefined {
  const qwenpaw = window.QwenPaw;
  if (!qwenpaw?.host || !qwenpaw.chat?.response?.append) {
    console.warn(
      `[${PLUGIN_ID}] QwenPaw frontend SDK is unavailable; plugin not registered.`,
    );
    return undefined;
  }

  const { React, antd } = qwenpaw.host;
  const Button = antd.Button;

  // Remember which response cards already sent "继续" so a remount (and
  // StrictMode double-mount) cannot submit duplicates.
  const sentResponseIds = new Set<string>();

  function ContinueButton(props: { responseId: string; hint: string }) {
    const [status, setStatus] = React.useState<SendStatus>(() =>
      sentResponseIds.has(props.responseId) ? "sent" : "idle",
    );
    const [errorMessage, setErrorMessage] = React.useState("");

    const handleClick = async () => {
      if (status === "sending" || status === "sent") return;

      const current = window.QwenPaw;
      const host = current?.host;
      const chat = current?.chat;
      const agentId = host?.getSelectedAgentId?.() ?? "";
      const sessionId = host?.getCurrentSessionId?.() ?? "";

      if (!agentId || !sessionId) {
        setStatus("error");
        setErrorMessage("无法获取当前会话，请刷新页面后重试。");
        return;
      }
      if (!chat || typeof chat.submit !== "function") {
        setStatus("error");
        setErrorMessage("当前 QwenPaw 版本不支持发送消息，请升级后重试。");
        return;
      }

      setStatus("sending");
      setErrorMessage("");
      try {
        await chat.submit(PLUGIN_ID, {
          query: CONTINUE_TEXT,
          agentId,
          sessionId,
        });
        sentResponseIds.add(props.responseId);
        setStatus("sent");
      } catch (error) {
        console.error(`[${PLUGIN_ID}] failed to send continue message`, error);
        setStatus("error");
        setErrorMessage(
          error instanceof Error && error.message
            ? error.message
            : "发送失败，请稍后重试。",
        );
      }
    };

    return (
      <div
        style={{
          marginTop: 8,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 8,
        }}
      >
        <div style={{ fontSize: 14, lineHeight: 1.6 }}>{props.hint}</div>
        <Button
          size="small"
          type="primary"
          loading={status === "sending"}
          disabled={status === "sending" || status === "sent"}
          onClick={handleClick}
          autoInsertSpace={false}
          data-qwenpaw-continue-button="true"
          aria-label={CONTINUE_TEXT}
        >
          {CONTINUE_TEXT}
        </Button>
        {status === "error" && errorMessage ? (
          <span role="alert" style={{ fontSize: 12, opacity: 0.8 }}>
            {`发送失败：${errorMessage}`}
          </span>
        ) : null}
      </div>
    );
  }

  return qwenpaw.chat.response.append(
    PLUGIN_ID,
    ({ data }) => {
      if (isResponseInProgress(data)) return null;

      const iterationWarning = getIterationWarning(data);
      let hint: string | null = null;
      if (iterationWarning !== null) {
        hint = iterationHint(iterationWarning);
      } else {
        const timeoutKind = getTimeoutWarning(data);
        if (timeoutKind !== null) hint = timeoutHint(timeoutKind);
      }
      if (hint === null) return null;

      return (
        <ContinueButton responseId={responseKey(data)} hint={hint} />
      );
    },
    { id: `${PLUGIN_ID}.continue`, order: 10 },
  );
}

registerContinueButton();
