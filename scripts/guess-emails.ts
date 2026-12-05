import { eq } from 'drizzle-orm';
import { closeDb, emailCandidates, founders, getDb, startups } from '../apps/api/src/db/index.js';
import { checkDomainDns, generateEmailPatterns } from '../apps/api/src/services/emailfind/finder.js';

async function main() {
  const db = getDb();
  const limit = Number(process.argv[2] ?? 25);

  const allStartups = (await db.select().from(startups)).slice(0, limit);
  const allFounders = await db.select().from(founders);

  const domainChecks = new Map<string, Awaited<ReturnType<typeof checkDomainDns>>>();
  for (const s of allStartups) {
    const check = await checkDomainDns(s.domain, { probeCatchAll: false });
    domainChecks.set(s.id, check);
  }

  for (const founder of allFounders) {
    const startup = allStartups.find((s) => s.id === founder.startupId);
    const check = domainChecks.get(founder.startupId);
    if (!startup || !check) continue;

    const patterns = generateEmailPatterns(founder.name, startup.domain).slice(0, 3);
    await db.delete(emailCandidates).where(eq(emailCandidates.founderId, founder.id));
    if (patterns.length > 0) {
      await db.insert(emailCandidates).values(
        patterns.map((p) => ({
          founderId: founder.id,
          address: p.address,
          pattern: p.pattern,
          status: check.status,
          mxOk: check.mxOk,
          catchAll: check.catchAll,
          notes: check.notes,
        }))
      );
    }
  }

  console.log(`Updated DNS-checked email candidates for ${allStartups.length} startups.`);
  await closeDb();
}

main().catch(async (err) => {
  console.error(err);
  await closeDb();
  process.exit(1);
});
