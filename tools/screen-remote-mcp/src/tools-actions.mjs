/**
 * Purpose: Register Screen Remote app-command and host-ADB action MCP tools.
 * Context: Modularized from server.mjs to stay within file size budgets.
 * Exports/Usage: registerActionTools(server, diagnostics).
 * Prerequisites: url-actions.mjs, mcp-helpers.mjs, AdbDiagnosticsClient.
 */

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import {
  appActionAnnotations,
  controllerSchema,
  delay,
  destructiveAppActionAnnotations,
  idempotentAppActionAnnotations,
  readOnlyAnnotations,
  toolResult,
} from "./mcp-helpers.mjs";
import {
  buildEditSessionUrl,
  buildManageUrl,
  buildNewSessionUrl,
  buildRemoteActionUrl,
  buildRemoteTextUrl,
  buildResetSessionUrl,
  buildScrcpyUrl,
  buildScreenRemoteUrl,
  buildSettingUrl,
  buildSettingsPageUrl,
  validateAppUrl,
} from "./url-actions.mjs";

const urlParameterValueSchema = z.union([z.string(), z.number(), z.boolean()]);
const urlParametersSchema = z.record(z.string().min(1), urlParameterValueSchema);
const manageSectionSchema = z.enum(["device", "utility", "file", "app", "process", "port-forward", "command"]);
const settingsDestinationSchema = z.enum([
  "root",
  "about",
  "appearance",
  "language",
  "logs",
  "groups",
  "adb-keys",
  "backup",
  "tailscale",
  "local-adb",
  "custom-commands",
  "feature-guide",
]);
const remoteActionSchema = z.enum([
  "wake",
  "back",
  "home",
  "recents",
  "toggle-layout-inspector",
  "send-text",
  "reset-session",
]);
const FAILURE_STATES = new Set(["Failed", "ServerFailed", "AdbDisconnected", "Error"]);
const READY_POLL_INTERVAL_MS = 250;

export function registerActionTools(server, diagnostics) {
  registerUrlTools(server, diagnostics);
  registerSessionActionTools(server, diagnostics);
  registerSettingsAndRemoteTools(server, diagnostics);
}

function registerUrlTools(server, diagnostics) {
  server.registerTool(
    "build_screen_remote_url",
    {
      title: "Build a Screen Remote app URL",
      description:
        "Build a validated screen-remote:// URL without opening Android. Targets may be a case-sensitive session ID, case-sensitive session name, or address (host:port, tcp:, usb:, mdns:, ts:).",
      inputSchema: {
        action: z.enum([
          "sessions",
          "settings",
          "settings_page",
          "new_session",
          "edit_session",
          "scrcpy",
          "manage",
          "setting",
          "generate_adb_keys",
          "diagnostic_logs",
          "disconnect",
          "remote_action",
          "remote_text",
          "reset_session",
        ]),
        target: z.string().min(1).optional(),
        destination: settingsDestinationSchema.optional(),
        remoteAction: z.enum(["wake", "back", "home", "recents", "toggle-layout-inspector"]).optional(),
        text: z.string().min(1).optional(),
        parameters: urlParametersSchema.optional(),
        section: manageSectionSchema.optional(),
        path: z.string().min(1).optional(),
        command: z.string().min(1).optional(),
        setting: z.string().min(1).optional(),
        value: z.string().min(1).optional(),
      },
      annotations: readOnlyAnnotations,
    },
    async (input) => toolResult({ url: buildScreenRemoteUrl(input) }),
  );

  server.registerTool(
    "open_screen_remote_url",
    {
      title: "Open a Screen Remote app URL",
      description:
        "Open an existing screen-remote:// app command on the selected Android controller through ADB. runtime and links MCP resource URLs are rejected.",
      inputSchema: {
        ...controllerSchema,
        url: z.string().min(1),
      },
      annotations: destructiveAppActionAnnotations,
    },
    async ({ controllerSerial, url }) => toolResult(await diagnostics.openUrl(validateAppUrl(url), controllerSerial)),
  );
}

