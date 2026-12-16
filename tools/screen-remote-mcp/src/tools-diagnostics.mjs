/**
 * Purpose: Register Screen Remote read-only diagnostic tools, runtime resources, and diagnostic bundle aggregation.
 * Context: Modularized from server.mjs to stay within file size budgets.
 * Exports/Usage: registerDiagnosticTools(server, diagnostics), registerRuntimeResources(server, diagnostics), collectDiagnosticBundle.
 * Prerequisites: diagnostics-analysis.mjs, semantics-filter.mjs, mcp-helpers.mjs, AdbDiagnosticsClient.
 */

import { z } from "zod";
import {
  analyzeRuntime,
  buildConnectionTimeline,
  calculateMetricRates,
  summarizeDiscovery,
  summarizeLogs,
  summarizeSessions,
  summarizeTailscale,
} from "./diagnostics-analysis.mjs";
import {
  controllerSchema,
  delay,
  jsonResource,
  readOnlyAnnotations,
  registerProviderTool,
  registerRuntimeResource,
  toolResult,
} from "./mcp-helpers.mjs";
import { filterSemanticsPayload } from "./semantics-filter.mjs";

export function registerDiagnosticTools(server, diagnostics) {
  registerBasicProviderTools(server, diagnostics);
  registerParameterizedDiagnosticTools(server, diagnostics);
}

export function registerRuntimeResources(server, diagnostics) {
  registerRuntimeResource(server, diagnostics, "runtime-devices", "screen-remote://runtime/devices", "Connected devices snapshot", "devices");
  registerRuntimeResource(server, diagnostics, "runtime-session", "screen-remote://runtime/session", "Current scrcpy session snapshot", "session");
  registerRuntimeResource(server, diagnostics, "runtime-sockets", "screen-remote://runtime/sockets", "Current scrcpy socket snapshot", "sockets");
  registerRuntimeResource(server, diagnostics, "runtime-metrics", "screen-remote://runtime/metrics", "Current runtime metrics snapshot", "metrics");
  registerRuntimeResource(server, diagnostics, "runtime-tailscale", "screen-remote://runtime/tailscale", "Current Tailscale status snapshot", "tailscale");
  registerRuntimeResource(server, diagnostics, "runtime-discovery", "screen-remote://runtime/discovery", "Discovered mDNS, USB, and Local ADB devices snapshot", "discovery");
  registerRuntimeResource(server, diagnostics, "runtime-sessions", "screen-remote://runtime/sessions", "Saved Screen Remote sessions snapshot", "sessions");
  registerRuntimeResource(server, diagnostics, "url-catalog", "screen-remote://links/catalog", "Screen Remote URL catalog", "links");

  server.registerResource(
    "runtime-diagnostic-bundle",
    "screen-remote://runtime/diagnostic-bundle",
    {
      title: "Screen Remote diagnostic bundle",
      description: "Aggregated read-only runtime diagnostics using the single online Android controller.",
      mimeType: "application/json",
    },
    async (uri) => jsonResource(uri.href, await collectDiagnosticBundle(diagnostics, undefined, 500)),
  );
}

