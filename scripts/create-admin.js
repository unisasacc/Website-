// npm run create-admin — create, promote or password-reset ONE admin account
// (the recovery path if every admin is locked out).
//
// Credentials come from the environment only, never the command line:
//   CREATE_ADMIN_EMAIL, CREATE_ADMIN_PASSWORD (strong), CREATE_ADMIN_NAME (optional)
// Refuses a non-local/production database unless CREATE_ADMIN_ALLOW_REMOTE=true,
// so pointing it at production is always a deliberate act.
import mongoose from 'mongoose';
import { assertSafeDb, assertStrongPassword, connect, upsertAccount } from './_shared.js';

async function main() {
  assertSafeDb('CREATE_ADMIN_ALLOW_REMOTE');
  const email = process.env.CREATE_ADMIN_EMAIL;
  if (!email) throw new Error('Set CREATE_ADMIN_EMAIL and a strong CREATE_ADMIN_PASSWORD in .env (see .env.example).');
  const password = assertStrongPassword(process.env.CREATE_ADMIN_PASSWORD, 'CREATE_ADMIN_PASSWORD');

  const db = await connect();
  try {
    const result = await upsertAccount(
      db,
      { name: process.env.CREATE_ADMIN_NAME || 'Admin', email, password, role: 'admin' },
      { reset: true }
    );
    console.log(`admin: ${result.email} — ${result.action}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(`Create-admin failed: ${error.message}`);
  process.exit(1);
});
