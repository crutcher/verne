// Tests of tools/typescript/src/inventory.ts, the inventory's command (ported from tools/python/inventory.py,
// #829): its command line, the measurement with stand-in drivers (a session a file, the one-by-one retry,
// `--reuse`), and the sources from a scratch Julia checkout (an in-tree package, a pinned one fetched into
// the cache, and one whose pin can't be fetched).
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type Pinned, writeLock } from "../lib/julia_registry.ts";
import { type Env, main, measure, parseArgs, sources, UsageError } from "./inventory.ts";

let tmp = "";
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "inventory-cli-test-"));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const hex = (s: string) => Buffer.from(s).toString("hex");
const write = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

/** The calls a stand-in driver got, and a run of it by `answer`. */
interface Driven {
  calls: { prog: string; input: string; timeout: number }[];
  errs: string[];
}

function standIn(build: string, answer: (prog: string, input: string) => string[] | null): Env & Driven {
  const calls: Driven["calls"] = [];
  const errs: string[] = [];
  return {
    calls,
    errs,
    build,
    runDriver: async (prog, input, timeout) => {
      calls.push({ prog: prog.split("/").at(-1) ?? "", input, timeout });
      return answer(prog, input);
    },
    splitRoot: () => {
      throw new Error("no Julia here");
    },
    juliaCommit: () => "c0ffee",
    referenceJulia: () => "1.14.0-rc1",
    gitHead: () => "abcdef0123",
    today: () => "2026-12-28",
    copyDrivers: () => {
      throw new Error("no bazel-bin here");
    },
    err: (t) => errs.push(t),
  };
}

describe("the command line", () => {
  test("defaults, and options", () => {
    const a = parseArgs(["measure", "base", "stdlib", "--reuse", "--drivers", "/d", "--verne=v1"]);
    expect(a).toMatchObject({ command: "measure", roots: ["base", "stdlib"], reuse: true, drivers: "/d", verne: "v1", ref: null });
    expect(parseArgs(["-h"])).toBe("help");
  });

  test("errors, as argparse words them", () => {
    expect(() => parseArgs([])).toThrow(new UsageError("the following arguments are required: command, roots"));
    expect(() => parseArgs(["analyze"])).toThrow(new UsageError("the following arguments are required: roots"));
    expect(() => parseArgs(["lower", "base"])).toThrow(/invalid choice: 'lower'/);
    expect(() => parseArgs(["analyze", "core"])).toThrow(/argument roots: invalid choice: 'core' \(choose from 'base', 'stdlib', 'packages'\)/);
    expect(() => parseArgs(["analyze", "base", "--out"])).toThrow(new UsageError("argument --out: expected one argument"));
    expect(() => parseArgs(["analyze", "base", "--rev", "x"])).toThrow(new UsageError("unrecognized arguments: --rev"));
  });

  test("a usage error is status 2", async () => {
    expect(await main(["nothing", "base"], standIn(tmp, () => null))).toBe(2);
  });
});

