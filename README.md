# EngiTrail data challenge: Build a small analytics platform (capstone)

A practice challenge from the [EngiTrail](https://engitrail.com) data track. Level: **Expert**.
Interview type: **coding**. This is a capstone: it brings together incremental loads, a star schema,
quality checks and a metrics layer in one system.

## The problem

Juniper Tea Co. sells loose-leaf tea online. Every Monday the founders read a weekly report, and
for months it has been wrong in small ways nobody could explain. Orders edited after the fact kept
their old totals. A payment that arrived two days late never counted. One night a bug in the shop
wrote an order with the status `Shiped`, the load went through anyway, and the report on Monday was
built on it. Each Monday someone rebuilt everything by hand from three exports.

You're building the platform that replaces that. It reads three sources **incrementally**, lands
them in a **raw** layer, cleans them into **staging**, runs a **quality gate**, and only then
rebuilds the **marts** the report reads. A load that fails the gate is blocked: the marts stay
exactly as they were after the last good load, and the report doesn't move. **Metrics are defined
once** and the weekly report is produced for any "as of" date you give it.

Everything runs in one in-memory SQLite database (`node:sqlite`). The tables already exist
(`src/warehouse.ts`); you write the code that fills them.

### Milestones

Work through them in order. Each one has a visible test in `challenges/starter/visible/`.

| Milestone              | You write                           | Done when                                                                  |
| ---------------------- | ----------------------------------- | -------------------------------------------------------------------------- |
| **M1 Ingest**          | `src/ingest.ts`                     | all three sources land in `raw_*`, and a second load reads only what's new |
| **M2 Model**           | `src/stage.ts`, `src/model.ts`      | staging is clean and the marts are built at the stated grain               |
| **M3 Quality gate**    | `src/quality.ts`, `src/pipeline.ts` | a bad load is blocked, the marts don't change, and a fix unblocks it       |
| **M4 Metrics, report** | `src/metrics.ts`, `src/report.ts`   | the weekly report and its text table match the definitions below           |

The files you don't change: `src/warehouse.ts` (the tables, `openWarehouse`, `runSql`,
`dumpTables`), `src/sources.ts` (the source types, the fake `MemorySources` and `parseCsv`),
`src/dates.ts` (date helpers), `src/sample.ts` and `data/` (three days of sample deliveries).

### The sources (`src/sources.ts`)

- **Orders** are a change log (change data capture). `orderChanges(afterSeq, limit)` returns up to
  `limit` changes with `seq` greater than `afterSeq`, in `seq` order. Each change is an `upsert`
  (the whole order: `order_id`, `customer_id` (or `null` for a guest), `ordered_at` (UTC,
  `YYYY-MM-DDTHH:MM:SSZ`), `status`, `total_cents`) or a `delete` (only `order_id` is set). Seq
  numbers only grow, but they can skip.
- **Customers** come as a CSV export of every customer, every day. Its columns are `customer_id`,
  `email`, `name`, `country`, `signed_up_on` and `updated_at`, but **their order can change** and
  extra columns can appear. Use `parseCsv` to read it.
- **Payments** come as a JSON array of payment events: `payment_id`, `order_id`, `kind`
  (`capture` or `refund`), `amount_cents` and `occurred_at`. Each feed holds the last few days, so
  feeds overlap. An event never changes once sent.

### M1 Ingest (`src/ingest.ts`)

**Orders, incrementally.** The watermark is the last seq landed, kept in `load_state` as the row
(`source` `'orders'`, `watermark`). `orderWatermark(db)` returns it, or `0` before any load.

- Read with `orderChanges(afterSeq, pageSize)`, starting after the watermark. Each next call
  starts after the last seq of the page before. Stop after a page with fewer than `pageSize`
  changes (so a page that is exactly full is followed by one more call).
- An upsert writes the whole order into `raw_orders` with `deleted = 0` and `last_seq` = its seq.
- A delete sets `deleted = 1` and `last_seq` on the order's row; the row stays. A delete for an
  order that isn't in `raw_orders` is ignored.
- A change whose seq isn't greater than the order's `last_seq` is ignored (a replay).
- Save the new watermark (the highest seq read) when anything was read. `read` counts every change
  received, `applied` only the ones that changed `raw_orders`.

**Customers.** Find each column by its name in the header (names are trimmed). If one of the six is
missing, throw `customers.csv is missing column <name>`, naming the first missing one in the order
listed above (an empty file is missing `customer_id`). `customer_id` must be whole digits after
trimming, or throw `customers.csv row <n>: bad customer_id`, where `n` counts data rows from 1.
Write a row into `raw_customers`, values as they arrived, only when the customer is new or its
`updated_at` is **later** than the stored one; an equal or older `updated_at` changes nothing.
Rows are handled in file order. A customer missing from today's export is kept. `read` counts data
rows and `changed` the rows written.