function registerBasicProviderTools(server, diagnostics) {
  server.registerTool(
    "list_devices",
    {
      title: "List Screen Remote devices",
      description:
        "List Android controllers visible to host ADB and, when a controller can be selected, devices connected inside Screen Remote.",
      inputSchema: controllerSchema,
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial }) => {
      const controllers = await diagnostics.listControllers();
      let connectedDevices = null;
      let runtimeNotice = null;
      try {
        connectedDevices = (await diagnostics.call("devices", controllerSerial)).payload.devices;
      } catch (error) {
        runtimeNotice = error.message;
      }
      return toolResult({ controllers, connectedDevices, runtimeNotice });
    },
  );

  registerProviderTool(server, diagnostics, {
    name: "get_session_status",
    title: "Get session status",
    description: "Get the active scrcpy session, connection state, configuration, resolution, and component states.",
    method: "session",
  });
  registerProviderTool(server, diagnostics, {
    name: "get_socket_status",
    title: "Get socket status",
    description: "Get video, audio, and control socket readiness plus the required sequential connection order.",
    method: "sockets",
  });
  registerProviderTool(server, diagnostics, {
    name: "get_codec_capabilities",
    title: "Get codec capabilities",
    description: "Get local video and audio decoder capabilities on the Android controller.",
    method: "codecs",
  });
  registerProviderTool(server, diagnostics, {
    name: "get_runtime_metrics",
    title: "Get runtime metrics",
    description:
      "Get cumulative app network counters and current session, stream, log, and connected-device readiness metrics.",
    method: "metrics",
  });
  registerProviderTool(server, diagnostics, {
    name: "get_url_catalog",
    title: "Get Screen Remote URL catalog",
    description:
      "Get shareable screen-remote:// navigation URLs, typed setting commands with current values, management sections, and scrcpy/manage/edit URLs for every saved session.",
    method: "links",
  });
  registerProviderTool(server, diagnostics, {
    name: "get_tailscale_status",
    title: "Get Tailscale status",
    description:
      "Get Tailscale VPN state, hostname, assigned IPs, active forward count, credential presence flags, and any last error (no secrets).",
    method: "tailscale",
  });
  registerProviderTool(server, diagnostics, {
    name: "get_discovered_devices",
    title: "Get discovered devices",
    description:
      "Get discovered mDNS services (with API 37 local network permission state), USB devices, and Local ADB status.",
    method: "discovery",
  });
  registerProviderTool(server, diagnostics, {
    name: "list_sessions",
    title: "List saved Screen Remote sessions",
    description:
      "Get saved Screen Remote sessions with connection candidates, scrcpy configuration, and hasShellPassword flag (no plaintext passwords).",
    method: "sessions",
  });
}

function registerParameterizedDiagnosticTools(server, diagnostics) {
  server.registerTool(
    "get_ui_semantics",
    {
      title: "Get Compose UI semantics tree",
      description:
        "Inspect the live Compose UI semantics tree from the Screen Remote debug provider with optional substring query, clickable filter, and node limit.",
      inputSchema: {
        ...controllerSchema,
        query: z.string().min(1).optional(),
        clickableOnly: z.boolean().default(false),
        maxNodes: z.number().int().min(1).max(500).default(80),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial, query, clickableOnly, maxNodes }) => {
      const { controller, payload } = await diagnostics.call("semantics", controllerSerial);
      return toolResult({
        controller,
        ...filterSemanticsPayload(payload, { query, clickableOnly, maxNodes }),
      });
    },
  );

  server.registerTool(
    "get_recent_logs",
    {
      title: "Get recent application logs",
      description:
        "Get recent in-memory Screen Remote logs. Live logs are available when debug mode is enabled in the app.",
      inputSchema: {
        ...controllerSchema,
        limit: z.number().int().min(1).max(500).default(100),
        levels: z.array(z.enum(["V", "D", "I", "W", "E"])).optional(),
        tags: z.array(z.string().min(1)).optional(),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial, limit, levels, tags }) => {
      const { controller, payload } = await diagnostics.call("logs", controllerSerial);
      const levelSet = levels ? new Set(levels) : null;
      const tagSet = tags ? new Set(tags) : null;
      const entries = payload.entries
        .filter((entry) => !levelSet || levelSet.has(entry.level))
        .filter((entry) => !tagSet || tagSet.has(entry.tag))
        .slice(-limit);
      return toolResult({ controller, ...payload, entries });
    },
  );

  server.registerTool(
    "sample_runtime_metrics",
    {
      title: "Sample runtime rates",
      description:
        "Take two read-only runtime snapshots and calculate app network TX/RX bit rates over a short interval.",
      inputSchema: {
        ...controllerSchema,
        intervalMs: z.number().int().min(250).max(5_000).default(1_000),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial, intervalMs }) => {
      const controller = await diagnostics.resolveController(controllerSerial);
      const before = (await diagnostics.callForController("metrics", controller)).payload;
      const startedAt = performance.now();
      await delay(intervalMs);
      const after = (await diagnostics.callForController("metrics", controller)).payload;
      const elapsedMs = performance.now() - startedAt;
      return toolResult({ controller, before, after, rates: calculateMetricRates(before, after, elapsedMs) });
    },
  );

  server.registerTool(
    "get_log_summary",
    {
      title: "Summarize application logs",
      description: "Count recent logs by level and tag and return the latest warnings and errors.",
      inputSchema: {
        ...controllerSchema,
        limit: z.number().int().min(1).max(1_000).default(300),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial, limit }) => {
      const { controller, payload } = await diagnostics.call("logs", controllerSerial);
      const entries = payload.entries.slice(-limit);
      return toolResult({ controller, generatedAtEpochMs: payload.generatedAtEpochMs, ...summarizeLogs(entries) });
    },
  );

  server.registerTool(
    "get_connection_timeline",
    {
      title: "Get scrcpy connection timeline",
      description:
        "Extract ordered ADB, socket, dummy-byte, session, decoder, media-output, and heartbeat milestones from recent logs.",
      inputSchema: {
        ...controllerSchema,
        limit: z.number().int().min(1).max(1_000).default(500),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial, limit }) => {
      const { controller, payload } = await diagnostics.call("logs", controllerSerial);
      const entries = payload.entries.slice(-limit);
      return toolResult({
        controller,
        generatedAtEpochMs: payload.generatedAtEpochMs,
        timeline: buildConnectionTimeline(entries),
      });
    },
  );

  server.registerTool(
    "get_diagnostic_bundle",
    {
      title: "Get diagnostic bundle",
      description:
        "Collect connected devices, session, sockets, runtime metrics, logs, Tailscale/discovery/session summaries, timeline, and readiness findings in one read-only result.",
      inputSchema: {
        ...controllerSchema,
        logLimit: z.number().int().min(1).max(1_000).default(500),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial, logLimit }) => toolResult(await collectDiagnosticBundle(diagnostics, controllerSerial, logLimit)),
  );
}

