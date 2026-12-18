const C = /Max iterations\s*\(\d+\)\s*reached/;
function a(e) {
  return typeof e == "object" && e !== null;
}
function M(e) {
  return typeof e == "string" ? e : Array.isArray(e) ? e.map((t) => typeof t == "string" ? t : a(t) && typeof t.text == "string" ? t.text : "").filter(Boolean).join(`
`) : a(e) && typeof e.text == "string" ? e.text : "";
}
function N(e) {
  return C.test(e);
}
function P(e) {
  return !a(e) || !Array.isArray(e.output) ? !1 : e.output.some((t) => !a(t) || t.role !== "assistant" || typeof t.type == "string" && t.type !== "message" ? !1 : N(M(t.content)));
}
function R(e) {
  if (!a(e) || typeof e.status != "string") return !1;
  const t = e.status.toLowerCase();
  return t === "created" || t === "in_progress";
}
const u = "qwenpaw-continue-button", d = "继续";
function _(e) {
  return typeof e.id == "string" && e.id ? e.id : "unknown";
}
function B() {
  var g, y;
  const e = window.QwenPaw;
  if (!(e != null && e.host) || !((y = (g = e.chat) == null ? void 0 : g.response) != null && y.append)) {
    console.warn(
      `[${u}] QwenPaw frontend SDK is unavailable; plugin not registered.`
    );
    return;
  }
  const { React: t, antd: S } = e.host, T = S.Button, p = /* @__PURE__ */ new Set();
  function A(r) {
    const [s, i] = t.useState(
      () => p.has(r.responseId) ? "sent" : "idle"
    ), [w, c] = t.useState(""), b = async () => {
      var m, E;
      if (s === "sending" || s === "sent") return;
      const o = window.QwenPaw, n = o == null ? void 0 : o.host, l = o == null ? void 0 : o.chat, I = ((m = n == null ? void 0 : n.getSelectedAgentId) == null ? void 0 : m.call(n)) ?? "", x = ((E = n == null ? void 0 : n.getCurrentSessionId) == null ? void 0 : E.call(n)) ?? "";
      if (!I || !x) {
        i("error"), c("无法获取当前会话，请刷新页面后重试。");
        return;
      }
      if (!l || typeof l.submit != "function") {
        i("error"), c("当前 QwenPaw 版本不支持发送消息，请升级后重试。");
        return;
      }
      i("sending"), c("");
      try {
        await l.submit(u, {
          query: d,
          agentId: I,
          sessionId: x
        }), p.add(r.responseId), i("sent");
      } catch (f) {
        console.error(`[${u}] failed to send continue message`, f), i("error"), c(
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
          gap: 4
        }
      },
      /* @__PURE__ */ t.createElement(
        T,
        {
          size: "small",
          type: "primary",
          loading: s === "sending",
          disabled: s === "sending" || s === "sent",
          onClick: b,
          autoInsertSpace: !1,
          "data-qwenpaw-continue-button": "true",
          "aria-label": d
        },
        d
      ),
      s === "error" && w ? /* @__PURE__ */ t.createElement("span", { role: "alert", style: { fontSize: 12, opacity: 0.8 } }, `发送失败：${w}`) : null
    );
  }
  return e.chat.response.append(
    u,
    ({ data: r }) => !P(r) || R(r) ? null : /* @__PURE__ */ t.createElement(A, { responseId: _(r) }),
    { id: `${u}.continue`, order: 10 }
  );
}
B();
export {
  B as registerContinueButton
};
