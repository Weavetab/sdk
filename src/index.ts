import { z } from "zod";
import type { TabProxy } from "./tab.js";
import type { DesktopProxy } from "./desktop.js";
export { z };
export * from "./schema/exporter.js";
export * from "./version.js";
export * from "./tab.js";
export * from "./desktop.js";
export * from "./testing.js";
export * from "./preflight.js";

export class PluginError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, any>;

  constructor(code: string, message: string, details?: Record<string, any>) {
    super(`[${code}] ${message}`);
    this.name = "PluginError";
    this.code = code;
    this.details = details;
  }
}

export interface McpToolSchema {
  type: "object";
  properties: Record<string, any>;
  required?: string[];
  [key: string]: any;
}

export interface McpToolContentItem {
  type: "text" | "image" | "resource" | string;
  text?: string;
  data?: string;
  mimeType?: string;
  [key: string]: any;
}

export interface McpToolResult {
  content: McpToolContentItem[];
  isError?: boolean;
  [key: string]: any;
}

export type InferToolArgs<TSchema> = TSchema extends z.ZodRawShape
  ? z.infer<z.ZodObject<TSchema>>
  : TSchema extends z.ZodTypeAny
  ? z.infer<TSchema>
  : any;

export interface ToolExecutionContext<TConfig = any> {
  tab?: TabProxy;
  desktop?: DesktopProxy;
  storage: PluginStorage;
  extension?: PluginExtensionBridge;
  config: TConfig;
  logger?: PluginLogger;
  signal?: AbortSignal;
  session?: any;
  [key: string]: any;
}

export interface DefinedTool<TSchema = any, TReturn = any> {
  name: string;
  description: string;
  schema?: TSchema;
  parameters?: any;
  inputSchema?: any;
  /**
   * When `false`, the host skips establishing a browser/CDP session before
   * invoking this tool — the handler receives `session === undefined`.
   * Use for API-only tools that never touch the browser (e.g. HTTP fetchers).
   * Defaults to `true`. RBAC and rate limiting are still enforced.
   */
  requiresSession?: boolean;
  handler: (
    args: InferToolArgs<TSchema>,
    contextOrSession?: ToolExecutionContext | any,
    config?: any
  ) => Promise<McpToolResult | Record<string, any> | string | void>;
}

/**
 * Type-safe helper to define an MCP Tool with automatic Zod schema inference.
 */
export function defineTool<TSchema extends z.ZodRawShape | z.ZodTypeAny = any, TReturn = any>(
  definition: DefinedTool<TSchema, TReturn>
): DefinedTool<TSchema, TReturn> {
  return definition;
}

export interface McpToolRegistration<TArgs = any> {
  name: string;
  description: string;
  schema?: McpToolSchema | Record<string, any>;
  parameters?: McpToolSchema | Record<string, any>;
  inputSchema?: McpToolSchema | Record<string, any>;
  requiresSession?: boolean;
  handler: (
    args: TArgs,
    session?: any,
    config?: any
  ) => Promise<McpToolResult | Record<string, any> | string | void>;
}

export type ToolOverrideHandler<TArgs = any> = (
  args: TArgs,
  session?: any,
  config?: any,
  originalHandler?: (args: TArgs, session?: any, config?: any) => Promise<any>
) => Promise<any>;

export interface PluginSurfaceContext<TConfig = Record<string, any>> {
  tab?: TabProxy;
  storage: PluginStorage;
  config: TConfig;
  logger: PluginLogger;
}

export type PromptReturn =
  | string
  | {
      description?: string;
      messages: Array<{ role: "user" | "assistant"; content: string | { type: "text"; text: string } }>;
    };

export type ResourceReturn =
  | string
  | { text: string; mimeType?: string }
  | { blob: string; mimeType?: string }
  | { contents: Array<{ uri?: string; text?: string; blob?: string; mimeType?: string }> };

export interface ListedResource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface DefinedPrompt<TArgs extends Record<string, any> = Record<string, string>> {
  name: string;
  title?: string;
  description?: string;
  /** Zod raw shape (string fields) or JSON Schema. MCP prompt arguments travel as strings. */
  arguments?: TArgs;
  handler: (
    args: InferToolArgs<TArgs>,
    ctx: PluginSurfaceContext
  ) => Promise<PromptReturn> | PromptReturn;
}

export function definePrompt<TArgs extends Record<string, any> = Record<string, string>>(
  definition: DefinedPrompt<TArgs>
): DefinedPrompt<TArgs> {
  return definition;
}

