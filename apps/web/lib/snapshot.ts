import { z } from "zod";
import { CLIPBOARD_PREFIX } from "./agent-info";

// Manual snapshot (E1 launch): the person pastes what the one-liner put in the clipboard. Same contract as worker/app/ingest.py:
// strict objects (an unknown field is refused, so machine names, user lists and ports never get in), hash instead of name.
const MAX_INPUT = 16 * 1024;
const MAX_AGE_MS = 24 * 3600 * 1000;
const MAX_FUTURE_MS = 5 * 60 * 1000;

const nullableBool = z.boolean().nullable();
const nullableDays = z.number().int().min(0).max(36500).nullable();

const machine = z
  .object({
    os_supported: nullableBool,
    last_update_days: nullableDays,
    av_active: nullableBool,
    av_age_days: nullableDays,
    user_is_local_admin: nullableBool,
    is_laptop: nullableBool,
    bitlocker: nullableBool,
  })
  .strict();

const snapshotSchema = z
  .object({
    module: z.literal("windows"),
    collector_version: z.string().regex(/^[0-9A-Za-z.-]{1,20}$/),
    collected_at: z.string().max(40),
    device_ref: z.string().regex(/^[a-f0-9]{16,64}$/),
    summary: z.object({ machine }).strict(),
  })
  .strict();

export type ManualSnapshot = Omit<z.infer<typeof snapshotSchema>, "collected_at"> & { collected_at: string };
export type SnapshotResult = { ok: true; data: ManualSnapshot; summaryText: string } | { ok: false; error: string };

// JSON with sorted keys and no spaces: the same text as Python's json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False).
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

const INVALID: SnapshotResult = { ok: false, error: "Não reconhecemos este conteúdo. Rode o comando de novo e cole o resultado inteiro." };

// The error never repeats what was pasted.
export function parseManualSnapshot(input: string, now: Date = new Date()): SnapshotResult {
  if (typeof input !== "string" || input.length > MAX_INPUT) return INVALID;
  const text = input.trim();
  if (!text) return INVALID;

  let json = text;
  if (text.startsWith(CLIPBOARD_PREFIX)) {
    const b64 = text.slice(CLIPBOARD_PREFIX.length).replace(/\s+/g, "");
    if (!b64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) return INVALID;
    json = Buffer.from(b64, "base64").toString("utf8");
  }

  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return INVALID;
  }
  const parsed = snapshotSchema.safeParse(raw);
  if (!parsed.success) return INVALID;

  const at = Date.parse(parsed.data.collected_at);
  if (Number.isNaN(at) || at > now.getTime() + MAX_FUTURE_MS || at < now.getTime() - MAX_AGE_MS) return INVALID;

  const data: ManualSnapshot = { ...parsed.data, collected_at: new Date(at).toISOString() };
  return { ok: true, data, summaryText: canonicalJson(data.summary) };
}
