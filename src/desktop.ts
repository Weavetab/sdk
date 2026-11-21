export interface DiscoveredApp {
  name: string;
  port?: number;
  status: "debug_port_open" | "process_running_no_debug_port";
  title?: string;
  webSocketDebuggerUrl?: string;
  browserVersion?: string;
  pid?: number;
  recommendation?: string;
}

export type DesktopProvider = {
  listApps: () => Promise<DiscoveredApp[]>;
  getTargets?: (port: number) => Promise<any[]>;
};

export interface DesktopProxy {
  isAvailable(): boolean;
  listApps(): Promise<DiscoveredApp[]>;
  getApp(name: string): Promise<DiscoveredApp | null>;
  getTargets(portOrName: number | string): Promise<any[]>;
}

export class DesktopClient implements DesktopProxy {
  constructor(private readonly provider?: DesktopProvider) {}

  public isAvailable(): boolean {
    return Boolean(this.provider);
  }

  public async listApps(): Promise<DiscoveredApp[]> {
    if (!this.provider) return [];
    try {
      return await this.provider.listApps();
    } catch {
      return [];
    }
  }

  public async getApp(name: string): Promise<DiscoveredApp | null> {
    const apps = await this.listApps();
    const query = name.toLowerCase().trim();
    const aliases: Record<string, string> = {
      code: "vs code",
      vscode: "vs code",
      "visual studio code": "vs code",
    };
    const target = aliases[query] || query;
    return apps.find((app) => {
      const normalized = app.name.toLowerCase();
      return normalized === target || (aliases[normalized] && aliases[normalized] === target);
    }) || null;
  }

  public async getTargets(portOrName: number | string): Promise<any[]> {
    if (!this.provider?.getTargets) return [];
    let port: number | undefined;
    if (typeof portOrName === "number") {
      port = portOrName;
    } else {
      const app = await this.getApp(portOrName);
      port = app?.port;
    }
    if (!port) return [];
    try {
      return await this.provider.getTargets(port);
    } catch {
      return [];
    }
  }
}
