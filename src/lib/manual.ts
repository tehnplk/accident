import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";

/** The one source for /manual (HTML) and /manual.md. SQL comes from the same files users download. */
export function loadManual() {
  const root = process.cwd();
  return readFileSync(path.join(root, "src/app/manual/manual.md"), "utf8").replace(/\{\{([\w-]+\.sql)\}\}/g, (_, file) =>
    readFileSync(path.join(root, "public/manual", file), "utf8").trim(),
  );
}
