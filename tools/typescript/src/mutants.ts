/**
 * Mutation testing for proofs (#117; ported from `tools/python/mutants.py`, #829; the library is
 * `lib/mutants.ts`). `DOC` below is the command's `--help`.
 */
import {
  checkKnown,
  compareMutants,
  coverage,
  type Env,
  Known,
  libraryOf,
  pick,
  prepare,
  RATES,
  ratesSummary,
  realEnv,
  record,
  report,
  Run,
  runJobs,
  sampleChanged,
} from "../lib/mutants.ts";
import { writeErr, writeOut } from "../lib/output.ts";
import { pyFixed } from "../lib/pyrepr.ts";
import { Exit, pyStrip } from "../lib/toolkit.ts";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

export const DOC = `Mutation testing for proofs: is each contract strong enough to refuse a wrong body?

    bun tools/typescript/src/mutants.ts nat                        30 mutants at random, from every file of crates/math/nat/src
    bun tools/typescript/src/mutants.ts nat --fn shr               only in \`fn shr\`
    bun tools/typescript/src/mutants.ts expect --file run.rt       only in crates/rattle/expect/src/run.rt (repeatable)
    bun tools/typescript/src/mutants.ts nat --all --list           list them all, and build none
    bun tools/typescript/src/mutants.ts nat --check-known          check the known-survivors list, and build nothing
    bun tools/typescript/src/mutants.ts lexer --file token.rt --all --record   record one file's run (#1710)
    bun tools/typescript/src/mutants.ts lexer --coverage           which files have a current record, and build nothing
    bun tools/typescript/src/mutants.ts --changed origin/main      presubmit's sample: a few mutants of each crate changed
    bun tools/typescript/src/mutants.ts --rates                    each crate's kill rate over presubmit's samples here
    bun tools/typescript/src/mutants.ts syntax_matchers --all      a library nested in another crate's directory (#1709)

It makes small changes to the crate's code, one at a time (a comparison, an operator, a negation, a
literal, a deleted statement), and checks each: \`bazel build //crates/GROUP/NAME:NAME\`, then the crate's tests
(every test target under crates/GROUP/NAME, its laws included; \`--no-tests\` skips them, and \`--test TARGET\`
adds others). A proved crate should refuse every one: a change that still proves and passes
("survives") shows a contract that says too little, or code whose result doesn't depend on it. Some
survivors are equivalent to the original, such as \`i < n\` for \`i != n\` in a loop that counts up to n;
read each one.

Contracts, ghost code, comments and tests are left alone: a \`#[cfg(test)]\` module, inline to its
closing brace or in a file of its own (lower's \`lower_tests.rt\`), the item after \`#[test]\` or
\`#[cfg(test)]\`, and files named tests.rt.
Each file is restored after each build, and on SIGINT or SIGTERM (lib/plant.ts's lock and backups; after
a \`kill -9\`, \`bun tools/typescript/src/plant.ts --restore\`). A build that runs past \`--timeout\` counts as
neither.

Survivors that mean the same as the original are listed, with the reason, in tests/mutants/NAME.txt,
one a line: \`operator | the changed line | why\`. An entry matches that change in any of the crate's
files. A listed survivor doesn't fail the run, and a listed mutant that is now killed is reported, so
that the list stays true.

A big crate, whose whole run takes days, is recorded a file at a time instead (#1710): src/FILE.rt's
record is tests/mutants/NAME/FILE.txt, in the same form, and its entries match only in that file. Each
starts with a stamp, \`# ran at COMMIT (file BLOB): N mutants, K killed, S survived, T timed out\`, which
\`--all --record\` writes from a whole run of the file at a commit that has it as it is. The file's git
blob says whether it has changed since, even once a squash merge drops the commit: \`--coverage\` shows
each file's record as current, stale or missing. \`--record\` keeps the whys of the survivors still
listed, drops the entries killed now, and writes each new survivor with the why UNREAD, which
\`--check-known\` (and so presubmit) refuses until someone reads it. A crate keeps one kind of record.

\`--changed BASE\` is the full presubmit's sample (#117): the crates with a file the head itself changes
against BASE (under the crate's directory, or its known-survivors file): a file that differs between
BASE's tree and the head's and also changed since their merge base, so that layers \`main\` has
squash-merged since, or files \`main\` gained since, are not the head's (#2014). \`--count\` mutants of each (4 by
default here), seeded from the commit so that a rerun draws the same ones, one build at a time, and no
new mutant started past \`--budget\` seconds of the sample. It fails only on a survivor that the crate's file doesn't
list, and that \`main\` doesn't have too (a survivor in a file the head leaves as it is, when nothing else
the head changes in the crate is a spec, a record, a BUILD file or a test, is \`main\`'s: it is reported,
to be filed or recorded, and doesn't fail). A listed mutant that is killed now, or one that timed out,
is a note. Then each changed crate with no record for every file (records per file, or none yet;
#1710): \`--rate-count\` mutants (2) drawn from the whole crate, reported as a kill rate. Of those, only
a survivor in a file whose current record doesn't list it fails; one in a file with no current record
is counted in the rate and noted. Each crate's sample, with the seconds its mutants took, is appended
to build/mutants/rates.tsv, and \`--rates\` sums each crate's over every run there.
The crates take turns (#2502): every crate's first mutant, then every crate's second, and so on (those
with a record first, then the others in an order the seed draws), so a budget that ends part way leaves
no changed crate unsampled while another has two. A crate's first mutant is bound only by \`--budget\`;
a kill-rate crate's later ones, also by \`--rate-budget\` seconds (180) of the sample.
Before the budget starts, every crate to be sampled is built and tested as it is, warm, in one Bazel
command each with its output shown, so a crate that is broken fails with its real error (#2366). A
crate whose sample the budget leaves with no mutant built is a \`warning: mutant sample:\` line,
which \`merge_queue.ts presubmit wait\` repeats under a PASS.
\`bun tools/typescript/src/mutants.ts NAME --count N --seed S\` reruns one crate's sample, with the N and S it printed.

The draws are Python's \`random.Random(seed).sample\`, so a seed draws the mutants that mutants.py drew.`;

