const CONNECTION_PATTERNS = [
  ["adb", /ADB Race winner:/iu],
  ["video_socket", /channel=video/iu],
  ["video_socket", /video socket connected/iu],
  ["audio_socket", /audio socket connected/iu],
  ["control_socket", /control socket connected/iu],
  ["dummy_byte", /dummy byte verified/iu],
  ["session", /connection established/iu],
  ["video_decoder", /decoder started: Video/iu],
  ["audio_decoder", /decoder started: Audio/iu],
  ["video_output", /decoder output frame #1:/iu],
  ["audio_output", /first audio output:/iu],
  ["heartbeat", /ADB heartbeat detection has started/iu],
];

export function summarizeLogs(entries) {
  const byLevel = countBy(entries, (entry) => entry.level);
  const byTag = countBy(entries, (entry) => entry.tag);
  const recentIssues = entries.filter((entry) => entry.level === "W" || entry.level === "E").slice(-20);
  return {
    total: entries.length,
    firstId: entries[0]?.id ?? null,
    lastId: entries.at(-1)?.id ?? null,
    byLevel,
    byTag,
    recentIssues,
  };
}

export function buildConnectionTimeline(entries) {
  return entries.flatMap((entry) => {
    const matched = CONNECTION_PATTERNS.find(([, pattern]) => pattern.test(entry.message));
    if (!matched) return [];
    return [
      {
        id: entry.id,
        stage: matched[0],
        level: entry.level,
        tag: entry.tag,
        message: entry.message,
      },
    ];
  });
}

export function analyzeRuntime({ session, sockets, metrics, logs, tailscale, discovery }) {
  const findings = [];
  const timeline = buildConnectionTimeline(logs);
  const hasEstablishedLog = timeline.some((event) => event.stage === "session");

  appendSessionAndMediaFindings(findings, { session, sockets, metrics, logs, hasEstablishedLog });
  appendTailscaleFindings(findings, tailscale);
  appendDiscoveryFindings(findings, discovery);

  if (findings.length === 0) {
    findings.push(finding("info", "runtime_healthy", "No readiness inconsistency was detected in the current snapshot."));
  }
  return { findings, timeline };
}

function appendSessionAndMediaFindings(findings, { session, sockets, metrics, logs, hasEstablishedLog }) {
  if (!session.available) {
    findings.push(finding("warning", "client_unavailable", "No ScrcpyClient instance is registered in the app process."));
  } else if (!session.active) {
    findings.push(finding("info", "session_inactive", "No active scrcpy session is currently registered."));
  }

  if (session.active && !sockets.allRequiredSocketsConnected) {
    findings.push(
      finding(
        "warning",
        "socket_set_incomplete",
        `Only ${(sockets.connectedSockets ?? []).length} of ${sockets.expectedSocketCount ?? 0} required sockets are connected.`,
      ),
    );
  }

  if (session.active && !metrics.videoStreamReady) {
    findings.push(finding("warning", "video_stream_not_ready", "The session is active but the video stream is not ready."));
  }
  if (session.configuration?.audioEnabled && session.active && !metrics.audioStreamReady) {
    findings.push(finding("warning", "audio_stream_not_ready", "Audio is enabled but the audio stream is not ready."));
  }
  if (!session.active && hasEstablishedLog) {
    findings.push(
      finding(
        "info",
        "historical_connection_only",
        "Logs contain an established connection, but the current diagnostics snapshot has no active session.",
      ),
    );
  }
  if (logs.length === 0) {
    findings.push(
      finding("info", "live_logs_empty", "No in-memory logs are available; enable debug mode in Screen Remote for log diagnostics."),
    );
  }
}

function appendTailscaleFindings(findings, tailscale) {
  if (!tailscale || tailscale.available === false) return;
  if (tailscale.lastError) {
    findings.push(finding("warning", "tailscale_error", `Tailscale reported an error: ${tailscale.lastError}`));
  }
  if (tailscale.enabled && !tailscale.isRunning) {
    findings.push(
      finding(
        "warning",
        "tailscale_not_running",
        `Tailscale is enabled (status: ${tailscale.status ?? "unknown"}) but is not running.`,
      ),
    );
  }
  if (!tailscale.hasAuthKey && !tailscale.hasOAuthCredentials) {
    const severity = tailscale.enabled ? "warning" : "info";
    const message = tailscale.enabled
      ? "Tailscale is enabled without an auth key or OAuth credentials."
      : "Tailscale is unconfigured (disabled with no auth key or OAuth credentials).";
    findings.push(finding(severity, "tailscale_unconfigured", message));
  }
}

function appendDiscoveryFindings(findings, discovery) {
  if (!discovery || discovery.available === false) return;
  const mdns = discovery.mdns;
  if (mdns?.localNetworkPermissionRequired && !mdns.localNetworkPermissionGranted) {
    findings.push(
      finding(
        "warning",
        "mdns_local_network_permission_restricted",
        `API 37 local network permission is required for mDNS discovery but is not granted (permissionState: ${mdns.permissionState ?? "unknown"}).`,
      ),
    );
  }
}

export function summarizeTailscale(payload) {
  if (!payload) return null;
  return {
    available: true,
    enabled: Boolean(payload.enabled),
    hostname: payload.hostname ?? null,
    status: payload.status ?? "unknown",
    isRunning: Boolean(payload.isRunning),
    ipv4: payload.ipv4 ?? null,
    ipv6: payload.ipv6 ?? null,
    magicDns: payload.magicDns ?? null,
    activeForwardCount: payload.activeForwardCount ?? 0,
    hasAuthKey: Boolean(payload.hasAuthKey),
    hasOAuthCredentials: Boolean(payload.hasOAuthCredentials),
    authKeyExpiresAt: payload.authKeyExpiresAt ?? null,
    lastError: payload.lastError ?? null,
  };
}

export function summarizeDiscovery(payload) {
  if (!payload) return null;
  const connectServices = payload.mdns?.connectServices ?? [];
  const tcpServices = payload.mdns?.tcpServices ?? [];
  const usbDevices = payload.usbDevices ?? [];
  return {
    available: true,
    mdns: {
      isDiscovering: Boolean(payload.mdns?.isDiscovering),
      permissionState: payload.mdns?.permissionState ?? "unknown",
      localNetworkPermissionRequired: Boolean(payload.mdns?.localNetworkPermissionRequired),
      localNetworkPermissionGranted: Boolean(payload.mdns?.localNetworkPermissionGranted),
      connectServiceCount: connectServices.length,
      tcpServiceCount: tcpServices.length,
    },
    usbDeviceCount: usbDevices.length,
    localAdb: payload.localAdb ?? null,
  };
}

export function summarizeSessions(payload) {
  if (!payload) return null;
  const list = Array.isArray(payload.sessions) ? payload.sessions : [];
  return {
    available: true,
    totalCount: list.length,
    localDeviceCount: list.filter((item) => item.isLocalDevice).length,
    sessions: list.map((item) => ({
      id: item.id,
      name: item.name,
      isLocalDevice: Boolean(item.isLocalDevice),
      groupIds: item.groupIds ?? [],
      transports: [...new Set((item.connectionCandidates ?? []).map((candidate) => candidate.transport))],
      hasShellPassword: Boolean(item.hasShellPassword),
    })),
  };
}

export function calculateMetricRates(before, after, elapsedMs) {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    throw new Error("elapsedMs must be greater than zero");
  }
  return {
    elapsedMs,
    networkTxBitsPerSecond: byteCounterRate(before.networkTxBytes, after.networkTxBytes, elapsedMs),
    networkRxBitsPerSecond: byteCounterRate(before.networkRxBytes, after.networkRxBytes, elapsedMs),
  };
}

function byteCounterRate(before, after, elapsedMs) {
  if (!Number.isFinite(before) || !Number.isFinite(after) || after < before) return null;
  return ((after - before) * 8_000) / elapsedMs;
}

function countBy(items, keyOf) {
  return Object.fromEntries(
    [...items.reduce((counts, item) => {
      const key = keyOf(item);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return counts;
    }, new Map())].sort(([left], [right]) => left.localeCompare(right)),
  );
}

function finding(severity, code, message) {
  return { severity, code, message };
}
