// ============================================================
// All-Vista Alpha Lens — Drizzle ORM Schema (PostgreSQL)
// 对应规格文档第七部分数据库 Schema
// ============================================================
import {
  pgTable,
  serial,
  integer,
  varchar,
  timestamp,
  decimal,
  boolean,
  text,
  date,
  uuid,
  jsonb,
} from "drizzle-orm/pg-core";

/** 宏观状态快照 */
export const macroSnapshots = pgTable("macro_snapshots", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  frontEndScore: integer("front_end_score"),
  frontEndState: varchar("front_end_state", { length: 50 }),
  ratesState: varchar("rates_state", { length: 50 }),
  globalRiskScore: integer("global_risk_score"),
  globalRiskState: varchar("global_risk_state", { length: 50 }),
  fearGreedIndex: integer("fear_greed_index"),
  putCallRatio: decimal("put_call_ratio", { precision: 5, scale: 3 }),
  ctaPositioningPct: decimal("cta_positioning_pct", { precision: 5, scale: 2 }),
  macroBias: varchar("macro_bias", { length: 20 }),
  compositeMacroScore: integer("composite_macro_score"),
});

/** 板块轮动快照 */
export const rotationSnapshots = pgTable("rotation_snapshots", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  theme: varchar("theme", { length: 50 }).notNull(),
  score: decimal("score", { precision: 5, scale: 1 }),
  state: integer("state"),
  stateLabel: varchar("state_label", { length: 20 }),
  reasonCode: integer("reason_code"),
  reasonLabel: varchar("reason_label", { length: 30 }),
  rel5: decimal("rel5", { precision: 6, scale: 2 }),
  rel20: decimal("rel20", { precision: 6, scale: 2 }),
  rel60: decimal("rel60", { precision: 6, scale: 2 }),
  volRatio: decimal("vol_ratio", { precision: 5, scale: 2 }),
  breadth: decimal("breadth", { precision: 5, scale: 1 }),
  overExtended: boolean("over_extended"),
});

/** 交易信号 */
export const signals = pgTable("signals", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  market: varchar("market", { length: 5 }).notNull(),
  ticker: varchar("ticker", { length: 20 }).notNull(),
  direction: varchar("direction", { length: 10 }).notNull(),
  compositeScore: integer("composite_score").notNull(),
  macroBias: varchar("macro_bias", { length: 20 }),
  status: varchar("status", { length: 20 }).default("ACTIVE"),
  equityEntryLow: decimal("equity_entry_low", { precision: 10, scale: 2 }),
  equityEntryHigh: decimal("equity_entry_high", { precision: 10, scale: 2 }),
  equityTarget: decimal("equity_target", { precision: 10, scale: 2 }),
  equityStopLoss: decimal("equity_stop_loss", { precision: 10, scale: 2 }),
  equityRrRatio: decimal("equity_rr_ratio", { precision: 5, scale: 2 }),
  optionsStrategy: varchar("options_strategy", { length: 30 }),
  optionsExpiry: date("options_expiry"),
  optionsStrike: decimal("options_strike", { precision: 10, scale: 2 }),
  optionsStrike2: decimal("options_strike2", { precision: 10, scale: 2 }),
  optionsPremium: decimal("options_premium", { precision: 8, scale: 2 }),
  optionsMaxLoss: decimal("options_max_loss", { precision: 8, scale: 2 }),
  optionsTargetReturn: decimal("options_target_return", { precision: 8, scale: 2 }),
  optionsRrRatio: decimal("options_rr_ratio", { precision: 5, scale: 2 }),
  optionsIvPercentile: integer("options_iv_percentile"),
  optionsIvRegime: varchar("options_iv_regime", { length: 10 }),
  optionsIsWeekly: boolean("options_is_weekly"),
  optionsIs0dte: boolean("options_is_0dte"),
  triggerTechnical: text("trigger_technical"),
  triggerOptionsFlow: text("trigger_options_flow"),
  triggerCapitalFlow: text("trigger_capital_flow"),
  triggerSentiment: text("trigger_sentiment"),
  triggerCatalyst: text("trigger_catalyst"),
  scoreTechnical: integer("score_technical"),
  scoreOptionsFlow: integer("score_options_flow"),
  scoreCapitalFlow: integer("score_capital_flow"),
  scoreSentiment: integer("score_sentiment"),
  scoreCatalyst: integer("score_catalyst"),
});

/** 催化剂日历 */
export const catalystCalendar = pgTable("catalyst_calendar", {
  id: serial("id").primaryKey(),
  ticker: varchar("ticker", { length: 20 }).notNull(),
  eventType: varchar("event_type", { length: 30 }).notNull(),
  eventDate: date("event_date").notNull(),
  description: text("description"),
  importance: varchar("importance", { length: 10 }).default("MEDIUM"),
});

/** 用户自选股 */
export const watchlists = pgTable("watchlists", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  ticker: varchar("ticker", { length: 20 }).notNull(),
  market: varchar("market", { length: 5 }).notNull(),
  addedAt: timestamp("added_at", { withTimezone: true }).defaultNow(),
});

/** 回测结果 */
export const backtestResults = pgTable("backtest_results", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  backtestType: varchar("backtest_type", { length: 30 }).notNull(),
  parameters: jsonb("parameters").notNull(),
  winRate: decimal("win_rate", { precision: 5, scale: 2 }),
  avgReturn: decimal("avg_return", { precision: 6, scale: 2 }),
  maxDrawdown: decimal("max_drawdown", { precision: 6, scale: 2 }),
  sharpeRatio: decimal("sharpe_ratio", { precision: 5, scale: 2 }),
  rewardRiskRatio: decimal("reward_risk_ratio", { precision: 5, scale: 2 }),
  sampleSize: integer("sample_size"),
  equityCurve: jsonb("equity_curve"),
});
