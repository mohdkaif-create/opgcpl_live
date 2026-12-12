/* Creates the administrator, or resets an existing one's password. Safe to run any number of
   times, on an empty database or a live one: it touches nothing but that single user.
   Needed because the main seed creates the admin once and fails if it is run again, which
   leaves no way back in if the password is lost or the seed did not finish.

   npm run db:admin
   npm run db:admin -- someone@firm.in "A Strong Pass 123"                                    */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";

async function main() {
  const [argEmail, argPass] = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const email = (argEmail ?? process.env.ADMIN_EMAIL ?? "admin@opgcpl.in").toLowerCase().trim();
  const password = argPass ?? process.env.ADMIN_PASSWORD ?? "Admin@12345";
  const name = process.env.ADMIN_NAME ?? "Administrator";

  const role =
    (await db.role.findFirst({ where: { name: "Super Admin" } })) ??
    (await db.role.findFirst({ where: { name: "Admin" } })) ??
    (await db.role.findFirst({ orderBy: { name: "asc" } }));
  if (!role) {
    console.error("No roles in the database — run `npm run db:migrate` and `npm run db:seed` first.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    await db.user.update({ where: { email }, data: { passwordHash, status: "ACTIVE", roleId: role.id, failedAttempts: 0, lockedUntil: null } });
    console.log(`Password reset for ${email} (role: ${role.name}).`);
  } else {
    await db.user.create({ data: { name, email, passwordHash, roleId: role.id } });
    console.log(`Administrator created: ${email} (role: ${role.name}).`);
  }
  console.log(`Sign in with:\n  ${email}\n  ${password}`);

  const n = await db.user.count();
  console.log(`Users in the database: ${n}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
