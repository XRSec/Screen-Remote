const APP_HOSTS = new Set(["open", "session", "setting", "adb", "diagnostics", "remote"]);
const MANAGE_SECTIONS = new Set(["device", "utility", "file", "app", "process", "port-forward", "command"]);
export const SETTINGS_DESTINATIONS = new Map([
  ["root", "settings"],
  ["about", "settings/about"],
  ["appearance", "settings/appearance"],
  ["language", "settings/language"],
  ["logs", "settings/logs"],
  ["groups", "settings/groups"],
  ["adb-keys", "settings/adb-keys"],
  ["backup", "settings/backup"],
  ["tailscale", "settings/tailscale"],
  ["local-adb", "settings/local-adb"],
  ["custom-commands", "settings/custom-commands"],
  ["feature-guide", "settings/feature-guide"],
]);
export const REMOTE_ACTIONS = new Set(["wake", "back", "home", "recents", "toggle-layout-inspector"]);
const SCREEN_ROTATION_POLICIES = new Set(["none", "local", "target"]);
const BOOLEAN_SETTINGS = new Set([
  "debugmode",
  "activitylog",
  "audiolog",
  "videolog",
  "controllog",
  "eventlog",
  "shelllog",
  "managementlog",
  "haptic",
  "performancestats",
  "autoupdate",
  "allowscreencapture",
]);
const ENUM_SETTINGS = new Map([
  ["updatechannel", new Set(["stable", "prerelease"])],
  ["theme", new Set(["system", "light", "dark"])],
  ["language", new Set(["auto", "chinese", "english"])],
]);
const BOOLEAN_VALUES = new Set(["on", "off", "true", "false", "1", "0", "yes", "no"]);
export const SCRCPY_PARAMETERS = new Set([
  "maxSize",
  "videoBitRate",
  "maxFps",
  "videoEncoder",
  "videoDecoder",
  "audio",
  "enableAudio",
  "audioBitRate",
  "audioEncoder",
  "audioDecoder",
  "gameMode",
  "compatibilityMode",
  "fullScreen",
  "useFullScreen",
  "floatingBall",
  "showFloatingBall",
  "hardwareDecoding",
  "enableHardwareDecoding",
  "screenRotationPolicy",
  "clipboard",
  "clipboardSync",
  "turnScreenOff",
  "powerOffOnClose",
  "cleanupOnDisconnect",
  "stayAwake",
  "keepDeviceAwake",
  "showTouches",
  "ignoreVideoEncoderConstraints",
  "displayId",
  "newDisplayEnabled",
  "newDisplay",
  "virtualDisplaySystemDecorations",
  "preserveVirtualDisplayContent",
  "startApp",
  "codecOptions",
  "tunnelMode",
]);
const NEW_SESSION_PARAMETERS = new Set([
  "name",
  "address",
  "color",
  "profileId",
  "useProfileDefaults",
  "backupAddresses",
  "groupIds",
  ...SCRCPY_PARAMETERS,
]);

export function buildScreenRemoteUrl({
  action,
  target,
  destination,
  remoteAction,
  text,
  parameters,
  section,
  path,
  command,
  setting,
  value,
} = {}) {
  switch (action) {
    case "sessions":
      return "screen-remote://open/sessions";
    case "settings":
      return destination ? buildSettingsPageUrl(destination) : "screen-remote://open/settings";
    case "settings_page":
      return buildSettingsPageUrl(required(destination ?? target, "destination"));
    case "new_session": {
      const normalized = normalizeParameterNames(parameters, NEW_SESSION_PARAMETERS, "new session");
      validateNewSessionAddresses(normalized);
      return `screen-remote://session/new${toQuery(normalized)}`;
    }
    case "edit_session":
      return buildEditSessionUrl(required(target, "target"));
    case "scrcpy":
      return buildScrcpyUrl(required(target, "target"), parameters);
    case "manage":
      return buildManageUrl(required(target, "target"), { section, path, command, parameters });
    case "setting":
      return buildSettingUrl(required(setting, "setting"), required(value, "value"));
    case "generate_adb_keys":
      return "screen-remote://adb/keys/generate";
    case "diagnostic_logs":
      return "screen-remote://diagnostics/logs";
    case "disconnect":
      return "screen-remote://remote/disconnect";
    case "remote_action":
      return buildRemoteActionUrl(required(remoteAction ?? value ?? target, "remoteAction"));
    case "remote_text":
      return buildRemoteTextUrl(text ?? value);
    case "reset_session":
      return buildResetSessionUrl(required(target, "target"));
    default:
      throw new Error(`Unsupported Screen Remote URL action: ${action ?? "(missing)"}`);
  }
}

export function buildSettingsPageUrl(destination) {
  const key = normalizeSettingsDestination(required(destination, "destination"));
  const route = SETTINGS_DESTINATIONS.get(key);
  if (!route) {
    throw new Error(
      `Unsupported settings destination: ${destination}; expected ${[...SETTINGS_DESTINATIONS.keys()].join(", ")}`,
    );
  }
  return `screen-remote://open/${route}`;
}

