// npm run seed — create the first login accounts for a fresh/local install.
//
// Safety rules (see scripts/_shared.js):
// - Refuses a non-local or production database unless SEED_ALLOW_REMOTE=true.
// - No demo/test accounts and no default passwords: an account is created only when its
//   SEED_<ROLE>_EMAIL and a strong SEED_<ROLE>_PASSWORD are set in .env.
// - Existing accounts are left unchanged (pass --force to reset their password/role).
//
// Starter content (news, executives, …) is managed in the dashboard, not seeded here.
import mongoose from 'mongoose';
import { assertSafeDb, assertStrongPassword, connect, upsertAccount } from './_shared.js';

const ACCOUNTS = [
  { role: 'admin', prefix: 'SEED_ADMIN' },
  { role: 'faculty', prefix: 'SEED_FACULTY' },
  { role: 'student', prefix: 'SEED_STUDENT' },
  { role: 'alumni', prefix: 'SEED_ALUMNI' },
];

async function main() {
  assertSafeDb('SEED_ALLOW_REMOTE');
  const force = process.argv.includes('--force');
  const wanted = ACCOUNTS.filter(({ prefix }) => process.env[`${prefix}_EMAIL`]);
  if (!wanted.length) {
    throw new Error(
      'Nothing to seed: set at least SEED_ADMIN_EMAIL and a strong SEED_ADMIN_PASSWORD in .env ' +
        '(see .env.example). There are no built-in demo accounts or default passwords.'
    );
  }
  const accounts = wanted.map(({ role, prefix }) => ({
    role,
    name: process.env[`${prefix}_NAME`] || role[0].toUpperCase() + role.slice(1),
    email: process.env[`${prefix}_EMAIL`],
    password: assertStrongPassword(process.env[`${prefix}_PASSWORD`], `${prefix}_PASSWORD`),
  }));

  const db = await connect();
  try {
    for (const account of accounts) {
      const result = await upsertAccount(db, account, { reset: force });
      console.log(`${account.role}: ${result.email} — ${result.action}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(`Seed failed: ${error.message}`);
  process.exit(1);
});
