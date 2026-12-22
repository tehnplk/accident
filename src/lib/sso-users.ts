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

/** Hospitals under the provincial health office. Their staff are approved at sign-in unless blocked. */
const AUTO_APPROVED_ORG_CODES = new Set([
  "10676", // พุทธชินราช
  "11251", // ชาติตระการ
  "11252", // บางระกำ
  "11253", // บางกระทุ่ม
  "11254", // พรหมพิราม
  "11255", // วัดโบสถ์
  "11256", // วังทอง
  "11257", // เนินมะปราง
  "11455", // สมเด็จพระยุพราชนครไทย
]);

/** Claims from the SSO userinfo endpoint. Everything except sub can be null. */
export type SsoClaims = Partial<
  Record<"prename" | "fname" | "lname" | "org_code" | "org_name" | "job_position", string | null>
> & { sub?: string | null };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Creates the user, or refreshes their details. Staff of AUTO_APPROVED_ORG_CODES start approved, others pending.
 * The organisation decides which patients can be edited, so an approved user who moves elsewhere
 * needs approval again, and a super user who moves stops being one. Blocked users stay blocked.
 */
export async function recordSsoLogin(claims: SsoClaims) {
  const sub = text(claims.sub);
  if (!sub) throw new Error("SSO returned no sub");

  const fullName = `${text(claims.prename)}${text(claims.fname)} ${text(claims.lname)}`.trim();
  const orgCode = text(claims.org_code);
  await dbQuery(
    `INSERT INTO public.sso_users AS u (sub, full_name, org_code, org_name, job_position, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (sub) DO UPDATE SET
       full_name     = EXCLUDED.full_name,
       org_code      = EXCLUDED.org_code,
       org_name      = EXCLUDED.org_name,
       job_position  = EXCLUDED.job_position,
       last_login_at = now(),
       is_super      = u.is_super AND u.org_code = EXCLUDED.org_code,
       status        = CASE
         WHEN u.status <> 'blocked' AND EXCLUDED.status = 'approved' THEN 'approved'
         WHEN u.status = 'approved' AND u.org_code <> EXCLUDED.org_code THEN 'pending'
         ELSE u.status
       END`,
    [
      sub,
      fullName,
      orgCode,
      text(claims.org_name),
      text(claims.job_position),
      AUTO_APPROVED_ORG_CODES.has(orgCode) ? "approved" : "pending",
    ],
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
