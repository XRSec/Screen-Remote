import assert from "node:assert/strict";
import test from "node:test";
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
  parseSessionAddress,
  SCRCPY_PARAMETERS,
  SETTINGS_DESTINATIONS,
  validateAppUrl,
} from "../src/url-actions.mjs";

test("builds encoded scrcpy URLs with deterministic parameters", () => {
  assert.equal(
    buildScrcpyUrl("Living room", { videoBitRate: "8M", audio: true, maxFps: 120 }),
    "screen-remote://session/Living%20room/scrcpy?audio=true&maxFps=120&videoBitRate=8M",
  );
  assert.equal(
    buildScrcpyUrl("ts:100.64.0.5:5555", { compatibilityMode: true, screenRotationPolicy: "local" }),
    "screen-remote://session/ts%3A100.64.0.5%3A5555/scrcpy?compatibilityMode=true&screenRotationPolicy=local",
  );
});

test("enforces frozen 36 scrcpy URL parameters without obsolete orientation flags", () => {
  assert.equal(SCRCPY_PARAMETERS.size, 36);
  assert.equal(SCRCPY_PARAMETERS.has("compatibilityMode"), true);
  assert.equal(SCRCPY_PARAMETERS.has("screenRotationPolicy"), true);
  assert.equal(SCRCPY_PARAMETERS.has("followOrientation"), false);
  assert.equal(SCRCPY_PARAMETERS.has("followRemoteOrientation"), false);
  assert.throws(() => buildScrcpyUrl("Z5", { followOrientation: true }), /Unsupported scrcpy parameter/u);
  assert.throws(() => buildScrcpyUrl("Z5", { followRemoteOrientation: true }), /Unsupported scrcpy parameter/u);
  assert.throws(() => buildScrcpyUrl("Z5", { screenRotationPolicy: "auto" }), /Invalid screenRotationPolicy/u);
});

test("builds management file and command URLs", () => {
  assert.equal(
    buildManageUrl("192.168.1.20:5555", { section: "file", path: "/sdcard/My Files" }),
    "screen-remote://session/192.168.1.20%3A5555/manage/file/sdcard/My%20Files",
  );
  assert.equal(
    buildManageUrl("Living room", { section: "command", command: "getprop ro.product.model" }),
    "screen-remote://session/Living%20room/manage/command?command=getprop%20ro.product.model",
  );
});

test("builds editor, setting, and all 12 settings destination URLs", () => {
  assert.equal(buildEditSessionUrl("Living room"), "screen-remote://session/edit/Living%20room");
  assert.equal(buildSettingUrl("debugmode", "on"), "screen-remote://setting/debugmode/on");
  assert.equal(buildSettingUrl("allowscreencapture", "off"), "screen-remote://setting/allowscreencapture/off");
  assert.equal(buildSettingUrl("allowscreencapture", "yes"), "screen-remote://setting/allowscreencapture/yes");
  assert.equal(buildScreenRemoteUrl({ action: "generate_adb_keys" }), "screen-remote://adb/keys/generate");

  assert.equal(SETTINGS_DESTINATIONS.size, 12);
  const expectedDestinations = [
    ["root", "screen-remote://open/settings"],
    ["about", "screen-remote://open/settings/about"],
    ["appearance", "screen-remote://open/settings/appearance"],
    ["language", "screen-remote://open/settings/language"],
    ["logs", "screen-remote://open/settings/logs"],
    ["groups", "screen-remote://open/settings/groups"],
    ["adb-keys", "screen-remote://open/settings/adb-keys"],
    ["backup", "screen-remote://open/settings/backup"],
    ["tailscale", "screen-remote://open/settings/tailscale"],
    ["local-adb", "screen-remote://open/settings/local-adb"],
    ["custom-commands", "screen-remote://open/settings/custom-commands"],
    ["feature-guide", "screen-remote://open/settings/feature-guide"],
  ];
  for (const [destination, expectedUrl] of expectedDestinations) {
    assert.equal(buildSettingsPageUrl(destination), expectedUrl);
    assert.equal(buildScreenRemoteUrl({ action: "settings_page", destination }), expectedUrl);
    assert.equal(validateAppUrl(expectedUrl), expectedUrl);
  }
  assert.throws(() => buildSettingsPageUrl("unknown"), /Unsupported settings destination/u);
});

