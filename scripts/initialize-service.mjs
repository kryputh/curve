import { createApp } from '../server/app.mjs';

// Reuse the application's existing schema upgrades without starting a listener,
// retention jobs, fixture seeding or web maintenance.
if (!process.env.CURVE_DATABASE_URL) throw new Error('CURVE_DATABASE_URL is required.');
const runtime = await createApp({
  mode:'service', seed:false, databaseUrl:process.env.CURVE_DATABASE_URL,
});
try {
  const { rows } = await runtime.db.query("SELECT count(*)::int AS accounts FROM accounts");
  console.log(JSON.stringify({schema:'initialized',storage:'postgresql',accounts:rows[0].accounts,fixtures:false}));
} finally {
  await runtime.close();
}
