# All-Vista Alpha Lens

全自动化 Alpha 发现与交易信号生成 Web 平台 —— 融合宏观流动性、板块轮动、技术形态、期权异动、微观资金流与机构机制性交易行为，输出高胜率高盈亏比信号与 Level 3 期权策略建议。

## 技术栈

- **Frontend**: Next.js 14 (App Router) + Tailwind CSS + Recharts，深色终端风格
- **Backend**: Next.js API Routes + TypeScript
- **ORM**: Drizzle ORM（PostgreSQL Schema 见 `src/db/schema.ts`）
- **测试**: Vitest（25 个核心算法单元测试）

## 目录结构

```
src/
  types/index.ts       核心 TypeScript 接口（SignalCard / MacroSnapshot / RotationSnapshot ...）
  db/schema.ts         Drizzle ORM 数据库 Schema（第七部分）
  lib/indicators.ts    ROC / SMA / cap100 等指标工具
  data/provider.ts     数据采集层（demo 确定性合成数据 + Polygon/UW/Tushare live 适配器）
  engines/
    macro.ts           宏观引擎：三层流动性 + 情绪 + 机制性交易 + Macro Bias（第二部分）
    rotation.ts        板块轮动引擎：11 主题评分 + 6 归因机制（第三部分）
    scanner.ts         标的扫描引擎：多因子评分 + 形态识别 + 做空三重确认（第四部分）
    signal.ts          信号引擎：信号卡片 + IV 感知策略切换 + 信号衰减（第五部分）
    backtest.ts        回测引擎：形态胜率 / 期权期望值 / 权重网格优化（第六部分）
app/                   Dashboard 页面（第八部分）
  /                    宏观大盘
  /rotation            板块轮动热力图 + 归因矩阵
  /signals             信号流（市场/方向/评分过滤）
  /weekly-options      本周末日期权
  /stock/[ticker]      标的详情（图表 + 信号卡）
  /backtest            回测中心（三个子模块）
  /watchlist           自选股
  api/*                对应 JSON API
tests/engines.test.ts  评分公式单元测试
```

## 运行

```bash
npm install
npm run test    # 单元测试
npm run build && npm run start   # http://localhost:3000
```

## 数据模式

默认 `DATA_MODE=demo`：使用确定性合成行情（mulberry32 种子随机），所有引擎算法与规格文档 1:1 实现，可离线完整演示。

切换 live：复制 `.env.example` → `.env`，填入 `POLYGON_API_KEY` / `UNUSUAL_WHALES_API_KEY` / `TUSHARE_TOKEN` / `OPENAI_API_KEY` 并设置 `DATA_MODE=live`，`src/data/provider.ts` 中的适配器（`fetchPolygonDaily` / `fetchUnusualWhalesGex` / `fetchTushare`）即被启用。

## 核心算法要点（与规格一致）

- **宏观**：短端 6 指标 ROC(5)（BIL 不计分，0-5 分四档）；利率曲线 2s10s/10s30s/BEI 代理六态映射；全球美元风险 8 指标 + dollarShock/equityStillHolding；CTA 仓位 = SPY/QQQ 相对 20/50/100/200 MA；Macro Bias 五档权重乘数（±1.2 / ±1.5）
- **轮动**：满分 82 归一化；拥挤 = rel60>18% 或 dist50>8%；派发 = ratio<ma20 ∧ rel5<0 ∧ volR>1.3 ∧ rel1<0；6 归因（pair/diffusion/crowdUnwind/buyerShift/deRisk/rebalance）+ 14 级 themeReason 优先级
- **期权**：IV Percentile > 70 自动切换 Debit Spread（防 IV Crush）；到期日按形态选择（突破 3-6 月 / 缺口 2-4 周 / 默认本周 / 0-1 DTE 仅限日内催化剂）
- **信号衰减**：3 个交易日失效，TARGET_HIT / STOPPED_OUT / EXPIRED 状态机

> Signal-only 系统，仅供研究参考，不构成投资建议。
