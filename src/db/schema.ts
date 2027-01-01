import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(), // scrypt: salt:hash hex
  createdAt: integer("created_at").notNull(),
});

export const watchlists = sqliteTable("watchlists", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  url: text("url").notNull(),
  selector: text("selector").notNull(), // validated CSS selector
  condition: text("condition").notNull(), // parsed by lib/conditions.ts
  cadenceMin: integer("cadence_min").notNull().default(360),
  render: integer("render").notNull().default(0), // 1 = real-browser (Playwright) check
  sessionProfile: text("session_profile"), // AES-GCM encrypted cookie blob (optional)
  lastCheckedAt: integer("last_checked_at"),
  lastValue: text("last_value"),
  status: text("status").notNull().default("active"), // active | paused | blocked_by_captcha
  createdAt: integer("created_at").notNull(),
});

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  watchlistId: text("watchlist_id").notNull(),
  startedAt: integer("started_at").notNull(),
  finishedAt: integer("finished_at"),
  status: text("status").notNull(), // ok | changed | blocked_by_captcha | error
  diffJson: text("diff_json"),
  newValue: text("new_value"),
  screenshotUrl: text("screenshot_url"), // data URI (JPEG, capped) when render=1
  errorCode: text("error_code"),
});

export const notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  userId: text("user_id").notNull(),
  channel: text("channel").notNull(), // in_app | telegram | email
  title: text("title").notNull(),
  body: text("body").notNull(),
  sentAt: integer("sent_at").notNull(),
  delivered: integer("delivered").notNull().default(0),
});
