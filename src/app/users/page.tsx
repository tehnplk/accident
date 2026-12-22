import { Check } from "lucide-react";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/authConfig";
import { logActivity } from "@/lib/activity-log";
import { dbQuery } from "@/lib/db";
import { SUPER_USER_ORG_CODE, type SsoUser, type SsoUserStatus } from "@/lib/sso-users";
import { thaiFont } from "@/lib/thai-font";

export const dynamic = "force-dynamic";

type UserRow = SsoUser & { last_login: string };

const STATUS: Record<SsoUserStatus, { label: string; className: string }> = {
  pending: { label: "รออนุมัติ", className: "bg-[#fff1cc] text-slate-900" },
  approved: { label: "ใช้งานได้", className: "bg-[#d8f0df] text-[#14532d]" },
  blocked: { label: "ระงับ", className: "bg-[#fbdcdc] text-[#8a1c1c]" },
};

const CHANGES = {
  approve: "status = 'approved'",
  block: "status = 'blocked', is_super = false",
  grant_super: "status = 'approved', is_super = true",
  revoke_super: "is_super = false",
} as const;

async function requireSuperUser() {
  const user = (await auth())?.user;
  if (!user?.sub || !user.isSuper) redirect("/login");
  return { sub: user.sub, name: user.name ?? null };
}

async function changeUser(formData: FormData) {
  "use server";
  const me = await requireSuperUser();
  const sub = String(formData.get("sub") ?? "");
  const change = String(formData.get("change") ?? "");
  // Nobody changes their own row, so at least one super user always remains.
  if (!Object.hasOwn(CHANGES, change) || sub === me.sub) return;

  await dbQuery(
    `UPDATE public.sso_users
     SET ${CHANGES[change as keyof typeof CHANGES]}, decided_by = $2, decided_at = now()
     WHERE sub = $1 AND ($3 <> 'grant_super' OR org_code = $4)`,
    [sub, me.sub, change, SUPER_USER_ORG_CODE],
  );
  revalidatePath("/users");
}

function ChangeButton({ user, change, label, primary }: {
  user: UserRow;
  change: keyof typeof CHANGES;
  label: string;
  primary?: boolean;
}) {
  return (
    <button
      type="submit"
      name="change"
      value={change}
      aria-label={`${label} ${user.full_name}`}
      className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b64be] ${
        primary ? "bg-green-700 text-white hover:bg-green-800" : "bg-[#e8f0fa] text-[#0f4a96] hover:bg-[#d3e3f7]"
      }`}
    >
      {primary ? <Check size={18} aria-hidden /> : null}
      {label}
    </button>
  );
}

export default async function UsersPage() {
  const me = await requireSuperUser();
  await logActivity({ providerId: me.sub, fullName: me.name, department: null, route: "/users" });

  const { rows } = await dbQuery<UserRow>(`
    SELECT sub, full_name, org_code, org_name, job_position, status, is_super,
           to_char(last_login_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI') AS last_login
    FROM public.sso_users
    ORDER BY (status = 'pending') DESC, last_login_at DESC
  `);
  const pending = rows.filter((row) => row.status === "pending").length;

  return (
    <main className={`${thaiFont.className} min-h-screen bg-[#e8f0fa] text-base leading-7 text-slate-800`}>
      <header className="bg-[#0f4a96] text-white">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div>
            <h1 className="text-2xl font-bold">ผู้ใช้งานระบบ</h1>
            <p>
              รออนุมัติ {pending} คน จากทั้งหมด {rows.length} คน
            </p>
          </div>
          <nav className="flex flex-wrap gap-1 font-semibold">
            <Link href="/" className="rounded-lg px-4 py-2 transition-colors hover:bg-white/15">
              Dashboard
            </Link>
            <Link href="/patient" className="rounded-lg px-4 py-2 transition-colors hover:bg-white/15">
              ผู้ป่วย
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[56rem] text-left">
            <thead className="bg-[#1b64be] text-white">
              <tr>
                {["ชื่อ", "หน่วยงาน", "ตำแหน่ง", "สถานะ", "เข้าใช้ล่าสุด", "จัดการ"].map((title) => (
                  <th key={title} scope="col" className="px-4 py-3 font-semibold">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((user) => (
                <tr key={user.sub} className="border-b border-slate-200 align-top last:border-0">
                  <td className="px-4 py-3 font-semibold text-slate-900">{user.full_name || "ไม่ระบุชื่อ"}</td>
                  <td className="px-4 py-3">{[user.org_code, user.org_name].filter(Boolean).join(" ") || "-"}</td>
                  <td className="px-4 py-3">{user.job_position || "-"}</td>
                  <td className="px-4 py-3">
                    <span className={`whitespace-nowrap rounded-lg px-3 py-1 font-semibold ${STATUS[user.status].className}`}>
                      {user.is_super ? "Super user" : STATUS[user.status].label}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">{user.last_login}</td>
                  <td className="px-4 py-3">
                    {user.sub === me.sub ? (
                      "บัญชีของคุณ"
                    ) : (
                      <form action={changeUser} className="flex flex-wrap gap-2">
                        <input type="hidden" name="sub" value={user.sub} />
                        {user.status !== "approved" ? (
                          <ChangeButton user={user} change="approve" label="อนุมัติ" primary />
                        ) : user.is_super ? (
                          <ChangeButton user={user} change="revoke_super" label="ยกเลิก super user" />
                        ) : user.org_code === SUPER_USER_ORG_CODE ? (
                          <ChangeButton user={user} change="grant_super" label="ตั้งเป็น super user" />
                        ) : null}
                        {user.status !== "blocked" ? <ChangeButton user={user} change="block" label="ระงับ" /> : null}
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
