const HUBSPOT_API_BASE_URL = "https://api.hubapi.com";

export type RecapEligibility =
  | { status: "allowed" }
  | { status: "denied" }
  | { status: "unavailable" };

function hubSpotAccessToken(): string | null {
  const token = process.env.HUBSPOT_PRIVATE_APP_TOKEN?.trim();
  return token || null;
}

function eligibilityProperty(): string {
  return process.env.HUBSPOT_RECAP_ACCESS_PROPERTY?.trim() || "odyssey_recap_access";
}

function eligibleValues(): Set<string> {
  return new Set(
    (process.env.HUBSPOT_RECAP_ACCESS_VALUES || "true")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Contacts and access eligibility live in HubSpot. This function deliberately
 * fails closed: a missing token, network failure, or unexpected HubSpot result
 * must never turn into recap access.
 */
export async function getRecapEligibility(email: string): Promise<RecapEligibility> {
  const accessToken = hubSpotAccessToken();
  if (!accessToken) return { status: "unavailable" };

  const property = eligibilityProperty();
  const url = new URL(`${HUBSPOT_API_BASE_URL}/crm/v3/objects/contacts/${encodeURIComponent(email)}`);
  url.searchParams.set("idProperty", "email");
  url.searchParams.set("properties", property);

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (response.status === 404) return { status: "denied" };
    if (!response.ok) {
      console.error("HubSpot recap eligibility lookup failed:", response.status);
      return { status: "unavailable" };
    }

    const contact = (await response.json()) as { properties?: Record<string, string | null> };
    const value = contact.properties?.[property]?.trim().toLowerCase();
    return value && eligibleValues().has(value) ? { status: "allowed" } : { status: "denied" };
  } catch (error) {
    console.error("HubSpot recap eligibility lookup failed:", error);
    return { status: "unavailable" };
  }
}

export function isHubSpotRecapAccessConfigured(): boolean {
  return Boolean(hubSpotAccessToken());
}