function registerSessionActionTools(server, diagnostics) {
  server.registerTool(
    "start_scrcpy",
    {
      title: "Start a Screen Remote scrcpy session",
      description:
        "Start scrcpy for a case-sensitive session ID, case-sensitive session name, or address. Optionally poll until stream/sockets are ready or terminal failure/timeout.",
      inputSchema: {
        ...controllerSchema,
        target: z.string().min(1),
        parameters: urlParametersSchema.optional(),
        waitForReady: z.boolean().default(false),
        timeoutMs: z.number().int().min(500).max(30_000).default(15_000),
      },
      annotations: appActionAnnotations,
    },
    async ({ controllerSerial, target, parameters, waitForReady, timeoutMs }) => {
      const url = buildScrcpyUrl(target, parameters);
      const launchResult = await diagnostics.openUrl(url, controllerSerial);
      if (!waitForReady) {
        return toolResult(launchResult);
      }
      const readiness = await waitForScrcpyReady(diagnostics, launchResult.controller, timeoutMs);
      return toolResult({ ...launchResult, readiness });
    },
  );

  server.registerTool(
    "open_session_manager",
    {
      title: "Open Screen Remote session management",
      description:
        "Open a management section for a case-sensitive session ID, case-sensitive session name, or address. File paths and command prefill are supported.",
      inputSchema: {
        ...controllerSchema,
        target: z.string().min(1),
        section: manageSectionSchema.default("device"),
        path: z.string().min(1).optional(),
        command: z.string().min(1).optional(),
      },
      annotations: appActionAnnotations,
    },
    async ({ controllerSerial, target, section, path: filePath, command }) => {
      const url = buildManageUrl(target, { section, path: filePath, command });
      return toolResult(await diagnostics.openUrl(url, controllerSerial));
    },
  );

  server.registerTool(
    "open_session_editor",
    {
      title: "Open the Screen Remote session editor",
      description:
        "Open a saved session by ID or exact name when target is set. Otherwise open a new-session editor with optional name, address, groups, profile, and scrcpy prefill.",
      inputSchema: {
        ...controllerSchema,
        target: z.string().min(1).optional(),
        name: z.string().min(1).optional(),
        address: z.string().min(1).optional(),
        color: z.enum(["blue", "red", "green", "orange", "purple"]).optional(),
        profileId: z.string().min(1).optional(),
        useProfileDefaults: z.boolean().optional(),
        backupAddresses: z.array(z.string().min(1)).optional(),
        groupIds: z.array(z.string().min(1)).optional(),
        parameters: urlParametersSchema.optional(),
      },
      annotations: idempotentAppActionAnnotations,
    },
    async ({ controllerSerial, target, name, address, color, profileId, useProfileDefaults, backupAddresses, groupIds, parameters }) => {
      const hasPrefill =
        [name, address, color, profileId, useProfileDefaults, backupAddresses, groupIds, parameters].some(
          (value) => value !== undefined,
        );
      if (target && hasPrefill) {
        throw new Error("New-session prefill parameters cannot be combined with an edit target");
      }
      const url = target
        ? buildEditSessionUrl(target)
        : buildNewSessionUrl({ name, address, color, profileId, useProfileDefaults, backupAddresses, groupIds, parameters });
      return toolResult(await diagnostics.openUrl(url, controllerSerial));
    },
  );

  server.registerTool(
    "disconnect_session",
    {
      title: "Disconnect the active Screen Remote session",
      description: "Ask Screen Remote to disconnect the active scrcpy session.",
      inputSchema: controllerSchema,
      annotations: idempotentAppActionAnnotations,
    },
    async ({ controllerSerial }) =>
      toolResult(await diagnostics.openUrl(buildScreenRemoteUrl({ action: "disconnect" }), controllerSerial)),
  );
}

