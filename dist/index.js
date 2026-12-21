const C = /Max iterations\s*\((\d+)\)\s*reached/, L = /QWENPAW_LLM_STREAM_FIRST_CONTENT_TIMEOUT|FIRST[_\s-]*(?:CONTENT|TOKEN)[_\s-]*TIMEOUT|first\s+(?:content|token|chunk)\s+(?:timeout|timed\s+out)|stream\s+startup\s+timed\s+out|首\s*(?:个|段|字|包)?\s*(?:token|词元|内容|响应)?\s*(?:响应|输出)?\s*超时/i, O = /QWENPAW_LLM_STREAM_IDLE_TIMEOUT/i, P = /timeout|timed[\s_-]*out|deadline/i, h = /timed?\s*out|time\s*out|timeout|deadline\s+exceeded|超时/i;
function f(e) {
  return typeof e == "object" && e !== null;
}
function A(e) {
  return typeof e == "string" ? e : Array.isArray(e) ? e.map((t) => typeof t == "string" ? t : f(t) && typeof t.text == "string" ? t.text : "").filter(Boolean).join(`
`) : f(e) && typeof e.text == "string" ? e.text : "";
}
function b(e) {
  const t = e.match(C);
  return t ? Number(t[1]) : null;
}
function k(e) {
  if (!f(e) || !Array.isArray(e.output)) return null;
  for (const t of e.output) {
    if (!f(t) || t.role !== "assistant" || typeof t.type == "string" && t.type !== "message")
      continue;
    const r = b(
      A(t.content)
    );
    if (r !== null) return r;
  }
  return null;
}
function m(...e) {
  for (const t of e)
    if (typeof t == "string" && t.trim()) return t.trim();
  return "";
}
function _(e, t, r) {
  (t || r) && e.push({ code: t, message: r });
}
function U(e) {
  if (!f(e)) return [];
  const t = [], r = (s) => {
    if (typeof s == "string") {
      _(t, "", s);
      return;
    }
    if (!f(s)) return;
    const n = m(s.code, s.error_code, s.type), l = m(s.message, s.detail, s.description) || A(s.content);
    _(t, n, l);
  };
  if ("error" in e && r(e.error), typeof e.status == "string" && e.status.toLowerCase() === "failed" && _(
    t,
    m(e.code, e.error_code),
    m(e.message, e.detail)
  ), Array.isArray(e.output)) {
    const s = typeof e.status == "string" && e.status.toLowerCase() === "failed";
    for (const n of e.output) {
      if (!f(n)) continue;
      const l = typeof n.type == "string" ? n.type.toLowerCase() : "", p = typeof n.status == "string" ? n.status.toLowerCase() : "", T = typeof n.role == "string" ? n.role.toLowerCase() : "", u = l === "error" || p === "failed" || p === "error" || n.is_error === !0, o = T === "assistant" && (typeof n.code == "string" || typeof n.error_code == "string");
      if (!u && !o && !(s && T === "assistant" && l === "message"))
        continue;
      const a = m(n.code, n.error_code), d = [
        m(n.message, n.detail),
        typeof n.error == "string" ? n.error : "",
        A(n.content)
      ].filter(Boolean);
      _(t, a, d.join(`
`));
    }
  }
  return t;
}
function D(e) {
  const t = U(e);
  if (t.length === 0) return null;
  const r = t.map((n) => `${n.code}
${n.message}`).join(`
`);
  return L.test(r) || /produced no content/i.test(r) && !O.test(r) ? "first_token_timeout" : t.some(
    (n) => P.test(n.code) || h.test(n.message)
  ) ? "llm_timeout" : null;
}
function F(e) {
  if (!f(e) || typeof e.status != "string") return !1;
  const t = e.status.toLowerCase();
  return t === "created" || t === "in_progress";
}
const y = "qwenpaw-continue-button", w = "继续";
function W(e) {
  return `已达到单次回复最大工具调用上限（${e}次），点击按钮以继续：`;
}
function $(e) {
  return e === "first_token_timeout" ? "首 token 超时，点击按钮以继续：" : "LLM 超时，点击按钮以继续：";
}
function B(e) {
  return typeof e.id == "string" && e.id ? e.id : "unknown";
}
function Q() {
  var p, T;
  const e = window.QwenPaw;
  if (!(e != null && e.host) || !((T = (p = e.chat) == null ? void 0 : p.response) != null && T.append)) {
    console.warn(
      `[${y}] QwenPaw frontend SDK is unavailable; plugin not registered.`
    );
    return;
  }
  const { React: t, antd: r } = e.host, s = r.Button, n = /* @__PURE__ */ new Set();
  function l(u) {
    const [o, i] = t.useState(
      () => n.has(u.responseId) ? "sent" : "idle"
    ), [a, d] = t.useState(""), R = async () => {
      var S, x;
      if (o === "sending" || o === "sent") return;
      const g = window.QwenPaw, c = g == null ? void 0 : g.host, I = g == null ? void 0 : g.chat, M = ((S = c == null ? void 0 : c.getSelectedAgentId) == null ? void 0 : S.call(c)) ?? "", N = ((x = c == null ? void 0 : c.getCurrentSessionId) == null ? void 0 : x.call(c)) ?? "";
      if (!M || !N) {
        i("error"), d("无法获取当前会话，请刷新页面后重试。");
        return;
      }
      if (!I || typeof I.submit != "function") {
        i("error"), d("当前 QwenPaw 版本不支持发送消息，请升级后重试。");
        return;
      }
      i("sending"), d("");
      try {
        await I.submit(y, {
          query: w,
          agentId: M,
          sessionId: N
        }), n.add(u.responseId), i("sent");
      } catch (E) {
        console.error(`[${y}] failed to send continue message`, E), i("error"), d(
          E instanceof Error && E.message ? E.message : "发送失败，请稍后重试。"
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
      /* @__PURE__ */ t.createElement("div", { style: { fontSize: 14, lineHeight: 1.6 } }, u.hint),
      /* @__PURE__ */ t.createElement(
        s,
        {
          size: "small",
          type: "primary",
          loading: o === "sending",
          disabled: o === "sending" || o === "sent",
          onClick: R,
          autoInsertSpace: !1,
          "data-qwenpaw-continue-button": "true",
          "aria-label": w
        },
        w
      ),
      o === "error" && a ? /* @__PURE__ */ t.createElement("span", { role: "alert", style: { fontSize: 12, opacity: 0.8 } }, `发送失败：${a}`) : null
    );
  }
  return e.chat.response.append(
    y,
    ({ data: u }) => {
      if (F(u)) return null;
      const o = k(u);
      let i = null;
      if (o !== null)
        i = W(o);
      else {
        const a = D(u);
        a !== null && (i = $(a));
      }
      return i === null ? null : /* @__PURE__ */ t.createElement(l, { responseId: B(u), hint: i });
    },
    { id: `${y}.continue`, order: 10 }
  );
}
Q();
export {
  Q as registerContinueButton
};