describe("measure", () => {
  /** A base root: a.jl with three statements (the middle a module, measured by its body), b.jl with one. */
  function root(): { build: string; drivers: string } {
    const build = join(tmp, "build");
    const d = join(build, "base");
    write(join(d, "base/a.jl"), "x = 1\nmodule M end\nf() = 2\n");
    write(join(d, "base/b.jl"), "g(x) = x\n");
    write(
      join(d, "stmts.tsv"),
      [
        ["base/a.jl", "", "1", "1", "0", "5", "head:="],
        ["base/a.jl", "", "2", "2", "6", "12", "head:module"],
        ["base/a.jl", "", "3", "3", "19", "7", "head:= sig:other"],
        ["base/b.jl", "", "1", "1", "0", "8", "head:="],
      ]
        .map((r) => `${r.join("\t")}\n`)
        .join(""),
    );
    const drivers = join(tmp, "drivers");
    write(join(drivers, "lower_driver_unproved"), "lower");
    write(join(drivers, "syntax_driver_unproved"), "syntax");
    return { build, drivers };
  }

  const lowers = hex("top\nslots \nreturn 1\n");
  const refused = hex("top\nslots \nunreachable\n");

  test("a session a file, its answers read; a module's row says so", async () => {
    const { build, drivers } = root();
    const env = standIn(build, (prog, input) => {
      if (prog.endsWith("syntax_driver_unproved")) return input.includes(hex("g(x)")) ? ["1,2,error,bad;3,4,warning,w"] : ["ok"];
      return input.trimEnd().split("\n").map((l) => (l.includes(hex("f() = 2")) ? refused : lowers));
    });
    const hashes = await measure(env, "base", drivers);
    expect(Object.keys(hashes)).toEqual(["lower", "syntax"]);
    const d = join(build, "base");
    expect(readFileSync(join(d, "results.tsv"), "utf8").split("\n").map((l) => l.split("\t").at(-1))).toEqual(["lowers", "module", "refused", "lowers", ""]);
    expect(readFileSync(join(d, "parse.tsv"), "utf8")).toBe("base/a.jl\t0\t-\nbase/b.jl\t1\t1,2,error,bad\n");
    // Base's statements are lowered in `base`, a file's in one session, the module left out
    const ir = env.calls.filter((c) => c.prog === "lower_driver_unproved");
    expect(ir.map((c) => c.input)).toEqual([`ir ${hex("x = 1")} base\nir ${hex("f() = 2")} base\n`, `ir ${hex("g(x) = x")} base\n`]);
    expect(env.errs).toEqual(["base/a.jl 3\n", "base/b.jl 1\n"]);
  });

  test("a session that answers short is run again a statement at a time; one that times out is `timeout`", async () => {
    const { build, drivers } = root();
    const env = standIn(build, (prog, input) => {
      if (prog.endsWith("syntax_driver_unproved")) return null;
      if (input.split("\n").length > 2) return [lowers];
      return input.includes(hex("f() = 2")) ? null : [lowers];
    });
    await measure(env, "base", drivers);
    const d = join(build, "base");
    expect(readFileSync(join(d, "results.tsv"), "utf8").split("\n")[2]?.split("\t").at(-1)).toBe("timeout");
    expect(readFileSync(join(d, "parse.tsv"), "utf8")).toBe("base/a.jl\t-1\ttimeout\nbase/b.jl\t-1\ttimeout\n");
    expect(env.calls.filter((c) => c.timeout === 60).length).toBe(2);
  });

  test("--reuse keeps the outcomes of a file whose statements and drivers are unchanged", async () => {
    const { build, drivers } = root();
    const answer = (prog: string, input: string) =>
      prog.endsWith("syntax_driver_unproved") ? ["ok"] : input.trimEnd().split("\n").map(() => refused);
    const first = standIn(build, answer);
    const hashes = await measure(first, "base", drivers);
    const d = join(build, "base");
    writeFileSync(join(d, "meta.json"), JSON.stringify({ drivers: { syntax: hashes.syntax, lower: hashes.lower } }));
    const before = readFileSync(join(d, "results.tsv"), "utf8");
    // b.jl's statement moves: only it is measured again
    write(join(d, "stmts.tsv"), readFileSync(join(d, "stmts.tsv"), "utf8").replace("base/b.jl\t\t1\t1\t0\t8", "base/b.jl\t\t1\t1\t0\t7"));
    const again = standIn(build, (prog, input) => (prog.endsWith("syntax_driver_unproved") ? ["ok"] : input.trimEnd().split("\n").map(() => lowers)));
    await measure(again, "base", drivers, true);
    const after = readFileSync(join(d, "results.tsv"), "utf8").split("\n");
    expect(after.slice(0, 3)).toEqual(before.split("\n").slice(0, 3));
    expect(after[3]).toBe("base/b.jl\t\t1\t1\t0\t7\thead:=\tlowers");
    expect(again.calls.map((c) => c.input)).toEqual([`validate ${hex("g(x) = x\n")}\n`, `ir ${hex("g(x) = ")} base\n`]);
    // other drivers: nothing is kept
    write(join(drivers, "lower_driver_unproved"), "a newer lower");
    const third = standIn(build, answer);
    await measure(third, "base", drivers, true);
    expect(third.calls.length).toBe(4);
  });

  test("measure through main: meta.json gains the Verne, the day, the module and the drivers", async () => {
    const { build, drivers } = root();
    write(join(build, "base/meta.json"), `${JSON.stringify({ root: "base", julia: "1.14.0-rc1", sources: { julia_ref: "c0ffee" } }, null, 1)}\n`);
    const env = standIn(build, (prog, input) => (prog.endsWith("syntax_driver_unproved") ? ["ok"] : input.trimEnd().split("\n").map(() => lowers)));
    expect(await main(["measure", "base", "--drivers", drivers], env)).toBe(0);
    const meta = JSON.parse(readFileSync(join(build, "base/meta.json"), "utf8"));
    expect(Object.keys(meta)).toEqual(["root", "julia", "sources", "verne", "measured", "module", "drivers"]);
    expect([meta.verne, meta.measured, meta.module]).toEqual(["abcdef0123", "2026-12-28", "Base"]);
    expect(readFileSync(join(build, "base/meta.json"), "utf8").startsWith('{\n "root": "base",\n "julia": "1.14.0-rc1",\n "sources": {\n  "julia_ref": "c0ffee"\n }')).toBe(true);
  });
});

