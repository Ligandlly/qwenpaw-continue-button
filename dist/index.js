const N = /Max iterations\s*\((\d+)\)\s*reached/;
function a(e) {
  return typeof e == "object" && e !== null;
}
function h(e) {
  return typeof e == "string" ? e : Array.isArray(e) ? e.map((t) => typeof t == "string" ? t : a(t) && typeof t.text == "string" ? t.text : "").filter(Boolean).join(`
`) : a(e) && typeof e.text == "string" ? e.text : "";
}
function C(e) {
  const t = e.match(N);
  return t ? Number(t[1]) : null;
}
function M(e) {
  if (!a(e) || !Array.isArray(e.output)) return null;
  for (const t of e.output) {
    if (!a(t) || t.role !== "assistant" || typeof t.type == "string" && t.type !== "message")
      continue;
    const c = C(
      h(t.content)
    );
    if (c !== null) return c;
  }
  return null;
}
function P(e) {
  if (!a(e) || typeof e.status != "string") return !1;
  const t = e.status.toLowerCase();
  return t === "created" || t === "in_progress";
}
const u = "qwenpaw-continue-button", d = "继续";
function R(e) {
  return `已达到单次回复最大工具调用上限（${e}次），点击按钮以继续：`;
}
function _(e) {
  return typeof e.id == "string" && e.id ? e.id : "unknown";
}
function B() {
  var y, m;
  const e = window.QwenPaw;
  if (!(e != null && e.host) || !((m = (y = e.chat) == null ? void 0 : y.response) != null && m.append)) {
    console.warn(
      `[${u}] QwenPaw frontend SDK is unavailable; plugin not registered.`
    );
    return;
  }
  const { React: t, antd: c } = e.host, T = c.Button, p = /* @__PURE__ */ new Set();
  function b(s) {
    const [r, i] = t.useState(
      () => p.has(s.responseId) ? "sent" : "idle"
    ), [I, l] = t.useState(""), A = async () => {
      var E, S;
      if (r === "sending" || r === "sent") return;
      const o = window.QwenPaw, n = o == null ? void 0 : o.host, g = o == null ? void 0 : o.chat, w = ((E = n == null ? void 0 : n.getSelectedAgentId) == null ? void 0 : E.call(n)) ?? "", x = ((S = n == null ? void 0 : n.getCurrentSessionId) == null ? void 0 : S.call(n)) ?? "";
      if (!w || !x) {
        i("error"), l("无法获取当前会话，请刷新页面后重试。");
        return;
      }
      if (!g || typeof g.submit != "function") {
        i("error"), l("当前 QwenPaw 版本不支持发送消息，请升级后重试。");
        return;
      }
      i("sending"), l("");
      try {
        await g.submit(u, {
          query: d,
          agentId: w,
          sessionId: x
        }), p.add(s.responseId), i("sent");
      } catch (f) {
        console.error(`[${u}] failed to send continue message`, f), i("error"), l(
          f instanceof Error && f.message ? f.message : "发送失败，请稍后重试。"
        );
      }
    };
    return /* @__PURE__ */ t.createElement(
      "div",
      {
        style: {
          marginTop: 8,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 8
        }
      },
      /* @__PURE__ */ t.createElement("div", { style: { fontSize: 14, lineHeight: 1.6 } }, R(s.maxIterations)),
      /* @__PURE__ */ t.createElement(
        T,
        {
          size: "small",
          type: "primary",
          loading: r === "sending",
          disabled: r === "sending" || r === "sent",
          onClick: A,
          autoInsertSpace: !1,
          "data-qwenpaw-continue-button": "true",
          "aria-label": d
        },
        d
      ),
      r === "error" && I ? /* @__PURE__ */ t.createElement("span", { role: "alert", style: { fontSize: 12, opacity: 0.8 } }, `发送失败：${I}`) : null
    );
  }
  return e.chat.response.append(
    u,
    ({ data: s }) => {
      const r = M(s);
      return r === null || P(s) ? null : /* @__PURE__ */ t.createElement(
        b,
        {
          responseId: _(s),
          maxIterations: r
        }
      );
    },
    { id: `${u}.continue`, order: 10 }
  );
}
B();
export {
  B as registerContinueButton
};
