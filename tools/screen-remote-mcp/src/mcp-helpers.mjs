/**
 * Purpose: Shared MCP annotations, Zod controller schema, response builders, and registration helpers.
 * Context: Used by server.mjs, tools-actions.mjs, and tools-diagnostics.mjs.
 * Exports/Usage: annotations presets, controllerSchema, toolResult, jsonResource, delay, registerProviderTool, registerRuntimeResource.
 * Prerequisites: Node.js >= 20 ESM, zod.
 */

import { z } from "zod";

export const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export const appActionAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

export const idempotentAppActionAnnotations = {
  ...appActionAnnotations,
  idempotentHint: true,
};

export const destructiveAppActionAnnotations = {
  ...appActionAnnotations,
  destructiveHint: true,
};

export const controllerSchema = {
  controllerSerial: z
    .string()
    .min(1)
    .optional()
    .describe("ADB serial of the Android device running Screen Remote; optional when exactly one device is online"),
};

export function registerProviderTool(server, diagnostics, { name, title, description, method }) {
  server.registerTool(
    name,
    {
      title,
      description,
      inputSchema: controllerSchema,
      annotations: readOnlyAnnotations,
    },
    async ({ controllerSerial }) => {
      const { controller, payload } = await diagnostics.call(method, controllerSerial);
      return toolResult({ controller, ...payload });
    },
  );
}

export function registerRuntimeResource(server, diagnostics, name, uri, description, method) {
  server.registerResource(
    name,
    uri,
    {
      title: description,
      description: `${description} using the single online Android controller.`,
      mimeType: "application/json",
    },
    async (resourceUri) => {
      const { controller, payload } = await diagnostics.call(method);
      return jsonResource(resourceUri.href, { controller, ...payload });
    },
  );
}

export function jsonResource(uri, value) {
  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

export function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function toolResult(value) {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
    structuredContent: value,
  };
}
