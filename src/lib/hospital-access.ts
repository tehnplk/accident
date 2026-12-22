import "server-only";

type OrganizationEntry = {
  hcode?: unknown;
  hname_th?: unknown;
  position?: unknown;
  affiliation?: unknown;
};

function normalizeCode(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function parseOrganizationEntries(raw: unknown): OrganizationEntry[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item) => {
      try {
        return typeof item === "string" ? JSON.parse(item) : item;
      } catch {
        return null;
      }
    })
    .filter((item): item is OrganizationEntry => Boolean(item));
}

export function extractProfileOrganizationHcodes(profile: unknown) {
  if (!profile || typeof profile !== "object") return [];

  const record = profile as {
    hcode?: unknown;
    organizations?: unknown;
    organization?: unknown;
  };

  const directHcode = normalizeCode(record.hcode);
  const rawOrganizations = Array.isArray(record.organizations)
    ? record.organizations
    : Array.isArray(record.organization)
      ? record.organization
      : [];

  const organizationHcodes = parseOrganizationEntries(rawOrganizations)
    .map((entry) => normalizeCode(entry.hcode))
    .filter(Boolean);

  return Array.from(new Set([directHcode, ...organizationHcodes].filter(Boolean)));
}
