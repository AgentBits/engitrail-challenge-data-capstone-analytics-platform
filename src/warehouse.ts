// The warehouse database: every table, in its layer, and small helpers. You don't need to change
// this file. The README explains what goes in each table.
import { DatabaseSync } from "node:sqlite";

export type Row = Record<string, string | number | null>;

export const SCHEMA = `
-- Where each incremental source has got to.
CREATE TABLE load_state (
  source    TEXT PRIMARY KEY,
  watermark INTEGER NOT NULL
);

-- Raw: the sources as they arrived, never cleaned.
CREATE TABLE raw_orders (
  order_id    INTEGER PRIMARY KEY,
  customer_id INTEGER,
  ordered_at  TEXT NOT NULL,
  status      TEXT NOT NULL,
  total_cents INTEGER NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0,
  last_seq    INTEGER NOT NULL
);
CREATE TABLE raw_customers (
  customer_id  INTEGER PRIMARY KEY,
  email        TEXT NOT NULL,
  name         TEXT NOT NULL,
  country      TEXT NOT NULL,
  signed_up_on TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE TABLE raw_payments (
  payment_id   TEXT PRIMARY KEY,
  order_id     INTEGER NOT NULL,
  kind         TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  occurred_at  TEXT NOT NULL
);

-- Staging: rebuilt from raw on every load, cleaned, and checked by the quality gate.
CREATE TABLE stg_orders (
  order_id    INTEGER PRIMARY KEY,
  customer_id INTEGER,
  ordered_at  TEXT NOT NULL,
  order_date  TEXT NOT NULL,
  status      TEXT NOT NULL,
  total_cents INTEGER NOT NULL
);
CREATE TABLE stg_customers (
  customer_id  INTEGER PRIMARY KEY,
  email        TEXT NOT NULL,
  name         TEXT NOT NULL,
  country      TEXT NOT NULL,
  signed_up_on TEXT NOT NULL
);
CREATE TABLE stg_payments (
  payment_id   TEXT PRIMARY KEY,
  order_id     INTEGER NOT NULL,
  kind         TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  occurred_at  TEXT NOT NULL
);

-- Marts: what the business reads. Changed only by a load that passes the quality gate.
CREATE TABLE dim_customer (
  customer_key INTEGER PRIMARY KEY,
  customer_id  INTEGER UNIQUE,
  email        TEXT NOT NULL,
  name         TEXT NOT NULL,
  country      TEXT NOT NULL,
  signed_up_on TEXT NOT NULL
);
CREATE TABLE dim_date (
  date_key   INTEGER PRIMARY KEY,
  date       TEXT NOT NULL UNIQUE,
  week_start TEXT NOT NULL,
  weekday    INTEGER NOT NULL
);
CREATE TABLE fact_orders (
  order_id       INTEGER PRIMARY KEY,
  customer_key   INTEGER NOT NULL REFERENCES dim_customer (customer_key),
  date_key       INTEGER NOT NULL REFERENCES dim_date (date_key),
  status         TEXT NOT NULL,
  total_cents    INTEGER NOT NULL,
  captured_cents INTEGER NOT NULL,
  refunded_cents INTEGER NOT NULL
);
`;

/** Every table, in layer order. */
export const TABLES = [
  "load_state",
  "raw_orders",
  "raw_customers",
  "raw_payments",
  "stg_orders",
  "stg_customers",
  "stg_payments",
  "dim_customer",
  "dim_date",
  "fact_orders",
] as const;

export const MART_TABLES = ["dim_customer", "dim_date", "fact_orders"] as const;

/** A new, empty warehouse in memory, with foreign keys enforced. */
export function openWarehouse(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

/** Runs one SQL statement and returns its rows as plain objects. */
export function runSql(
  db: DatabaseSync,
  sql: string,
  ...params: (string | number | null)[]
): Row[] {
  return db
    .prepare(sql)
    .all(...params)
    .map((row) => ({ ...row }) as Row);
}

/** Every row of each table, ordered by its first column: handy for "did anything change?". */
export function dumpTables(db: DatabaseSync, tables: readonly string[] = TABLES): Row[][] {
  return tables.map((table) => {
    if (!(TABLES as readonly string[]).includes(table)) throw new Error(`no table ${table}`);
    return runSql(db, `SELECT * FROM ${table} ORDER BY 1`);
  });
}