test("builds remote action, remote text, and reset session URLs", () => {
  for (const action of ["wake", "back", "home", "recents", "toggle-layout-inspector"]) {
    const expected = `screen-remote://remote/action/${action}`;
    assert.equal(buildRemoteActionUrl(action), expected);
    assert.equal(buildScreenRemoteUrl({ action: "remote_action", remoteAction: action }), expected);
    assert.equal(validateAppUrl(expected), expected);
  }
  assert.throws(() => buildRemoteActionUrl("reboot"), /Unsupported remote action/u);

  const textUrl = buildRemoteTextUrl("hello world");
  assert.equal(textUrl, "screen-remote://remote/text?value=hello%20world");
  assert.equal(buildScreenRemoteUrl({ action: "remote_text", text: "hello world" }), textUrl);
  assert.equal(validateAppUrl(textUrl), textUrl);
  assert.throws(() => buildRemoteTextUrl(""), /must be non-empty/u);

  const resetUrl = buildResetSessionUrl("ts:100.64.0.5:5555");
  assert.equal(resetUrl, "screen-remote://session/ts%3A100.64.0.5%3A5555/reset");
  assert.equal(buildScreenRemoteUrl({ action: "reset_session", target: "ts:100.64.0.5:5555" }), resetUrl);
  assert.equal(validateAppUrl(resetUrl), resetUrl);
});

test("parses TCP, USB, mDNS, and Tailscale session addresses", () => {
  assert.deepEqual(parseSessionAddress("192.168.1.20:5555"), { transport: "TCP", host: "192.168.1.20", port: 5555 });
  assert.deepEqual(parseSessionAddress("tcp:192.168.1.20:5555"), { transport: "TCP", host: "192.168.1.20", port: 5555 });
  assert.deepEqual(parseSessionAddress("usb:ABC123"), { transport: "USB", host: "ABC123", port: 0 });
  assert.deepEqual(parseSessionAddress("mdns:my-phone"), { transport: "MDNS", host: "my-phone", port: 0 });
  assert.deepEqual(parseSessionAddress("ts:100.64.0.10:5556"), { transport: "TAILSCALE", host: "100.64.0.10", port: 5556 });
  assert.deepEqual(parseSessionAddress("ts:my-phone.tail1234.ts.net"), {
    transport: "TAILSCALE",
    host: "my-phone.tail1234.ts.net",
    port: 5555,
  });
  assert.deepEqual(parseSessionAddress("ts:[fd7a:115c:a1e0::1]"), {
    transport: "TAILSCALE",
    host: "fd7a:115c:a1e0::1",
    port: 5555,
  });
  assert.equal(parseSessionAddress("ts:   "), null);
  assert.equal(parseSessionAddress("ts:100.64.0.10:notaport"), null);
});

test("builds a fully prefilled new-session URL including Tailscale address", () => {
  assert.equal(
    buildNewSessionUrl({
      name: "Living room",
      address: "192.168.1.20:5555",
      color: "blue",
      useProfileDefaults: false,
      backupAddresses: ["192.168.1.21:5555", "ts:100.64.0.21:5555"],
      groupIds: ["group-1", "group-2"],
      parameters: { maxFps: 120, audio: "on" },
    }),
    "screen-remote://session/new?address=192.168.1.20%3A5555&audio=on&backupAddresses=192.168.1.21%3A5555%2Cts%3A100.64.0.21%3A5555&color=blue&groupIds=group-1%2Cgroup-2&maxFps=120&name=Living%20room&useProfileDefaults=off",
  );
  assert.throws(() => buildNewSessionUrl({ address: "ts:100.64.0.10:notaport" }), /Invalid Screen Remote session address/u);
});

test("rejects invalid management options and non-app URLs", () => {
  assert.throws(
    () => buildManageUrl("device", { section: "app", path: "/sdcard" }),
    /path is only supported/u,
  );
  assert.throws(() => validateAppUrl("screen-remote://runtime/session"), /not an app command/u);
  assert.throws(() => validateAppUrl("https://example.com"), /canonical case/u);
  assert.throws(() => buildSettingUrl("theme", "purple"), /Invalid value for theme/u);
  assert.throws(() => buildSettingUrl("unknown", "on"), /Unsupported Screen Remote setting/u);
  assert.equal(buildSettingUrl("DEBUGMODE", "on"), "screen-remote://setting/debugmode/on");
  assert.throws(() => buildSettingUrl("debugmode", "ON"), /Invalid boolean value/u);
  assert.equal(
    buildScrcpyUrl("Z5", { MAXSIZE: 1080 }),
    "screen-remote://session/Z5/scrcpy?maxSize=1080",
  );
  assert.equal(
    buildNewSessionUrl({ parameters: { MAXFPS: 60 } }),
    "screen-remote://session/new?maxFps=60",
  );
  assert.throws(() => validateAppUrl("SCREEN-REMOTE://session/Z5/scrcpy"), /canonical case/u);
  assert.throws(() => validateAppUrl("screen-remote://SESSION/Z5/scrcpy"), /not an app command/u);
});
