/**
 * Runtime compatibility matrix.
 *
 * Runs the bundled `@opentf/std` test suite on JS runtimes and records how each
 * one did. Every runtime executes the *same* prebuilt bundle, so differences in
 * the numbers are differences in the runtime, never in the build.
 *
 * Three modes:
 *
 *   tsr matrix       (builds the bundle, then sweeps)
 *   esdev packages/std/__tests__/_matrix/runtime-matrix.js         (sweep only, bundle must already exist)
 *       Local sweep. Runs every engine found on PATH. Handy for a quick check,
 *       but it cannot cover multiple Node majors — CI is the source of truth.
 *
 *   esdev packages/std/__tests__/_matrix/runtime-matrix.js --engine node --id node20 --label "Node.js 20" \
 *       --out results/node20.json
 *       Single runtime, for one CI matrix job.
 *
 *   esdev packages/std/__tests__/_matrix/runtime-matrix.js --aggregate results/
 *       Merges per-runtime results into `results.json` and splices the
 *       docs page. Rewrites nothing when the numbers are unchanged, so CI only
 *       raises a PR on real drift.
 *
 * Adding a runtime: one entry in ENGINES, one id in ORDER, one CI matrix entry.
 */
import { exists, file, mkdir, readDir, write } from 'runtime:fs';
import { dirname, fromFileURL, join, relative, resolve } from 'runtime:path';
import { env, args as procArgs } from 'runtime:process';
import { Command } from 'runtime:system';

const HERE = dirname(fromFileURL(import.meta.url));
const STD = resolve(HERE, '..', '..');
const ROOT = resolve(STD, '..', '..');
const REPORT = join(HERE, 'results.json');
const DOC = join(ROOT, 'website', 'app', 'docs', 'env-support', 'page.mdx');

const BUNDLE = env.MATRIX_BUNDLE ?? join(HERE, 'bundle', 'test-bundle.mjs');
const PROBE = env.MATRIX_PROBE ?? join(HERE, 'probe.mjs');

const ENGINES = {
  node: { label: 'Node.js', bin: 'node', args: (f) => [f] },
  bun: { label: 'Bun', bin: 'bun', args: (f) => [f] },
  deno: { label: 'Deno', bin: 'deno', args: (f) => ['run', '-A', f] },
  esrun: { label: 'ES-Runtime', bin: 'esrun', args: (f) => [f] },
  llrt: { label: 'LLRT', bin: 'llrt', args: (f) => [f] },
  qjs: { label: 'QuickJS', bin: 'qjs', args: (f) => [f] },
};

/** Display order in the published table. Unlisted ids sort last, alphabetically. */
const ORDER = [
  'node20',
  'node22',
  'node24',
  'node26',
  'node',
  'bun',
  'deno',
  'esrun',
  'llrt',
  'qjs',
];

/**
 * Failures we have already diagnosed. Anything unmatched is reported as
 * `unknown`, and the aggregate step refuses to publish it — an unexplained
 * failure must stay visible rather than blending into a count.
 */