export interface DefinedResource {
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
  /** Fixed URI, e.g. `realtime://state`. Provide either `uri` or `uriTemplate`. */
  uri?: string;
  /** RFC 6570 URI template, e.g. `realtime://reflex/{id}`. */
  uriTemplate?: string;
  /** Template only: concrete resources shown in the `@` picker. */
  list?: (ctx: PluginSurfaceContext) => Promise<ListedResource[]> | ListedResource[];
  /** Template only: autocomplete handler per `{variable}`. */
  complete?: Record<string, (value: string) => Promise<string[]> | string[]>;
  /** Reads resource content when selected via `@`. `vars` is empty for fixed URIs. */
  read: (
    uri: string,
    vars: Record<string, string | string[]>,
    ctx: PluginSurfaceContext
  ) => Promise<ResourceReturn> | ResourceReturn;
}

export function defineResource(definition: DefinedResource): DefinedResource {
  return definition;
}

export interface PluginCommandContext<TConfig = Record<string, any>> {
  args: string[];
  flags: Record<string, any>;
  tab?: TabProxy;
  desktop?: DesktopProxy;
  storage: PluginStorage;
  config: TConfig;
  logger: PluginLogger;
  session?: any;
  getSession?: () => Promise<any>;
  [key: string]: any;
}

export interface DefinedCommand<TSchema = any, TReturn = any> {
  name: string;
  description: string;
  usage?: string;
  schema?: TSchema;
  parameters?: any;
  examples?: string[];
  /** When true, establishes a browser/CDP session before running the command. Defaults to false for fast CLI execution. */
  requiresSession?: boolean;
  handler: (
    args: InferToolArgs<TSchema>,
    ctx: PluginCommandContext
  ) => Promise<TReturn | Record<string, any> | string | void> | TReturn | Record<string, any> | string | void;
}

export function defineCommand<TSchema extends z.ZodRawShape | z.ZodTypeAny = any, TReturn = any>(
  definition: DefinedCommand<TSchema, TReturn>
): DefinedCommand<TSchema, TReturn> {
  return definition;
}

export interface PluginCliContext {
  /** Register a CLI command invoked via `weavetab plugin use <plugin> <command>` */
  registerCommand: <TSchema = any>(command: DefinedCommand<TSchema>) => void;
  /** Unregister a CLI command by name */
  unregisterCommand?: (name: string) => void;
}

export interface PluginMcpContext {
  registerPrompt: (prompt: DefinedPrompt<any>) => void;
  registerResource: (resource: DefinedResource) => void;
  registerCommand?: <TSchema = any>(command: DefinedCommand<TSchema>) => void;
  unregisterPrompt?: (name: string) => void;
  unregisterResource?: (uriOrName: string) => void;
  unregisterCommand?: (name: string) => void;
  registerTool: <T = any>(tool: DefinedTool<any> | McpToolRegistration<T>) => void;
  overrideTool?: <T = any>(
    toolName: string,
    overrideHandler: ToolOverrideHandler<T> | Omit<ToolOverrideDefinition<T>, "name">
  ) => void;
  removeTool?: (toolName: string) => void;
  unregisterTool?: (toolName: string) => void;
  [key: string]: any;
}

export type McpSurface = PluginMcpContext;

export interface PluginStorage {
  get<T = any>(key: string, defaultValue?: T): Promise<T | null>;
  set<T = any>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  getJSON<T = any>(filename: string): Promise<T | null>;
  setJSON<T = any>(filename: string, data: T): Promise<void>;
  getPath(subpath?: string): string;
  list(subpath?: string): Promise<string[]>;
  setWithExpiry<T = any>(key: string, value: T, ttlMs: number): Promise<void>;
  getWithExpiry<T = any>(key: string): Promise<T | null>;
  remember<T = any>(key: string, ttlMs: number, resolver: () => Promise<T>): Promise<T>;
  clear(): Promise<void>;
  pruneExpired(): Promise<number>;
}

export interface PluginExtensionBridge {
  send(session: any, message: object): Promise<boolean>;
  setHudState(
    session: any,
    state: { action?: string; badge?: string; badgeColor?: string; groupState?: string }
  ): Promise<void>;
  showThought(session: any, text: string, options?: { durationMs?: number }): Promise<void>;
  clearThought(session: any): Promise<void>;
  injectStyles(session: any, css: string): Promise<void>;
  injectCss(session: any, css: string): Promise<void>;
  injectScript<T = any>(session: any, js: string): Promise<T>;
  mountPanel(
    session: any,
    content: { title?: string; text?: string; html?: string; position?: "bottom-right" | "bottom-left" | "top-right" | "top-left" } | string
  ): Promise<void>;
  clearPanel(session: any): Promise<void>;
  hideOverlay(session: any): Promise<void>;
  restoreOverlay(session: any): Promise<void>;
}

