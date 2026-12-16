/**
 * Purpose: Filter and summarize Compose UI semantics trees returned by the Android debug diagnostics provider.
 * Context: Used by tools-diagnostics.mjs for the get_ui_semantics MCP tool.
 * Exports/Usage: isNodeClickable, filterSemanticsPayload.
 * Prerequisites: Node.js >= 20 ESM.
 */

const INTERACTIVE_ROLES = new Set(["Button", "Tab", "Checkbox", "Switch", "RadioButton"]);
const DEFAULT_MAX_NODES = 80;
const MIN_MAX_NODES = 1;
const MAX_MAX_NODES = 500;

export function isNodeClickable(node) {
  if (node?.clickable !== undefined && node?.clickable !== null) {
    return node.clickable === true;
  }
  return typeof node?.role === "string" && INTERACTIVE_ROLES.has(node.role);
}

export function filterSemanticsPayload(payload, { query, clickableOnly = false, maxNodes = DEFAULT_MAX_NODES } = {}) {
  const limit = clampMaxNodes(maxNodes);
  const schemaVersion = payload?.schemaVersion ?? 1;
  const generatedAtEpochMs = payload?.generatedAtEpochMs ?? null;
  if (!payload?.available || !payload?.tree || !Array.isArray(payload.tree.nodes)) {
    return {
      schemaVersion,
      generatedAtEpochMs,
      available: false,
      totalNodeCount: 0,
      matchedNodeCount: 0,
      returnedNodeCount: 0,
      truncated: false,
      nodes: [],
    };
  }

  const rawNodes = payload.tree.nodes;
  const normalizedQuery = typeof query === "string" ? query.trim().toLowerCase() : "";
  const matched = rawNodes.filter((node) => {
    if (clickableOnly && !isNodeClickable(node)) return false;
    if (normalizedQuery && !matchesQuery(node, normalizedQuery)) return false;
    return true;
  });
  const sliced = matched.slice(0, limit);

  return {
    schemaVersion,
    generatedAtEpochMs,
    available: true,
    totalNodeCount: payload.tree.nodeCount ?? rawNodes.length,
    matchedNodeCount: matched.length,
    returnedNodeCount: sliced.length,
    truncated: matched.length > sliced.length,
    nodes: sliced.map(toCompactNode),
  };
}

function matchesQuery(node, normalizedQuery) {
  const fields = [node?.text, node?.contentDescription, node?.stateDescription, node?.role];
  return fields.some((value) => {
    if (value === undefined || value === null) return false;
    const text = Array.isArray(value) ? value.join(" ") : String(value);
    return text.toLowerCase().includes(normalizedQuery);
  });
}

function toCompactNode(node) {
  const summary = {
    id: node.id,
    boundsInRoot: node.boundsInRoot ?? null,
  };
  if (node.text !== undefined) summary.text = node.text;
  if (node.contentDescription !== undefined) summary.contentDescription = node.contentDescription;
  if (node.role !== undefined) summary.role = node.role;
  if (node.stateDescription !== undefined) summary.stateDescription = node.stateDescription;
  if (node.disabled !== undefined) summary.disabled = node.disabled;
  if (node.selected !== undefined) summary.selected = node.selected;
  if (node.clickable !== undefined) summary.clickable = node.clickable;
  return summary;
}

function clampMaxNodes(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_MAX_NODES;
  return Math.min(MAX_MAX_NODES, Math.max(MIN_MAX_NODES, Math.trunc(parsed)));
}
