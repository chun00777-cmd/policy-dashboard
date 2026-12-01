import { getDeployStore, getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

interface FundDef {
  code: string;
  name: string;
  currency: "TWD" | "USD";
  source: "MoneyDJ" | "投信投顧公會";
  kind: "moneydj-offshore" | "moneydj-domestic" | "sitca";
  source_id: string;
  source_url: string;
}

interface NavQuote {
  code: string;
  name: string;
  currency: string;
  nav_date: string;
  nav: number;
  source: string;
  source_id: string;
  source_url: string;
  fetched_at: string;
}

interface RunError {
  code: string;
  error: string;
}

interface DailyFeed {
  version: number;
  quotes: NavQuote[];
  registered: Record<string, string>;
  runs: {
    domestic: { attempted_at: string; errors: RunError[]; received: number };
    offshore: { attempted_at: string; errors: RunError[]; received: number };
  };
  last_attempt: string;
}

const SITCA_URL = "https://www.sitca.org.tw/ROC/Industry/IN2106.aspx?pid=IN2213_02";
const BLOB_KEY = "daily-nav-feed-v1";
const CACHE_TTL_MS = 15 * 60 * 1000;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const FUND_CATALOG: FundDef[] = [
  {
    code: "AB031",
    name: "聯博－美國成長基金 AP（總報酬月配）級別美元",
    currency: "USD",
    source: "MoneyDJ",
    kind: "moneydj-offshore",
    source_id: "albt8",
    source_url: "https://www.moneydj.com/funddj/yp/yp011001.djhtm?a=albt8",
  },
  {
    code: "AZ006",
    name: "安聯台灣科技基金",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T3604Y",
    source_url: SITCA_URL,
  },
  {
    code: "FH002",
    name: "復華全球物聯網科技基金－新臺幣",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T2294A",
    source_url: SITCA_URL,
  },
  {
    code: "FH004",
    name: "復華亞太神龍科技基金－新臺幣",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T2298A",
    source_url: SITCA_URL,
  },
  {
    code: "JF048",
    name: "摩根南韓基金－摩根南韓（美元）（累計）",
    currency: "USD",
    source: "MoneyDJ",
    kind: "moneydj-offshore",
    source_id: "jfz11",
    source_url: "https://www.moneydj.com/funddj/yp/yp011001.djhtm?a=jfz11",
  },
  {
    code: "NZ001",
    name: "野村優質基金－累積類型新臺幣計價",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T3201Y",
    source_url: SITCA_URL,
  },
  {
    code: "NZ011",
    name: "野村中小基金－累積類型",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T3207Y",
    source_url: SITCA_URL,
  },
  {
    code: "TF6S",
    name: "聯博－美國成長基金 AP（總報酬月配）級別美元",
    currency: "USD",
    source: "MoneyDJ",
    kind: "moneydj-offshore",
    source_id: "albt8",
    source_url: "https://www.moneydj.com/funddj/yp/yp011001.djhtm?a=albt8",
  },
  {
    code: "TFCN",
    name: "景順潛力基金累積型新台幣",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T0601Y",
    source_url: SITCA_URL,
  },
  {
    code: "TFD8",
    name: "瀚亞美國高科技基金A類型-新臺幣",
    currency: "TWD",
    source: "MoneyDJ",
    kind: "moneydj-domestic",
    source_id: "ACCP16",
    source_url: "https://www.moneydj.com/funddj/ya/yp010000.djhtm?a=ACCP16",
  },
  {
    code: "TFGQ",
    name: "野村中小基金－累積類型",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T3207Y",
    source_url: SITCA_URL,
  },
  {
    code: "TFMS",
    name: "施羅德台灣樂活中小基金-A類型",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T4209Y",
    source_url: SITCA_URL,
  },
  {
    code: "TFU6",
    name: "聯博－美國成長基金 AP（總報酬月配）級別美元",
    currency: "USD",
    source: "MoneyDJ",
    kind: "moneydj-offshore",
    source_id: "albt8",
    source_url: "https://www.moneydj.com/funddj/yp/yp011001.djhtm?a=albt8",
  },
  {
    code: "UP003",
    name: "統一奔騰基金",
    currency: "TWD",
    source: "投信投顧公會",
    kind: "sitca",
    source_id: "T0910Y",
    source_url: SITCA_URL,
  },
  {
    code: "USDEQ4020",
    name: "貝萊德全球智慧數據股票入息基金A6美元（穩定配息）",
    currency: "USD",
    source: "MoneyDJ",
    kind: "moneydj-offshore",
    source_id: "shzt9",
    source_url: "https://www.moneydj.com/funddj/yp/yp011001.djhtm?a=shzt9",
  },
  {
    code: "USDEQ5220",
    name: "安聯收益成長基金-AMg7月收總收益類股（美元）",
    currency: "USD",
    source: "MoneyDJ",
    kind: "moneydj-offshore",
    source_id: "tlzf9",
    source_url: "https://www.moneydj.com/funddj/yp/yp011001.djhtm?a=tlzf9",
  },
  {
    code: "USDEQ6330",
    name: "聯博－美國成長基金 AP（總報酬月配）級別美元",
    currency: "USD",
    source: "MoneyDJ",
    kind: "moneydj-offshore",
    source_id: "albt8",
    source_url: "https://www.moneydj.com/funddj/yp/yp011001.djhtm?a=albt8",
  },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function taipeiNowIso(): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(new Date())
    .replace(" ", "T");
  return `${parts}+08:00`;
}

function taipeiDateShift(daysBack: number): string {
  const d = new Date(Date.now() - daysBack * 86400_000);
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function recentTaipeiWeekdays(count: number): string[] {
  const dates: string[] = [];
  for (let i = 0; dates.length < count && i < 14; i++) {
    const iso = taipeiDateShift(i);
    const day = new Date(`${iso}T12:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) dates.push(iso);
  }
  return dates;
}

function openNavStore(context: Context) {
  if (context.deploy?.context === "production") {
    return getStore({ name: "policy-dashboard-nav-prod", consistency: "strong" });
  }
  return getDeployStore({ name: "policy-dashboard-nav-preview", consistency: "strong" });
}

async function fetchMoneyDjOffshore(sourceId: string): Promise<{ nav_date: string; nav: number }> {
  const from = taipeiDateShift(21);
  const to = taipeiDateShift(0);
  const url = `https://www.moneydj.com/funddj/bcd/BCDNavList.djbcd?a=${encodeURIComponent(sourceId)}&B=${from}&C=${to}`;
  const res = await fetch(url, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = (await res.text()).trim();
  const [datesPart, navsPart] = text.split(/\s+/);
  if (!datesPart || !navsPart) throw new Error("來源無淨值資料");
  const dates = datesPart.split(",").filter(Boolean);
  const navs = navsPart.split(",").filter(Boolean);
  for (let i = Math.min(dates.length, navs.length) - 1; i >= 0; i--) {
    const rawDate = dates[i];
    const nav = Number(navs[i]);
    if (/^\d{8}$/.test(rawDate) && Number.isFinite(nav) && nav > 0) {
      return {
        nav_date: `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`,
        nav,
      };
    }
  }
  throw new Error("無法解析淨值與日期");
}

async function fetchMoneyDjDomestic(sourceId: string): Promise<{ nav_date: string; nav: number }> {
  const url = `https://www.moneydj.com/funddj/ya/yp010000.djhtm?a=${encodeURIComponent(sourceId)}`;
  const res = await fetch(url, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  let html = "";
  try {
    html = new TextDecoder("big5").decode(buf);
  } catch {
    html = new TextDecoder("utf-8").decode(buf);
  }
  const match = html.match(
    /<td[^>]*class=["']?t3n0c1["']?[^>]*>\s*(\d{4})\/(\d{2})\/(\d{2})\s*<\/td>\s*<td[^>]*class=["']?t3n1["']?[^>]*>\s*([0-9,.]+)\s*<\/td>/i
  );
  if (!match) throw new Error("無法解析 MoneyDJ 境內基金淨值");
  const nav = Number(match[4].replace(/,/g, ""));
  if (!Number.isFinite(nav) || nav <= 0) throw new Error("無效淨值數字");
  return { nav_date: `${match[1]}-${match[2]}-${match[3]}`, nav };
}

async function fetchSitcaQuotes(
  neededIds: Set<string>
): Promise<Map<string, { nav_date: string; nav: number }>> {
  const found = new Map<string, { nav_date: string; nav: number }>();
  if (!neededIds.size) return found;

  const initRes = await fetch(SITCA_URL, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  });
  if (!initRes.ok) throw new Error(`SITCA 初始頁 HTTP ${initRes.status}`);
  const initHtml = await initRes.text();

  const hidden = new Map<string, string>();
  for (const m of initHtml.matchAll(/<input[^>]+name="([^"]+)"[^>]*value="([^"]*)"/gi)) {
    hidden.set(m[1], m[2]);
  }
  const viewState = hidden.get("__VIEWSTATE") || "";
  const viewStateGen = hidden.get("__VIEWSTATEGENERATOR") || "";
  const eventValidation = hidden.get("__EVENTVALIDATION") || "";
  if (!viewState) throw new Error("無法取得 SITCA 查詢表單狀態");

  for (const iso of recentTaipeiWeekdays(5)) {
    if (found.size >= neededIds.size) break;
    const qDate = iso.replace(/-/g, "");
    const form = new URLSearchParams({
      __VIEWSTATE: viewState,
      __VIEWSTATEGENERATOR: viewStateGen,
      __EVENTVALIDATION: eventValidation,
      "ctl00$ContentPlaceHolder1$txtQ_Date": qDate,
      "ctl00$ContentPlaceHolder1$ddlQ_Comid": "",
      "ctl00$ContentPlaceHolder1$BtnQuery": "查詢",
    });
    const res = await fetch(SITCA_URL, {
      method: "POST",
      headers: {
        "user-agent": USER_AGENT,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) continue;
    const html = await res.text();
    if (html.length < 20_000) continue;

    for (const sid of neededIds) {
      if (found.has(sid)) continue;
      const escaped = sid.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(
        `${escaped}<\\/td>\\s*<td[^>]*>[^<]*<\\/td>\\s*<td[^>]*>[^<]*<\\/td>\\s*<td[^>]*>[^<]*<\\/td>\\s*<td[^>]*>\\s*([0-9,.]+)\\s*<\\/td>`,
        "i"
      );
      const m = html.match(re);
      if (m) {
        const nav = Number(m[1].replace(/,/g, ""));
        if (Number.isFinite(nav) && nav > 0) {
          found.set(sid, { nav_date: iso, nav });
        }
      }
    }
  }
  return found;
}

async function buildFreshFeed(previous: DailyFeed | null): Promise<DailyFeed> {
  const nowIso = taipeiNowIso();
  const prevByCode = new Map<string, NavQuote>(
    (previous?.quotes || []).map((q) => [q.code, q])
  );

  const offshoreIds = [
    ...new Set(
      FUND_CATALOG.filter((f) => f.kind === "moneydj-offshore").map((f) => f.source_id)
    ),
  ];
  const domesticMdjIds = [
    ...new Set(
      FUND_CATALOG.filter((f) => f.kind === "moneydj-domestic").map((f) => f.source_id)
    ),
  ];
  const sitcaIds = new Set(
    FUND_CATALOG.filter((f) => f.kind === "sitca").map((f) => f.source_id)
  );

  const offshoreResults = new Map<string, { nav_date: string; nav: number }>();
  const domesticMdjResults = new Map<string, { nav_date: string; nav: number }>();
  const sourceErrors = new Map<string, string>();

  const [sitcaSettled] = await Promise.all([
    fetchSitcaQuotes(sitcaIds).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      for (const sid of sitcaIds) sourceErrors.set(`sitca:${sid}`, msg);
      return new Map<string, { nav_date: string; nav: number }>();
    }),
    ...offshoreIds.map(async (sid) => {
      try {
        offshoreResults.set(sid, await fetchMoneyDjOffshore(sid));
      } catch (err) {
        sourceErrors.set(
          `moneydj-offshore:${sid}`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }),
    ...domesticMdjIds.map(async (sid) => {
      try {
        domesticMdjResults.set(sid, await fetchMoneyDjDomestic(sid));
      } catch (err) {
        sourceErrors.set(
          `moneydj-domestic:${sid}`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }),
  ]);

  const quotes: NavQuote[] = [];
  const registered: Record<string, string> = {};
  const domesticErrors: RunError[] = [];
  const offshoreErrors: RunError[] = [];
  let domesticReceived = 0;
  let offshoreReceived = 0;

  for (const def of FUND_CATALOG) {
    registered[def.code] = def.currency;
    let fresh: { nav_date: string; nav: number } | undefined;
    if (def.kind === "moneydj-offshore") fresh = offshoreResults.get(def.source_id);
    else if (def.kind === "moneydj-domestic") fresh = domesticMdjResults.get(def.source_id);
    else fresh = sitcaSettled.get(def.source_id);

    const prev = prevByCode.get(def.code);
    if (fresh) {
      if (def.kind === "moneydj-offshore") offshoreReceived++;
      else domesticReceived++;
      quotes.push({
        code: def.code,
        name: def.name,
        currency: def.currency,
        nav_date: fresh.nav_date,
        nav: fresh.nav,
        source: def.source,
        source_id: def.source_id,
        source_url: def.source_url,
        fetched_at: nowIso,
      });
    } else {
      const errMsg = sourceErrors.get(`${def.kind}:${def.source_id}`) || "查無最新公告淨值";
      if (def.kind === "moneydj-offshore") offshoreErrors.push({ code: def.code, error: errMsg });
      else domesticErrors.push({ code: def.code, error: errMsg });
      if (prev) quotes.push(prev);
    }
  }

  return {
    version: 1,
    quotes,
    registered,
    runs: {
      domestic: { attempted_at: nowIso, errors: domesticErrors, received: domesticReceived },
      offshore: { attempted_at: nowIso, errors: offshoreErrors, received: offshoreReceived },
    },
    last_attempt: nowIso,
  };
}

export default async (req: Request, context: Context): Promise<Response> => {
  const store = openNavStore(context);
  const url = new URL(req.url);
  const isRefresh = req.method === "POST" || url.pathname.endsWith("/refresh");

  let cached: DailyFeed | null = null;
  try {
    cached = (await store.get(BLOB_KEY, { type: "json", consistency: "strong" })) as DailyFeed | null;
  } catch {
    cached = null;
  }

  if (!isRefresh && cached && Array.isArray(cached.quotes) && cached.quotes.length > 0) {
    return jsonResponse({ ok: true, feed: cached, cached: true });
  }

  let force = false;
  if (req.method === "POST") {
    try {
      const body = (await req.json()) as { force?: boolean };
      force = Boolean(body?.force);
    } catch {
      force = false;
    }
  }

  if (!force && cached?.last_attempt) {
    const ageMs = Date.now() - Date.parse(cached.last_attempt);
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < CACHE_TTL_MS && cached.quotes.length > 0) {
      return jsonResponse({ ok: true, feed: cached, cached: true });
    }
  }

  try {
    const feed = await buildFreshFeed(cached);
    try {
      await store.setJSON(BLOB_KEY, feed);
    } catch {
      // Still return the live feed even if blob cache write fails transiently.
    }
    return jsonResponse({ ok: true, feed, cached: false });
  } catch (err) {
    if (cached && cached.quotes.length > 0) {
      return jsonResponse({ ok: true, feed: cached, cached: true });
    }
    const message = err instanceof Error ? err.message : "無法查詢公開淨值";
    return jsonResponse({ ok: false, error: message }, 502);
  }
};

export const config: Config = {
  path: ["/api/nav", "/api/nav/refresh"],
  method: ["GET", "POST"],
};
