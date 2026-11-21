export function createMockSession(opts: {
  evaluate?: (expression: string) => Promise<any> | any;
  url?: string;
  title?: string;
} = {}): any {
  return {
    Runtime: {
      evaluate: async ({ expression }: { expression: string }) => {
        if (opts.evaluate) {
          const val = await opts.evaluate(expression);
          return { result: { value: val } };
        }
        if (expression.includes("location.href")) {
          return { result: { value: opts.url || "https://example.com" } };
        }
        if (expression.includes("document.title")) {
          return { result: { value: opts.title || "Mock Document" } };
        }
        return { result: { value: undefined } };
      },
    },
    Page: {
      getFrameTree: async () => ({ frameTree: { frame: { id: "mock-frame", url: opts.url || "https://example.com" } } }),
    },
    DOM: {},
    Network: {},
  };
}

export async function simulateHook(
  hookFn: (...args: any[]) => Promise<any> | any,
  ...args: any[]
): Promise<any> {
  return await hookFn(...args);
}

import type {
  PluginContext,
  PluginStorage,
  PluginExtensionBridge,
  DefinedTool,
  DefinedCommand,
  McpToolResult,
} from "./index.js";
import { TabClient } from "./tab.js";
import { DesktopClient, type DiscoveredApp } from "./desktop.js";

export interface MockContextOptions {
  name?: string;
  config?: Record<string, any>;
  mockUrl?: string;
  mockTitle?: string;
  mockApps?: DiscoveredApp[];
  initialStorage?: Record<string, any>;
}

export function createMockContext(opts: MockContextOptions = {}): PluginContext {
  const store = new Map<string, any>(Object.entries(opts.initialStorage || {}));
  const ttlStore = new Map<string, { val: any; exp: number }>();

  const storage: PluginStorage = {
    async get<T = any>(key: string, defaultValue?: T): Promise<T | null> {
      if (store.has(key)) return store.get(key);
      return defaultValue !== undefined ? defaultValue : null;
    },
    async set<T = any>(key: string, value: T): Promise<void> {
      store.set(key, value);
    },
    async delete(key: string): Promise<boolean> {
      const removed = store.delete(key);
      ttlStore.delete(key);
      return removed;
    },
    async setWithExpiry<T = any>(key: string, value: T, ttlMs: number): Promise<void> {
      ttlStore.set(key, { val: value, exp: Date.now() + ttlMs });
    },
    async getWithExpiry<T = any>(key: string): Promise<T | null> {
      const entry = ttlStore.get(key);
      if (!entry) return null;
      if (Date.now() > entry.exp) {
        ttlStore.delete(key);
        return null;
      }
      return entry.val as T;
    },
    async remember<T = any>(key: string, ttlMs: number, resolver: () => Promise<T>): Promise<T> {
      const cached = await this.getWithExpiry<T>(key);
      if (cached !== null) return cached;
      const fresh = await resolver();
      await this.setWithExpiry(key, fresh, ttlMs);
      return fresh;
    },
    async clear(): Promise<void> {
      store.clear();
      ttlStore.clear();
    },
    async pruneExpired(): Promise<number> {
      let pruned = 0;
      const now = Date.now();
      for (const [k, entry] of ttlStore.entries()) {
        if (now > entry.exp) {
          ttlStore.delete(k);
          pruned++;
        }
      }
      return pruned;
    },
    async getJSON<T = any>(filename: string): Promise<T | null> {
      const v = store.get(`__json__${filename}`);
      return v !== undefined ? JSON.parse(JSON.stringify(v)) : null;
    },
    async setJSON<T = any>(filename: string, data: T): Promise<void> {
      store.set(`__json__${filename}`, JSON.parse(JSON.stringify(data)));
    },
    getPath(subpath?: string): string {
      return `/mock/storage/${subpath || ""}`;
    },
    async list(): Promise<string[]> {
      return Array.from(store.keys())
        .filter((k) => k.startsWith("__json__"))
        .map((k) => k.slice("__json__".length));
    },
  };

  const mockTab = new TabClient({
    Runtime: {
      evaluate: async ({ expression }) => {
        if (expression.includes("location.href")) {
          return { result: { value: opts.mockUrl || "https://example.com" } };
        }
        if (expression.includes("document.title")) {
          return { result: { value: opts.mockTitle || "Mock Document" } };
        }
        return { result: { value: undefined } };
      },
    },
  });

  const mockDesktop = new DesktopClient({
    listApps: async () => opts.mockApps || [],
    getTargets: async () => [],
  });

  const registeredTools: any[] = [];
  const registeredCommands: any[] = [];
  const registeredPrompts: any[] = [];
  const registeredResources: any[] = [];
  const registeredOverrides: any[] = [];

  return {
    name: opts.name || "mock-plugin",
    version: "1.0.0",
    pluginDir: "/mock/plugins/mock-plugin",
    config: opts.config || {},
    storage,
    tab: mockTab,
    desktop: mockDesktop,
    extension: {
      send: async () => true,
      setHudState: async () => {},
      showThought: async () => {},
      clearThought: async () => {},
      injectStyles: async () => {},
      injectCss: async () => {},
      injectScript: async () => undefined,
      mountPanel: async () => {},
      clearPanel: async () => {},
      hideOverlay: async () => {},
      restoreOverlay: async () => {},
    } as PluginExtensionBridge,
    mcp: {
      registerPrompt: (p) => registeredPrompts.push(p),
      registerResource: (r) => registeredResources.push(r),
      registerCommand: (c) => registeredCommands.push(c),
      unregisterPrompt: () => {},
      unregisterResource: () => {},
      unregisterCommand: () => {},
      registerTool: (tool) => registeredTools.push(tool),
      overrideTool: (toolName, handler) => registeredOverrides.push({ toolName, handler }),
      removeTool: () => {},
      unregisterTool: () => {},
    },
    cli: {
      registerCommand: (c) => registeredCommands.push(c),
      unregisterCommand: () => {},
    },
    hooks: {
      onBeforeAction: () => {},
      onAfterAction: () => {},
      onDOMMutation: () => {},
      beforeToolCall: () => {},
      afterToolCall: () => {},
      onPageNavigate: () => {},
    },
    logger: {
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    },
  };
}