const git = (cwd: string, ...args: string[]) => {
  const done = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "init.defaultBranch=main", ...args], { cwd, encoding: "utf8" });
  if (done.status !== 0) throw new Error(`git ${args.join(" ")}: ${done.stderr}`);
  return done.stdout.trim();
};

describe("sources", () => {
  test("base from the checkout; stdlib's in-tree packages, pinned ones fetched, and those that can't be", () => {
    const pkg = join(tmp, "Pinned.jl");
    write(join(pkg, "src/Pinned.jl"), "module Pinned end\n");
    write(join(pkg, "src/sub/more.jl"), "x = 1\n");
    write(join(pkg, "README.md"), "not code\n");
    git(pkg, "init", "-q");
    git(pkg, "config", "uploadpack.allowAnySHA1InWant", "true");
    git(pkg, "add", ".");
    git(pkg, "commit", "-qm", "pinned");
    const sha = git(pkg, "rev-parse", "HEAD");

    const julia = join(tmp, "julia");
    write(join(julia, "base/Base.jl"), "baremodule Base end\n");
    write(join(julia, "base/README.md"), "kept: base is copied whole\n");
    write(join(julia, "stdlib/Dates/src/Dates.jl"), "module Dates end\n");
    write(join(julia, "stdlib/Dates/src/notes.txt"), "left out\n");
    write(join(julia, "stdlib/Dates/test/runtests.jl"), "left out: not src/\n");
    write(join(julia, "stdlib/Pinned.version"), `PINNED_BRANCH = main\nPINNED_SHA1 = ${sha}\nPINNED_GIT_URL := ${pkg}\n`);
    write(join(julia, "stdlib/Gone.version"), `GONE_SHA1 = ${"0".repeat(40)}\nGONE_GIT_URL := ${join(tmp, "nowhere")}\n`);
    write(join(julia, "stdlib/NoUrl.version"), `NOURL_SHA1 = ${"1".repeat(40)}\n`);
    git(julia, "init", "-q");
    git(julia, "add", ".");
    git(julia, "commit", "-qm", "julia");
    const ref = git(julia, "rev-parse", "HEAD");

    const build = join(tmp, "build");
    const env = standIn(build, () => null);
    expect(sources(env, "base", julia, ref)).toEqual({ julia_ref: ref });
    expect(existsSync(join(build, "base/base/Base.jl"))).toBe(true);
    expect(existsSync(join(build, "base/base/README.md"))).toBe(true);

    const got = sources(env, "stdlib", julia, ref);
    expect(got.packages).toEqual({ Dates: "in-tree", Pinned: "external" });
    expect(got.external).toEqual({ Pinned: { branch: "main", sha, url: pkg } });
    expect(Object.keys(got.not_measured ?? {})).toEqual(["Gone", "NoUrl"]);
    expect(got.not_measured?.Gone).toMatch(/^not fetched: Command \['git', '-C', '.*', 'fetch', '-q', '--depth', '1', '.*', '0{40}'\] returned non-zero exit status 128\.$/);
    expect(got.not_measured?.NoUrl).toBe("not fetched: 'url'");
    const d = join(build, "stdlib/stdlib");
    expect(existsSync(join(d, "Dates/src/Dates.jl"))).toBe(true);
    expect(existsSync(join(d, "Dates/src/notes.txt"))).toBe(false);
    expect(existsSync(join(d, "Dates/test"))).toBe(false);
    expect(existsSync(join(d, "Pinned/src/sub/more.jl"))).toBe(true);
    expect(existsSync(join(build, "stdlib/tmp"))).toBe(false);
    expect(existsSync(join(build, `cache/Pinned-${sha.slice(0, 12)}/.git`))).toBe(true);
  });

  test("packages: each the lock pins, fetched at its commit, its tree checked; its sets and pin in the meta", () => {
    const repo = join(tmp, "Lib.jl");
    write(join(repo, "Lib/src/Lib.jl"), "module Lib end\n");
    write(join(repo, "Lib/README.md"), "not code\n");
    write(join(repo, "NoSrc/x.jl"), "x = 1\n");
    git(repo, "init", "-q");
    git(repo, "config", "uploadpack.allowAnySHA1InWant", "true");
    git(repo, "add", ".");
    git(repo, "commit", "-qm", "lib");
    const commit = git(repo, "rev-parse", "HEAD");
    const tree = (p: string) => git(repo, "rev-parse", `HEAD:${p}`);
    const pinned: Pinned = { name: "Lib", uuid: "u", version: "1.2.0", repo, subdir: "Lib", tree: tree("Lib"), commit, found: "tag v1.2.0", sets: ["s", "t"], requires: [] };
    const lock = join(tmp, "packages.tsv");
    write(lock, writeLock({ registry: { url: "r", commit }, julia: { version: "1.14.0-rc2", commit } }, [
      pinned,
      { ...pinned, name: "NoSrc", subdir: "NoSrc", tree: tree("NoSrc"), sets: ["deps"] },
      { ...pinned, name: "Moved", tree: "9".repeat(40), sets: ["deps"] },
    ]));
    const build = join(tmp, "build");
    const env = { ...standIn(build, () => null), packagesLock: lock };
    const got = sources(env, "packages", "unused", "REF");
    expect(got.packages).toEqual({ Lib: "registry" });
    expect(got.pins).toEqual({ Lib: { version: "1.2.0", repo, subdir: "Lib", tree: tree("Lib"), commit } });
    expect(got.sets).toEqual({ Lib: ["s", "t"], NoSrc: ["deps"], Moved: ["deps"] });
    expect(got.not_measured?.NoSrc).toBe("no src/ at the pin");
    expect(got.not_measured?.Moved).toMatch(/^not fetched: .*the lock says 9{40}$/);
    expect(existsSync(join(build, "packages/packages/Lib/src/Lib.jl"))).toBe(true);
    expect(existsSync(join(build, "packages/packages/Lib/README.md"))).toBe(false);
  });

  test("sources through main writes the meta afresh", async () => {
    const julia = join(tmp, "julia");
    write(join(julia, "base/Base.jl"), "baremodule Base end\n");
    git(julia, "init", "-q");
    git(julia, "add", ".");
    git(julia, "commit", "-qm", "julia");
    const build = join(tmp, "build");
    write(join(build, "base/meta.json"), '{"verne": "old"}');
    expect(await main(["sources", "base", "--julia-src", julia, "--ref", "HEAD"], standIn(build, () => null))).toBe(0);
    expect(readFileSync(join(build, "base/meta.json"), "utf8")).toBe('{\n "root": "base",\n "julia": "1.14.0-rc1",\n "sources": {\n  "julia_ref": "HEAD"\n }\n}\n');
    // with no --ref, the reference Julia's commit, which this checkout hasn't: git's failure, status 1
    expect(await main(["sources", "base", "--julia-src", julia], standIn(build, () => null))).toBe(1);
  });
});
