# QwenPaw Continue Button

A QwenPaw frontend plugin that adds a hint and a **继续** button below the
warnings QwenPaw shows when an agent reaches its iteration limit, and below LLM
timeout / first-token timeout error cards:

> Max iterations (100) reached
>
> [Warning] Agent 'default' has reached the maximum number of iterations.
>
> Model 'qwen3' timed out. Reason: ...

Clicking **继续** sends the message `继续` to the current agent through the
Console's own message queue, just like typing it in the composer. The
iteration warnings are produced by QwenPaw's `IterationGate`
(`src/qwenpaw/loop/gates/iteration.py`) and response envelope
(`src/runtime/envelope.py`, `EXCEED_MAX_ITERS`); timeout errors come from
QwenPaw's model error normalization (`MODEL_TIMEOUT`).

## Installation

### From a GitHub release

```bash
qwenpaw plugin install https://github.com/Ligandlly/qwenpaw-continue-button/releases/latest/download/qwenpaw-continue-button-1.1.1.zip
```

### From this directory (recommended when QwenPaw is stopped)

```bash
npm install
npm run build
qwenpaw plugin install .
```

### From the locally packaged zip (running QwenPaw or a URL)

```bash
npm install
npm run package
# Uploads through the running QwenPaw API (hot install):
qwenpaw plugin install qwenpaw-continue-button-1.1.1.zip
# Or host the zip and install from its URL:
qwenpaw plugin install https://example.com/qwenpaw-continue-button-1.1.1.zip
```

The zip has `plugin.json` at its root; QwenPaw accepts that layout for uploads
and URL installs. Offline local installs expect a directory, so use the
directory command above when QwenPaw is not running.

If QwenPaw is already running, the plugin is hot-loaded; otherwise it is loaded
on the next start. Refresh the Console page after installing.

## Usage

1. Chat with an agent that keeps calling tools until it hits the iteration cap
   (for example, 100 iterations).
2. The assistant response ends with `Max iterations (100) reached`.
3. A **继续** button appears directly below that warning. Before the button is
   the explanation `已达到单次回复最大工具调用上限（100次），点击按钮以继续：`
   (with the actual limit from the warning), and the button is on the next line.
4. Click it. The plugin submits `继续` to the current agent and session; the
   new user message and the agent's next turn appear in the same conversation.
   The button is disabled while sending and after the message is submitted.

The button appears for any iteration limit (`Max iterations (N) reached`) and
for the response-envelope warning
(`[Warning] Agent '<name>' has reached the maximum number of iterations.`,
which does not state a numeric limit), on completed assistant responses. For
the latter, the hint is `已达到单次回复最大迭代次数，点击按钮以继续：`. It is
hidden while the warning is still streaming. It also appears on failed
responses caused by an LLM timeout or a
first-token (first-content) stream timeout, with a matching timeout hint above
the button. If submitting fails (for example the conversation is not ready or
the send queue is full), the failure reason is shown under the button and the
button can be retried.

## How it works

- Registers a chat response slot with
  `window.QwenPaw.chat.response.append("qwenpaw-continue-button", ...)`.
- Uses `window.QwenPaw.chat.response.append`'s response `data.output` to detect
  an assistant `message` whose text contains either
  `Max iterations (N) reached` or
  `[Warning] Agent '<name>' has reached the maximum number of iterations.`,
  and checks failed response `data.error` / error output messages for
  `MODEL_TIMEOUT` and first-token stream timeout markers such as
  `QWENPAW_LLM_STREAM_FIRST_CONTENT_TIMEOUT` (see `src/detect.ts`).
- Renders an Ant Design `Button` (from `window.QwenPaw.host.antd`) in the
  response footer, directly after the warning or error card and before the
  copy/time actions.
- On click, reads `getSelectedAgentId()` / `getCurrentSessionId()` from
  `window.QwenPaw.host` and calls
  `window.QwenPaw.chat.submit(pluginId, { query: "继续", agentId, sessionId })`.
  The message joins the conversation's normal send queue, so composer drafts
  and attachments are preserved.

No Python backend or bundled React/Ant Design is included; the bundle uses the
host's shared runtime.

## Compatibility

Built and verified against QwenPaw `2.3.0.post1` (frontend plugin SDK with
`window.QwenPaw.chat.submit`). Older hosts missing `chat.submit` still load the
plugin, but clicking the button reports that sending is unsupported.

## Releasing

Package the plugin and publish the zip as a GitHub Release asset so the
`releases/latest/download/...` install URL always points to the newest build.

```bash
# 1. Run checks and build the plugin package zip:
npm run check
npm run package

# 2. Commit the version bump / changes, then tag and push:
VERSION=1.1.1
git tag -a "v${VERSION}" -m "v${VERSION}"
git push origin main --tags

# 3. Create the GitHub release and attach the package zip:
gh release create "v${VERSION}" "qwenpaw-continue-button-${VERSION}.zip" \
  --title "v${VERSION}" \
  --notes "QwenPaw Continue Button v${VERSION}"
```

For the current version (`1.1.1`), the release command is:

```bash
gh release create v1.1.1 qwenpaw-continue-button-1.1.1.zip \
  --title "v1.1.1" --notes "QwenPaw Continue Button v1.1.1"
```

When bumping the version, update `version` in `package.json` and `plugin.json`,
the zip filename in the `package` script, and the release install URL above.

## Development

```bash
npm install
npm run check      # typecheck + unit tests + production build
npm run build      # outputs dist/index.js
npm run package    # builds qwenpaw-continue-button-1.1.1.zip
qwenpaw plugin validate .
```

Project layout:

```
plugin.json          QwenPaw plugin manifest (type: frontend)
src/index.tsx        Chat response slot + Continue button component
src/detect.ts        Iteration-warning and timeout detection helpers
src/qwenpaw.d.ts     Minimal typings for the QwenPaw frontend host API
src/*.test.ts(x)     Unit tests (Vitest + jsdom)
vite.config.ts       Vite library build (React classic runtime)
dist/index.js        Built frontend bundle loaded by QwenPaw
```