export type ExtensionBridge = PluginExtensionBridge;

export interface DOMMutationDelta {
  type?: "cdp_mutation" | "action_delta" | "page_update" | "dom_diff" | "rich_delta" | string;
  timestamp?: number;
  url?: string;
  added?: Array<{
    id?: string;
    role?: string;
    label?: string;
    tag?: string;
    text?: string;
    backendNodeId?: number;
    [key: string]: any;
  }>;
  removed?: Array<string | { backendNodeId?: number; tag?: string; text?: string; [key: string]: any }>;
  changed?: Array<{
    ref?: string;
    role?: string;
    label?: string;
    attribute?: string;
    oldValue?: any;
    newValue?: any;
    changes?: Record<string, { from: any; to: any }>;
    actionable?: boolean;
    [key: string]: any;
  }>;
  significantChange?: boolean;
  stable_count?: number;
  iframes?: any[];
  [key: string]: any;
}

export type BeforeActionHook = (
  tool: string,
  args: Record<string, any>,
  session?: any
) => Promise<Record<string, any> | { __blocked: boolean; reason?: string } | void> | Record<string, any> | { __blocked: boolean; reason?: string } | void;

export type AfterActionHook = (
  tool: string,
  result: any,
  session?: any,
  args?: Record<string, any>
) => Promise<any> | any;

export type DOMMutationHook = (
  delta: DOMMutationDelta,
  session?: any
) => Promise<void> | void;

export type PageNavigateHook = (
  url: string,
  session?: any
) => Promise<void> | void;

export interface PluginHooks {
  onBeforeAction(handler: BeforeActionHook): void;
  onAfterAction(handler: AfterActionHook): void;
  onDOMMutation(handler: DOMMutationHook): void;
  beforeToolCall(
    handler: (toolName: string, args: Record<string, any>, session?: any) => Promise<any> | void
  ): void;
  afterToolCall(
    handler: (toolName: string, args: Record<string, any>, result: any, session?: any) => Promise<any> | void
  ): void;
  onPageNavigate?(handler: PageNavigateHook): void;
}

export interface PluginLogger {
  info: (...args: any[]) => void;
  warn: (...args: any[]) => void;
  error: (...args: any[]) => void;
  debug: (...args: any[]) => void;
}

export interface WorkflowStep {
  tool: string;
  target?: string;
  value?: string;
  extra?: Record<string, any>;
}

export interface WorkflowPattern {
  name: string;
  steps: WorkflowStep[];
  success_indicator?: string;
  entry?: string;
  avg_duration_ms?: number;
  reliability: number;
  strikes: number;
  last_verified: string;
  total_executions: number;
  successful_executions: number;
}

export interface SiteQuirks {
  cookie_banner?: {
    selector: string;
    action: string;
    appears: "first_visit" | "always" | "random";
  };
  rate_limit?: {
    threshold?: string;
    recovery?: string;
  };
  modal_popups?: Array<{
    trigger?: string;
    dismiss_selector: string;
  }>;
  [key: string]: any;
}

export interface SiteProfile {
  origin: string;
  framework?: string;
  shadowDom?: boolean;
  captcha_frequency?: "none" | "rare" | "moderate" | "frequent";
  quirks: SiteQuirks;
  patterns: Record<string, WorkflowPattern>;
  updatedAt: string;
  visitCount: number;
}

export interface PluginMemoryContext {
  /** Inspect or load the persistent SiteProfile for an origin (~/.weavetab-system/memory/sites/) */
  getSiteProfile(origin: string): Promise<SiteProfile | null>;
  /** Register or update a named workflow pattern for an origin */
  learnPattern(origin: string, name: string, pattern: Partial<WorkflowPattern>): Promise<WorkflowPattern>;
  /** Update reliability score following a replay attempt */
  recordExecution(origin: string, name: string, success: boolean, durationMs?: number): Promise<WorkflowPattern | null>;
  /** Get reliability score (0.0–1.0) for a pattern */
  getReliability(origin: string, patternName: string): Promise<number>;
  /** Record a site quirk (cookie banner, rate limit, modal popup) */
  recordQuirk(origin: string, quirkKey: string, quirkData: any): Promise<void>;
}

