#!/usr/bin/env node

import { existsSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const generatedAtEpochMs = 1_750_000_000_000;
// Minimal valid 1x1 transparent PNG
const VALID_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
  "hex",
);

if (args[0] === "devices" && args[1] === "-l") {
  process.stdout.write(
    [
      "List of devices attached",
      "controller-1 device product:test model:Test_Controller device:test transport_id:1",
      "",
    ].join("\n"),
  );
  process.exit(0);
}

const execOutIndex = args.indexOf("exec-out");
if (execOutIndex >= 0 && args[execOutIndex + 1] === "screencap" && args[execOutIndex + 2] === "-p") {
  const mode = process.env.FAKE_ADB_SCREENCAP_MODE ?? "valid";
  if (mode === "empty") {
    process.exit(0);
  }
  if (mode === "invalid") {
    process.stdout.write("screencap error: permission denied\n");
    process.exit(0);
  }
  process.stdout.write(VALID_PNG);
  process.exit(0);
}

const shellIndex = args.indexOf("shell");
if (shellIndex >= 0 && args[shellIndex + 1] === "content" && args[shellIndex + 2] === "call") {
  const methodIndex = args.indexOf("--method");
  const method = methodIndex >= 0 ? args[methodIndex + 1] : null;
  const omitted = new Set((process.env.FAKE_ADB_OMIT_METHODS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
  if (method && omitted.has(method)) {
    process.stdout.write(`Result: Bundle[{payload_base64=${encodePayload({ error: `Unknown diagnostics method: ${method}` })}}]\n`);
    process.exit(0);
  }
  const pollCount = nextPollCount(method);
  const payload = providerPayload(method, pollCount);
  process.stdout.write(`Result: Bundle[{payload_base64=${encodePayload(payload)}}]\n`);
  process.exit(0);
}

if (shellIndex >= 0 && args[shellIndex + 1] === "am" && args[shellIndex + 2] === "start") {
  const dataIndex = args.indexOf("-d");
  const url = dataIndex >= 0 ? args[dataIndex + 1] : "";
  process.stdout.write(
    [
      `Starting: Intent { act=android.intent.action.VIEW dat=${url} }`,
      "Status: ok",
      "LaunchState: WARM",
      "Activity: com.screen.remote.android/.app.MainActivity",
      "TotalTime: 10",
      "WaitTime: 12",
      "Complete",
      "",
    ].join("\n"),
  );
  process.exit(0);
}

process.stderr.write(`Unsupported fake ADB command: ${args.join(" ")}\n`);
process.exit(1);

function nextPollCount(method) {
  const stateFile = process.env.FAKE_ADB_POLL_STATE_FILE;
  if (!stateFile || method !== "session") return 1;
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : { sessionCalls: 0 };
  state.sessionCalls += 1;
  writeFileSync(stateFile, JSON.stringify(state));
  return state.sessionCalls;
}

function readCurrentSessionPollCount() {
  const stateFile = process.env.FAKE_ADB_POLL_STATE_FILE;
  if (!stateFile || !existsSync(stateFile)) return 1;
  return JSON.parse(readFileSync(stateFile, "utf8")).sessionCalls ?? 1;
}

function providerPayload(method, sessionPollCount) {
  const scrcpyMode = process.env.FAKE_ADB_SCRCPY_MODE ?? "ready";
  switch (method) {
    case "devices":
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        devices: [
          {
            deviceId: "tcp:device:5555",
            name: "Test device",
            model: "Test",
            manufacturer: "Test",
            androidVersion: "15",
            serialNumber: "serial",
            connectionType: "TCP",
          },
        ],
      };
    case "session": {
      if (scrcpyMode === "failed") {
        return {
          schemaVersion: 1,
          generatedAtEpochMs,
          available: true,
          active: false,
          connectionState: "Error",
          sessionId: null,
          deviceId: "tcp:device:5555",
          sessionState: "Failed",
        };
      }
      const isPending = scrcpyMode === "timeout" || (scrcpyMode === "eventual_ready" && sessionPollCount < 2);
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        available: true,
        active: !isPending,
        connectionState: isPending ? "Connecting" : "Connected",
        sessionId: isPending ? null : "runtime-1",
        deviceId: "tcp:device:5555",
        sessionState: isPending ? "ServerStarting" : "Connected",
        configuration: {
          audioEnabled: true,
          maxSize: 1080,
          maxFps: 60,
          videoBitRate: 8_000_000,
          audioBitRate: 128_000,
          tunnelMode: "DIRECT_ADB",
          selectedVideoCodec: "h264",
          selectedAudioCodec: "raw",
        },
        components: {
          VideoSocket: isPending ? "Starting" : "Running",
          AudioSocket: isPending ? "Starting" : "Running",
          ControlSocket: isPending ? "Starting" : "Running",
        },
      };
    }
    case "sockets": {
      const count = readCurrentSessionPollCount();
      const isPending = scrcpyMode === "timeout" || scrcpyMode === "failed" || (scrcpyMode === "eventual_ready" && count < 2);
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        active: !isPending,
        connectedSockets: isPending ? ["Video"] : ["Video", "Audio", "Control"],
        expectedSocketCount: 3,
        audioEnabled: true,
        allRequiredSocketsConnected: !isPending,
        videoSocketConnected: true,
        audioSocketConnected: !isPending,
        controlSocketConnected: !isPending,
        requiredConnectionOrder: ["Video", "Audio", "Control"],
      };
    }
    case "codecs":
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        videoDecoders: [{ codec: "h264", name: "fake.h264.decoder", hardwareAccelerated: true }],
        audioDecoders: [{ codec: "raw", name: "fake.raw.decoder", hardwareAccelerated: false }],
      };
    case "logs":
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        entries: [
          { id: 1, level: "I", tag: "SCLI", message: "ADB Race winner: TCP:device" },
          { id: 2, level: "D", tag: "SCLI", message: "video socket connected" },
          { id: 3, level: "D", tag: "SCLI", message: "audio socket connected" },
          { id: 4, level: "D", tag: "SCLI", message: "control socket connected" },
          { id: 5, level: "I", tag: "SEVT", message: "Connection established" },
        ],
      };
    case "metrics": {
      const count = readCurrentSessionPollCount();
      const isPending = scrcpyMode === "timeout" || scrcpyMode === "failed" || (scrcpyMode === "eventual_ready" && count < 2);
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        uid: 10_000,
        networkTxBytes: 1_000,
        networkRxBytes: 2_000,
        liveLogEntryCount: 5,
        connectedDeviceCount: 1,
        sessionActive: !isPending,
        videoStreamReady: !isPending,
        audioStreamReady: !isPending,
      };
    }
    case "semantics":
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        available: true,
        tree: {
          schemaVersion: 1,
          nodeCount: 4,
          nodes: [
            {
              id: 1,
              boundsInRoot: { left: 0, top: 0, right: 1080, bottom: 200 },
              text: "Screen Remote",
              role: "Text",
            },
            {
              id: 2,
              boundsInRoot: { left: 40, top: 240, right: 400, bottom: 340 },
              text: "Connect Living Room",
              contentDescription: "Start scrcpy session",
              role: "Button",
              clickable: true,
              disabled: false,
            },
            {
              id: 3,
              boundsInRoot: { left: 40, top: 380, right: 400, bottom: 480 },
              text: "Tailscale VPN",
              role: "Switch",
              stateDescription: "On",
              selected: true,
            },
            {
              id: 4,
              boundsInRoot: { left: 40, top: 520, right: 400, bottom: 620 },
              text: "Disabled Control",
              role: "Button",
              clickable: false,
              disabled: true,
            },
          ],
        },
      };
    case "tailscale":
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        enabled: true,
        hostname: "controller-ts",
        status: "Running",
        isRunning: true,
        ipv4: "100.64.0.5",
        ipv6: "fd7a:115c:a1e0::5",
        magicDns: "controller-ts.tail1234.ts.net",
        activeForwardCount: 1,
        hasAuthKey: true,
        hasOAuthCredentials: false,
        authKeyExpiresAt: 1_760_000_000_000,
        lastError: null,
      };
    case "discovery":
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        mdns: {
          isDiscovering: true,
          permissionState: "GRANTED",
          localNetworkPermissionRequired: true,
          localNetworkPermissionGranted: true,
          connectServices: [{ serviceName: "Pixel-ADB", host: "192.168.1.40", port: 37123, serviceType: "_adb-tls-connect._tcp" }],
          tcpServices: [{ serviceName: "TV-ADB", host: "192.168.1.50", port: 5555, serviceType: "_adb._tcp" }],
        },
        usbDevices: [
          {
            serial: "USB123456",
            deviceName: "/dev/bus/usb/001/002",
            vendorId: 6353,
            productId: 20199,
            productName: "Pixel 9",
            hasPermission: true,
          },
        ],
        localAdb: {
          supported: true,
          isRunning: true,
          port: 5555,
          status: "Running",
        },
      };
    case "sessions":
      return {
        schemaVersion: 1,
        generatedAtEpochMs,
        sessions: [
          {
            id: "sess-1",
            name: "Living room",
            isLocalDevice: false,
            groupIds: ["home"],
            connectionCandidates: [
              { transport: "TCP", host: "192.168.1.20", port: 5555, priority: 0 },
              { transport: "TAILSCALE", host: "100.64.0.20", port: 5555, priority: 1 },
            ],
            scrcpyConfig: {
              maxSize: 1920,
              videoBitRate: 8_000_000,
              maxFps: 60,
              enableAudio: true,
              audioBitRate: 128_000,
              gameMode: false,
              compatibilityMode: false,
              useFullScreen: true,
              showFloatingBall: true,
              enableHardwareDecoding: true,
              screenRotationPolicy: "none",
              tunnelMode: "DIRECT_ADB",
              displayId: 0,
              newDisplayEnabled: false,
            },
            hasShellPassword: true,
          },
        ],
      };
    case "links":
      return {
        schemaVersion: 1,
        catalogVersion: 3,
        generatedAtEpochMs,
        navigation: {
          sessions: "screen-remote://open/sessions",
          settings: "screen-remote://open/settings",
        },
        settingsPages: [
          { name: "settings", url: "screen-remote://open/settings" },
          { name: "settingsAbout", url: "screen-remote://open/settings/about" },
          { name: "settingsAppearance", url: "screen-remote://open/settings/appearance" },
          { name: "settingsLanguage", url: "screen-remote://open/settings/language" },
          { name: "settingsLogs", url: "screen-remote://open/settings/logs" },
          { name: "settingsGroups", url: "screen-remote://open/settings/groups" },
          { name: "settingsAdbKeys", url: "screen-remote://open/settings/adb-keys" },
          { name: "settingsBackup", url: "screen-remote://open/settings/backup" },
          { name: "settingsTailscale", url: "screen-remote://open/settings/tailscale" },
          { name: "settingsLocalAdb", url: "screen-remote://open/settings/local-adb" },
          { name: "settingsCustomCommands", url: "screen-remote://open/settings/custom-commands" },
          { name: "settingsFeatureGuide", url: "screen-remote://open/settings/feature-guide" },
        ],
        templates: {
          scrcpy: "screen-remote://session/{sessionId|name|host:port}/scrcpy",
          manage: "screen-remote://session/{sessionId|name|host:port}/manage",
          edit: "screen-remote://session/edit/{sessionId|name}",
          remoteAction: "screen-remote://remote/action/{wake|back|home|recents|toggle-layout-inspector}",
          remoteText: "screen-remote://remote/text?value={urlEncodedNonEmptyText}",
          resetSession: "screen-remote://session/{sessionId|name|address}/reset",
        },
        addressFormats: ["<host>:<port>", "tcp:<host>:<port>", "usb:<serial>", "mdns:<service>", "ts:<host>:<port>"],
        scrcpyParameters: ["compatibilityMode", "screenRotationPolicy"],
        settings: [
          { name: "debugmode", currentValue: "off", allowedValues: ["on", "off"] },
          { name: "allowscreencapture", currentValue: "on", allowedValues: ["on", "off"] },
        ],
        management: [{ section: "file", queryParameters: ["path"] }],
        sessions: [],
      };
    default:
      process.stderr.write(`Unsupported diagnostics method: ${method ?? "<missing>"}\n`);
      process.exit(1);
  }
}

function encodePayload(payload) {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}