function registerSettingsAndRemoteTools(server, diagnostics) {
  server.registerTool(
    "open_settings_page",
    {
      title: "Open a Screen Remote settings page",
      description: "Open one of the 12 Screen Remote settings destinations through Android deep link.",
      inputSchema: {
        ...controllerSchema,
        destination: settingsDestinationSchema,
      },
      annotations: idempotentAppActionAnnotations,
    },
    async ({ controllerSerial, destination }) =>
      toolResult(await diagnostics.openUrl(buildSettingsPageUrl(destination), controllerSerial)),
  );

  server.registerTool(
    "set_app_setting",
    {
      title: "Set a Screen Remote app setting",
      description:
        "Apply a typed Screen Remote setting such as debugmode, allowscreencapture, theme, language, updatechannel, or a log toggle.",
      inputSchema: {
        ...controllerSchema,
        setting: z.string().min(1),
        value: z.string().min(1),
      },
      annotations: idempotentAppActionAnnotations,
    },
    async ({ controllerSerial, setting, value }) =>
      toolResult(await diagnostics.openUrl(buildSettingUrl(setting, value), controllerSerial)),
  );

  server.registerTool(
    "generate_adb_keys",
    {
      title: "Generate Screen Remote ADB keys",
      description: "Ask Screen Remote to regenerate its application ADB key pair through the app URL command.",
      inputSchema: controllerSchema,
      annotations: destructiveAppActionAnnotations,
    },
    async ({ controllerSerial }) =>
      toolResult(await diagnostics.openUrl(buildScreenRemoteUrl({ action: "generate_adb_keys" }), controllerSerial)),
  );

  server.registerTool(
    "send_remote_action",
    {
      title: "Send a Screen Remote action or reset session",
      description:
        "Trigger a remote action (wake, back, home, recents, toggle-layout-inspector), send text (requires text), or reset a session (requires target).",
      inputSchema: {
        ...controllerSchema,
        action: remoteActionSchema,
        text: z.string().min(1).optional(),
        target: z.string().min(1).optional(),
      },
      annotations: appActionAnnotations,
    },
    async ({ controllerSerial, action, text, target }) => {
      const url = resolveRemoteActionUrl(action, { text, target });
      return toolResult(await diagnostics.openUrl(url, controllerSerial));
    },
  );

  server.registerTool(
    "capture_controller_screenshot",
    {
      title: "Capture Android controller screenshot",
      description:
        "Run host adb exec-out screencap -p on the selected Android controller and save the PNG to outputPath or a unique temp file.",
      inputSchema: {
        ...controllerSchema,
        outputPath: z.string().min(1).optional(),
      },
      annotations: appActionAnnotations,
    },
    async ({ controllerSerial, outputPath }) => {
      const { controller, buffer, capturedAtEpochMs } = await diagnostics.captureScreenshot(controllerSerial);
      const targetPath = outputPath
        ? path.resolve(outputPath)
        : path.join(os.tmpdir(), `screen-remote-${sanitizeSerial(controller.serial)}-${capturedAtEpochMs}-${randomUUID().slice(0, 8)}.png`);
      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, buffer);
      return toolResult({
        controller,
        outputPath: targetPath,
        bytes: buffer.length,
        capturedAtEpochMs,
      });
    },
  );
}

function resolveRemoteActionUrl(action, { text, target }) {
  if (action === "send-text") {
    if (!text) throw new Error("text is required when action is send-text");
    return buildRemoteTextUrl(text);
  }
  if (action === "reset-session") {
    if (!target) throw new Error("target is required when action is reset-session");
    return buildResetSessionUrl(target);
  }
  return buildRemoteActionUrl(action);
}

async function waitForScrcpyReady(diagnostics, controller, timeoutMs) {
  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs;
  let attempts = 0;
  let snapshot = { session: null, sockets: null, metrics: null };

  while (true) {
    attempts += 1;
    snapshot = await pollReadinessSnapshot(diagnostics, controller);
    if (isSessionReady(snapshot)) {
      return buildReadinessSummary("ready", true, startedAt, attempts, null, snapshot);
    }
    const failureReason = detectSessionFailure(snapshot.session);
    if (failureReason) {
      return buildReadinessSummary("failed", false, startedAt, attempts, failureReason, snapshot);
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      return buildReadinessSummary(
        "timeout",
        false,
        startedAt,
        attempts,
        `Timed out waiting ${timeoutMs}ms for scrcpy session, sockets, and video stream readiness`,
        snapshot,
      );
    }
    await delay(Math.min(READY_POLL_INTERVAL_MS, remainingMs));
  }
}

async function pollReadinessSnapshot(diagnostics, controller) {
  const [sessionRes, socketsRes, metricsRes] = await Promise.all([
    diagnostics.callForController("session", controller),
    diagnostics.callForController("sockets", controller),
    diagnostics.callForController("metrics", controller),
  ]);
  return {
    session: sessionRes.payload,
    sockets: socketsRes.payload,
    metrics: metricsRes.payload,
  };
}

function isSessionReady({ session, sockets, metrics }) {
  return Boolean(session?.active && metrics?.videoStreamReady && sockets?.allRequiredSocketsConnected);
}

function detectSessionFailure(session) {
  if (!session) return null;
  if (FAILURE_STATES.has(session.sessionState)) {
    return `Session entered failure state: ${session.sessionState}`;
  }
  if (FAILURE_STATES.has(session.connectionState)) {
    return `Connection entered failure state: ${session.connectionState}`;
  }
  return null;
}

function buildReadinessSummary(status, ready, startedAt, attempts, reason, snapshot) {
  return {
    ready,
    status,
    elapsedMs: Date.now() - startedAt,
    attempts,
    reason,
    ...snapshot,
  };
}

function sanitizeSerial(serial) {
  return String(serial).replace(/[^a-zA-Z0-9._-]+/gu, "_");
}
