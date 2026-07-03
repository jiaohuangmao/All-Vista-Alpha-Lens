// ============================================================
// 数据采集层（Data Provider）
// - DATA_MODE=demo（默认，无密钥时）：使用确定性合成数据
// - DATA_MODE=live：调用 Polygon.io / Unusual Whales / Tushare
//   （适配器已就位，填入 .env 密钥即可切换）
// ============================================================
import type { OHLCVBar, SeriesMap } from "@/src/types";
import { mulberry32, strSeed } from "@/src/lib/indicators";

const CAL_BARS = 380; // > calcBars 350

/** 宏观代理符号集（PineScript 移植所需） */
export const MACRO_SYMBOLS = [
  "SR3", "ZQ1", "ZT1", "ZN1", "ZB1", "SHY", "BIL", "TIP", "DBC", "GLD",
  "DXY", "USDCNH", "USDJPY", "HYG", "JNK", "LQD", "VIX", "VVIX", "MOVE",
  "SPY", "QQQ",
] as const;

/** 扫描宇宙（科技主题成分 + 代表性 S&P 标的） */
export const STOCK_UNIVERSE: { ticker: string; name: string; theme?: string }[] = [
  { ticker: "NVDA", name: "NVIDIA", theme: "hw" },
  { ticker: "AVGO", name: "Broadcom", theme: "hw" },
  { ticker: "AMD", name: "AMD", theme: "hw" },
  { ticker: "ANET", name: "Arista Networks", theme: "opt" },
  { ticker: "CIEN", name: "Ciena", theme: "opt" },
  { ticker: "COHR", name: "Coherent", theme: "opt" },
  { ticker: "LITE", name: "Lumentum", theme: "opt" },
  { ticker: "AAOI", name: "Applied Optoelectronics", theme: "opt" },
  { ticker: "MU", name: "Micron", theme: "mem" },
  { ticker: "WDC", name: "Western Digital", theme: "mem" },
  { ticker: "STX", name: "Seagate", theme: "mem" },
  { ticker: "VRT", name: "Vertiv", theme: "infra" },
  { ticker: "ETN", name: "Eaton", theme: "infra" },
  { ticker: "PWR", name: "Quanta Services", theme: "infra" },
  { ticker: "CEG", name: "Constellation Energy", theme: "infra" },
  { ticker: "GEV", name: "GE Vernova", theme: "infra" },
  { ticker: "MSFT", name: "Microsoft", theme: "hyp" },
  { ticker: "AMZN", name: "Amazon", theme: "hyp" },
  { ticker: "GOOGL", name: "Alphabet", theme: "hyp" },
  { ticker: "META", name: "Meta Platforms", theme: "hyp" },
  { ticker: "CRWD", name: "CrowdStrike", theme: "cyber" },
  { ticker: "PANW", name: "Palo Alto Networks", theme: "cyber" },
  { ticker: "NOW", name: "ServiceNow", theme: "soft" },
  { ticker: "CRM", name: "Salesforce", theme: "soft" },
  { ticker: "SNOW", name: "Snowflake", theme: "cloud" },
  { ticker: "DDOG", name: "Datadog", theme: "cloud" },
  { ticker: "TSLA", name: "Tesla", theme: "robot" },
  { ticker: "ISRG", name: "Intuitive Surgical", theme: "robot" },
  { ticker: "PLTR", name: "Palantir", theme: "ai" },
  { ticker: "SMCI", name: "Super Micro", theme: "ai" },
];

/** A股扫描宇宙（Tushare demo） */
export const CN_UNIVERSE: { ticker: string; name: string; industry: string }[] = [
  { ticker: "600519.SH", name: "贵州茅台", industry: "食品饮料" },
  { ticker: "300750.SZ", name: "宁德时代", industry: "电力设备" },
  { ticker: "002230.SZ", name: "科大讯飞", industry: "计算机" },
  { ticker: "601138.SH", name: "工业富联", industry: "电子" },
  { ticker: "002415.SZ", name: "海康威视", industry: "电子" },
  { ticker: "300308.SZ", name: "中际旭创", industry: "通信" },
  { ticker: "603986.SH", name: "兆易创新", industry: "电子" },
  { ticker: "601899.SH", name: "紫金矿业", industry: "有色金属" },
];

// ------------------------------------------------------------
// Demo 数据生成（确定性、带主题分化的合成行情）
// ------------------------------------------------------------

