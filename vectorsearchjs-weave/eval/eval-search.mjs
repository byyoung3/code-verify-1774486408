import 'dotenv/config';
import fs from 'node:fs/promises';
import * as weave from 'weave';

function hitAtK(expectedId, results, k) {
  return results.slice(0, k).includes(expectedId) ? 1 : 0;
}

function reciprocalRank(expectedId, results) {
  const index = results.indexOf(expectedId);
  return index === -1 ? 0 : 1 / (index + 1);
}

async function scoreSnapshot(snapshot) {
  return {
    query: snapshot.query,
    expectedId: snapshot.expectedId,
    top1: hitAtK(snapshot.expectedId, snapshot.results, 1),
    top3: hitAtK(snapshot.expectedId, snapshot.results, 3),
    reciprocalRank: reciprocalRank(snapshot.expectedId, snapshot.results)
  };
}

const scoreSnapshotOp = weave.op(scoreSnapshot);

async function main() {
  await weave.init(process.env.WEAVE_PROJECT);

  const raw = await fs.readFile(new URL('./retrieval-snapshots.json', import.meta.url), 'utf8');
  const snapshots = JSON.parse(raw);

  const scored = [];
  for (const snapshot of snapshots) {
    const result = await scoreSnapshotOp(snapshot);
    scored.push(result);
    console.log(result);
  }

  const summary = {
    count: scored.length,
    avgTop1: scored.reduce((sum, item) => sum + item.top1, 0) / scored.length,
    avgTop3: scored.reduce((sum, item) => sum + item.top3, 0) / scored.length,
    meanReciprocalRank:
      scored.reduce((sum, item) => sum + item.reciprocalRank, 0) / scored.length
  };

  console.log('\nSummary');
  console.log(summary);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
