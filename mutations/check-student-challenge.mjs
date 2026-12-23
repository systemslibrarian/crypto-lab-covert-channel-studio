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
    from: 'const won = guess === bit;',
    to: 'const won = guess !== bit;',
    owner: 'checker and rendered title agree for correct and incorrect answers',
  },
  {
    id: 'invert-result-title-check',
    from: "title: won ? 'Correct timing class' : 'Incorrect timing class',",
    to: "title: won ? 'Incorrect timing class' : 'Correct timing class',",
    owner: 'checker and rendered title agree for correct and incorrect answers',
  },
  {
    id: 'reject-valid-result-type',
    from: 'if (raw === 0 || raw === 1) return raw;',
    to: 'if (raw === 0 && raw === 1) return raw;',
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'accept-any-truthy-result',
    from: 'if (raw === 0 || raw === 1) return raw;',
    to: 'if (raw === 0 || raw === 1 || raw === true) return Number(raw);',
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'invert-sample-argument-guard',
    from: 'if (argument !== null) return fail(new TypeError(ARGUMENT_MESSAGE));',
    to: 'if (argument === null) return fail(new TypeError(ARGUMENT_MESSAGE));',
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'invert-one-query-budget',
    from: 'if (sampled) return fail(new Error(REPEAT_MESSAGE));',
    to: 'if (!sampled) return fail(new Error(REPEAT_MESSAGE));',
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'forget-a-broken-rule',
    from: 'if (failure) throw failure;',
    to: 'if (false) throw failure;',
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'keep-game-open-after-answer',
    from: 'const guess = readGuess(answer);\n      closed = true;',
    to: 'const guess = readGuess(answer);',
    owner: 'oracle is one-shot, immutable, typed and fail-closed',
  },
  {
    id: 'remove-equal-observation-window',
    from: 'for (let index = 0; index < OBSERVED_GAPS; index += 1) {',
    to: 'for (let index = 0; index < (bit === 1 ? OBSERVED_GAPS : 160); index += 1) {',
    owner: 'equal windows remove the trivial trace-length class leak',
  },
  {
    id: 'one-fixed-seed-for-every-gap',
    from: 'return `${high}${low}`;',
    to: 'return `${high}${low}`.replace(/./g, \'0\');',
    owner: 'a game trace is the lab’s own generator with a fresh seed for every gap',
  },
  {
    id: 'fixed-message-bits',
    from: 'covertGap(platform.randomUint32() & 1, setting, seed)',
    to: 'covertGap(1, setting, seed)',
    owner: 'a game trace is the lab’s own generator with a fresh seed for every gap',
  },
  {
    id: 'fixed-hidden-class',
    from: 'const bit = platform.randomUint32() & 1;',
    to: 'const bit = (platform.randomUint32(), 1);',
    owner: 'a game trace is the lab’s own generator with a fresh seed for every gap',
  },
  {
    id: 'biased-setting-choice',
    from: 'if (value < limit) return value % count;',
    to: 'return value % count;',
    owner: 'the hidden class and the setting are fair, unbiased crypto draws',
  },
  {
    id: 'no-rounding-to-a-tenth',
    from: 'return Math.round(gap * 10) / 10;',
    to: 'return gap;',
    owner: 'clean gaps no longer show the generator’s 2^-32 grid',
  },
  {
    id: 'leak-setting-in-sample',
    from: "const view = Object.freeze({ trace: Object.freeze(trace), unit: 'milliseconds', length: trace.length });",
    to: "const view = Object.freeze({ trace: Object.freeze(trace), unit: 'milliseconds', length: trace.length, setting });",
    owner: 'the sample reveals only the trace, its unit and its length',
  },
  {
    id: 'wrong-setting-in-result-text',
    from: "return bit === 1 ? `covert, jitter ${setting} ms` : `clean, mean gap ${setting} ms`;",
    to: "return bit === 1 ? `covert, jitter ${setting} ms` : `clean, mean gap ${setting + 1} ms`;",
    owner: 'the result text and the record name the class and setting only after the answer',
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
