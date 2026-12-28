/**
 * Tests of tools/shell/julia_probe.sh, with stand-ins for `julia`, so that they need no Julia. (Ported
 * from tools/python/julia_probe_test.py, #2005: its 11 cases, one test each.)
 */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { environment, runScript, ScratchTree, type ScriptRun } from "../lib/script_test.ts";
import { ROOT } from "../lib/toolkit.ts";

const PROBE = join(ROOT, "tools/shell/julia_probe.sh");
const WANT = readFileSync(join(ROOT, "tools/reference_julia"), "utf8").trim();
const FLAGS = readFileSync(join(ROOT, "tools/reference_julia_flags"), "utf8").trim();

// Each answers `-e 'print(VERSION)'` with its version, and any other run with its arguments.
const ANSWER = `
[ "$*" = "--startup-file=no -e print(VERSION)" ] && { printf %s "$version"; exit 0; }
echo "$version: $*"
`;
/** Julia itself, of `version`: a first argument `+...` is a file that isn't there. */
const binary = (version: string) => `#!/bin/sh\nversion=${version}\ncase "$1" in +*) echo "no such file: $1" >&2; exit 1 ;; esac\n` + ANSWER;
/** juliaup's launcher, whose default is another version. */
const LAUNCHER = `#!/bin/sh\nversion=1.12.6\n[ "$1" = "+${WANT}" ] && { version=${WANT}; shift; }\n` + ANSWER;
/** The reference's own binary as juliaup keeps it: it also says where it is. */
const OWN = `#!/bin/sh\nversion=${WANT}\n[ "$*" = "--startup-file=no -e print(Sys.BINDIR)" ] && { printf %s "$(dirname "$0")"; exit 0; }\n` + ANSWER;
const DEPOT = `.julia/juliaup/julia-${WANT}+0.x64.linux.gnu/bin`;

/**
 * The probe's run with `julia` first on the path (none if null), and a home with no juliaup in it, or
 * one that `home` fills; the home's path reads `HOME` in the output.
 */
function probe(julia: string | null, args: string[], opts: { home?: (tree: ScratchTree) => void; env?: Record<string, string> } = {}): ScriptRun {
  const tree = new ScratchTree("julia-probe-");
  try {
    tree.mkdir("bin");
    if (julia !== null) tree.tool("bin/julia", julia);
    opts.home?.(tree);
    const drop = (k: string) => ["JULIA", "JULIAUP_HOME", "JULIAUP_DEPOT_PATH"].includes(k);
    const env = environment({ PATH: `${tree.path("bin")}:/usr/bin:/bin`, HOME: tree.dir, ...(opts.env ?? {}) }, drop);
    const run = runScript([PROBE, ...args], { env });
    return { ...run, stdout: run.stdout.replaceAll(tree.dir, "HOME") };
  } finally {
    tree.remove();
  }
}

test("the reference's own binary", () => {
  const run = probe(binary(WANT), ["-e", "1 + 1"]);
  expect([run.status, run.stdout], run.stderr).toEqual([0, `${WANT}: ${FLAGS} -e 1 + 1\n`]);
});

test("juliaup's launcher with another default", () => {
  const run = probe(LAUNCHER, ["a.jl", "b"]);
  expect([run.status, run.stdout], run.stderr).toEqual([0, `${WANT}: ${FLAGS} a.jl b\n`]);
});

test("the profile's flags come first", () => {
  expect(FLAGS.split(/\s+/).slice(0, 1)).toEqual(["-O1"]);
  const run = probe(binary(WANT), ["-O2", "a.jl"]);
  expect(run.stdout, run.stderr).toBe(`${WANT}: ${FLAGS} -O2 a.jl\n`);
});

test("the command it would run", () => {
  const run = probe(LAUNCHER, ["--command"]);
  expect([run.status, run.stdout.split("\n")], run.stderr).toEqual([0, ["julia", `+${WANT}`, ...FLAGS.split(/\s+/), ""]]);
});

test("the caller's variables that change answers are cleared", () => {
  const names = ["JULIA_USE_FLISP_LOWERING", "JULIA_PROJECT", "JULIA_LOAD_PATH"];
  // This stand-in also prints whichever of them it sees.
  const julia = binary(WANT) + `env | grep -E "^(${names.join("|")})=" || true\n`;
  const run = probe(julia, ["-e", "1 + 1"], { env: Object.fromEntries(names.map(n => [n, "1"])) });
  expect([run.status, run.stdout], run.stderr).toEqual([0, `${WANT}: ${FLAGS} -e 1 + 1\n`]);
});

test("another Julia is refused", () => {
  const run = probe(binary("1.12.6"), ["-e", "1 + 1"]);
  expect([run.status, run.stdout]).toEqual([1, ""]);
  expect(run.stderr).toContain(WANT);
});

test("every place tried is named", () => {
  const run = probe(binary("1.12.6"), ["--command"]);
  expect(run.status).toBe(1);
  expect(run.stderr).toContain("julia: Julia 1.12.6");
  expect(run.stderr).toContain(`julia +${WANT}: no run`);
});

test("no julia on the path, and juliaup's launcher in the home", () => {
  const run = probe(null, ["a.jl"], { home: tree => tree.tool(".juliaup/bin/julia", LAUNCHER) });
  expect([run.status, run.stdout], run.stderr).toEqual([0, `${WANT}: ${FLAGS} a.jl\n`]);
});

test("no launcher, and juliaup's own copy of the version", () => {
  const run = probe(binary("1.12.6"), ["--command"], { home: tree => tree.tool(`${DEPOT}/julia`, OWN) });
  expect([run.status, run.stdout.split("\n")], run.stderr).toEqual([0, [`HOME/${DEPOT}/julia`, ...FLAGS.split(/\s+/), ""]]);
});

test("a julia named in the environment comes first", () => {
  const other = new ScratchTree("julia-probe-named-");
  try {
    const named = other.tool("myjulia", binary(WANT));
    const run = probe(binary("1.12.6"), ["--command"], { env: { JULIA: named } });
    expect([run.status, run.stdout.split("\n")[0]], run.stderr).toEqual([0, named]);
  } finally {
    other.remove();
  }
});

test("the binary's directory", () => {
  const run = probe(null, ["--bindir"], { home: tree => tree.tool(`${DEPOT}/julia`, OWN) });
  expect([run.status, run.stdout], run.stderr).toEqual([0, `HOME/${DEPOT}\n`]);
});