export async function simulateToolCall(
  tool: DefinedTool | { handler: (...args: any[]) => any },
  args: Record<string, any>,
  ctxOrOpts?: PluginContext | { session?: any; context?: PluginContext }
): Promise<McpToolResult> {
  let ctx: PluginContext;
  let customSession: any;

  if (ctxOrOpts && "storage" in ctxOrOpts) {
    ctx = ctxOrOpts as PluginContext;
  } else if (ctxOrOpts && typeof ctxOrOpts === "object") {
    customSession = (ctxOrOpts as any).session;
    ctx = (ctxOrOpts as any).context || createMockContext();
  } else {
    ctx = createMockContext();
  }

  const needsSession = (tool as any).requiresSession !== false;
  const session = needsSession ? (customSession || (ctx.tab as any)?.session) : undefined;
  const signal = new AbortController().signal;
  const toolCtx = {
    tab: needsSession ? ctx.tab : undefined,
    desktop: ctx.desktop,
    storage: ctx.storage,
    extension: ctx.extension,
    config: ctx.config,
    logger: ctx.logger,
    signal,
    session,
  };
  const callCtx = session ? Object.assign(Object.create(session), toolCtx) : toolCtx;

  let raw: any;
  if (tool.handler.length <= 2) {
    raw = await tool.handler(args, callCtx);
  } else {
    raw = await tool.handler(args, session, ctx.config);
  }

  if (raw && Array.isArray(raw.content)) {
    return raw as McpToolResult;
  }
  if (typeof raw === "string") {
    return { content: [{ type: "text", text: raw }] };
  }
  if (raw && raw.isError) {
    return {
      isError: true,
      content: [{ type: "text", text: raw.error || raw.message || "execution failed" }],
    };
  }
  return {
    content: [{ type: "text", text: JSON.stringify(raw ?? null, null, 2) }],
  };
}

export async function simulateCommandCall(
  cmd: DefinedCommand | { handler: (...args: any[]) => any },
  args: Record<string, any>,
  ctx: PluginContext = createMockContext()
): Promise<any> {
  const session = (ctx.tab as any)?.session;
  const cmdCtx = {
    args: [],
    flags: args,
    tab: ctx.tab,
    desktop: ctx.desktop,
    storage: ctx.storage,
    config: ctx.config,
    logger: ctx.logger,
    session,
    getSession: async () => session,
  };
  return await cmd.handler(args, cmdCtx);
}