/** 每个符号的漂移/波动配置，塑造有差异的宏观&轮动状态 */
const DEMO_PROFILE: Record<string, { base: number; drift: number; vol: number; late?: number }> = {
  // 宏观：late 为最近 20 日额外日漂移（制造当前状态）
  SR3: { base: 95.6, drift: 0.0001, vol: 0.0006, late: -0.0006 }, // 短端压力升
  ZQ1: { base: 95.9, drift: 0.0001, vol: 0.0004, late: -0.0004 },
  ZT1: { base: 102.5, drift: 0.0, vol: 0.0012, late: -0.0008 },
  ZN1: { base: 111.0, drift: 0.0, vol: 0.002, late: -0.001 },
  ZB1: { base: 117.0, drift: 0.0, vol: 0.003, late: -0.002 },
  SHY: { base: 82.3, drift: 0.0, vol: 0.0008, late: -0.0005 },
  BIL: { base: 91.6, drift: 0.00005, vol: 0.0002, late: 0 },
  TIP: { base: 109.0, drift: 0.0, vol: 0.0015, late: -0.0012 },
  DBC: { base: 22.5, drift: 0.0003, vol: 0.006, late: 0.002 },
  GLD: { base: 215, drift: 0.0006, vol: 0.007, late: 0.001 },
  DXY: { base: 104.2, drift: 0.0001, vol: 0.0025, late: 0.0012 },
  USDCNH: { base: 7.25, drift: 0.00005, vol: 0.0015, late: 0.0006 },
  USDJPY: { base: 152, drift: 0.0002, vol: 0.004, late: 0.001 },
  HYG: { base: 79, drift: 0.0001, vol: 0.003, late: -0.0015 },
  JNK: { base: 96, drift: 0.0001, vol: 0.003, late: -0.0015 },
  LQD: { base: 109, drift: 0.0, vol: 0.0025, late: -0.001 },
  VIX: { base: 15, drift: 0.0, vol: 0.04, late: 0.012 },
  VVIX: { base: 92, drift: 0.0, vol: 0.02, late: 0.006 },
  MOVE: { base: 98, drift: 0.0, vol: 0.02, late: 0.008 },
  SPY: { base: 545, drift: 0.0006, vol: 0.008, late: -0.001 },
  QQQ: { base: 480, drift: 0.0007, vol: 0.01, late: -0.0015 },
  // 主题 ETF
  SMH: { base: 260, drift: 0.0012, vol: 0.016, late: -0.004 }, // 半导体近期出清
  IGV: { base: 92, drift: 0.0005, vol: 0.011, late: 0.004 }, // 软件接棒
  SKYY: { base: 115, drift: 0.0005, vol: 0.011, late: 0.003 },
  CIBR: { base: 62, drift: 0.0006, vol: 0.01, late: 0.002 },
  BOTZ: { base: 32, drift: 0.0004, vol: 0.012, late: 0.001 },
  AIQ: { base: 38, drift: 0.0008, vol: 0.012, late: -0.001 },
  // 个股（部分制造形态）
  NVDA: { base: 130, drift: 0.0015, vol: 0.02, late: -0.006 },
  AVGO: { base: 172, drift: 0.001, vol: 0.016, late: -0.003 },
  AMD: { base: 160, drift: 0.0006, vol: 0.02, late: -0.004 },
  ANET: { base: 118, drift: 0.001, vol: 0.016, late: 0.005 },
  CIEN: { base: 52, drift: 0.0006, vol: 0.017, late: 0.006 },
  COHR: { base: 78, drift: 0.0009, vol: 0.02, late: 0.007 },
  LITE: { base: 58, drift: 0.0005, vol: 0.02, late: 0.005 },
  AAOI: { base: 12, drift: 0.0006, vol: 0.03, late: 0.008 },
  MU: { base: 125, drift: 0.001, vol: 0.02, late: 0.006 },
  WDC: { base: 72, drift: 0.0008, vol: 0.02, late: 0.005 },
  STX: { base: 98, drift: 0.0007, vol: 0.018, late: 0.004 },
  VRT: { base: 92, drift: 0.0012, vol: 0.02, late: 0.005 },
  ETN: { base: 320, drift: 0.0007, vol: 0.012, late: 0.002 },
  PWR: { base: 290, drift: 0.0007, vol: 0.013, late: 0.002 },
  CEG: { base: 210, drift: 0.001, vol: 0.017, late: 0.004 },
  GEV: { base: 175, drift: 0.0012, vol: 0.02, late: 0.005 },
  MSFT: { base: 450, drift: 0.0006, vol: 0.01, late: 0.002 },
  AMZN: { base: 195, drift: 0.0006, vol: 0.012, late: 0.002 },
  GOOGL: { base: 182, drift: 0.0005, vol: 0.011, late: 0.001 },
  META: { base: 520, drift: 0.0008, vol: 0.013, late: 0.002 },
  CRWD: { base: 380, drift: 0.0006, vol: 0.016, late: 0.004 },
  PANW: { base: 330, drift: 0.0005, vol: 0.014, late: 0.003 },
  NOW: { base: 780, drift: 0.0005, vol: 0.013, late: 0.004 },
  CRM: { base: 260, drift: 0.0003, vol: 0.012, late: 0.003 },
  SNOW: { base: 135, drift: 0.0002, vol: 0.02, late: 0.003 },
  DDOG: { base: 120, drift: 0.0004, vol: 0.017, late: 0.002 },
  TSLA: { base: 250, drift: 0.0004, vol: 0.025, late: -0.003 },
  ISRG: { base: 440, drift: 0.0006, vol: 0.01, late: 0.001 },
  PLTR: { base: 28, drift: 0.0012, vol: 0.025, late: -0.002 },
  SMCI: { base: 800, drift: 0.0015, vol: 0.035, late: -0.01 },
};