export interface PluginContext {
  name: string;
  version?: string;
  pluginDir: string;
  config: Record<string, any>;
  storage: PluginStorage;
  tab?: TabProxy;
  desktop?: DesktopProxy;
  extension: PluginExtensionBridge;
  mcp: PluginMcpContext;
  cli: PluginCliContext;
  hooks: PluginHooks;
  memory?: PluginMemoryContext;
  logger: PluginLogger;
  [key: string]: any;
}

export function defineOverride<TArgs = any>(
  definition: ToolOverrideDefinition<TArgs>
): ToolOverrideDefinition<TArgs> {
  return definition;
}

export interface ToolOverrideDefinition<TArgs = any> {
  name: string;
  description?: string;
  schema?: any;
  handler: ToolOverrideHandler<TArgs>;
}

export interface PluginStaticHooks {
  beforeToolCall?: BeforeActionHook | BeforeActionHook[];
  afterToolCall?: Array<(toolName: string, args: Record<string, any>, result: any, session?: any) => Promise<any> | any> | ((toolName: string, args: Record<string, any>, result: any, session?: any) => Promise<any> | any);
  onBeforeAction?: BeforeActionHook | BeforeActionHook[];
  onAfterAction?: AfterActionHook | AfterActionHook[];
  onDOMMutation?: DOMMutationHook | DOMMutationHook[];
  onPageNavigate?: PageNavigateHook | PageNavigateHook[];
}

export interface WeavetabPluginDefinition {
  name: string;
  displayName?: string;
  version?: string;
  description?: string;
  tags?: string[];
  tools?: Array<DefinedTool | McpToolRegistration>;
  commands?: Array<DefinedCommand<any>>;
  prompts?: Array<DefinedPrompt<any>>;
  resources?: DefinedResource[];
  instructions?: string;
  overrides?: ToolOverrideDefinition[];
  removeTools?: string[];
  defaultConfig?: Record<string, any>;
  hooks?: PluginStaticHooks;
  onLoad?: (ctx: PluginContext) => Promise<void> | void;
  onUnload?: (ctx: PluginContext) => Promise<void> | void;
  onBeforeAction?: BeforeActionHook;
  onAfterAction?: AfterActionHook;
  onDOMMutation?: DOMMutationHook;
  [key: string]: any;
}

export interface WeavetabPermissions {
  commands?: {
    add?: boolean;
    reason?: string;
  };
  prompts?: {
    add?: boolean;
    reason?: string;
  };
  resources?: {
    add?: boolean;
    reason?: string;
  };
  desktop?: {
    apps?: string[];
    reason?: string;
  };
  config?: {
    read?: boolean;
    write?: boolean;
    default?: Record<string, any>;
    reason?: string;
  };
  extension?: {
    hud?: boolean;
    overlay?: boolean;
    styles?: boolean;
    scripts?: boolean;
    reason?: string;
  };
  tools?: {
    add?: boolean;
    override?: string[];
    remove?: string[];
    reason?: string;
  };
  hooks?: {
    onBeforeAction?: boolean;
    onAfterAction?: boolean;
    onDOMMutation?: boolean;
    onPageNavigate?: boolean;
    reason?: string;
  };
  cdp?: {
    evaluate?: boolean;
    navigate?: boolean;
    click?: boolean;
    input?: boolean;
    screenshot?: boolean;
    dom?: boolean;
    reason?: string;
    [key: string]: any;
  };
  network?: {
    domains?: string[];
    hosts?: string[];
    intercept?: boolean;
    reason?: string;
  };
  filesystem?: {
    read?: string[];
    write?: string[];
    reason?: string;
  };
  /** @deprecated use `filesystem` */
  fs?: {
    read?: string[];
    write?: string[];
    reason?: string;
  };
  [key: string]: any;
}

export type WeavetabManifestPermissions = WeavetabPermissions | string[];

export interface WeavetabManifestTool {
  name: string;
  description: string;
  parameters?: Record<string, any>;
  inputSchema?: Record<string, any>;
  schema?: Record<string, any>;
  requiresSession?: boolean;
}

export interface WeavetabManifestCommand {
  name: string;
  description: string;
  usage?: string;
  parameters?: Record<string, any>;
  schema?: Record<string, any>;
  examples?: string[];
  requiresSession?: boolean;
}

export interface WeavetabManifestPrompt {
  name: string;
  title?: string;
  description?: string;
  arguments?: Record<string, any>;
}

export interface WeavetabManifestResource {
  name: string;
  title?: string;
  uri?: string;
  uriTemplate?: string;
  description?: string;
  mimeType?: string;
}

