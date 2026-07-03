// ============================================================
// Live 数据采集层：Polygon.io + Tushare + Unusual Whales
// - 15 分钟内存 + 磁盘缓存（对应规格"每 15 分钟一次"定时采集）
// - 逐符号回退：某符号拉取失败时自动使用 demo 合成数据
// ============================================================
import fs from "fs";
import path from "path";
import type { OHLCVBar } from "@/src/types";

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 分钟
const CACHE_FILE = path.join(process.cwd(), ".cache", "market-data.json");
const CONCURRENCY = 6;

/**
 * 宏观符号 → Polygon 可用代理映射
 * 期货/指数在股票套餐不可用，使用 ETF/外汇代理：
 *  SR3(SOFR期货)→BIL, ZQ1(FedFunds)→SHY, ZT1(2Y)→SCHO,
 *  ZN1(10Y)→IEF, ZB1(30Y)→TLT, DXY→UUP, VIX→VIXY,
 *  USDCNH/USDJPY→Polygon 外汇, VVIX/MOVE→无代理（保持合成数据）
 */
const SYMBOL_MAP: Record<string, string | null> = {
  SR3: "BIL", ZQ1: "SHY", ZT1: "SCHO", ZN1: "IEF", ZB1: "TLT",
  DXY: "UUP", VIX: "VIXY",
  USDCNH: "C:USDCNH", USDJPY: "C:USDJPY",
  VVIX: null, MOVE: null, // 无 ETF 代理，回退合成数据
};

export const isLive = () =>
  process.env.DATA_MODE === "live" &&
  !!(process.env.POLYGON_STOCK_API_KEY || process.env.POLYGON_API_KEY);

const stockKey = () => process.env.POLYGON_STOCK_API_KEY || process.env.POLYGON_API_KEY || "";
const optionsKey = () => process.env.POLYGON_OPTIONS_API_KEY || stockKey();
const uwKey = () => process.env.UNUSUAL_WHALES_API_KEY || "";
const tushareToken = () => process.env.TUSHARE_TOKEN || "";

// ---------------- 缓存 ----------------
interface CacheShape {
  loadedAt: number;
  series: Record<string, OHLCVBar[]>;
  cnFlows: Record<string, number>; // ts_code -> 近5日主力净流入(万元)
  uw: { gex: number | null; flowByTicker: Record<string, { premium: number; isCall: boolean }[]> };
}

let mem: CacheShape | null = null;
let inflight: Promise<void> | null = null;

function loadDisk(): CacheShape | null {
  try {
    const raw = fs.readFileSync(CACHE_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveDisk(c: CacheShape) {
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(c));
  } catch { /* 磁盘缓存失败不影响运行 */ }
}

// ---------------- Polygon ----------------
async function polygonDaily(ticker: string, apiKey: string, days = 380): Promise<OHLCVBar[] | null> {
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - days * 86400e3 * 1.6).toISOString().slice(0, 10);
  const url = `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(ticker)}/range/1/day/${from}/${to}?adjusted=true&sort=asc&limit=5000&apiKey=${apiKey}`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json();
    const results = json.results;
    if (!Array.isArray(results) || results.length < 30) return null;
    return results.map((r: any) => ({
      date: new Date(r.t).toISOString().slice(0, 10),
      open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v ?? 0,
    }));
  } catch {
    return null;
  }
}

/** Polygon 期权链：取最近到期 ATM 合约的 IV 与中间价（用于信号卡真实权利金估算） */
export async function polygonAtmOption(ticker: string, spot: number): Promise<{ iv: number; mid: number; strike: number; expiry: string } | null> {
  if (!isLive()) return null;
  const url = `https://api.polygon.io/v3/snapshot/options/${ticker}?strike_price.gte=${(spot * 0.97).toFixed(0)}&strike_price.lte=${(spot * 1.03).toFixed(0)}&contract_type=call&limit=20&sort=expiration_date&apiKey=${optionsKey()}`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json();
    const list = (json.results ?? []).filter((r: any) => r.implied_volatility > 0);
    if (list.length === 0) return null;
    // 最近到期、最接近 ATM
    list.sort((a: any, b: any) =>
      a.details.expiration_date.localeCompare(b.details.expiration_date) ||
      Math.abs(a.details.strike_price - spot) - Math.abs(b.details.strike_price - spot));
    const c = list[0];
    const mid = c.last_quote ? (c.last_quote.bid + c.last_quote.ask) / 2 : c.day?.close ?? 0;
    return {
      iv: c.implied_volatility,
      mid,
      strike: c.details.strike_price,
      expiry: c.details.expiration_date,
    };
  } catch {
    return null;
  }
}