export function buildRemoteActionUrl(action) {
  const normalized = required(action, "action").toLowerCase();
  if (!REMOTE_ACTIONS.has(normalized)) {
    throw new Error(`Unsupported remote action: ${action}; expected ${[...REMOTE_ACTIONS].join(", ")}`);
  }
  return `screen-remote://remote/action/${normalized}`;
}

export function buildRemoteTextUrl(text) {
  if (text === undefined || text === null || String(text).length === 0) {
    throw new Error("text is required and must be non-empty");
  }
  return `screen-remote://remote/text?value=${encodeURIComponent(String(text))}`;
}

export function buildResetSessionUrl(target) {
  return `screen-remote://session/${encodeSegment(target)}/reset`;
}

export function buildScrcpyUrl(target, parameters = {}) {
  const normalizedParameters = normalizeParameterNames(parameters, SCRCPY_PARAMETERS, "scrcpy");
  return `screen-remote://session/${encodeSegment(target)}/scrcpy${toQuery(normalizedParameters)}`;
}

export function buildManageUrl(target, { section = "device", path, command, parameters = {} } = {}) {
  if (!MANAGE_SECTIONS.has(section)) {
    throw new Error(`Unsupported management section: ${section}`);
  }
  const allowedParameters =
    section === "file" ? new Set(["path"]) : section === "command" ? new Set(["command"]) : new Set();
  const unsupported = Object.keys(parameters).filter((key) => !allowedParameters.has(key));
  if (unsupported.length > 0) {
    throw new Error(`Unsupported parameters for ${section} management: ${unsupported.join(", ")}`);
  }
  const effectivePath = path ?? parameters.path;
  const effectiveCommand = command ?? parameters.command;
  if (effectivePath && section !== "file") {
    throw new Error("path is only supported for the file management section");
  }
  const segments = ["screen-remote://session", encodeSegment(target), "manage", section];
  if (effectivePath) {
    for (const item of String(effectivePath).split("/").filter(Boolean)) segments.push(encodeSegment(item));
  }
  const query = {};
  if (effectiveCommand !== undefined) {
    if (section !== "command") throw new Error("command is only supported for the command management section");
    query.command = effectiveCommand;
  }
  return `${segments.join("/")}${toQuery(query)}`;
}

export function buildNewSessionUrl({
  name,
  address,
  color,
  profileId,
  useProfileDefaults,
  backupAddresses,
  groupIds,
  parameters = {},
} = {}) {
  const query = normalizeParameterNames(parameters, SCRCPY_PARAMETERS, "scrcpy");
  if (name !== undefined) query.name = name;
  if (address !== undefined) query.address = validateSessionAddress(address);
  if (color !== undefined) query.color = color;
  if (profileId !== undefined) query.profileId = profileId;
  if (useProfileDefaults !== undefined) query.useProfileDefaults = useProfileDefaults ? "on" : "off";
  if (backupAddresses?.length) {
    query.backupAddresses = backupAddresses.map(validateSessionAddress).join(",");
  }
  if (groupIds?.length) query.groupIds = groupIds.join(",");
  return `screen-remote://session/new${toQuery(query)}`;
}

export function buildEditSessionUrl(target) {
  return `screen-remote://session/edit/${encodeSegment(target)}`;
}

export function buildSettingUrl(setting, value) {
  const requestedSetting = required(setting, "setting");
  const strictValue = required(value, "value");
  const strictSetting =
    [...BOOLEAN_SETTINGS, ...ENUM_SETTINGS.keys()].find(
      (candidate) => candidate.toLowerCase() === requestedSetting.toLowerCase(),
    ) ?? requestedSetting;
  if (BOOLEAN_SETTINGS.has(strictSetting)) {
    if (!BOOLEAN_VALUES.has(strictValue)) {
      throw new Error(`Invalid boolean value for ${strictSetting}: ${value}`);
    }
  } else {
    const allowed = ENUM_SETTINGS.get(strictSetting);
    if (!allowed) throw new Error(`Unsupported Screen Remote setting: ${setting}`);
    if (!allowed.has(strictValue)) {
      throw new Error(`Invalid value for ${strictSetting}: ${value}; expected ${[...allowed].join(", ")}`);
    }
  }
  return `screen-remote://setting/${encodeSegment(strictSetting)}/${encodeSegment(strictValue)}`;
}

export function parseSessionAddress(rawValue) {
  const value = String(rawValue ?? "").trim();
  if (!value) return null;
  const lower = value.toLowerCase();
  if (lower.startsWith("usb:")) {
    const serial = value.slice(4).trim();
    return serial ? { transport: "USB", host: serial, port: 0 } : null;
  }
  if (lower.startsWith("mdns:")) {
    const service = value.slice(5).trim();
    return service ? { transport: "MDNS", host: service, port: 0 } : null;
  }
  if (lower.startsWith("tcp:")) {
    const parsed = parseHostPort(value.slice(4));
    return parsed ? { transport: "TCP", host: parsed.host, port: parsed.port } : null;
  }
  if (lower.startsWith("ts:")) {
    return parseTailscaleAddress(value.slice(3));
  }
  const parsed = parseHostPort(value);
  return parsed ? { transport: "TCP", host: parsed.host, port: parsed.port } : null;
}

