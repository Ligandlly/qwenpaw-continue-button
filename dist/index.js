const h = /Max iterations\s*\((\d+)\)\s*reached/, C = /\[\s*warning\s*\]\s*Agent\s+(?:'[^']*'|"[^"]*"|`[^`]*`|\S+)\s+has\s+reached\s+the\s+maximum\s+number\s+of\s+iterations/i, L = /QWENPAW_LLM_STREAM_FIRST_CONTENT_TIMEOUT|FIRST[_\s-]*(?:CONTENT|TOKEN)[_\s-]*TIMEOUT|first\s+(?:content|token|chunk)\s+(?:timeout|timed\s+out)|stream\s+startup\s+timed\s+out|首\s*(?:个|段|字|包)?\s*(?:token|词元|内容|响应)?\s*(?:响应|输出)?\s*超时/i, O = /QWENPAW_LLM_STREAM_IDLE_TIMEOUT/i, P = /timeout|timed[\s_-]*out|deadline/i, b = /timed?\s*out|time\s*out|timeout|deadline\s+exceeded|超时/i;
function a(t) {
  return typeof t == "object" && t !== null;
}
function N(t) {
  return typeof t == "string" ? t : Array.isArray(t) ? t.map((e) => typeof e == "string" ? e : a(e) && typeof e.text == "string" ? e.text : "").filter(Boolean).join(`
`) : a(t) && typeof t.text == "string" ? t.text : "";
}
function k(t) {
  return C.test(t);
}
function W(t) {
  const e = t.match(h);
  return e ? Number(e[1]) : null;
}
function U(t) {
  if (!a(t) || !Array.isArray(t.output)) return null;
  for (const e of t.output) {
    if (!a(e) || e.role !== "assistant" || typeof e.type == "string" && e.type !== "message")
      continue;
    const r = N(e.content), s = W(r);
    if (s !== null) return { kind: "max_iterations", limit: s };
    if (k(r))
      return { kind: "agent_max_iterations", limit: null };
  }
  return null;
}
function m(...t) {
  for (const e of t)
    if (typeof e == "string" && e.trim()) return e.trim();
  return "";
}
function y(t, e, r) {
  (e || r) && t.push({ code: e, message: r });
}
function D(t) {
  if (!a(t)) return [];
  const e = [], r = (s) => {
    if (typeof s == "string") {
      y(e, "", s);
      return;
    }
    if (!a(s)) return;
    const n = m(s.code, s.error_code, s.type), l = m(s.message, s.detail, s.description) || N(s.content);
    y(e, n, l);
  };
  if ("error" in t && r(t.error), typeof t.status == "string" && t.status.toLowerCase() === "failed" && y(
    e,
    m(t.code, t.error_code),
    m(t.message, t.detail)
  ), Array.isArray(t.output)) {
    const s = typeof t.status == "string" && t.status.toLowerCase() === "failed";
    for (const n of t.output) {
      if (!a(n)) continue;
      const l = typeof n.type == "string" ? n.type.toLowerCase() : "", p = typeof n.status == "string" ? n.status.toLowerCase() : "", T = typeof n.role == "string" ? n.role.toLowerCase() : "", u = l === "error" || p === "failed" || p === "error" || n.is_error === !0, o = T === "assistant" && (typeof n.code == "string" || typeof n.error_code == "string");
      if (!u && !o && !(s && T === "assistant" && l === "message"))
        continue;
      const f = m(n.code, n.error_code), d = [
        m(n.message, n.detail),
        typeof n.error == "string" ? n.error : "",
        N(n.content)
      ].filter(Boolean);
      y(e, f, d.join(`
`));
    }
  }
  return e;
}
function F(t) {
  const e = D(t);
  if (e.length === 0) return null;
  const r = e.map((n) => `${n.code}
${n.message}`).join(`
`);
  return L.test(r) || /produced no content/i.test(r) && !O.test(r) ? "first_token_timeout" : e.some(
    (n) => P.test(n.code) || b.test(n.message)
  ) ? "llm_timeout" : null;
}
function $(t) {
  if (!a(t) || typeof t.status != "string") return !1;
  const e = t.status.toLowerCase();
  return e === "created" || e === "in_progress";
}
const E = "qwenpaw-continue-button", A = "继续";
function B(t) {
  return t.limit !== null ? `已达到单次回复最大工具调用上限（${t.limit}次），点击按钮以继续：` : "已达到单次回复最大迭代次数，点击按钮以继续：";
}
function Q(t) {
  return t === "first_token_timeout" ? "首 token 超时，点击按钮以继续：" : "LLM 超时，点击按钮以继续：";
}
function G(t) {
  return typeof t.id == "string" && t.id ? t.id : "unknown";
}
function K() {
  var p, T;
  const t = window.QwenPaw;
  if (!(t != null && t.host) || !((T = (p = t.chat) == null ? void 0 : p.response) != null && T.append)) {
    console.warn(
      `[${E}] QwenPaw frontend SDK is unavailable; plugin not registered.`
    );
    return;
  }
  const { React: e, antd: r } = t.host, s = r.Button, n = /* @__PURE__ */ new Set();
  function l(u) {
    const [o, i] = e.useState(
      () => n.has(u.responseId) ? "sent" : "idle"
    ), [f, d] = e.useState(""), R = async () => {
      var S, x;
      if (o === "sending" || o === "sent") return;
      const g = window.QwenPaw, c = g == null ? void 0 : g.host, I = g == null ? void 0 : g.chat, w = ((S = c == null ? void 0 : c.getSelectedAgentId) == null ? void 0 : S.call(c)) ?? "", M = ((x = c == null ? void 0 : c.getCurrentSessionId) == null ? void 0 : x.call(c)) ?? "";
      if (!w || !M) {
        i("error"), d("无法获取当前会话，请刷新页面后重试。");
        return;
      }
      if (!I || typeof I.submit != "function") {
        i("error"), d("当前 QwenPaw 版本不支持发送消息，请升级后重试。");
        return;
      }
      i("sending"), d("");
      try {
        await I.submit(E, {
          query: A,
          agentId: w,
          sessionId: M
        }), n.add(u.responseId), i("sent");
      } catch (_) {
        console.error(`[${E}] failed to send continue message`, _), i("error"), d(
          _ instanceof Error && _.message ? _.message : "发送失败，请稍后重试。"
        );
      }
    };
    return /* @__PURE__ */ e.createElement(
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
      /* @__PURE__ */ e.createElement("div", { style: { fontSize: 14, lineHeight: 1.6 } }, u.hint),
      /* @__PURE__ */ e.createElement(
        s,
        {
          size: "small",
          type: "primary",
          loading: o === "sending",
          disabled: o === "sending" || o === "sent",
          onClick: R,
          autoInsertSpace: !1,
          "data-qwenpaw-continue-button": "true",
          "aria-label": A
        },
        A
      ),
      o === "error" && f ? /* @__PURE__ */ e.createElement("span", { role: "alert", style: { fontSize: 12, opacity: 0.8 } }, `发送失败：${f}`) : null
    );
  }
  return t.chat.response.append(
    E,
    ({ data: u }) => {
      if ($(u)) return null;
      const o = U(u);
      let i = null;
      if (o !== null)
        i = B(o);
      else {
        const f = F(u);
        f !== null && (i = Q(f));
      }
      return i === null ? null : /* @__PURE__ */ e.createElement(l, { responseId: G(u), hint: i });
    },
    { id: `${E}.continue`, order: 10 }
  );
}
K();
export {
  K as registerContinueButton
};
