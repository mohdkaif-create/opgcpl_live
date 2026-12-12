/* Bootstrap for a real installation: permissions, default roles, the chart of accounts,
   an empty business profile and one administrator. No sample data of any kind.
   Demo/training data lives in prisma/seed-demo.ts (`npm run db:seed:demo`) — never run that on a live database. */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { ACTIONS, DEFAULT_ROLES, MODULES, ROLE_NOTES } from "../src/lib/rbac";
import { CHART } from "../src/lib/accounts-chart";
import { LISTS } from "../src/lib/master-lists";

async function main() {
  // SEED_BARE=1 ships no masters at all: only permissions, roles, the chart of accounts and one admin.
  const BARE = process.argv.includes("--bare") || process.env.SEED_BARE === "1";

  // Deduction rules read off the client's payment register (Nov 2026). Editable at Accounts → Department Bills → Deduction rules.
  if (!BARE) for (const r of [
    { state: null, head: "Income Tax TDS", percent: 2, base: "GROSS" },
    { state: null, head: "Labour Cess Tax", percent: 1, base: "GROSS" },
    { state: null, head: "GST TDS", percent: 2, base: "GROSS" },
    { state: null, head: "Security", percent: 5, base: "GROSS" },
    { state: "Uttar Pradesh", head: "Income Tax TDS", percent: 2, base: "WORK" },
    { state: "Uttar Pradesh", head: "Labour Cess Tax", percent: 1, base: "WORK" },
    { state: "Uttar Pradesh", head: "GST TDS", percent: 2, base: "WORK" },
  ]) if (!(await db.deductionRule.findFirst({ where: { state: r.state, head: r.head } }))) await db.deductionRule.create({ data: r });

  // Drop-down masters. These are starting values — the client edits them at Admin → Masters.
  if (!BARE) for (const [list, def] of Object.entries(LISTS))
    for (const [i, value] of def.defaults.entries())
      await db.lookup.upsert({ where: { list_value: { list, value } }, update: {}, create: { list, value, sortOrder: i, isSystem: true } });

  if ((await db.user.count()) > 0) { console.log("Already initialised — drop-down masters topped up, nothing else to do."); return; }

  // Permissions and the default roles. Both are editable later at Admin → Roles / Access.
  for (const m of MODULES) for (const a of ACTIONS) await db.permission.upsert({ where: { module_action: { module: m, action: a } }, update: {}, create: { module: m, action: a } });
  const perms = await db.permission.findMany();
  const roleIds: Record<string, string> = {};
  for (const [name, keys] of Object.entries(DEFAULT_ROLES)) {
    // Upsert, not create: a migration may already have inserted a role (the Client role is added
    // that way so existing installs get it too). A plain create hit the unique name and killed the
    // whole seed partway, leaving no administrator and no way to sign in.
    const wanted = perms.filter((p) => keys.includes(`${p.module}:${p.action}`));
    const r = await db.role.upsert({
      where: { name },
      update: {},
      create: { name, description: ROLE_NOTES[name] ?? null, isSystem: name === "Super Admin" },
    });
    const have = new Set((await db.rolePermission.findMany({ where: { roleId: r.id }, select: { permissionId: true } })).map((x) => x.permissionId));
    const missing = wanted.filter((p) => !have.has(p.id));
    if (missing.length) await db.rolePermission.createMany({ data: missing.map((p) => ({ roleId: r.id, permissionId: p.id })), skipDuplicates: true });
    roleIds[name] = r.id;
  }



  // Business profile is left blank — fill it in at Accounts → Settings before printing any document.
  await db.setting.create({ data: { key: "business", value: { name: "", address: "", gstin: "", pan: "", state: "", phone: "", email: "", bank: "", upi: "", terms: "", theme: "Classic" } } });

  // Chart of accounts used by the posting engine, plus one cash book with no opening balance.
  // Upsert, not create: a migration already inserts some of these codes on a fresh database.
  for (const a of CHART) await db.ledgerAccount.upsert({ where: { code: a.code }, update: {}, create: a });
  if (!BARE) {
    const cash = await db.ledgerAccount.upsert({ where: { code: "1001" }, update: {}, create: { code: "1001", name: "Cash in Hand", group: "ASSET", subGroup: "Cash & bank" } });
    await db.bankAccount.create({ data: { name: "Cash in Hand", type: "CASH", ledgerAccountId: cash.id, printOnInvoice: false } });
  }

  // One administrator. Override with ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD in .env before running.
  const email = (process.env.ADMIN_EMAIL ?? "admin@opgcpl.in").toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "Admin@12345";
  await db.user.create({ data: { name: process.env.ADMIN_NAME ?? "Administrator", email, passwordHash: await bcrypt.hash(password, 12), roleId: roleIds["Super Admin"], allSchemes: true, viewPersonal: true, mustChangePwd: true } });

  console.log(`Ready${BARE ? " (bare — no masters, no deduction rules, no cash book)" : ""}.\n  Sign in as ${email} with the password you set (default Admin@12345); a new password is required at first login.\n  Then: Accounts → Settings (business profile), Admin → Schemes, Admin → Users, Dhandera → Tariff.`);
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
