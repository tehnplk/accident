// Prints a send-only token for hospitals: it can POST /api/patient but cannot read patients.
// Run on the server, in the app folder:
//   node --env-file=.env scripts/issue-send-token.mjs [last valid day, default 2027-01-31]
import { createHmac } from "node:crypto";

const lastDay = process.argv[2] ?? "2027-01-31";
const exp = Date.parse(`${lastDay}T23:59:59+07:00`) / 1000;
const secret = process.env.PATIENT_API_JWT_SECRET?.trim();
if (!secret) throw new Error("PATIENT_API_JWT_SECRET is required");
if (!(exp > Date.now() / 1000)) throw new Error(`Not a future date (YYYY-MM-DD): ${lastDay}`);

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const message = `${part({ alg: "HS256", typ: "JWT" })}.${part({ scope: "patient-send", exp })}`;
console.log(`${message}.${createHmac("sha256", secret).update(message).digest("base64url")}`);
