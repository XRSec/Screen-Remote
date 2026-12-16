import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const serverPath = fileURLToPath(new URL("../src/server.mjs", import.meta.url));
const fakeAdbPath = fileURLToPath(new URL("./fixtures/fake-adb.mjs", import.meta.url));

const expectedTools = new Map([
  ["build_screen_remote_url", { action: "scrcpy", target: "Living room", parameters: { maxFps: 120 } }],
  ["open_screen_remote_url", { url: "screen-remote://open/sessions" }],
  ["start_scrcpy", { target: "Living room", parameters: { maxFps: 120, compatibilityMode: true, screenRotationPolicy: "none" } }],
  ["open_session_manager", { target: "Living room", section: "file", path: "/sdcard/Download" }],
  [
    "open_session_editor",
    {
      name: "Living room",
      address: "ts:100.64.0.5:5555",
      color: "blue",
      groupIds: ["home"],
      parameters: { maxFps: 120 },
    },
  ],
  ["open_settings_page", { destination: "tailscale" }],
  ["set_app_setting", { setting: "allowscreencapture", value: "on" }],
  ["generate_adb_keys", {}],
  ["disconnect_session", {}],
  ["send_remote_action", { action: "wake" }],
  ["capture_controller_screenshot", {}],
  ["list_devices", {}],
  ["get_session_status", {}],
  ["get_socket_status", {}],
  ["get_codec_capabilities", {}],
  ["get_recent_logs", { limit: 10 }],
  ["get_runtime_metrics", {}],
  ["sample_runtime_metrics", { intervalMs: 250 }],
  ["get_log_summary", { limit: 10 }],
  ["get_connection_timeline", { limit: 10 }],
  ["get_diagnostic_bundle", { logLimit: 10 }],
  ["get_url_catalog", {}],
  ["get_ui_semantics", { query: "Tailscale", clickableOnly: true, maxNodes: 20 }],
  ["get_tailscale_status", {}],
  ["get_discovered_devices", {}],
  ["list_sessions", {}],
]);

const expectedResources = [
  "screen-remote://links/catalog",
  "screen-remote://runtime/devices",
  "screen-remote://runtime/diagnostic-bundle",
  "screen-remote://runtime/discovery",
  "screen-remote://runtime/metrics",
  "screen-remote://runtime/session",
  "screen-remote://runtime/sessions",
  "screen-remote://runtime/sockets",
  "screen-remote://runtime/tailscale",
];

const expectedPrompts = ["diagnose_connection", "diagnose_control", "diagnose_media"];

async function withFakeServer(extraEnv, fn) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    env: { ...process.env, SCREEN_REMOTE_ADB_PATH: fakeAdbPath, ...extraEnv },
    stderr: "pipe",
  });
  const client = new Client({ name: "screen-remote-all-interfaces-test", version: "0.6.0" });
  try {
    await client.connect(transport);
    return await fn(client);
  } finally {
    await client.close();
  }
}

