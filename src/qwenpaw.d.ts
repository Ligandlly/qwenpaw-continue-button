import type * as React from "react";

export {};

declare global {
  interface QwenPawHostNamespace {
    React: typeof React;
    antd: {
      Button: React.ComponentType<Record<string, unknown>>;
      [key: string]: unknown;
    };
    getSelectedAgentId?: () => string;
    getCurrentSessionId?: () => string | null;
    useLocale?: () => string;
    [key: string]: unknown;
  }

  interface QwenPawContinueButtonResponseSlotContext {
    data: Record<string, unknown>;
    isLast?: boolean;
  }

  interface QwenPawContinueButtonChatNamespace {
    submit?: (pluginId: string, input: {
      query: string;
      agentId: string;
      sessionId: string;
    }) => Promise<void>;
    response: {
      append(
        pluginId: string,
        render: (ctx: QwenPawContinueButtonResponseSlotContext) => React.ReactNode,
        opts?: { id?: string; order?: number },
      ): { dispose(): void };
      [key: string]: unknown;
    };
    disposeAll?: (pluginId: string) => void;
    [key: string]: unknown;
  }

  interface Window {
    QwenPaw?: {
      host?: QwenPawHostNamespace;
      chat?: QwenPawContinueButtonChatNamespace;
      [key: string]: unknown;
    };
  }
}