// ---------------- Tushare ----------------
async function tushare(apiName: string, params: Record<string, string>, fields = ""): Promise<any[][] | null> {
  if (!tushareToken()) return null;
  try {
    const res = await fetch("http://api.tushare.pro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_name: apiName, token: tushareToken(), params, fields }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json.code !== 0) return null;
    return json.data?.items ?? null;
  } catch {
    return null;
  }
}

async function tushareDaily(tsCode: string): Promise<OHLCVBar[] | null> {
  const end = new Date();
  const start = new Date(Date.now() - 600 * 86400e3);
  const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const items = await tushare("daily",
    { ts_code: tsCode, start_date: fmt(start), end_date: fmt(end) },
    "trade_date,open,high,low,close,vol");
  if (!items || items.length < 30) return null;
  return items
    .map((r) => ({
      date: `${String(r[0]).slice(0, 4)}-${String(r[0]).slice(4, 6)}-${String(r[0]).slice(6, 8)}`,
      open: r[1], high: r[2], low: r[3], close: r[4], volume: (r[5] ?? 0) * 100, // vol 单位:手
    }))
    .reverse();
}

/** A股主力净流入（近5日合计，万元） */
async function tushareMoneyflow(tsCode: string): Promise<number | null> {
  const end = new Date();
  const start = new Date(Date.now() - 12 * 86400e3);
  const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const items = await tushare("moneyflow",
    { ts_code: tsCode, start_date: fmt(start), end_date: fmt(end) },
    "trade_date,net_mf_amount");
  if (!items) return null;
  return items.slice(0, 5).reduce((sum, r) => sum + (r[1] ?? 0), 0);
}

// ---------------- Unusual Whales ----------------
async function uwFetch(pathName: string): Promise<any | null> {
  if (!uwKey()) return null;
  try {
    const res = await fetch(`https://api.unusualwhales.com${pathName}`, {
      headers: {
        Authorization: `Bearer ${uwKey()}`,
        "UW-CLIENT-API-ID": "100001",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json.code === "authentication_required") return null;
    return json;
  } catch {
    return null;
  }
}

/** SPY Spot GEX（Dealer Net Gamma 代理，单位换算为十亿美元） */
async function uwSpyGex(): Promise<number | null> {
  const json = await uwFetch("/api/stock/SPY/spot-exposures/strike");
  const data = json?.data;
  if (!Array.isArray(data) || data.length === 0) return null;
  let net = 0;
  for (const row of data) {
    const call = parseFloat(row.call_gamma_oi ?? row.call_gamma ?? 0) || 0;
    const put = parseFloat(row.put_gamma_oi ?? row.put_gamma ?? 0) || 0;
    net += call + put; // UW put gamma 已带符号
  }
  return net / 1e9;
}

/** 期权异动 Flow Alerts（全市场一次拉取，按 ticker 归组） */
async function uwFlowAlerts(): Promise<Record<string, { premium: number; isCall: boolean }[]> | null> {
  const json = await uwFetch("/api/option-trades/flow-alerts?limit=200&min_premium=100000");
  const data = json?.data;
  if (!Array.isArray(data)) return null;
  const byTicker: Record<string, { premium: number; isCall: boolean }[]> = {};
  for (const a of data) {
    const t = a.ticker ?? a.ticker_symbol;
    if (!t) continue;
    (byTicker[t] ??= []).push({
      premium: parseFloat(a.total_premium ?? a.premium ?? 0) || 0,
      isCall: (a.type ?? a.option_type ?? "").toLowerCase().includes("call"),
    });
  }
  return byTicker;
}

// ---------------- 主刷新流程 ----------------
async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  }));
  return out;
}

async function refresh(usSymbols: string[], cnCodes: string[]): Promise<void> {
  const key = stockKey();
  const series: Record<string, OHLCVBar[]> = {};

  // 美股/宏观代理
  const tasks = usSymbols.map((sym) => ({ sym, polygonTicker: SYMBOL_MAP[sym] === undefined ? sym : SYMBOL_MAP[sym] }));
  await mapLimit(tasks, CONCURRENCY, async ({ sym, polygonTicker }) => {
    if (!polygonTicker) return; // 无代理 → 保持合成数据
    const bars = await polygonDaily(polygonTicker, key);
    if (bars) series[sym] = bars;
  });

  // A股
  const cnFlows: Record<string, number> = {};
  await mapLimit(cnCodes, 2, async (code) => {
    const bars = await tushareDaily(code);
    if (bars) series[code] = bars;
    const flow = await tushareMoneyflow(code);
    if (flow !== null) cnFlows[code] = flow;
  });

  // Unusual Whales（token 无效时优雅回退）
  const [gex, flow] = await Promise.all([uwSpyGex(), uwFlowAlerts()]);

  mem = {
    loadedAt: Date.now(),
    series,
    cnFlows,
    uw: { gex, flowByTicker: flow ?? {} },
  };
  saveDisk(mem);
}

/**
 * 确保 live 数据就绪（页面/API 入口调用一次）。
 * 缓存 15 分钟；刷新失败保留旧缓存或回退 demo。
 */
export async function ensureLiveData(usSymbols: string[], cnCodes: string[]): Promise<void> {
  if (!isLive()) return;
  if (!mem) mem = loadDisk();
  if (mem && Date.now() - mem.loadedAt < CACHE_TTL_MS) return;
  if (!inflight) {
    inflight = refresh(usSymbols, cnCodes).finally(() => { inflight = null; });
  }
  // 有旧缓存时不阻塞（后台刷新），无缓存时等待首拉
  if (!mem) await inflight;
  else inflight.catch(() => {});
}

export function liveSeries(symbol: string): OHLCVBar[] | null {
  return mem?.series[symbol] ?? null;
}

export function liveCnFlow(tsCode: string): number | null {
  return mem?.cnFlows[tsCode] ?? null;
}

export function liveGex(): number | null {
  return mem?.uw.gex ?? null;
}

export function liveFlowAlerts(ticker: string): { premium: number; isCall: boolean }[] | null {
  const f = mem?.uw.flowByTicker[ticker];
  return f && f.length > 0 ? f : null;
}

export function liveStatus(): { mode: string; loadedAt: string | null; liveSymbols: number; uwActive: boolean } {
  return {
    mode: isLive() ? "live" : "demo",
    loadedAt: mem ? new Date(mem.loadedAt).toISOString() : null,
    liveSymbols: mem ? Object.keys(mem.series).length : 0,
    uwActive: !!mem?.uw.gex || Object.keys(mem?.uw.flowByTicker ?? {}).length > 0,
  };
}