test("invokes every v0.6.0 MCP tool, resource, and prompt through STDIO", { timeout: 20_000 }, async (t) => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "screen-remote-mcp-test-"));
  const createdScreenshots = [];
  t.after(async () => {
    for (const filePath of createdScreenshots) {
      await rm(filePath, { force: true });
    }
    await rm(tempDir, { recursive: true, force: true });
  });

  await withFakeServer({}, async (client) => {
    const tools = await client.listTools();
    assert.deepEqual(
      tools.tools.map((tool) => tool.name).sort(),
      [...expectedTools.keys()].sort(),
    );
    for (const [name, args] of expectedTools) {
      await t.test(`tool: ${name}`, async () => {
        const result = await client.callTool({ name, arguments: args });
        assert.notEqual(result.isError, true);
        assert.ok(result.content.length > 0);
        assert.equal(result.content[0].type, "text");
        const parsed = JSON.parse(result.content[0].text);
        if (name === "capture_controller_screenshot") {
          createdScreenshots.push(parsed.outputPath);
          const png = await readFile(parsed.outputPath);
          assert.equal(png.subarray(0, 4).toString("hex"), "89504e47");
          assert.equal(parsed.bytes, png.length);
        }
        if (name === "get_ui_semantics") {
          assert.equal(parsed.available, true);
          assert.equal(parsed.matchedNodeCount, 1);
          assert.equal(parsed.nodes[0].text, "Tailscale VPN");
        }
        if (name === "get_diagnostic_bundle") {
          assert.equal(parsed.tailscale.available, true);
          assert.equal(parsed.discovery.available, true);
          assert.equal(parsed.sessions.available, true);
        }
      });
    }

    await t.test("tool branch: capture_controller_screenshot writes to explicit outputPath", async () => {
      const explicitPath = path.join(tempDir, "nested", "shot.png");
      const result = await client.callTool({
        name: "capture_controller_screenshot",
        arguments: { outputPath: explicitPath },
      });
      assert.notEqual(result.isError, true);
      const parsed = JSON.parse(result.content[0].text);
      assert.equal(parsed.outputPath, explicitPath);
      const png = await readFile(explicitPath);
      assert.equal(png.subarray(0, 4).toString("hex"), "89504e47");
    });

    await t.test("tool branch: send_remote_action supports send-text and reset-session", async () => {
      const textRes = await client.callTool({
        name: "send_remote_action",
        arguments: { action: "send-text", text: "hello world" },
      });
      assert.notEqual(textRes.isError, true);
      assert.match(textRes.content[0].text, /screen-remote:\/\/remote\/text\?value=hello%20world/u);

      const resetRes = await client.callTool({
        name: "send_remote_action",
        arguments: { action: "reset-session", target: "Living room" },
      });
      assert.notEqual(resetRes.isError, true);
      assert.match(resetRes.content[0].text, /screen-remote:\/\/session\/Living%20room\/reset/u);
    });

    await t.test("tool branch: open_session_editor edits an existing session", async () => {
      const result = await client.callTool({
        name: "open_session_editor",
        arguments: { target: "Living room" },
      });
      assert.notEqual(result.isError, true);
      assert.match(result.content[0].text, /screen-remote:\/\/session\/edit\/Living%20room/u);
    });

    const resources = await client.listResources();
    assert.deepEqual(
      resources.resources.map((resource) => resource.uri).sort(),
      expectedResources,
    );
    for (const uri of expectedResources) {
      await t.test(`resource: ${uri}`, async () => {
        const result = await client.readResource({ uri });
        assert.equal(result.contents.length, 1);
        assert.equal(result.contents[0].mimeType, "application/json");
        assert.doesNotThrow(() => JSON.parse(result.contents[0].text));
      });
    }

    const prompts = await client.listPrompts();
    assert.deepEqual(
      prompts.prompts.map((prompt) => prompt.name).sort(),
      expectedPrompts,
    );
    for (const name of expectedPrompts) {
      await t.test(`prompt: ${name}`, async () => {
        const result = await client.getPrompt({
          name,
          arguments: { controllerSerial: "controller-1", focus: "integration test" },
        });
        assert.equal(result.messages.length, 1);
        assert.equal(result.messages[0].content.type, "text");
        assert.match(result.messages[0].content.text, /controllerSerial=controller-1/u);
        assert.match(result.messages[0].content.text, /integration test/u);
      });
    }
  });
});

test("start_scrcpy waitForReady handles eventual ready, failure state, and timeout", { timeout: 20_000 }, async (t) => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "screen-remote-poll-"));
  const stateFile = path.join(tempDir, "poll-state.json");
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  await withFakeServer(
    { FAKE_ADB_SCRCPY_MODE: "eventual_ready", FAKE_ADB_POLL_STATE_FILE: stateFile },
    async (client) => {
      const result = await client.callTool({
        name: "start_scrcpy",
        arguments: { target: "Living room", waitForReady: true, timeoutMs: 2_000 },
      });
      assert.notEqual(result.isError, true);
      const parsed = JSON.parse(result.content[0].text);
      assert.equal(parsed.readiness.ready, true);
      assert.equal(parsed.readiness.status, "ready");
      assert.ok(parsed.readiness.attempts >= 2);
    },
  );

  await withFakeServer({ FAKE_ADB_SCRCPY_MODE: "failed" }, async (client) => {
    const result = await client.callTool({
      name: "start_scrcpy",
      arguments: { target: "Living room", waitForReady: true, timeoutMs: 2_000 },
    });
    assert.notEqual(result.isError, true);
    const parsed = JSON.parse(result.content[0].text);
    assert.equal(parsed.readiness.ready, false);
    assert.equal(parsed.readiness.status, "failed");
    assert.equal(parsed.readiness.attempts, 1);
    assert.match(parsed.readiness.reason, /Failed/u);
  });

  await withFakeServer({ FAKE_ADB_SCRCPY_MODE: "timeout" }, async (client) => {
    const result = await client.callTool({
      name: "start_scrcpy",
      arguments: { target: "Living room", waitForReady: true, timeoutMs: 500 },
    });
    assert.notEqual(result.isError, true);
    const parsed = JSON.parse(result.content[0].text);
    assert.equal(parsed.readiness.ready, false);
    assert.equal(parsed.readiness.status, "timeout");
    assert.ok(parsed.readiness.attempts >= 1);
  });
});

test("get_diagnostic_bundle falls back cleanly when older APK omits new provider methods", { timeout: 20_000 }, async () => {
  await withFakeServer({ FAKE_ADB_OMIT_METHODS: "tailscale,discovery,sessions" }, async (client) => {
    const result = await client.callTool({
      name: "get_diagnostic_bundle",
      arguments: { logLimit: 10 },
    });
    assert.notEqual(result.isError, true);
    const parsed = JSON.parse(result.content[0].text);
    assert.equal(parsed.tailscale.available, false);
    assert.equal(parsed.discovery.available, false);
    assert.equal(parsed.sessions.available, false);
    assert.deepEqual(
      parsed.findings.map((item) => item.code),
      ["runtime_healthy"],
    );
  });
});