const USAGE = `usage: mutants.ts [-h] [--changed BASE] [--budget N] [--rate-count N] [--rate-budget N] [--no-log]
                  [--rates] [--file FILE] [--fn FN] [--count N] [--all] [--seed S] [--list]
                  [--timeout N] [--known PATH] [--no-tests] [--test TARGET] [--check-known]
                  [--record] [--coverage]
                  [crate]
`;

const OPTIONS = `positional arguments:
  crate                 the crate's name, as in crates/GROUP/NAME

options:
  -h, --help            show this help message and exit
  --changed BASE        sample the crates the head itself changes against BASE, in place of one crate (presubmit)
  --budget N            with --changed: start no mutant after this many seconds of the sample (default 900)
  --rate-count N        with --changed: how many mutants of each changed crate with no record for every file,
                        drawn from the whole crate for a kill rate (default 2; 0 skips them)
  --rate-budget N       with --changed: start no second or later kill-rate mutant of a crate after this many
                        seconds of the sample (default 180); each crate's first is bound only by --budget
  --no-log              with --changed: don't append to ${RATES}
  --rates               each crate's kill rate over every sample in ${RATES}, and build nothing
  --file FILE           only mutate this file of the crate's src/ (repeatable)
  --fn FN               only mutate this function
  --count N             how many mutants to build, at random (default 30; 4 each with --changed)
  --all                 build every mutant
  --seed S              the sample's seed (default 1; with --changed, from the commit)
  --list                list the mutants, and build none
  --timeout N           seconds a build or test may take (default 600)
  --known PATH          the known-survivors file (default tests/mutants/NAME.txt)
  --no-tests            only build; don't run the crate's tests
  --test TARGET         another test target that must also pass (repeatable)
  --check-known         check that each listed survivor is still a mutant of the crate, and each per-file record
                        is stamped and names a file the crate has, and build nothing
  --record              with --all: write each file's record, tests/mutants/NAME/FILE.txt, stamped with the
                        commit (#1710); a survivor not listed yet is written with the why UNREAD, to be read
  --coverage            which source files have a current record, a stale one, or none, and build nothing`;

