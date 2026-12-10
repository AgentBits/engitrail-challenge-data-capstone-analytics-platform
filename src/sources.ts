// The three sources the platform reads, and an in-memory fake of them that the tests and
// `npm run pipeline` use. You don't need to change this file.

/** One entry in the orders change log (change data capture). */
export type OrderChange = {
  /** Increases with every change; numbers can be skipped. */
  seq: number;
  op: "upsert" | "delete";
  order_id: number;
  /** null for a guest checkout, and on a delete. */
  customer_id: number | null;
  /** UTC, written YYYY-MM-DDTHH:MM:SSZ; null on a delete. */
  ordered_at: string | null;
  status: string | null;
  total_cents: number | null;
};

/** An order as the shop's database holds it. */
export type Order = {
  order_id: number;
  customer_id: number | null;
  ordered_at: string;
  status: string;
  total_cents: number;
};

/** One row of the customers export. */
export type Customer = {
  customer_id: number;
  email: string;
  name: string;
  country: string;
  signed_up_on: string;
  updated_at: string;
};

/** One payment event from the payments feed. Events never change once sent. */
export type Payment = {
  payment_id: string;
  order_id: number;
  kind: string;
  amount_cents: number;
  occurred_at: string;
};

export interface Sources {
  /** Up to `limit` changes with seq greater than `afterSeq`, in seq order. */
  orderChanges(afterSeq: number, limit: number): OrderChange[];
  /** Today's export of every customer, as CSV text with a header row. */
  customersCsv(): string;
  /** Today's payments feed: a JSON array of the last few days' events, so feeds overlap. */
  paymentsJson(): string;
}

export const CUSTOMER_COLUMNS = [
  "customer_id",
  "email",
  "name",
  "country",
  "signed_up_on",
  "updated_at",
] as const;

/** A fake of the three sources, kept in memory. Every method returns copies. */
export class MemorySources implements Sources {
  /** The whole change log so far. */
  readonly changes: OrderChange[] = [];
  /** The CSV text customersCsv() returns: set it directly to send a broken file. */
  customers: string = `${CUSTOMER_COLUMNS.join(",")}\n`;
  /** The JSON text paymentsJson() returns: set it directly to send a broken feed. */
  payments = "[]";
  /** Every orderChanges call, so a test can check that reads stay incremental. */
  readonly calls: { afterSeq: number; limit: number }[] = [];
  private nextSeq = 1;

  /** Adds an upsert to the change log and returns its seq. */
  upsertOrder(order: Order): number {
    const seq = this.nextSeq;
    this.pushChange({ seq, op: "upsert", ...order });
    return seq;
  }

  /** Adds a delete to the change log and returns its seq. */
  deleteOrder(order_id: number): number {
    const seq = this.nextSeq;
    this.pushChange({
      seq,
      op: "delete",
      order_id,
      customer_id: null,
      ordered_at: null,
      status: null,
      total_cents: null,
    });
    return seq;
  }

  /** Adds any change, with the seq it gives (later changes continue after it). */
  pushChange(change: OrderChange): void {
    this.changes.push({ ...change });
    this.nextSeq = Math.max(this.nextSeq, change.seq + 1);
  }

  /** Replaces today's customers export, with the columns in the order given. */
  setCustomers(rows: Customer[], columns: readonly string[] = CUSTOMER_COLUMNS): void {
    const cell = (row: Customer, column: string) =>
      String((row as Record<string, string | number>)[column] ?? "");
    this.customers = toCsv([[...columns], ...rows.map((r) => columns.map((c) => cell(r, c)))]);
  }

  /** Replaces today's payments feed. */
  setPayments(events: Payment[]): void {
    this.payments = JSON.stringify(events);
  }

  orderChanges(afterSeq: number, limit: number): OrderChange[] {
    this.calls.push({ afterSeq, limit });
    return this.changes
      .filter((c) => c.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, limit)
      .map((c) => ({ ...c }));
  }

  customersCsv(): string {
    return this.customers;
  }

  paymentsJson(): string {
    return this.payments;
  }
}

/**
 * Parses CSV text into rows of strings: quoted fields may hold commas, line breaks and doubled
 * quotes (""). Blank lines are skipped. The header row is returned like any other row.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let touched = false;
  const endRow = () => {
    if (touched || row.length > 0) rows.push([...row, field]);
    row = [];
    field = "";
    touched = false;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') {
      quoted = true;
      touched = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
      touched = true;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else {
      field += ch;
      touched = true;
    }
  }
  endRow();
  return rows;
}

/** Writes rows as CSV, quoting a field only when it holds a comma, a quote or a line break. */
export function toCsv(rows: string[][]): string {
  const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
