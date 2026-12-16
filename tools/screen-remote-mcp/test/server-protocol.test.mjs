import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("advertises v0.6.0 diagnostics and app command tools, resources, and prompts", async () => {
  const serverPath = fileURLToPath(new URL("../src/server.mjs", import.meta.url));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    stderr: "pipe",
  });
  const client = new Client({ name: "screen-remote-mcp-test", version: "0.6.0" });

  try {
    await client.connect(transport);
    const serverInfo = client.getServerVersion();
    assert.equal(serverInfo?.version, "0.6.0");

    const response = await client.listTools();
    assert.deepEqual(
      response.tools.map((tool) => tool.name).sort(),
      [
        "build_screen_remote_url",
        "capture_controller_screenshot",
        "disconnect_session",
        "generate_adb_keys",
        "get_codec_capabilities",
        "get_connection_timeline",
        "get_diagnostic_bundle",
        "get_discovered_devices",
        "get_log_summary",
        "get_recent_logs",
        "get_runtime_metrics",
        "get_session_status",
        "get_socket_status",
        "get_tailscale_status",
        "get_ui_semantics",
        "get_url_catalog",
        "list_devices",
        "list_sessions",
        "open_screen_remote_url",
        "open_session_editor",
        "open_session_manager",
        "open_settings_page",
        "sample_runtime_metrics",
        "send_remote_action",
        "set_app_setting",
        "start_scrcpy",
      ],
    );
    const readOnlyTools = new Set([
      "build_screen_remote_url",
      "get_codec_capabilities",
      "get_connection_timeline",
      "get_diagnostic_bundle",
      "get_discovered_devices",
      "get_log_summary",
      "get_recent_logs",
      "get_runtime_metrics",
      "get_session_status",
      "get_socket_status",
      "get_tailscale_status",
      "get_ui_semantics",
      "get_url_catalog",
      "list_devices",
      "list_sessions",
      "sample_runtime_metrics",
    ]);
    for (const tool of response.tools) {
      assert.equal(tool.annotations?.readOnlyHint, readOnlyTools.has(tool.name), `readOnlyHint mismatch for ${tool.name}`);
    }
    assert.equal(response.tools.find((tool) => tool.name === "generate_adb_keys").annotations?.destructiveHint, true);

    const built = await client.callTool({
      name: "build_screen_remote_url",
      arguments: {
        action: "scrcpy",
        target: "ts:100.64.0.5:5555",
        parameters: { maxFps: 120, compatibilityMode: true, screenRotationPolicy: "local" },
      },
    });
    assert.equal(
      built.content[0].text.includes("screen-remote://session/ts%3A100.64.0.5%3A5555/scrcpy"),
      true,
    );

    const resources = await client.listResources();
    assert.deepEqual(
      resources.resources.map((resource) => resource.uri).sort(),
      [
        "screen-remote://links/catalog",
        "screen-remote://runtime/devices",
        "screen-remote://runtime/diagnostic-bundle",
        "screen-remote://runtime/discovery",
        "screen-remote://runtime/metrics",
        "screen-remote://runtime/session",
        "screen-remote://runtime/sessions",
        "screen-remote://runtime/sockets",
        "screen-remote://runtime/tailscale",
      ],
    );

    const prompts = await client.listPrompts();
    assert.deepEqual(
      prompts.prompts.map((prompt) => prompt.name).sort(),
      ["diagnose_connection", "diagnose_control", "diagnose_media"],
    );
    const prompt = await client.getPrompt({
      name: "diagnose_connection",
      arguments: { controllerSerial: "serial-1", focus: "video is blank" },
    });
    assert.match(prompt.messages[0].content.text, /controllerSerial=serial-1/u);
    assert.match(prompt.messages[0].content.text, /video is blank/u);
  } finally {
    await client.close();
  }
});
