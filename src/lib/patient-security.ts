import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";

const PATIENT_API_TOKEN_SCOPE = "patient-api";
/** Hospital tokens (scripts/issue-send-token.mjs): may POST /api/patient, nothing else. */
export const PATIENT_SEND_TOKEN_SCOPE = "patient-send";
const PATIENT_API_TOKEN_TTL_SECONDS = 60 * 60 * 12;

function getRequiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function base64UrlEncode(value: string | Buffer) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, "base64").toString("utf8");
}

function signJwtPart(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest();
}

type PatientApiJwtPayload = {
  scope: string;
  exp: number;
  /** Organisations of the signed-in user. Absent in tokens issued to other systems, which are not limited. */
  hcodes?: string[];
};

/** Staff of the provincial health office may open every patient. */
export const ALL_PATIENTS_ORG_CODE = "00051";

export function getPatientAesSecret() {
  return getRequiredEnv("PATIENT_AES_SECRET");
}

export function getPatientApiJwtSecret() {
  return getRequiredEnv("PATIENT_API_JWT_SECRET");
}

/** Token for the patient page of a signed-in user. */
export function createPatientApiToken(hcodes: string[]) {
  const secret = getPatientApiJwtSecret();
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      scope: PATIENT_API_TOKEN_SCOPE,
      exp: Math.floor(Date.now() / 1000) + PATIENT_API_TOKEN_TTL_SECONDS,
      hcodes,
    } satisfies PatientApiJwtPayload),
  );
  const message = `${header}.${payload}`;
  const signature = base64UrlEncode(signJwtPart(message, secret));
  return `${message}.${signature}`;
}

export function verifyPatientApiToken(token: string, extraScope?: string) {
  try {
    const [header, payload, signature] = token.split(".");
    if (!header || !payload || !signature) return false;

    const secret = getPatientApiJwtSecret();
    const expected = signJwtPart(`${header}.${payload}`, secret);
    const actual = Buffer.from(signature.replace(/-/g, "+").replace(/_/g, "/"), "base64");

    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return false;
    }

    const decodedPayload = JSON.parse(base64UrlDecode(payload)) as PatientApiJwtPayload;
    const { scope } = decodedPayload;
    if (!scope || (scope !== PATIENT_API_TOKEN_SCOPE && scope !== extraScope)) return false;
    if (!Number.isFinite(decodedPayload.exp) || decodedPayload.exp <= Math.floor(Date.now() / 1000)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function readPatientApiToken(request: Request) {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }

  const url = new URL(request.url);
  return url.searchParams.get("token")?.trim() ?? "";
}

export function patientApiAuthorized(request: Request, extraScope?: string) {
  const token = readPatientApiToken(request);
  return token ? verifyPatientApiToken(token, extraScope) : false;
}

/** The hospitals an already verified token is limited to, or null when it is not limited. */
export function patientTokenHospitals(request: Request) {
  const payload = JSON.parse(base64UrlDecode(readPatientApiToken(request).split(".")[1])) as PatientApiJwtPayload;
  return !payload.hcodes || payload.hcodes.includes(ALL_PATIENTS_ORG_CODE) ? null : payload.hcodes;
}

/** 403 response when the patient belongs to another hospital, otherwise null. Call after patientApiAuthorized. */
export async function denyOtherHospital(request: Request, patientId: number) {
  const hospitals = patientTokenHospitals(request);
  if (!hospitals) return null;
  const { rows } = await dbQuery<{ hoscode: string | null }>("SELECT hoscode FROM public.patient WHERE id = $1", [
    patientId,
  ]);
  if (rows.length === 0 || hospitals.includes(rows[0].hoscode ?? "")) return null;
  return NextResponse.json({ message: "เปิดได้เฉพาะผู้ป่วยของหน่วยงานตนเอง" }, { status: 403 });
}

export function patientEncryptedValueSql(valueParamIndex: number, secretParamIndex: number) {
  return `CASE
    WHEN NULLIF($${valueParamIndex}, '') IS NULL THEN NULL
    ELSE 'enc:' || encode(
      pgp_sym_encrypt($${valueParamIndex}, $${secretParamIndex}, 'cipher-algo=aes256'),
      'base64'
    )
  END`;
}

export function patientDecryptedColumnSql(
  column: "patient_name" | "cid" | "hn",
  secretParamIndex: number,
  tableAlias = "p",
) {
  return `CASE
    WHEN ${tableAlias}.${column} IS NULL OR ${tableAlias}.${column} = '' THEN NULL
    WHEN ${tableAlias}.${column} LIKE 'enc:%' THEN pgp_sym_decrypt(
      decode(substring(${tableAlias}.${column} FROM 5), 'base64'),
      $${secretParamIndex},
      'cipher-algo=aes256'
    )::text
    ELSE ${tableAlias}.${column}
  END`;
}
