import { timingSafeEqual } from "node:crypto";
import { getDeployStore, getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

const BLOB_KEY = "policies-state-v1";
const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function checkPassword(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function openPolicyStore(context: Context) {
  if (context.deploy?.context === "production") {
    return getStore({ name: "policy-dashboard-prod", consistency: "strong" });
  }
  return getDeployStore({ name: "policy-dashboard-preview", consistency: "strong" });
}

export default async (req: Request, context: Context): Promise<Response> => {
  const expectedPassword = Netlify.env.get("SYNC_PASSWORD");
  if (!expectedPassword) {
    return jsonResponse(
      { ok: false, error: "雲端同步尚未設定密碼（請於 Netlify 設定環境變數 SYNC_PASSWORD）" },
      503
    );
  }

  const providedPassword = req.headers.get("x-sync-password");
  if (!checkPassword(providedPassword, expectedPassword)) {
    return jsonResponse(
      { ok: false, error: "同步密碼不正確或尚未輸入" },
      401
    );
  }

  const store = openPolicyStore(context);

  if (req.method === "GET") {
    try {
      const state = await store.get(BLOB_KEY, { type: "json", consistency: "strong" });
      return jsonResponse({ ok: true, state: state ?? null });
    } catch (err) {
      const message = err instanceof Error ? err.message : "讀取雲端資料失敗";
      return jsonResponse({ ok: false, error: message }, 500);
    }
  }

  if (req.method === "POST") {
    try {
      const raw = await req.text();
      if (Buffer.byteLength(raw, "utf8") > MAX_PAYLOAD_BYTES) {
        return jsonResponse({ ok: false, error: "資料超過 4 MB 上限" }, 413);
      }
      let payload: unknown;
      try {
        payload = JSON.parse(raw);
      } catch {
        return jsonResponse({ ok: false, error: "JSON 格式不正確" }, 400);
      }
      if (
        !payload ||
        typeof payload !== "object" ||
        !Array.isArray((payload as { policies?: unknown }).policies)
      ) {
        return jsonResponse({ ok: false, error: "缺少有效的 policies 陣列" }, 400);
      }
      const normalized = {
        ...(payload as Record<string, unknown>),
        saved_at: new Date().toISOString(),
      };
      await store.setJSON(BLOB_KEY, normalized);
      return jsonResponse({ ok: true, saved_at: normalized.saved_at });
    } catch (err) {
      const message = err instanceof Error ? err.message : "寫入雲端資料失敗";
      return jsonResponse({ ok: false, error: message }, 500);
    }
  }

  return jsonResponse({ ok: false, error: "不支援的 HTTP 方法" }, 405);
};

export const config: Config = {
  path: "/api/policies",
  method: ["GET", "POST"],
};