export function validateAppUrl(value) {
  const rawPrefix = /^screen-remote:\/\/([^/?#]+)/u.exec(value);
  if (!rawPrefix) throw new Error("URL scheme and host must use their canonical case");
  if (!APP_HOSTS.has(rawPrefix[1])) {
    throw new Error(`URL host is not an app command: ${rawPrefix[1]}`);
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid Screen Remote URL: ${value}`);
  }
  if (url.protocol !== "screen-remote:") throw new Error("URL scheme must be screen-remote");
  if (!APP_HOSTS.has(url.hostname)) throw new Error(`URL host is not an app command: ${url.hostname}`);
  if (url.username || url.password || url.hash) {
    throw new Error("Screen Remote app URLs cannot contain credentials or fragments");
  }
  return url.href;
}

function validateSessionAddress(value) {
  const trimmed = String(value ?? "").trim();
  if (!parseSessionAddress(trimmed)) {
    throw new Error(
      `Invalid Screen Remote session address: ${value}; expected <host>:<port>, tcp:<host>:<port>, usb:<serial>, mdns:<service>, or ts:<host>[:<port>]`,
    );
  }
  return trimmed;
}

function validateNewSessionAddresses(normalized) {
  if (normalized.address !== undefined) {
    normalized.address = validateSessionAddress(normalized.address);
  }
  if (normalized.backupAddresses !== undefined) {
    const parts = String(normalized.backupAddresses).split(",").map((item) => item.trim()).filter(Boolean);
    normalized.backupAddresses = parts.map(validateSessionAddress).join(",");
  }
}

function parseTailscaleAddress(rawTail) {
  const stripped = rawTail.trim();
  if (!stripped || /\s/u.test(stripped)) return null;
  const withPort = parseHostPort(stripped);
  if (withPort) {
    return { transport: "TAILSCALE", host: withPort.host, port: withPort.port };
  }
  if (stripped.startsWith("[") && !stripped.endsWith("]")) return null;
  const host = stripBrackets(stripped);
  if (!host) return null;
  if (!stripped.startsWith("[") && (host.match(/:/gu) ?? []).length === 1) return null;
  return { transport: "TAILSCALE", host, port: 5555 };
}

function parseHostPort(rawValue) {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("[")) {
    const hostEnd = trimmed.indexOf("]");
    if (hostEnd <= 1 || hostEnd + 1 >= trimmed.length || trimmed[hostEnd + 1] !== ":") return null;
    const host = trimmed.slice(1, hostEnd).trim();
    const port = parsePort(trimmed.slice(hostEnd + 2));
    return host && port ? { host, port } : null;
  }
  const separator = trimmed.lastIndexOf(":");
  if (separator <= 0 || separator === trimmed.length - 1) return null;
  const host = trimmed.slice(0, separator).trim();
  const port = parsePort(trimmed.slice(separator + 1));
  if (!host || !port || host.includes(":")) return null;
  return { host, port };
}

function parsePort(rawPort) {
  if (!/^\d+$/u.test(rawPort)) return null;
  const port = Number(rawPort);
  return Number.isInteger(port) && port >= 1 && port <= 65_535 ? port : null;
}

function stripBrackets(value) {
  return value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
}

function normalizeSettingsDestination(destination) {
  const lower = destination.toLowerCase();
  if (lower === "settings") return "root";
  if (lower.startsWith("settings/")) {
    const sub = lower.slice("settings/".length);
    return sub === "root" ? "" : sub;
  }
  return lower;
}

function toQuery(parameters = {}) {
  const entries = Object.entries(parameters).filter(([, value]) => value !== undefined && value !== null);
  if (entries.length === 0) return "";
  entries.sort(([left], [right]) => left.localeCompare(right));
  return `?${entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&")}`;
}

function encodeSegment(value) {
  return encodeURIComponent(required(value, "path value"));
}

function required(value, name) {
  const normalized = String(value ?? "").trim();
  if (!normalized) throw new Error(`${name} is required`);
  return normalized;
}

function normalizeParameterNames(parameters = {}, allowed, context) {
  const normalized = {};
  for (const [key, value] of Object.entries(parameters)) {
    const canonicalKey = [...allowed].find(
      (candidate) => candidate.toLowerCase() === key.toLowerCase(),
    );
    if (!canonicalKey) throw new Error(`Unsupported ${context} parameter: ${key}`);
    if (Object.hasOwn(normalized, canonicalKey)) {
      throw new Error(`Duplicate ${context} parameter: ${canonicalKey}`);
    }
    if (canonicalKey === "screenRotationPolicy" && !SCREEN_ROTATION_POLICIES.has(String(value))) {
      throw new Error(
        `Invalid screenRotationPolicy: ${value}; expected ${[...SCREEN_ROTATION_POLICIES].join(", ")}`,
      );
    }
    normalized[canonicalKey] = value;
  }
  return normalized;
}
