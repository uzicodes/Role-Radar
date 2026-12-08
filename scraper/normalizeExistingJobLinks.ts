import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeJobDescriptionUrl } from '../src/lib/normalizeJobDescriptionUrl';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
config({ path: resolve(repoRoot, '.env') });

const databaseUrl = process.env.DATABASE_URL;
let isNeonDatabase = false;
if (databaseUrl) {
  try {
    isNeonDatabase = new URL(databaseUrl).hostname.endsWith('.neon.tech');
  } catch {
    isNeonDatabase = false;
  }
}

if (!isNeonDatabase) {
  throw new Error('DATABASE_URL does not identify a Neon database; no rows were changed.');
}

const prisma = new PrismaClient();
const applyChanges = process.argv.includes('--apply');

async function main(): Promise<void> {
  const jobs = await prisma.job.findMany({ select: { id: true, link: true } });
  const normalizedJobs = jobs.map((job) => ({
    ...job,
    normalizedLink: normalizeJobDescriptionUrl(job.link),
  }));
  const finalLinkCounts = new Map<string, number>();

  for (const job of normalizedJobs) {
    finalLinkCounts.set(
      job.normalizedLink,
      (finalLinkCounts.get(job.normalizedLink) ?? 0) + 1,
    );
  }

  const changes = normalizedJobs.filter((job) => job.link !== job.normalizedLink);
  const safeChanges = changes.filter(
    (job) => finalLinkCounts.get(job.normalizedLink) === 1,
  );
  const collisionCount = changes.length - safeChanges.length;

  console.log(`Rows inspected: ${jobs.length}`);
  console.log(`Rows requiring normalization: ${changes.length}`);
  console.log(`Rows safe to update: ${safeChanges.length}`);
  console.log(`Rows skipped due to duplicate normalized links: ${collisionCount}`);

  if (!applyChanges) {
    console.log('Dry run only. Re-run with --apply to update safe rows.');
    return;
  }

  await prisma.$transaction(async (transaction) => {
    for (const job of safeChanges) {
      await transaction.job.update({
        where: { id: job.id },
        data: { link: job.normalizedLink },
      });
    }
  });

  console.log(`Updated ${safeChanges.length} job link(s).`);
}

main()
  .catch((error: unknown) => {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code)
        : 'unknown error';
    console.error(`Job link backfill failed (${code}).`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
