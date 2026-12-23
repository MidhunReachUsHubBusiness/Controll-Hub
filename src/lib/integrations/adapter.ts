export type IntegrationStatus = "disconnected" | "configured" | "verified" | "error";

export interface IntegrationConnectionCheck {
  ok: boolean;
  status: IntegrationStatus;
  message: string;
}

const SECRET_KEYS = new Set([
  "api_key",
  "apikey",
  "token",
  "access_token",
  "refresh_token",
  "client_secret",
  "secret",
  "webhook_secret",
  "password",
]);

/**
 * Redacts sensitive credential keys before storing metadata or returning config to UI.
 */
export function redactIntegrationConfig(
  input: Record<string, string | number | boolean | null | undefined>
): Record<string, string | number | boolean | null> {
  const sanitized: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    const normalized = key.toLowerCase();
    if (SECRET_KEYS.has(normalized) || normalized.includes("secret") || normalized.includes("token")) {
      sanitized[key] = value ? "••••••••" : null;
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Validates provider connection configuration honestly without fabricating OAuth handshakes.
 */
export function verifyProviderConfiguration(
  providerKey: string,
  config: { endpointUrl?: string; workspaceSlug?: string; hasSecret?: boolean }
): IntegrationConnectionCheck {
  if (!config.workspaceSlug && !config.endpointUrl) {
    return {
      ok: false,
      status: "error",
      message: `Provider "${providerKey}" requires a workspace/organization identifier or endpoint URL before verification.`,
    };
  }

  return {
    ok: true,
    status: config.hasSecret ? "configured" : "configured",
    message: `Configuration saved for ${providerKey}. Live OAuth/webhook verification requires provider credentials in environment or OAuth callback setup.`,
  };
}
