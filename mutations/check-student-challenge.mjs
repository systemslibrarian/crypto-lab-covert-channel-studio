import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const sourcePath = resolve(root, 'js/challenge/timing-game.js');
const original = readFileSync(sourcePath, 'utf8');
const evidencePath = resolve(root, 'docs/evidence/student-challenge-mutations.json');

const mutations = [
  {
    id: 'invert-win-check',
    from: 'won: guess === bit,',
    to: 'won: guess !== bit,',
    owner: 'checker and rendered title agree for correct and incorrect answers',
  },
  {
    id: 'invert-result-title-check',
    from: "title: guess === bit ? 'Correct timing class' : 'Incorrect timing class',",
    to: "title: guess !== bit ? 'Correct timing class' : 'Incorrect timing class',",
    owner: 'checker and rendered title agree for correct and incorrect answers',
  },
  {
    id: 'reject-valid-result-type',
    from: 'if (raw === 0 || raw === 1) return raw;',
    to: 'if (raw === 0 && raw === 1) return raw;',
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'invert-sample-argument-guard',
    from: "if (argument !== null) return fail(new TypeError('Call sample(None).'));",
    to: "if (argument === null) return fail(new TypeError('Call sample(None).'));",
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'invert-one-query-budget',
    from: "if (sampled) return fail(new Error('This game allows one sample(None) call.'));",
    to: "if (!sampled) return fail(new Error('This game allows one sample(None) call.'));",
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'remove-equal-observation-window',
    from: '    }).slice(0, 88);',
    to: '    });',
    owner: 'equal windows remove the trivial trace-length class leak',
  },
];

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return {
    command: [command, ...args].join(' '),
    status: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`.slice(-12_000),
  };
}

function buildHash() {
  const built = run('npm', ['run', 'build']);
  if (built.status !== 0) throw new Error(`production build failed:\n${built.output}`);
  const entry = readdirSync(resolve(root, 'dist/assets')).find((name) => /^index-[A-Za-z0-9_-]+\.js$/.test(name));
  if (!entry) throw new Error('production entry chunk index-<hash>.js was not found');
  const bytes = readFileSync(resolve(root, 'dist/assets', entry));
  return { ...built, entry, sha256: createHash('sha256').update(bytes).digest('hex') };
}

const evidence = {
  schema: 1,
  generatedUtc: new Date().toISOString(),
  baselineCommit: run('git', ['rev-parse', 'HEAD']).output.trim(),
  baseline: null,
  mutations: [],
  final: null,
};

try {
  evidence.baseline = buildHash();
  const baselineHash = evidence.baseline.sha256;
  for (const mutation of mutations) {
    const occurrences = original.split(mutation.from).length - 1;
    if (occurrences !== 1) throw new Error(`${mutation.id}: expected one source target, found ${occurrences}`);
    writeFileSync(sourcePath, original.replace(mutation.from, mutation.to));
    const mutatedBuild = buildHash();
    const test = run('node', ['--test', 'test/student-challenge.test.js']);
    if (mutatedBuild.sha256 === baselineHash) throw new Error(`${mutation.id}: production bundle hash did not change`);
    if (test.status === 0) throw new Error(`${mutation.id}: owning test stayed green`);
    writeFileSync(sourcePath, original);
    const restoredBuild = buildHash();
    const restoredTest = run('node', ['--test', 'test/student-challenge.test.js']);
    if (restoredBuild.sha256 !== baselineHash) throw new Error(`${mutation.id}: restored bundle hash differs from baseline`);
    if (restoredTest.status !== 0) throw new Error(`${mutation.id}: owning test did not recover`);
    evidence.mutations.push({
      ...mutation,
      source: 'js/challenge/timing-game.js',
      mutatedBuild,
      test,
      restoredBuild,
      restoredTest,
    });
  }
  evidence.final = { restored: readFileSync(sourcePath, 'utf8') === original, build: buildHash(), test: run('node', ['--test', 'test/student-challenge.test.js']) };
  if (!evidence.final.restored || evidence.final.build.sha256 !== evidence.baseline.sha256 || evidence.final.test.status !== 0) {
    throw new Error('final restoration gate failed');
  }
  mkdirSync(resolve(root, 'docs/evidence'), { recursive: true });
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(`Killed ${evidence.mutations.length} Challenge mutations; restored ${evidence.final.build.entry} at ${evidence.final.build.sha256}.`);
} finally {
  writeFileSync(sourcePath, original);
}