export const HELP = `${USAGE}\n${DOC}\n\n${OPTIONS}\n`;

/** An argparse error: the usage and the message, to stderr, and status 2. */
class UsageError extends Error {}

export type Args = {
  crate: string | null;
  changed: string | null;
  budget: number;
  rateCount: number;
  rateBudget: number;
  noLog: boolean;
  rates: boolean;
  file: string[];
  onlyFn: string | null;
  count: number | null;
  all: boolean;
  seed: number | null;
  list: boolean;
  timeout: number;
  known: string | null;
  noTests: boolean;
  test: string[];
  checkKnown: boolean;
  record: boolean;
  coverage: boolean;
};

const FLAGS: Record<string, keyof Args> = {
  "--no-log": "noLog",
  "--rates": "rates",
  "--all": "all",
  "--list": "list",
  "--no-tests": "noTests",
  "--check-known": "checkKnown",
  "--record": "record",
  "--coverage": "coverage",
};
const INTS: Record<string, keyof Args> = {
  "--budget": "budget",
  "--rate-count": "rateCount",
  "--rate-budget": "rateBudget",
  "--count": "count",
  "--seed": "seed",
  "--timeout": "timeout",
};
const STRINGS: Record<string, keyof Args> = { "--changed": "changed", "--fn": "onlyFn", "--known": "known" };
const LISTS: Record<string, keyof Args> = { "--file": "file", "--test": "test" };

/** The command line, as argparse read mutants.py's (no abbreviated options). */
export function parseArgs(argv: string[]): Args | "help" {
  const args: Args = {
    crate: null,
    changed: null,
    budget: 900,
    rateCount: 2,
    rateBudget: 180,
    noLog: false,
    rates: false,
    file: [],
    onlyFn: null,
    count: null,
    all: false,
    seed: null,
    list: false,
    timeout: 600,
    known: null,
    noTests: false,
    test: [],
    checkKnown: false,
    record: false,
    coverage: false,
  };
  const set = args as unknown as Record<string, unknown>;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "-h" || arg === "--help") return "help";
    if (!arg.startsWith("-") || arg === "-" || /^-\d+$/.test(arg)) {
      if (args.crate !== null) throw new UsageError(`unrecognized arguments: ${arg}`);
      args.crate = arg;
      continue;
    }
    const eq = arg.indexOf("=");
    const [flag, inline] = eq >= 0 ? [arg.slice(0, eq), arg.slice(eq + 1)] : [arg, null];
    const flagKey = FLAGS[flag];
    if (flagKey !== undefined) {
      if (inline !== null) throw new UsageError(`argument ${flag}: ignored explicit argument '${inline}'`);
      set[flagKey] = true;
      continue;
    }
    const key = INTS[flag] ?? STRINGS[flag] ?? LISTS[flag];
    if (key === undefined) throw new UsageError(`unrecognized arguments: ${arg}`);
    const value = inline ?? argv[++i];
    if (value === undefined) throw new UsageError(`argument ${flag}: expected one argument`);
    if (INTS[flag] !== undefined) {
      if (!/^\s*[-+]?\d+\s*$/.test(value)) throw new UsageError(`argument ${flag}: invalid int value: '${value}'`);
      set[key] = Number.parseInt(value, 10);
    } else if (LISTS[flag] !== undefined) (set[key] as string[]).push(value);
    else set[key] = value;
  }
  return args;
}

/** `--rates`: each crate's kill rate over the log. */
function printRates(env: Env): number {
  const rows = ratesSummary(join(env.root, RATES));
  for (const [crate, samples, n, killed, last, each] of rows) {
    const head = n ? `${crate}: ${killed} of ${n} killed (${pyFixed((100 * killed) / n)}%) over ${samples} sample(s), the last ${last}` : `${crate}: ${samples} sample(s), none built`;
    env.out(head + (each === null ? "" : `, about ${pyFixed(each)} s a mutant`));
  }
  env.out(`${rows.length} crate(s) in ${RATES}`);
  return 0;
}