function tradingDates(n: number): string[] {
  const dates: string[] = [];
  const d = new Date();
  while (dates.length < n) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) dates.push(d.toISOString().slice(0, 10));
    d.setDate(d.getDate() - 1);
  }
  return dates.reverse();
}

const seriesCache: SeriesMap = {};

/** 生成确定性合成 OHLCV 序列 */
export function getSeries(symbol: string): OHLCVBar[] {
  if (seriesCache[symbol]) return seriesCache[symbol];
  const prof = DEMO_PROFILE[symbol] ?? { base: 100, drift: 0.0004, vol: 0.015, late: 0 };
  const rng = mulberry32(strSeed(symbol));
  const dates = tradingDates(CAL_BARS);
  const bars: OHLCVBar[] = [];
  let price = prof.base * 0.82;
  for (let i = 0; i < CAL_BARS; i++) {
    const lateBoost = i >= CAL_BARS - 20 ? (prof.late ?? 0) : 0;
    const shock = (rng() - 0.5) * 2 * prof.vol;
    price = Math.max(0.5, price * (1 + prof.drift + lateBoost + shock));
    const spread = price * prof.vol * 0.8;
    const open = price * (1 + (rng() - 0.5) * prof.vol * 0.5);
    const high = Math.max(open, price) + spread * rng();
    const low = Math.min(open, price) - spread * rng();
    const baseVol = 1_000_000 + rng() * 4_000_000;
    // 最近若有大幅 late 漂移，放大成交量（塑造放量形态）
    const volMult = i >= CAL_BARS - 5 && Math.abs(prof.late ?? 0) > 0.004 ? 1.9 : 1;
    bars.push({
      date: dates[i],
      open: +open.toFixed(2),
      high: +high.toFixed(2),
      low: +low.toFixed(2),
      close: +price.toFixed(2),
      volume: Math.round(baseVol * volMult),
    });
  }
  seriesCache[symbol] = bars;
  return bars;
}

export function closes(symbol: string): number[] {
  return getSeries(symbol).map((b) => b.close);
}

export function dollarVolumes(symbol: string): number[] {
  return getSeries(symbol).map((b) => b.close * b.volume);
}

/** 等权重篮子指数（价格归一后等权合成） */
export function basketIndex(symbols: string[]): number[] {
  const all = symbols.map((s) => closes(s));
  const len = Math.min(...all.map((a) => a.length));
  const idx: number[] = [];
  for (let i = 0; i < len; i++) {
    let sum = 0;
    for (const series of all) sum += series[i] / series[0];
    idx.push((sum / all.length) * 100);
  }
  return idx;
}

export function basketDollarVolume(symbols: string[]): number[] {
  const all = symbols.map((s) => dollarVolumes(s));
  const len = Math.min(...all.map((a) => a.length));
  const out: number[] = [];
  for (let i = 0; i < len; i++) {
    out.push(all.reduce((sum, series) => sum + series[i], 0));
  }
  return out;
}

// ------------------------------------------------------------
// Live 适配器（填入密钥后可用；MVP 下自动回退 demo）
// ------------------------------------------------------------

export const isLiveMode = () =>
  process.env.DATA_MODE === "live" && !!process.env.POLYGON_API_KEY;

/** Polygon.io 日线聚合（live 模式） */
export async function fetchPolygonDaily(ticker: string, days = 380): Promise<OHLCVBar[] | null> {
  const key = process.env.POLYGON_API_KEY;
  if (!key) return null;
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - days * 86400e3 * 1.5).toISOString().slice(0, 10);
  const url = `https://api.polygon.io/v2/aggs/ticker/${ticker}/range/1/day/${from}/${to}?adjusted=true&sort=asc&limit=5000&apiKey=${key}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    return (json.results ?? []).map((r: any) => ({
      date: new Date(r.t).toISOString().slice(0, 10),
      open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v,
    }));
  } catch {
    return null;
  }
}

/** Unusual Whales GEX（live 模式） */
export async function fetchUnusualWhalesGex(): Promise<number | null> {
  const key = process.env.UNUSUAL_WHALES_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.unusualwhales.com/api/market/spike/gex", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data?.net_gamma ?? null;
  } catch {
    return null;
  }
}

/** Tushare 通用接口（live 模式） */
export async function fetchTushare(apiName: string, params: Record<string, string>): Promise<any | null> {
  const token = process.env.TUSHARE_TOKEN;
  if (!token) return null;
  try {
    const res = await fetch("http://api.tushare.pro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_name: apiName, token, params, fields: "" }),
    });
    if (!res.ok) return null;
    return (await res.json())?.data ?? null;
  } catch {
    return null;
  }
}
