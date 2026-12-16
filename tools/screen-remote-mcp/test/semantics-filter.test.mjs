import assert from "node:assert/strict";
import test from "node:test";
import { filterSemanticsPayload, isNodeClickable } from "../src/semantics-filter.mjs";

const samplePayload = {
  schemaVersion: 1,
  generatedAtEpochMs: 1_750_000_000_000,
  available: true,
  tree: {
    schemaVersion: 1,
    nodeCount: 5,
    nodes: [
      { id: 1, boundsInRoot: { left: 0, top: 0, right: 100, bottom: 50 }, text: "Title", role: "Text" },
      {
        id: 2,
        boundsInRoot: { left: 0, top: 60, right: 100, bottom: 110 },
        text: "Connect Device",
        contentDescription: "Launch scrcpy",
        role: "Button",
        clickable: true,
      },
      {
        id: 3,
        boundsInRoot: { left: 0, top: 120, right: 100, bottom: 170 },
        text: "Tailscale",
        role: "Switch",
        stateDescription: "Enabled",
      },
      {
        id: 4,
        boundsInRoot: { left: 0, top: 180, right: 100, bottom: 230 },
        text: "Disabled Button",
        role: "Button",
        clickable: false,
      },
      {
        id: 5,
        boundsInRoot: { left: 0, top: 240, right: 100, bottom: 290 },
        text: "Settings Tab",
        role: "Tab",
      },
    ],
  },
};

test("evaluates clickability with interactive role fallback when clickable is omitted", () => {
  assert.equal(isNodeClickable({ clickable: true, role: "Text" }), true);
  assert.equal(isNodeClickable({ clickable: false, role: "Button" }), false);
  assert.equal(isNodeClickable({ role: "Button" }), true);
  assert.equal(isNodeClickable({ role: "Tab" }), true);
  assert.equal(isNodeClickable({ role: "Checkbox" }), true);
  assert.equal(isNodeClickable({ role: "Switch" }), true);
  assert.equal(isNodeClickable({ role: "RadioButton" }), true);
  assert.equal(isNodeClickable({ role: "Text" }), false);
});

test("filters semantics nodes by query, clickableOnly, and maxNodes", () => {
  const clickable = filterSemanticsPayload(samplePayload, { clickableOnly: true });
  assert.equal(clickable.available, true);
  assert.equal(clickable.totalNodeCount, 5);
  assert.equal(clickable.matchedNodeCount, 3);
  assert.deepEqual(
    clickable.nodes.map((node) => node.id),
    [2, 3, 5],
  );

  const byDescription = filterSemanticsPayload(samplePayload, { query: "SCRCPY" });
  assert.deepEqual(
    byDescription.nodes.map((node) => node.id),
    [2],
  );

  const byState = filterSemanticsPayload(samplePayload, { query: "enabled" });
  assert.deepEqual(
    byState.nodes.map((node) => node.id),
    [3],
  );

  const truncated = filterSemanticsPayload(samplePayload, { maxNodes: 2 });
  assert.equal(truncated.totalNodeCount, 5);
  assert.equal(truncated.matchedNodeCount, 5);
  assert.equal(truncated.returnedNodeCount, 2);
  assert.equal(truncated.truncated, true);
});

test("handles unavailable semantics tree gracefully", () => {
  const result = filterSemanticsPayload({ schemaVersion: 1, generatedAtEpochMs: 123, available: false });
  assert.deepEqual(result, {
    schemaVersion: 1,
    generatedAtEpochMs: 123,
    available: false,
    totalNodeCount: 0,
    matchedNodeCount: 0,
    returnedNodeCount: 0,
    truncated: false,
    nodes: [],
  });
});
