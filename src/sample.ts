// The sample deliveries in data/day-1 to data/day-3. You don't need to change this file.
import { readFileSync } from "node:fs";
import type { MemorySources, OrderChange } from "./sources.ts";

export const SAMPLE_DAYS = [1, 2, 3] as const;

const read = (day: number, file: string) =>
  readFileSync(new URL(`../data/day-${day}/${file}`, import.meta.url), "utf8");

/** Adds day N's order changes to the log and makes its export and feed today's. */
export function deliverSampleDay(sources: MemorySources, day: number): void {
  for (const change of JSON.parse(read(day, "order-changes.json")) as OrderChange[])
    sources.pushChange(change);
  sources.customers = read(day, "customers.csv");
  sources.payments = read(day, "payments.json");
}