const KNOWN_ISSUES = [
  {
    match:
      /^(?:DateTime|Duration)\b|^Json > (?:isJSONValue > objects|tryStringifyJSON > temporal)/,
    requires: 'Intl.DateTimeFormat',
    affects: ['DateTime', 'Duration.between'],
    category: 'missing-capability',
    reason:
      'Time zones need `Intl.DateTimeFormat`, so without it `DateTime` throws an error saying so, ' +
      'as do the parts of `Duration` that measure from a date. LLRT 0.10 made `Intl` and ' +
      '`Temporal` optional and leaves them out of its release builds.',
  },
  {
    engines: ['node20'],
    match: /Security > linear time on hostile strings > wordWrap with hard/,
    requires: null,
    affects: ['wordWrap', 'stringWidth', 'stringReverse'],
    category: 'runtime-deviation',
    reason:
      "Node.js 20's `Intl.Segmenter` takes quadratic time, so splitting a very long string into " +
      'characters is slow. Results are correct. Node.js 20 is no longer maintained, and later ' +
      'versions are fast.',
  },
  {
    engines: ['esrun'],
    match: /TtlCache > expires an entry once its lifetime passes/,
    requires: null,
    affects: ['sleep', 'TtlCache'],
    category: 'runtime-deviation',
    reason:
      '`setTimeout` counts its delay from the start of the current tick rather than from the ' +
      'call, so a timer set after synchronous work fires early by as long as that work took. ' +
      'The fix belongs in the runtime.',
  },
  {
    engines: ['llrt'],
    match:
      /Security > (?:linear time on hostile strings > Decimal|nesting depth > isJSONValue)/,
    requires: null,
    affects: ['Decimal', 'isJSONValue'],
    category: 'runtime-deviation',
    reason:
      'LLRT caps `JSON.parse` at 1,024 nested levels and a `BigInt` at about a million bits, below ' +
      'the sizes these tests use. Ordinary values are unaffected.',
  },
  {
    // LLRT exposes an early Temporal implementation, but its zoned-date-time
    // fields, offsets, transitions and millisecond rounding do not agree with
    // the current Temporal specification. Keep this scoped to LLRT: these are
    // conformance assertions and must remain a release blocker elsewhere.
    engines: ['llrt'],
    match:
      /DateTime \(intl backend\) > formatting > toISOString round-trips exactly|DateTime \(temporal backend\)|DateTime backend equivalence|Duration with DateTime/,
    requires: null,
    affects: ['DateTime', 'Duration'],
    category: 'runtime-deviation',
    reason:
      "LLRT's Temporal implementation returns invalid zone offsets and disagrees with the current " +
      'Temporal semantics for fields, transitions and milliseconds. The DateTime fallback is correct; ' +
      'the fix belongs in LLRT.',
  },
  {
    engines: ['llrt'],
    match:
      /Json > tryParseJSON > (?:reviver|temporal)|Json > tryStringifyJSON > (?:bigint with replacer array|temporal)/,
    requires: null,
    affects: ['tryParseJSON', 'tryStringifyJSON'],
    category: 'runtime-deviation',
    reason:
      "LLRT's JSON implementation does not correctly support revivers, Temporal values and replacer " +
      'arrays in these cases. The fix belongs in LLRT.',
  },
  {
    engines: ['llrt'],
    match:
      /Object > the recursion depth cap|diffObject > handles inherited names|Security > nesting depth > flattenObject/,
    requires: null,
    affects: [
      'clone',
      'isEqual',
      'deepFreeze',
      'merge',
      'mergeAll',
      'diffObject',
      'flattenObject',
      'stringifyQueryString',
    ],
    category: 'runtime-deviation',
    reason:
      "LLRT exhausts its JavaScript stack before the library's documented 512-level recursion limit, " +
      'so the expected limit boundary cannot be reached. The fix belongs in LLRT.',
  },
  {
    engines: ['llrt'],
    match:
      /Object > prototype pollution > (?:own __proto__ keys never become a prototype|flattenObject drops unsafe branches at any depth|a flatten -> unflatten round trip stays clean|clone keeps unsafe keys as plain data)/,
    requires: null,
    affects: ['flattenObject', 'unflattenObject'],
    category: 'runtime-deviation',
    reason:
      "LLRT's `JSON.parse` drops own `__proto__` properties instead of keeping them as data, so the " +
      'prototype-safety cases cannot be represented correctly. The fix belongs in LLRT.',
  },
  {
    match: /isBlob/,
    requires: 'Blob.toStringTag',
    affects: ['isBlob'],
    category: 'runtime-deviation',
    reason:
      'Runtime `Blob` is missing `Symbol.toStringTag`, so `Object.prototype.toString.call(blob)` ' +
      'returns `[object Object]`. This deviates from the File API spec; the fix belongs in the runtime.',
  },
  {
    match: /stringWidth|stringReverse|truncate|wordWrap/,
    requires: 'Intl.Segmenter',
    affects: ['stringWidth', 'stringReverse', 'wordWrap'],
    category: 'missing-capability',
    reason:
      'Grapheme segmentation needs `Intl.Segmenter`. Runtimes built without full ICU cannot ' +
      'count, reverse or wrap multi-codepoint characters correctly. Text that is entirely ' +
      'printable ASCII is measured without segmenting and works everywhere.',
  },
  {
    match: /toLocaleString|toRelative/,
    requires: 'Intl.DurationFormat',
    affects: ['Duration'],
    category: 'missing-capability',
    reason:
      'Localised duration text needs `Intl.DurationFormat` and ' +
      '`Intl.RelativeTimeFormat`. Where either is absent `Duration` falls back to ' +
      'English rather than throwing, so only the wording differs — and `format` ' +
      'is locale-independent and unaffected. A failure here means the runtime ' +
      'has the API but not the locale data behind it.',
  },
  {
    match: /formatCompact|formatCurrency|formatNumber/,
    requires: 'Intl.NumberFormat',
    affects: ['formatCompact', 'formatCurrency', 'formatNumber'],
    category: 'missing-capability',
    reason:
      'Number formatting needs `Intl.NumberFormat`. Runtimes built without ICU cannot format ' +
      'compact notation, currencies, or a plain number with grouping separators.',
  },
  {
    match: /formatList > follows the locale/,
    requires: 'Intl.ListFormat',
    affects: ['formatList'],
    category: 'missing-capability',
    reason:
      'Localised list joining needs `Intl.ListFormat`. Where it is absent `formatList` falls ' +
      'back to the English forms rather than throwing, so only the language differs and the ' +
      'shape of the output is unchanged — every other `formatList` test passes on such a ' +
      'runtime. Only this one asserts a non-English result.',
  },
  {
    match: /splits every byte into its own chunk/,
    requires: 'TextDecoder stream: true',
    affects: ['streamToText', 'streamToLines'],
    category: 'runtime-deviation',
    reason:
      'Runtime `TextDecoder` ignores the `stream: true` option, so the trailing bytes of a ' +
      'multi-byte character split across two chunks are decoded as replacement characters ' +
      'instead of being held back for the next call. Required by the Encoding spec; the fix ' +
      'belongs in the runtime. Text arriving in whole characters per chunk is unaffected.',
  },
  {
    match: /uuid|randomInt|randomBytes|randomFloat|hash|hmac/i,
    requires: 'crypto.getRandomValues',
    affects: ['uuidv4', 'uuidv7', 'randomInt', 'randomBytes', 'randomFloat'],
    category: 'missing-capability',
    reason: 'Requires the Web Crypto API via `globalThis.crypto`.',
  },
  {
    // Only the tests that actually depend on an early exit running the
    // generator's `finally`. Matching the whole `streamToIter` suite would
    // excuse unrelated breakage on this runtime as a known deviation.
    match:
      /fromIterAsync|streamToIter > (?:cancels|leaves the stream open)|zipIterAsync > closes the sources/,
    requires: null,
    affects: ['fromIterAsync', 'streamToIter', 'zipIterAsync'],
    category: 'runtime-deviation',
    reason:
      'Runtime does not perform `IteratorClose` when a `for await...of` loop exits early, so a ' +
      '`finally` block in an async generator never runs. Required by ECMA-262; the equivalent ' +
      'sync `for...of` path is handled correctly. The fix belongs in the runtime. For ' +
      '`streamToIter` this means a `break` neither cancels the stream nor releases the reader ' +
      'lock, so the stream stays locked — drain it rather than exiting early on this runtime.',
  },
  {
    match:
      /startOf week lands on Monday|renders every token|emits quoted text literally|localises names only/,
    requires: 'Intl.DateTimeFormat names',
    affects: ['DateTime'],
    category: 'missing-capability',
    reason:
      'Month and weekday names come from `Intl.DateTimeFormat`, which a runtime built without ' +
      'the name tables still exposes while silently ignoring the `month` and `weekday` options ' +
      'and returning a numeric date. Only the `MMM`, `MMMM`, `EEE` and `EEEE` tokens are ' +
      'affected; every other token is computed arithmetically and is unaffected, as is the rest ' +
      'of `DateTime`. Supplying the names ourselves would mean bundling the locale data the ' +
      'module exists to avoid.',
  },
];