/** Why `--record` can't run as asked, or null. A record must be a whole run of each file, of the text the commit it is stamped with has. */
function recordProblem(env: Env, name: string, args: Args, known: Known, paths: string[]): string | null {
  if (!args.all || args.onlyFn || args.count !== null) return "--record takes --all, and neither --fn nor --count: a record is every mutant of each file";
  if (args.known || known.whole !== null) {
    const path = known.wholePath ?? join(env.root, "tests/mutants", `${name}.txt`);
    return `--record writes per-file records, and ${name} has one record for every file (${path.startsWith(`${env.root}/`) ? path.slice(env.root.length + 1) : path}): keep one kind`;
  }
  const changed = pyStrip(execFileSync("git", ["status", "--porcelain", "--", ...paths], { cwd: env.root, encoding: "utf8" }));
  if (changed) return `--record stamps the commit, but these files differ from it; commit them first:\n${changed}`;
  return null;
}

async function run(env: Env, args: Args): Promise<number> {
  if (args.rates) return printRates(env);
  if (args.changed) {
    if (args.crate || args.file.length || args.onlyFn || args.all || args.list || args.known || args.checkKnown || args.record || args.coverage) {
      throw new UsageError(
        "--changed takes no crate, and only --count, --rate-count, --seed, --budget, --rate-budget, --no-log, --timeout, --no-tests and --test",
      );
    }
    return sampleChanged(env, { ...args, changed: args.changed });
  }
  if (!args.crate) throw new UsageError("give a crate, or --changed BASE");
  const name = libraryOf(args.crate, env.libraryDirs());
  const prepared = prepare(env, name, args.file, args.onlyFn);
  const { crateDir, paths, sources } = prepared;
  let mutants = prepared.mutants;
  const target = env.label(name);
  const known = Known.load(env.root, name, crateDir, args.known);
  if (args.record) {
    const problem = recordProblem(env, name, args, known, paths);
    if (problem) throw new UsageError(problem);
  }
  if (!args.all) mutants = pick(mutants, args.count ?? 30, args.seed ?? 1, compareMutants);
  if (args.checkKnown) return checkKnown(env, name, crateDir, known);
  if (args.coverage) return coverage(env, name, crateDir, known);
  if (args.list) {
    for (const { path, i, op, line } of mutants) env.out(`${sources.rel.get(path)}:${i + 1}: ${op}: ${pyStrip(line)}`);
    env.out(`${mutants.length} mutant(s)`);
    return 0;
  }
  const tests = [...(args.noTests ? [] : env.crateTests(name)), ...args.test];
  const baseline = await env.build(target, args.timeout, tests);
  if (env.interrupted() !== null) {
    writeErr("interrupted\n");
    return 130;
  }
  if (baseline !== "survived") throw new Exit(`error: ${target} doesn't build, or its tests don't pass, as it is`);
  const result = new Run(name, known);
  const jobs = mutants.map((mutant, n) => ({ run: result, target, tests, sources, mutant, limit: null, tag: `[${n + 1}/${mutants.length}]` }));
  if (!(await runJobs(env, jobs, args.timeout))) return 130;
  report(env, result, sources);
  if (args.record) return record(env, name, crateDir, result, paths);
  return result.survivors.length || result.stale.length ? 1 : 0;
}

export async function main(argv: string[], env: Env = realEnv()): Promise<number> {
  try {
    const args = parseArgs(argv);
    if (args === "help") {
      writeOut(HELP);
      return 0;
    }
    return await run(env, args);
  } catch (e) {
    if (e instanceof UsageError) {
      writeErr(`${USAGE}mutants.ts: error: ${e.message}\n`);
      return 2;
    }
    if (e instanceof Exit) {
      writeErr(`${e.message}\n`);
      return e.status;
    }
    throw e;
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