export async function collectDiagnosticBundle(diagnostics, controllerSerial, logLimit) {
  const controller = await diagnostics.resolveController(controllerSerial);
  const devices = (await diagnostics.callForController("devices", controller)).payload;
  const session = (await diagnostics.callForController("session", controller)).payload;
  const sockets = (await diagnostics.callForController("sockets", controller)).payload;
  const metrics = (await diagnostics.callForController("metrics", controller)).payload;
  const logsPayload = (await diagnostics.callForController("logs", controller)).payload;
  const [tailscaleRes, discoveryRes, sessionsRes] = await Promise.all([
    callOptional(diagnostics, "tailscale", controller),
    callOptional(diagnostics, "discovery", controller),
    callOptional(diagnostics, "sessions", controller),
  ]);

  const logs = logsPayload.entries.slice(-logLimit);
  const analysis = analyzeRuntime({
    session,
    sockets,
    metrics,
    logs,
    tailscale: tailscaleRes.available ? tailscaleRes.payload : tailscaleRes,
    discovery: discoveryRes.available ? discoveryRes.payload : discoveryRes,
  });

  return {
    controller,
    collectedAtEpochMs: Date.now(),
    devices,
    session,
    sockets,
    metrics,
    tailscale: tailscaleRes.available ? summarizeTailscale(tailscaleRes.payload) : tailscaleRes,
    discovery: discoveryRes.available ? summarizeDiscovery(discoveryRes.payload) : discoveryRes,
    sessions: sessionsRes.available ? summarizeSessions(sessionsRes.payload) : sessionsRes,
    logSummary: summarizeLogs(logs),
    connectionTimeline: analysis.timeline,
    findings: analysis.findings,
  };
}

async function callOptional(diagnostics, method, controller) {
  try {
    const { payload } = await diagnostics.callForController(method, controller);
    return { available: true, payload };
  } catch (error) {
    return { available: false, error: error.message };
  }
}
