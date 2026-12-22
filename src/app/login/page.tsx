import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signIn, signOut } from "@/authConfig";
import { thaiFont } from "@/lib/thai-font";

export const dynamic = "force-dynamic";

const BUTTON =
  "w-full cursor-pointer rounded-lg px-6 py-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b64be]";

async function signInWithSso() {
  "use server";
  await signIn("plkhealth", { redirectTo: "/patient" });
}

async function signOutHere() {
  "use server";
  await signOut({ redirectTo: "/login" });
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const user = (await auth())?.user;
  if (user?.status === "approved") redirect("/patient");

  return (
    <main
      className={`${thaiFont.className} flex min-h-screen items-center justify-center bg-[#e8f0fa] p-4 text-base leading-7 text-slate-800`}
    >
      <div className="w-full max-w-md rounded-xl bg-white p-6 text-center sm:p-8">
        <Image src="/logo.png" alt="" width={64} height={64} className="mx-auto h-16 w-16" />
        <h1 className="mt-4 text-2xl font-bold text-[#0f4a96]">ระบบข้อมูลอุบัติเหตุ</h1>

        {user?.status ? (
          <>
            <div className="mt-5 rounded-lg bg-[#fff1cc] px-4 py-3">
              <p className="font-bold text-slate-900">
                {user.status === "blocked" ? "บัญชีนี้ถูกระงับการใช้งาน" : "รอผู้ดูแลระบบอนุมัติ"}
              </p>
              <p>{user.name || "ไม่ระบุชื่อ"}</p>
            </div>
            <p className="mt-4">
              {user.status === "blocked"
                ? "หากต้องการใช้งาน กรุณาติดต่อ สสจ.พิษณุโลก"
                : "ส่งคำขอแล้ว เมื่อได้รับอนุมัติให้กดตรวจสอบอีกครั้ง"}
            </p>
            <div className="mt-6 grid gap-3">
              {user.status === "pending" ? (
                <a href="/login" className={`${BUTTON} bg-[#1b64be] text-white hover:bg-[#0f4a96]`}>
                  ตรวจสอบอีกครั้ง
                </a>
              ) : null}
              <form action={signOutHere}>
                <button type="submit" className={`${BUTTON} bg-[#e8f0fa] text-[#0f4a96] hover:bg-[#d3e3f7]`}>
                  ออกจากระบบ
                </button>
              </form>
            </div>
          </>
        ) : (
          <>
            {error ? (
              <p role="alert" className="mt-5 rounded-lg bg-[#fff1cc] px-4 py-3 text-slate-900">
                เข้าสู่ระบบไม่สำเร็จ หรือบัญชีนี้ไม่มีสิทธิ์ใช้ระบบนี้ใน SSO กรุณาลองใหม่
              </p>
            ) : null}
            <form action={signInWithSso} className="mt-6">
              <button type="submit" className={`${BUTTON} bg-[#1b64be] text-white hover:bg-[#0f4a96]`}>
                เข้าสู่ระบบ
              </button>
            </form>
            <p className="mt-4 text-sm">รพ. ในสังกัด สสจ.พิษณุโลก เข้าใช้ได้ทันที หน่วยงานอื่นต้องรอผู้ดูแลระบบอนุมัติ</p>
          </>
        )}

        <Link href="/" className="mt-6 inline-block font-medium text-[#1b64be] underline underline-offset-4">
          กลับหน้า Dashboard
        </Link>
      </div>
    </main>
  );
}
