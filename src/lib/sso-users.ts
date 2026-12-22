import "server-only";

import { dbQuery } from "@/lib/db";

export type SsoUserStatus = "pending" | "approved" | "blocked";

export type SsoUser = {
  sub: string;
  full_name: string;
  org_code: string;
  org_name: string;
  job_position: string;
  status: SsoUserStatus;
  is_super: boolean;
};

/** Provincial health office. Only its staff can be super users; the table has the same CHECK. */
export const SUPER_USER_ORG_CODE = "00051";

/** Claims from the SSO userinfo endpoint. Everything except sub can be null. */
export type SsoClaims = Partial<
  Record<"prename" | "fname" | "lname" | "org_code" | "org_name" | "job_position", string | null>
> & { sub?: string | null };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Creates the user as pending, or refreshes their details.
 * The organisation decides which patients can be edited and can be self-declared at the SSO,
 * so an approved user who changes it needs approval again, and a super user stops being one.
 */
export async function recordSsoLogin(claims: SsoClaims) {
  const sub = text(claims.sub);
  if (!sub) throw new Error("SSO returned no sub");

  const fullName = `${text(claims.prename)}${text(claims.fname)} ${text(claims.lname)}`.trim();
  await dbQuery(
    `INSERT INTO public.sso_users AS u (sub, full_name, org_code, org_name, job_position)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (sub) DO UPDATE SET
       full_name     = EXCLUDED.full_name,
       org_code      = EXCLUDED.org_code,
       org_name      = EXCLUDED.org_name,
       job_position  = EXCLUDED.job_position,
       last_login_at = now(),
       is_super      = u.is_super AND u.org_code = EXCLUDED.org_code,
       status        = CASE
         WHEN u.status = 'approved' AND u.org_code <> EXCLUDED.org_code THEN 'pending'
         ELSE u.status
       END`,
    [sub, fullName, text(claims.org_code), text(claims.org_name), text(claims.job_position)],
  );
  return sub;
}

export async function loadSsoUser(sub: string) {
  const result = await dbQuery<SsoUser>(
    `SELECT sub, full_name, org_code, org_name, job_position, status, is_super
     FROM public.sso_users
     WHERE sub = $1`,
    [sub],
  );
  return result.rows[0] ?? null;
}
