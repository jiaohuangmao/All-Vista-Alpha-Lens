// ============================================================
// 技术指标工具库（ROC / SMA / 序列操作）
// ============================================================

/** Rate of Change（%）：(close[i] - close[i-n]) / close[i-n] * 100 */
export function roc(series: number[], n: number, i?: number): number {
  const idx = i ?? series.length - 1;
  if (idx - n < 0) return 0;
  const prev = series[idx - n];
  if (prev === 0) return 0;
  return ((series[idx] - prev) / prev) * 100;
}

/** Simple Moving Average，取截至 idx（含）的 len 个值 */
export function sma(series: number[], len: number, i?: number): number {
  const idx = i ?? series.length - 1;
  const start = Math.max(0, idx - len + 1);
  const slice = series.slice(start, idx + 1);
  if (slice.length === 0) return 0;
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

/** 取序列滞后 k 期的值 */
export function lag<T>(series: T[], k: number, i?: number): T | undefined {
  const idx = (i ?? series.length - 1) - k;
  return idx >= 0 ? series[idx] : undefined;
}

/** 上限 100 */
export function cap100(v: number): number {
  return Math.min(100, Math.max(0, v));
}

/** 四舍五入至小数位 */
export function round(v: number, dp = 2): number {
  const f = Math.pow(10, dp);
  return Math.round(v * f) / f;
}

/** 区间收敛：过去 lookback 根 K 线的 (max-min)/mid 是否 <= pct */
export function rangePct(highs: number[], lows: number[], lookback: number): number {
  const h = Math.max(...highs.slice(-lookback));
  const l = Math.min(...lows.slice(-lookback));
  const mid = (h + l) / 2;
  return mid === 0 ? 0 : ((h - l) / mid) * 100;
}

/** 确定性伪随机（mulberry32），用于 Demo 数据可重现 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 字符串转 seed */
export function strSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
