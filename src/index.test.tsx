import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const PLUGIN_ID = "qwenpaw-continue-button";

const FakeButton = React.forwardRef<
  HTMLButtonElement,
  Record<string, unknown>
>(function FakeButton(props, ref) {
  const { loading, size, type, autoInsertSpace, children, ...rest } = props;
  void loading;
  void size;
  void type;
  void autoInsertSpace;
  return (
    <button ref={ref} {...rest}>
      {children as React.ReactNode}
    </button>
  );
});

type SlotRender = (ctx: {
  data: Record<string, unknown>;
  isLast?: boolean;
}) => React.ReactNode;

interface Registration {
  pluginId: string;
  render: SlotRender;
  opts?: { id?: string; order?: number };
}

function installHost() {
  const registrations: Registration[] = [];
  const submit = vi.fn<(pluginId: string, input: Record<string, string>) => Promise<void>>(
    async () => {},
  );
  const host = {
    React,
    antd: { Button: FakeButton },
    getSelectedAgentId: vi.fn<() => string>(() => "agent-1"),
    getCurrentSessionId: vi.fn<() => string | null>(() => "session-1"),
  };
  const chat = {
    submit,
    response: {
      append: vi.fn(
        (
          pluginId: string,
          slotRender: SlotRender,
          opts?: { id?: string; order?: number },
        ) => {
          registrations.push({ pluginId, render: slotRender, opts });
          return { dispose: vi.fn() };
        },
      ),
    },
  };
  (window as unknown as { QwenPaw: unknown }).QwenPaw = { host, chat };
  return { registrations, submit, host, chat };
}

async function loadPlugin() {
  vi.resetModules();
  return import("./index");
}

const warningResponse = {
  id: "resp-1",
  status: "completed",
  output: [
    {
      id: "msg-1",
      role: "assistant",
      type: "message",
      content: [{ type: "text", text: "Max iterations (100) reached" }],
    },
  ],
};

afterEach(() => {
  cleanup();
  delete (window as unknown as { QwenPaw?: unknown }).QwenPaw;
});

describe("qwenpaw continue button plugin", () => {
  it("registers a response append slot under its plugin id", async () => {
    const { registrations } = installHost();
    await loadPlugin();

    expect(registrations).toHaveLength(1);
    expect(registrations[0].pluginId).toBe(PLUGIN_ID);
    expect(registrations[0].opts).toEqual({
      id: `${PLUGIN_ID}.continue`,
      order: 10,
    });
  });

  it("only renders for completed responses containing the warning", async () => {
    const { registrations } = installHost();
    await loadPlugin();
    const { render: renderSlot } = registrations[0];

    expect(renderSlot({ data: { id: "r", status: "completed", output: [] } })).toBeNull();
    expect(
      renderSlot({
        data: { ...warningResponse, status: "in_progress" },
      }),
    ).toBeNull();
    expect(
      renderSlot({ data: { ...warningResponse, status: "created" } }),
    ).toBeNull();
    expect(renderSlot({ data: warningResponse, isLast: true })).not.toBeNull();
  });

  it("shows the explanation before the button and uses the detected limit", async () => {
    const { registrations } = installHost();
    await loadPlugin();

    const { unmount } = render(
      <>
        {registrations[0].render({ data: warningResponse, isLast: true })}
      </>,
    );
    const hint = screen.getByText(
      "已达到单次回复最大工具调用上限（100次），点击按钮以继续：",
    );
    const button = screen.getByRole("button", { name: "继续" });
    expect(
      hint.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(hint.nextElementSibling).toBe(button);
    expect((hint.parentElement as HTMLElement).style.flexDirection).toBe(
      "column",
    );
    unmount();

    const customLimitResponse = {
      ...warningResponse,
      id: "resp-3",
      output: [
        {
          ...warningResponse.output[0],
          content: [{ type: "text", text: "Max iterations (3) reached" }],
        },
      ],
    };
    render(
      <>
        {registrations[0].render({ data: customLimitResponse, isLast: true })}
      </>,
    );
    expect(
      screen.getByText(
        "已达到单次回复最大工具调用上限（3次），点击按钮以继续：",
      ),
    ).toBeTruthy();
  });

  it("sends '继续' with the current agent and session when clicked", async () => {
    const { registrations, submit, host } = installHost();
    await loadPlugin();
    const node = registrations[0].render({ data: warningResponse, isLast: true });
    render(<>{node}</>);

    const button = screen.getByRole("button", { name: "继续" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);

    fireEvent.click(button);

    await waitFor(() => {
      expect(submit).toHaveBeenCalledTimes(1);
    });
    expect(submit).toHaveBeenCalledWith(PLUGIN_ID, {
      query: "继续",
      agentId: "agent-1",
      sessionId: "session-1",
    });
    expect(host.getSelectedAgentId).toHaveBeenCalled();
    expect(host.getCurrentSessionId).toHaveBeenCalled();

    await waitFor(() => {
      expect(button.disabled).toBe(true);
    });
    // A second click on the sent button must not submit again.
    fireEvent.click(button);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("shows an error and allows retry when submission fails", async () => {
    const { registrations, submit } = installHost();
    submit.mockRejectedValueOnce(new Error("未就绪"));
    await loadPlugin();
    const node = registrations[0].render({ data: warningResponse, isLast: true });
    render(<>{node}</>);

    const button = screen.getByRole("button", { name: "继续" }) as HTMLButtonElement;
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("未就绪");
    });
    expect(button.disabled).toBe(false);

    submit.mockResolvedValueOnce(undefined);
    fireEvent.click(button);
    await waitFor(() => {
      expect(submit).toHaveBeenCalledTimes(2);
      expect(button.disabled).toBe(true);
    });
  });

  it("shows an error when no session is available and does not submit", async () => {
    const { registrations, submit, host } = installHost();
    host.getCurrentSessionId.mockReturnValue(null);
    await loadPlugin();
    const node = registrations[0].render({ data: warningResponse, isLast: true });
    render(<>{node}</>);

    fireEvent.click(screen.getByRole("button", { name: "继续" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(submit).not.toHaveBeenCalled();
  });

  it("does not crash when the host SDK is missing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const plugin = await loadPlugin();
      expect(plugin.registerContinueButton()).toBeUndefined();
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});
