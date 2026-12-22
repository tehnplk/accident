// Sends clearly fake patients (hoscode 00000) to the patient API, as a hospital client would.
// Usage: node scripts/send-mock.mjs [count=5] [first number=1]
// Sending the same number again on the same day overwrites that patient.
// ACCIDENT_API_URL overrides the target, which is production by default.
import { readFileSync } from "node:fs";

const url = process.env.ACCIDENT_API_URL ?? "https://accident.plkhealth.go.th/api/patient";
const token = readFileSync(new URL("../accident-send-token.txt", import.meta.url), "utf8").trim();
const count = Number(process.argv[2] ?? 5);
const first = Number(process.argv[3] ?? 1);
if (!Number.isInteger(count) || !Number.isInteger(first) || count < 1 || count > 100 || first < 1) {
  console.error("Usage: node scripts/send-mock.mjs [count 1-100] [first number]");
  process.exit(1);
}

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
const external = [
  "V2849-Motorcycle rider injured in noncollision transport accident",
  "V4359-Car occupant injured in collision with car",
  "V0319-Pedestrian injured in collision with car",
];
const statuses = ["กลับบ้าน", "รับไว้รักษา", "ส่งต่อ"];

let sent = 0;
for (let i = first; i < first + count; i++) {
  const n = String(i).padStart(2, "0");
  const extDx = external[i % external.length];
  const patient = {
    hoscode: "00000",
    hosname: "โรงพยาบาลทดสอบ",
    hn: `TEST${n}`,
    cid: String(i).padStart(13, "0"),
    patient_name: `ทดสอบ${n} ข้อมูลสมมติ`,
    vn: `TEST${today.slice(2).replaceAll("-", "")}${n}`,
    visit_date: today,
    visit_time: `08:${String(i % 60).padStart(2, "0")}:00`,
    sex: i % 2 ? "ชาย" : "หญิง",
    age: 15 + (i % 60),
    house_no: null,
    moo: null,
    road: null,
    tumbon: "ในเมือง",
    amphoe: "เมืองพิษณุโลก",
    changwat: "พิษณุโลก",
    cc: "cc: ข้อมูลทดสอบระบบ",
    triage: "Urgent",
    status: statuses[i % statuses.length],
    pdx: "S910-Open wound of ankle",
    ext_dx: extDx,
    dx_list: `S910 | ${extDx.split("-")[0]}`,
    source: "auto",
    alcohol: i % 3 === 0 ? 1 : 0,
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patient),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await res.json().catch(() => ({}));
    console.log(patient.patient_name, res.status, data.row ? `id=${data.row.id}` : (data.message ?? ""));
    if (res.status === 201) sent++;
    if (res.status === 401) break; // Wrong or expired token: every other row would fail too.
  } catch (error) {
    console.log(patient.patient_name, "ERROR", error.message);
  }
}

console.log(`ส่งสำเร็จ ${sent}/${count}`);
if (sent < count) process.exitCode = 1;
