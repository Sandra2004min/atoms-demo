import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { validateHtml } from "./generator";
import { requestEnv } from "./server-env";

type ShareSnapshot = {
  name: string;
  code: string;
  data?: Record<string, string>;
};

export const MAX_SHARE_BODY_BYTES = 1_750_000;
export class SharePayloadTooLarge extends Error {}
const MAX_SHARES = 256;
const shareIdPattern = /^[a-f0-9]{32}$/;
let pendingWrite: Promise<unknown> = Promise.resolve();

export function shareDirectory(): string | undefined {
  if (requestEnv.getStore() || process.env.VERCEL === "1") return;
  return resolve(process.env.ATOMS_SHARE_DIR?.trim() || ".atoms-shares");
}

export function shareSnapshot(value: unknown): ShareSnapshot | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { name, code, data } = value as Partial<ShareSnapshot>;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 120 ||
    typeof code !== "string" ||
    code.length > 180_000
  ) return;
  if (
    data !== undefined && (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      !Object.values(data).every((entry) => typeof entry === "string") ||
      JSON.stringify(data).length > 100_000
    )
  ) return;

  const html = validateHtml(code);
  return data === undefined
    ? { name: name.trim(), code: html }
    : { name: name.trim(), code: html, data };
}

export async function readShareBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let length = 0;
  let body = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_SHARE_BODY_BYTES) {
        await reader.cancel();
        throw new SharePayloadTooLarge();
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

export function saveShare(directory: string, snapshot: ShareSnapshot): Promise<string | undefined> {
  // Serialize creation within the web server so concurrent requests respect the limit.
  const saved = pendingWrite.then(async () => {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const entries = await readdir(directory);
    if (entries.length >= MAX_SHARES) return;

    const id = crypto.randomUUID().replaceAll("-", "");
    const temp = join(directory, `${id}.tmp`);
    const handle = await open(temp, "wx", 0o600);
    try {
      try {
        await handle.writeFile(JSON.stringify(snapshot), "utf8");
      } finally {
        await handle.close();
      }
      await rename(temp, join(directory, `${id}.json`));
      return id;
    } finally {
      await rm(temp, { force: true });
    }
  });
  pendingWrite = saved.catch(() => {});
  return saved;
}

export async function loadShare(directory: string, id: string): Promise<ShareSnapshot | undefined> {
  if (!shareIdPattern.test(id)) return;
  try {
    const stored = await readFile(join(directory, `${id}.json`), "utf8");
    return JSON.parse(stored) as ShareSnapshot;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export function shareResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
