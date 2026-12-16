import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  AdbDiagnosticsClient,
  decodeProviderPayload,
  isValidPngBuffer,
  parseActivityStartOutput,
} from "../src/adb-client.mjs";

const fakeAdbPath = fileURLToPath(new URL("./fixtures/fake-adb.mjs", import.meta.url));

test("decodes a ContentProvider Bundle payload", () => {
  const expected = { schemaVersion: 1, active: true };
  const encoded = Buffer.from(JSON.stringify(expected), "utf8").toString("base64");
  assert.deepEqual(decodeProviderPayload(`Result: Bundle[{payload_base64=${encoded}}]`), expected);
});

test("surfaces a provider error", () => {
  const encoded = Buffer.from(JSON.stringify({ error: "session unavailable" }), "utf8").toString("base64");
  assert.throws(
    () => decodeProviderPayload(`Result: Bundle[{payload_base64=${encoded}}]`),
    /Screen Remote diagnostics error: session unavailable/u,
  );
});

test("rejects output without a diagnostics payload", () => {
  assert.throws(() => decodeProviderPayload("Result: Bundle[{}]"), /did not return a payload/u);
});

test("parses Android activity launch output", () => {
  assert.deepEqual(
    parseActivityStartOutput(
      [
        "Status: ok",
        "LaunchState: WARM",
        "Activity: com.screen.remote.android/.app.MainActivity",
        "TotalTime: 42",
        "WaitTime: 50",
      ].join("\n"),
    ),
    {
      status: "ok",
      activity: "com.screen.remote.android/.app.MainActivity",
      launchState: "WARM",
      totalTimeMs: 42,
      waitTimeMs: 50,
      raw:
        "Status: ok\nLaunchState: WARM\nActivity: com.screen.remote.android/.app.MainActivity\nTotalTime: 42\nWaitTime: 50",
    },
  );
});

test("captures valid PNG screenshot binary buffer and rejects empty/corrupt output", async () => {
  const client = new AdbDiagnosticsClient({ adbPath: fakeAdbPath });
  const capture = await client.captureScreenshot("controller-1");
  assert.equal(capture.controller.serial, "controller-1");
  assert.equal(isValidPngBuffer(capture.buffer), true);
  assert.ok(capture.buffer.length > 8);

  const prevMode = process.env.FAKE_ADB_SCREENCAP_MODE;
  try {
    process.env.FAKE_ADB_SCREENCAP_MODE = "empty";
    await assert.rejects(() => client.captureScreenshot("controller-1"), /empty or invalid PNG/u);

    process.env.FAKE_ADB_SCREENCAP_MODE = "invalid";
    await assert.rejects(() => client.captureScreenshot("controller-1"), /empty or invalid PNG/u);
  } finally {
    if (prevMode === undefined) delete process.env.FAKE_ADB_SCREENCAP_MODE;
    else process.env.FAKE_ADB_SCREENCAP_MODE = prevMode;
  }
});