**Payments.** If the text isn't JSON, throw `payments.json is not valid JSON`; if it isn't an
array, throw `payments.json is not a JSON array`. Insert each event into `raw_payments` the first
time its `payment_id` arrives; later copies are ignored, even if they differ. `read` counts events
and `added` the new ones.

### M2 Model

**Staging (`src/stage.ts`).** `buildStaging(db)` replaces the contents of the three `stg_*` tables
from raw every load:

- `stg_orders`: the orders with `deleted = 0`; `order_date` is the first 10 characters of
  `ordered_at`; `status` is trimmed and lower-cased.
- `stg_customers`: `email` trimmed and lower-cased; `name` and `signed_up_on` trimmed; `country`
  trimmed and upper-cased, and `Unknown` when it's blank.
- `stg_payments`: as raw, with `kind` trimmed and lower-cased.

**Marts (`src/model.ts`).** `buildMarts(db)` runs only for a load that passes the gate.

- `dim_customer`: one row per staged customer, plus the **unknown row**: key `0`, `customer_id`
  `NULL` and `Unknown` in every text column. The first customers get keys `1, 2, 3, ...` in
  `customer_id` order. **A key never changes:** later newcomers get the next keys after the
  highest one so far, in `customer_id` order among themselves, even if their id is lower. A
  customer whose details changed keeps its key with the new details. Rows are never removed.
- `dim_date`: one row per day, `date_key` `YYYYMMDD` (for example `20261207`), `date`,
  `week_start` (the Monday of its week) and `weekday` (Monday `1` to Sunday `7`). It covers every
  day from the earliest to the latest date it has ever seen in `stg_orders`, with no gaps, and
  days are never removed.
- `fact_orders`: **grain: one row per staged order**, in every status. `customer_key` is the
  customer's key, or `0` for a guest or a customer not in `dim_customer`; `date_key` is the order
  date's key; `captured_cents` and `refunded_cents` are the order's capture and refund totals from
  `stg_payments` (`0` when there are none). It is rebuilt from staging on every published load.

### M3 Quality gate

**Checks (`src/quality.ts`).** `runChecks(db)` runs these on the staging tables and returns one
`{ name, severity, failing }` per check, in this order. `failing` is the count stated.

| Name                         | Severity | `failing` counts                                                               |
| ---------------------------- | -------- | ------------------------------------------------------------------------------ |
| `orders_total_not_negative`  | error    | orders with `total_cents < 0`                                                  |
| `orders_status_accepted`     | error    | orders whose status isn't `placed`, `shipped` or `cancelled`                   |
| `customers_email_unique`     | error    | customers whose email another customer also has                                |
| `payments_valid`             | error    | payments whose kind isn't `capture` or `refund`, or whose amount is `<= 0`     |
| `payments_order_known`       | error    | payments whose `order_id` isn't in `stg_orders`                                |
| `payments_not_over_refunded` | error    | orders whose `refund` amounts add up to more than their `capture` amounts      |
| `orders_customer_known`      | warn     | orders with a `customer_id` that isn't in `stg_customers` (guests don't count) |

`blocksLoad(results)` is true when any **error** check has `failing > 0`. Warnings never block.

**The load (`src/pipeline.ts`).** `runLoad(db, sources, { pageSize })` (default page size 500)
runs one load in **one transaction**: ingest orders, customers and payments, build staging, run
the checks, then build the marts only if nothing blocks. It returns `{ status, orders, customers,
payments, checks }`, with `status` `"published"` or `"blocked"`.

- A **blocked** load still commits raw, staging and the watermark, so the bad data is there to
  inspect, but the marts aren't touched. A later load that brings a correction rebuilds staging
  from all of raw, so it publishes everything that was held back.
- If anything **throws** (a source fails, a file is broken), roll back and rethrow: every table is
  left exactly as it was, and the next load starts from the same watermark.
- Running a load again with nothing new changes nothing in any table.

### M4 Metrics and the weekly report

**Metrics (`src/metrics.ts`).** Define each metric once and use the same definition everywhere.
A period is a range of order dates (`dim_date.date`), both ends included. A **counted** order is a
fact row whose status isn't `cancelled`.

