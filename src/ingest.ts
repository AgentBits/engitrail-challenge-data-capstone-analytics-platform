// M1: land the three sources in the raw tables, incrementally. The README has every rule.
// runLoad (src/pipeline.ts) owns the transaction: don't BEGIN or COMMIT in here.
import type { DatabaseSync } from "node:sqlite";
import type { Sources } from "./sources.ts";

export type OrdersIngest = { read: number; applied: number };
export type CustomersIngest = { read: number; changed: number };
export type PaymentsIngest = { read: number; added: number };

/** The last order-change seq landed in raw_orders (from load_state), or 0 before the first load. */
export function orderWatermark(db: DatabaseSync): number {
  throw new Error("orderWatermark isn't built yet");
}

/**
 * Reads the order changes after the watermark with sources.orderChanges(afterSeq, pageSize),
 * page by page, applies each one to raw_orders and saves the new watermark in load_state.
 */
export function ingestOrders(db: DatabaseSync, sources: Sources, pageSize = 500): OrdersIngest {
  // Hint: a change whose seq isn't greater than the row's last_seq changes nothing.
  throw new Error("ingestOrders isn't built yet");
}

/** Lands today's customers export (use parseCsv from src/sources.ts): newer updated_at wins. */
export function ingestCustomers(db: DatabaseSync, csv: string): CustomersIngest {
  // Hint: find each column by its name in the header row, not by its position.
  throw new Error("ingestCustomers isn't built yet");
}

/** Lands today's payments feed: each payment_id is kept once, the first time it arrives. */
export function ingestPayments(db: DatabaseSync, json: string): PaymentsIngest {
  throw new Error("ingestPayments isn't built yet");
}
