/* Wipes ALL data from every table and loads the bootstrap again (roles, chart of accounts, one admin).
   Use before handing the system over, or to start testing from a clean slate: `npm run db:reset`.
   `npm run db:reset:bare` goes further: no drop-down master values, no deduction rules, no cash book —
   every master is then created by hand in the application.
   Refuses to run when NODE_ENV=production unless CONFIRM_RESET=yes is set. */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { db } from "../src/lib/db";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.CONFIRM_RESET !== "yes") {
    console.error("Refusing to wipe a production database. Set CONFIRM_RESET=yes if you really mean it."); process.exit(1);
  }
  // Guard: never wipe a database that already holds entered work. `--yes` overrides.
  if (!process.argv.includes("--yes")) {
    const work = (await db.measurementEntry.count()) + (await db.raBill.count()) + (await db.deptBill.count())
      + (await db.journalEntry.count()) + (await db.scheme.count()) + (await db.boqItem.count());
    if (work > 0) {
      console.error(
        `Refusing to wipe: this database already holds ${work} entered record(s) — schemes, BOQ, measurement, bills or ledger entries.\n` +
        `If you really want to erase everything and start again, run it with --yes:\n` +
        `  npx tsx prisma/reset.ts --bare --yes`);
      await db.$disconnect(); process.exit(1);
    }
  }

  const rows = await db.$queryRaw<{ tablename: string }[]>`select tablename from pg_tables where schemaname = 'public' and tablename not like '\\_prisma%'`;
  if (!rows.length) { console.error("No tables found — run `npm run db:migrate` first."); process.exit(1); }
  const list = rows.map((r) => `"${r.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  console.log(`Cleared ${rows.length} tables.`);
  await db.$disconnect();
  const bare = process.argv.includes("--bare");
  execFileSync("npx", ["tsx", "prisma/seed.ts"], { stdio: "inherit", env: { ...process.env, SEED_BARE: bare ? "1" : "" } });
}

main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