| Metric                | Definition                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `orders`              | counted orders                                                                                              |
| `revenue_cents`       | sum of `total_cents` over counted orders (`0` when none)                                                    |
| `average_order_cents` | `revenue_cents / orders`, rounded to the nearest cent with halves up; `null` when `orders` is `0`           |
| `collected_cents`     | sum of `captured_cents - refunded_cents` over **all** the period's orders, any status (`0` when none)       |
| `active_customers`    | distinct customer keys among counted orders, not counting key `0`                                           |
| `new_customers`       | active customers whose first counted order ever (in the whole fact table) is on or after the period's start |

Payments count toward the date of their order, not the date they arrived, so a late payment
changes the week its order was placed. `computeMetrics(db, start, end)` returns all six.
`ordersByCountry(db, start, end)` returns `{ country, orders, revenue_cents }` per `dim_customer`
country (key `0` is `Unknown`) for countries with at least one counted order, sorted by
`revenue_cents` descending, then `country` ascending.

**The report (`src/report.ts`).**

- `reportWeeks(asOf)`: the **week** is the latest full Monday-to-Sunday week that ends before
  `asOf`; the **previous week** is the seven days before it. For `asOf` `2026-12-07` (a Monday)
  and `2026-12-13` (a Sunday) the week is `2026-11-30` to `2026-12-06`. `asOf` must be a real
  date written `YYYY-MM-DD`, or throw `asOf must be a date like 2026-12-07`.
- `percentChange(thisWeek, lastWeek)`: `(thisWeek - lastWeek) / |lastWeek| * 100` with one
  decimal, rounded half away from zero, written `+12.5%`, `-3.0%` or `0.0%` (no sign for zero);
  `null` when either value is `null` or `lastWeek` is `0`.
- `weeklyReport(db, asOf)` returns `{ asOf, week, previousWeek, metrics, byCountry }`: `metrics`
  has one `{ name, thisWeek, lastWeek, change }` per metric in the order of the table above, and
  `byCountry` is `ordersByCountry` for the week.
- `formatReport(report)` returns this text exactly. Every line after the header is a label padded
  on the right to 20 characters followed by values each padded on the left to 16 (`null` prints
  as `-`); padding never cuts a longer value. Lines end with `\n`, including the last. With no
  countries, the country part is the single line `No orders this week.`

```text
Weekly report as of 2026-12-07
This week: 2026-11-30 to 2026-12-06
Last week: 2026-11-23 to 2026-11-29

metric                     this week       last week          change
orders                            10               5         +100.0%
revenue_cents                  31100           16250          +91.4%
average_order_cents             3110            3250           -4.3%
collected_cents                31100           16250          +91.4%
active_customers                   7               4          +75.0%
new_customers                      4               4            0.0%

country                       orders   revenue_cents
GB                                 2            8600
SE                                 2            7550
Unknown                            3            6800
US                                 2            4650
NL                                 1            3500
```

## Constraints

- Use only Node's built-ins and `node:sqlite`; no new packages. Don't change `src/warehouse.ts`,
  `src/sources.ts`, `src/dates.ts`, `src/sample.ts`, `data/` or the tests, and keep the exported
  names and types.
- `runLoad` owns the transaction: the other modules never `BEGIN`, `COMMIT` or `ROLLBACK`.
- Only a load that passes the gate changes `dim_customer`, `dim_date` or `fact_orders`.
- Read orders incrementally: a load never asks for changes at or before the saved watermark.
- Money stays in integer cents. No real clock or randomness: the report depends only on the data
  and `asOf`.
- Don't write answers in for particular values: EngiTrail checks the rules with its own data.

## Done means

- M1: the three sources land in raw incrementally, with the watermark, the newer-`updated_at` rule
  and payments de-duplicated; broken files fail the load and change nothing.
- M2: staging is cleaned as stated, customer keys never move, `dim_date` has no gaps, and the fact
  table has one row per order with its payments.
- M3: each check counts as stated; a blocked load leaves the marts and the report unchanged; a
  correction publishes what was held back; a re-run changes nothing.
- M4: every metric follows its definition, late payments and corrections change the right week,
  and `formatReport` prints the exact text.
- The starter tests and the template's own tests pass, and `npm run typecheck` is clean.

## Getting started

New to this? You need [Node.js](https://nodejs.org) 22.18 or newer. Then:

```sh
npm ci
npm test            # the starter tests fail until you build each milestone
npm run typecheck
npm run pipeline    # run the three sample days and print the weekly report
```

1. On GitHub, click **Use this template** to make your own copy of this repository.
2. In EngiTrail, open the challenge and connect your copy.
3. Plan your approach on the challenge's Plan board, then build it on the branch EngiTrail
   creates and open a pull request.

When you submit, EngiTrail runs these tests plus extra checks of the same rules on the commit you
submit. Their code isn't shown, so build to the rules above rather than to the tests.