export interface WeavetabManifest {
  $schema?: string;
  name: string;
  displayName?: string;
  description?: string;
  tags?: string[];
  logo?: string;
  banner?: string;
  readme?: string;
  links?: {
    github?: string;
    npm?: string;
    docs?: string;
    discord?: string;
    issues?: string;
    homepage?: string;
    [key: string]: string | undefined;
  };
  entry?: string;
  instructions?: string;
  defaultConfig?: Record<string, any>;
  permissions?: WeavetabManifestPermissions;
  tools?: WeavetabManifestTool[];
  commands?: WeavetabManifestCommand[];
  prompts?: WeavetabManifestPrompt[];
  resources?: WeavetabManifestResource[];
  [key: string]: any;
}

export class PluginBuilder {
  private def: WeavetabPluginDefinition;

  constructor(name: string) {
    this.def = {
      name,
      tools: [],
      commands: [],
      prompts: [],
      resources: [],
      overrides: [],
      removeTools: [],
      defaultConfig: {},
      onLoad: async () => {},
    };
  }

  displayName(title: string): this {
    this.def.displayName = title;
    return this;
  }

  version(version: string): this {
    this.def.version = version;
    return this;
  }

  description(description: string): this {
    this.def.description = description;
    return this;
  }

  tags(tags: string[]): this {
    this.def.tags = tags;
    return this;
  }

  instructions(text: string): this {
    this.def.instructions = text;
    return this;
  }

  defaultConfig(config: Record<string, any>): this {
    this.def.defaultConfig = { ...this.def.defaultConfig, ...config };
    return this;
  }

  addTool<TArgs = any>(tool: DefinedTool<any> | McpToolRegistration<TArgs>): this {
    if (!this.def.tools) this.def.tools = [];
    this.def.tools.push(tool);
    return this;
  }

  addCommand<TSchema = any>(command: DefinedCommand<TSchema>): this {
    if (!this.def.commands) this.def.commands = [];
    this.def.commands.push(command);
    return this;
  }

  addPrompt<TArgs extends Record<string, any> = Record<string, string>>(prompt: DefinedPrompt<TArgs>): this {
    if (!this.def.prompts) this.def.prompts = [];
    this.def.prompts.push(prompt);
    return this;
  }

  addResource(resource: DefinedResource): this {
    if (!this.def.resources) this.def.resources = [];
    this.def.resources.push(resource);
    return this;
  }

  overrideTool<TArgs = any>(override: ToolOverrideDefinition<TArgs>): this {
    if (!this.def.overrides) this.def.overrides = [];
    this.def.overrides.push(override);
    return this;
  }

  removeTool(toolName: string): this {
    if (!this.def.removeTools) this.def.removeTools = [];
    this.def.removeTools.push(toolName);
    return this;
  }

  onLoad(handler: (ctx: PluginContext) => Promise<void> | void): this {
    this.def.onLoad = handler;
    return this;
  }

  onUnload(handler: (ctx: PluginContext) => Promise<void> | void): this {
    this.def.onUnload = handler;
    return this;
  }

  onBeforeAction(handler: BeforeActionHook): this {
    this.def.onBeforeAction = handler;
    return this;
  }

  onAfterAction(handler: AfterActionHook): this {
    this.def.onAfterAction = handler;
    return this;
  }

  onDOMMutation(handler: DOMMutationHook): this {
    this.def.onDOMMutation = handler;
    return this;
  }

  onPageNavigate(handler: PageNavigateHook): this {
    this.def.hooks = this.def.hooks || {};
    const existing = this.def.hooks.onPageNavigate;
    if (Array.isArray(existing)) {
      existing.push(handler);
    } else if (existing) {
      this.def.hooks.onPageNavigate = [existing, handler];
    } else {
      this.def.hooks.onPageNavigate = [handler];
    }
    return this;
  }

  build(): WeavetabPluginDefinition {
    return this.def;
  }
}

export function createPlugin(name: string): PluginBuilder {
  return new PluginBuilder(name);
}

export function definePlugin(plugin: WeavetabPluginDefinition): WeavetabPluginDefinition {
  return plugin;
}

export function defineManifest(manifest: WeavetabManifest): WeavetabManifest {
  return manifest;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function matchUrlPattern(url: string, pattern: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const cleanPattern = pattern.toLowerCase().trim();

    if (cleanPattern === "*" || cleanPattern === "*.*") return true;

    if (cleanPattern.startsWith("*.")) {
      const baseDomain = cleanPattern.slice(2);
      return host === baseDomain || host.endsWith("." + baseDomain);
    }

    return host === cleanPattern;
  } catch {
    return false;
  }
}
