#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { AdbDiagnosticsClient } from "./adb-client.mjs";
import { registerActionTools } from "./tools-actions.mjs";
import { registerDiagnosticTools, registerRuntimeResources } from "./tools-diagnostics.mjs";

const server = new McpServer(
  {
    name: "screen-remote",
    version: "0.6.0",
  },
  {
    instructions:
      "Diagnostics and screen-remote:// app commands for Screen Remote debug builds. App command tools launch Android deep links through host ADB and never build or install an APK. " +
      "scrcpy sockets must be established sequentially in Video, Audio, Control order; do not recommend parallel socket connection attempts.",
  },
);
const diagnostics = new AdbDiagnosticsClient();

registerActionTools(server, diagnostics);
registerDiagnosticTools(server, diagnostics);
registerRuntimeResources(server, diagnostics);

registerDiagnosticPrompt(
  "diagnose_connection",
  "Diagnose a Screen Remote connection",
  "Use get_diagnostic_bundle first. Verify ADB selection, Tailscale/discovery state, then Video/Audio/Control socket order, dummy-byte confirmation, session state, and decoder readiness. Correlate findings with get_connection_timeline. Do not perform mutations or install an APK.",
);
registerDiagnosticPrompt(
  "diagnose_media",
  "Diagnose Screen Remote audio or video",
  "Use get_session_status, get_socket_status, get_codec_capabilities, sample_runtime_metrics, and filtered recent logs. Confirm transport readiness before blaming decoders. Separate negotiation, decoder initialization, and rendered/output media stages. Do not perform mutations.",
);
registerDiagnosticPrompt(
  "diagnose_control",
  "Diagnose Screen Remote input control",
  "Use get_socket_status, get_connection_timeline, and recent SCLI/SDL/control logs. Confirm the Control socket was established after Video and Audio and check control keepalive activity. Do not send input or perform mutations.",
);

function registerDiagnosticPrompt(name, title, instructions) {
  server.registerPrompt(
    name,
    {
      title,
      description: instructions,
      argsSchema: {
        controllerSerial: z.string().min(1).optional().describe("Optional host ADB controller serial"),
        focus: z.string().min(1).optional().describe("Optional symptom or area to prioritize"),
      },
    },
    async ({ controllerSerial, focus }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              instructions,
              controllerSerial ? `Use controllerSerial=${controllerSerial}.` : "Auto-select the controller only if exactly one is online.",
              focus ? `Focus on this symptom: ${focus}` : null,
              "Base conclusions on current tool results and clearly distinguish current state from historical log events.",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );
}

await server.connect(new StdioServerTransport());