const CATEGORY_LABEL = {
  'missing-capability': 'Missing platform API',
  'runtime-deviation': 'Runtime spec deviation',
  unknown: 'Undiagnosed',
};

// ---------------------------------------------------------------- helpers

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[key] = next;
        i++;
      } else {
        out[key] = true;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

/** Runtimes print version banners in wildly different shapes; keep just the number. */
const normalizeVersion = (raw) =>
  raw.match(/\d+\.\d+\.\d+[\w.-]*/)?.[0] ?? raw.trim();

const text = new TextDecoder();

async function exec(bin, args, timeoutMs) {
  try {
    const out = await new Command(bin, { args, timeout: timeoutMs }).output();
    if (out.success) {
      return { ok: true, stdout: text.decode(out.stdout) };
    }
    return {
      ok: false,
      stdout: text.decode(out.stdout) + text.decode(out.stderr),
    };
  } catch (err) {
    return {
      ok: false,
      stdout: err?.message ?? String(err),
      error: err?.message ?? String(err),
    };
  }
}

async function detectVersion(engine) {
  const res = await exec(engine.bin, ['--version'], 15_000);
  return res.ok ? normalizeVersion(res.stdout.split('\n')[0]) : null;
}

function extract(marker, output) {
  const line = output.split('\n').find((l) => l.includes(marker));
  if (!line) return null;
  try {
    return JSON.parse(line.slice(line.indexOf(marker) + marker.length));
  } catch {
    return null;
  }
}

function classify(failure, caps, engineId) {
  for (const issue of KNOWN_ISSUES) {
    if (issue.engines && !issue.engines.includes(engineId)) continue;
    if (!issue.match.test(failure.title)) continue;
    // Only blame a capability gap when the capability is genuinely absent.
    if (issue.requires && caps && caps[issue.requires] === true) continue;
    return {
      category: issue.category,
      reason: issue.reason,
      requires: issue.requires,
      affects: issue.affects ?? [],
    };
  }
  return {
    category: 'unknown',
    reason: 'Not yet diagnosed.',
    requires: null,
    affects: [],
  };
}

/** Runs one engine and returns its result record. */
async function measure(id, engine, label) {
  const version = await detectVersion(engine);
  if (!version) return { id, label, status: 'not-measured' };

  const caps = extract(
    '__PROBE_JSON__',
    (await exec(engine.bin, engine.args(PROBE), 60_000)).stdout,
  );
  const out = await exec(engine.bin, engine.args(BUNDLE), 300_000);
  const results = extract('__RESULTS_JSON__', out.stdout);

  if (!results) {
    return {
      id,
      label,
      version,
      status: 'error',
      capabilities: caps,
      error: (out.stdout || out.error || '')
        .trim()
        .split('\n')
        .slice(-8)
        .join('\n'),
    };
  }

  return {
    id,
    label,
    version,
    status: results.failed === 0 ? 'pass' : 'partial',
    passed: results.passed,
    failed: results.failed,
    total: results.total,
    percent: Number(((results.passed / results.total) * 100).toFixed(1)),
    capabilities: caps,
    failures: results.failures.map((f) => ({
      title: f.title,
      message: f.message,
      ...classify(f, caps, id),
    })),
  };
}

/**
 * `JSON.stringify` always expands arrays, which Biome's formatter rejects — it
 * inlines short ones. Rather than replicate those rules, defer to Biome itself
 * so the committed file is canonical and a drift PR never fails formatting.
 */
async function formatWithBiome(filePath) {
  const bin = join(ROOT, 'node_modules', '.bin', 'biome');
  if (!(await exists(bin))) {
    throw new Error(
      `Cannot format ${relative(ROOT, filePath)}: ${bin} not found. Run \`pnpm install\` first.`,
    );
  }
  await new Command(bin, { args: ['format', '--write', filePath] }).output();
}

async function requireBundle() {
  if (await exists(BUNDLE)) return;
  throw new Error(
    `Missing ${BUNDLE}.\nBuild it first:\n  tsr build\n  tsr matrix:bundle`,
  );
}

const summarize = (r) =>
  r.status === 'not-measured'
    ? `${r.label.padEnd(14)} not installed, skipping`
    : r.status === 'error'
      ? `${r.label.padEnd(14)} ${r.version} — could not run suite`
      : `${r.label.padEnd(14)} ${String(r.version).padEnd(12)} ${r.passed}/${r.total} (${r.percent}%)${r.failed ? `  ${r.failed} failed` : ''}`;

// ---------------------------------------------------------------- rendering

function renderSection(report) {
  const measured = report.runtimes.filter((r) => r.status !== 'not-measured');
  const total = measured.find((r) => r.total)?.total ?? 0;

  const lines = [
    `_Measured on ${report.generatedAt} against \`${report.package}@${report.version}\`, ` +
      `running the full suite of ${total} tests on each runtime._`,
    '',
    '| Runtime | Version | Tests passing | Status |',
    '| --- | --- | --- | --- |',
  ];

  for (const r of measured) {
    const icon =
      r.status === 'pass' ? '✅' : r.status === 'partial' ? '⚠️' : '❌';
    const nearComplete =
      r.status === 'partial' && r.total > 0 && r.passed / r.total > 0.99;
    const status =
      r.status === 'pass'
        ? 'Fully supported'
        : nearComplete
          ? `Near-complete (${r.failed} test${r.failed === 1 ? '' : 's'} failing)`
          : r.status === 'partial'
            ? 'Partial'
            : 'Failed to run';
    const score = r.total ? `${r.passed} / ${r.total} (${r.percent}%)` : '—';
    lines.push(
      `| ${r.label} | \`${r.version}\` | ${score} | ${icon} ${status} |`,
    );
  }

  for (const r of measured) {
    if (!r.failures?.length) continue;

    // One entry per distinct cause, not per failing assertion.
    const byCause = new Map();
    for (const f of r.failures) {
      const key = `${f.category}|${f.requires}|${f.reason}`;
      if (!byCause.has(key))
        byCause.set(key, { ...f, count: 0, affects: new Set(f.affects) });
      const e = byCause.get(key);
      e.count++;
      for (const a of f.affects) e.affects.add(a);
    }

    lines.push('', `### ${r.label} ${r.version}`, '');
    for (const c of byCause.values()) {
      const affected = [...c.affects].map((a) => `\`${a}\``).join(', ');
      lines.push(
        `**${CATEGORY_LABEL[c.category]}${c.requires ? ` — \`${c.requires}\` unavailable` : ''}** ` +
          `(${c.count} test${c.count === 1 ? '' : 's'})`,
        '',
        c.reason,
        '',
        affected
          ? `Affected utilities: ${affected}. Everything else works as expected.`
          : '',
        '',
      );
    }
  }

  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const START = '{/* MATRIX:START */}';
const END = '{/* MATRIX:END */}';

async function spliceDoc(report) {
  if (!(await exists(DOC))) return false;
  const doc = await file(DOC).text();
  if (!doc.includes(START) || !doc.includes(END)) {
    throw new Error(
      `${relative(ROOT, DOC)} is missing the ${START} / ${END} markers.`,
    );
  }
  const next = `${doc.slice(0, doc.indexOf(START) + START.length)}\n\n${renderSection(report)}\n\n${doc.slice(doc.indexOf(END))}`;
  if (next === doc) return false;
  await write(DOC, next);
  return true;
}

/**
 * The comparable shape of a report: everything except timestamps and timings.
 * Durations vary run to run and would otherwise raise a PR on every schedule.
 */
const comparable = (report) =>
  JSON.stringify(
    report.runtimes.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status,
      passed: r.passed,
      failed: r.failed,
      total: r.total,
      capabilities: r.capabilities,
      failures: (r.failures ?? []).map((f) => ({
        title: f.title,
        category: f.category,
        requires: f.requires,
      })),
    })),
  );

// ---------------------------------------------------------------- modes

const args = parseArgs(procArgs);
const stdPkg = JSON.parse(await file(join(STD, 'package.json')).text());

/** Every `.json` file under a directory, recursively. */
async function findJson(dir, found = []) {
  for (const entry of await readDir(dir)) {
    const full = join(dir, entry.name);
    if (entry.isDir) await findJson(full, found);
    else if (entry.name.endsWith('.json')) found.push(full);
  }
  return found;
}

if (args.aggregate) {
  const dir =
    args.aggregate === true
      ? join(ROOT, 'results')
      : resolve(ROOT, args.aggregate);
  const files = await findJson(dir);

  if (files.length === 0)
    throw new Error(`No result JSON files found under ${dir}`);

  const runtimes = [];
  for (const f of files) runtimes.push(JSON.parse(await file(f).text()));
  runtimes.sort((a, b) => {
    const ia = ORDER.indexOf(a.id);
    const ib = ORDER.indexOf(b.id);
    return (
      (ia === -1 ? Number.POSITIVE_INFINITY : ia) -
        (ib === -1 ? Number.POSITIVE_INFINITY : ib) || a.id.localeCompare(b.id)
    );
  });

  const undiagnosed = runtimes.flatMap((r) =>
    (r.failures ?? [])
      .filter((f) => f.category === 'unknown')
      .map((f) => `${r.label}: ${f.title} — ${f.message}`),
  );

  const previous = (await exists(REPORT))
    ? JSON.parse(await file(REPORT).text())
    : null;
  const report = {
    generatedAt: new Date().toISOString().slice(0, 10),
    package: stdPkg.name,
    version: stdPkg.version,
    runtimes,
  };

  for (const r of runtimes) console.log(`- ${summarize(r)}`);

  if (undiagnosed.length) {
    console.log(
      `\n::error::${undiagnosed.length} undiagnosed failure(s) — add a KNOWN_ISSUES entry in runtime-matrix.js`,
    );
    for (const u of undiagnosed) console.log(`   ${u}`);
    throw new Error(
      `${undiagnosed.length} undiagnosed failure(s); refusing to publish.`,
    );
  }

  const drifted =
    !previous ||
    comparable(previous) !== comparable(report) ||
    previous.version !== report.version;

  /** Human-readable drift lines, shared by the log, the job summary and the PR comment. */
  const driftLines = [];
  if (drifted && previous) {
    for (const r of report.runtimes) {
      const before = previous.runtimes.find((p) => p.id === r.id);
      if (!before) {
        driftLines.push(
          `- **${r.label}** \`${r.version}\` — ${r.passed}/${r.total} (newly measured)`,
        );
      } else if (before.passed !== r.passed) {
        const arrow = r.passed > before.passed ? '📈' : '📉';
        driftLines.push(
          `- ${arrow} **${r.label}** — ${before.passed}/${before.total} → **${r.passed}/${r.total}**${before.version !== r.version ? ` (runtime \`${before.version}\` → \`${r.version}\`)` : ''}`,
        );
      } else if (before.version !== r.version) {
        driftLines.push(
          `- **${r.label}** — runtime \`${before.version}\` → \`${r.version}\`, same ${r.passed}/${r.total}`,
        );
      }
    }
    for (const p of previous.runtimes) {
      if (!report.runtimes.some((r) => r.id === p.id))
        driftLines.push(`- **${p.label}** — no longer measured`);
    }
  }

  if (args.check) {
    // PR mode: report what the numbers are, change nothing. Contributors never
    // hand-generate results that only CI can produce.
    console.log(
      drifted
        ? '\nNumbers differ from the committed results.json:'
        : '\nNo drift from the committed results.json.',
    );
    for (const l of driftLines) console.log(`  ${l.replace(/\*\*/g, '')}`);
    if (drifted)
      console.log(
        '\nInformational — the matrix is refreshed automatically after merge.',
      );
  } else if (!drifted) {
    console.log('\nNo drift — results.json left untouched.');
  } else {
    await write(REPORT, `${JSON.stringify(report, null, 2)}\n`);
    await formatWithBiome(REPORT);
    await spliceDoc(report);
    console.log('\nNumbers drifted — updated results.json and the docs page.');
  }

  const markdown = `## Runtime compatibility\n\n${renderSection(report)}\n${driftLines.length ? `\n### Changes vs committed matrix\n\n${driftLines.join('\n')}\n` : ''}`;

  // Consumed by the workflow to decide whether to open a PR.
  if (env.GITHUB_OUTPUT) {
    await write(env.GITHUB_OUTPUT, `drifted=${drifted}\n`, { append: true });
  }
  if (env.GITHUB_STEP_SUMMARY) {
    await write(env.GITHUB_STEP_SUMMARY, markdown, { append: true });
  }
  // Posted as a sticky PR comment so reviewers see the numbers without leaving the PR.
  if (env.MATRIX_COMMENT_FILE) {
    await write(env.MATRIX_COMMENT_FILE, markdown);
  }
} else if (args.engine) {
  const engine = ENGINES[args.engine];
  if (!engine)
    throw new Error(
      `Unknown engine "${args.engine}". Known: ${Object.keys(ENGINES).join(', ')}`,
    );

  await requireBundle();
  const id = args.id ?? args.engine;
  const result = await measure(id, engine, args.label ?? engine.label);
  console.log(`- ${summarize(result)}`);
  for (const f of result.failures ?? [])
    console.log(`    ${f.category}: ${f.title}`);

  const out = args.out
    ? resolve(ROOT, args.out)
    : join(ROOT, 'results', `${id}.json`);
  await mkdir(dirname(out), { recursive: true });
  await write(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`  -> ${relative(ROOT, out)}`);

  if (result.status === 'not-measured') {
    throw new Error(`${engine.bin} is not installed in this job.`);
  }
} else {
  // Local sweep. Cannot cover multiple Node majors; CI is authoritative.
  await requireBundle();
  console.log(
    `Running @opentf/std ${stdPkg.version} test suite across local runtimes...\n`,
  );

  const runtimes = [];
  for (const [id, engine] of Object.entries(ENGINES)) {
    const result = await measure(id, engine, engine.label);
    console.log(`- ${summarize(result)}`);
    runtimes.push(result);
  }

  const report = {
    generatedAt: new Date().toISOString().slice(0, 10),
    package: stdPkg.name,
    version: stdPkg.version,
    runtimes,
  };
  console.log(`\n${renderSection(report)}`);
  console.log(
    '\nLocal run only — not written to disk. CI covers every Node major and is the\n' +
      'source of truth for results.json. Use --aggregate to publish.',
  );
}
