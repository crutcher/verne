import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { environment, runScript, ScratchTree } from "../lib/script_test.ts";
import { entries, publish, restore, unchanged } from "./conformance_reuse.ts";

test("Julia answers move between checkouts, with the status and both streams intact", () => {
  const t = new ScratchTree();
  try {
    const a = t.path("one"), b = t.path("two $& λ");
    const shared = t.path("saved");
    t.write("first.code", "1\n");
    t.write("first.out", a + "/run/x.jl\n" + a);
    t.write("first.err", "at ~/one/run/x.jl");
    publish({ local: t.path("first"), shared }, a, t.dir);
    expect(readFileSync(shared, "utf8")).not.toContain("one");
    expect(restore({ local: t.path("second"), shared }, b, t.dir)).toBe(true);
    expect(readFileSync(t.path("second.code"), "utf8")).toBe("1\n");
    expect(readFileSync(t.path("second.out"), "utf8")).toBe(b + "/run/x.jl\n" + b);
    expect(readFileSync(t.path("second.err"), "utf8")).toBe("at ~/two $& λ/run/x.jl");
  } finally {
    t.remove();
  }
});

test("a signal, an incomplete run or a literal marker cannot become a hit", () => {
  const t = new ScratchTree();
  try {
    const run = { local: t.path("local"), shared: t.path("saved") };
    t.write("local.out", "");
    t.write("local.err", "");
    for (const code of ["", "137\n", "1\n", "0\n"]) {
      if (code) t.write("local.code", code);
      if (code === "1\n") t.write("local.err", "\0F");
      if (code === "0\n") {
        t.write("local.err", "");
        t.write("local.out", "\0H");
      }
      publish(run, t.dir, "");
      expect(existsSync(run.shared)).toBe(false);
    }
  } finally {
    t.remove();
  }
});

test("only the portable key ignores the folder, and it still names the mode, flags, tools and source", () => {
  const t = new ScratchTree();
  try {
    for (const d of ["a", "b"]) {
      t.write(d + "/run/x.jl", "println(1)");
      t.write(d + "/run/path.jl", "println(@__FILE__)");
      t.write(d + "/tools/tree.jl", "# tree");
      t.write(d + "/regenerate.sh", "# reference");
    }
    const keys = (dir: string, flag = "-O1") => entries(t.path(dir), t.dir, t.dir, [process.execPath, flag]);
    const a = keys("a"), b = keys("b");
    expect(a).toHaveLength(2);
    expect(a[0]!.local).not.toEqual(b[0]!.local);
    expect(a[0]!.shared).toEqual(b[0]!.shared);
    expect(a[0]!.shared).not.toEqual(a[1]!.shared);
    expect(a[0]!.shared).not.toEqual(keys("a", "-O2")[0]!.shared);
    t.write("a/tools/tree.jl", "# tree printer");
    expect(a[0]!.shared).not.toEqual(keys("a")[0]!.shared);
    t.write("a/tools/tree.jl", "# tree");
    t.write("a/run/x.jl", "println(2)");
    expect(a[0]!.shared).not.toEqual(keys("a")[0]!.shared);
  } finally {
    t.remove();
  }
});

test("unreadable records are misses", () => {
  const t = new ScratchTree();
  try {
    for (const data of ["[", "null", "{}", '["0\\n",42,""]']) {
      const shared = t.write("saved", data);
      expect(restore({ local: t.path("local"), shared }, t.dir, "")).toBe(false);
      expect(existsSync(t.path("local.code"))).toBe(false);
    }
  } finally {
    t.remove();
  }
});

test("answers are shared only if every expectation stayed as it is", () => {
  const t = new ScratchTree();
  try {
    const dir = t.mkdir("repo/tests"), git = (...a: string[]) => runScript(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: dir });
    expect(unchanged(dir)).toBe(false);
    git("init", "-q");
    t.write("repo/tests/x.out", "1\n");
    git("add", "."), git("commit", "-qm", "x");
    expect(unchanged(dir)).toBe(true);
    t.write("repo/tests/x.out", "2\n");
    expect(unchanged(dir)).toBe(false);
    git("checkout", "x.out");
    t.write("repo/tests/new.err", "");
    expect(unchanged(dir)).toBe(false);
  } finally {
    t.remove();
  }
});

test("a program that reads its surroundings is run each time, however it spells it", () => {
  const script = readFileSync(join(ROOT, "tests/conformance/regenerate.sh"), "utf8");
  const rule = /^surroundings=.*$/m.exec(script)![0] + "\n" + /^reads_surroundings\(\).*$/m.exec(script)![0];
  const reads = (s: string) => runScript(["bash", "-c", 'set -euo pipefail; eval "$1"; reads_surroundings <(printf "%s\\n" "$2")', "reads", rule, s]).status === 0;
  for (const s of ['println(readline("data.txt"))', 'include.(["x.jl"])', "foreach(include, files)", 'get(ENV, "X", "")',
    'read("x", String)', "map(readlines, files)", "map(read, files)", 'countlines("x")', 'evalfile("x.jl")', 'isdir("x")', 'filesize("x")', "pwd()",
    '"x" |> read |> length', '"x" |> isfile', 'map(open, ["x"])', "println(now())", "println(ARGS)", "Threads.nthreads()", "displaysize()",
    "myread = read", '#= a note =# open("x")']) {
    expect([s, reads(s)]).toEqual([s, true]);
  }
  for (const s of ["println(1)", "thread = 1", "includes = 2", "already(x) = x", "ENVELOPE = 3", "# we don't read or open a file here\nx = 1"]) expect([s, reads(s)]).toEqual([s, false]);
  // A long program with the name in its middle: a reader that stops early would break the pipe.
  expect(runScript(["bash", "-c", 'set -euo pipefail; eval "$1"; reads_surroundings <(seq 200000; echo "open(1)"; seq 200000)', "reads", rule]).status).toBe(0);
});

test("the real jl function replays a relocated record in another checkout", () => {
  const t = new ScratchTree();
  try {
    const script = readFileSync(join(ROOT, "tests/conformance/regenerate.sh"), "utf8");
    const jl = script.slice(script.indexOf("remember="), script.indexOf("# `write TARGET"));
    const command = ["/bin/sh"];
    const run = (name: string) => {
      const dir = t.mkdir(name, name + "/tools");
      t.write(name + "/regenerate.sh", script);
      t.write(name + "/tools/tree.jl", "# tree");
      t.write(name + "/run/x.jl", "echo $PWD; echo $PWD >&2; exit 1\n");
      const temp = t.mkdir(name + "/cache");
      const entry = entries(dir, temp, t.dir, command)[0]!;
      const hit = restore(entry, dir, "");
      // A stand-in interpreter prints the directory on each stream. jl owns
      // the key, the decision whether to run, and the exit code.
      const result = runScript(["bash", "-euo", "pipefail", "-c",
        `work=$PWD; julia=("$@")\n${jl}\njl split run/x.jl`, "test", ...command], {
        cwd: dir, env: environment({ CONFORMANCE_REUSE: "1", VERNE_REUSE_DIR: temp }),
      });
      expect(result.status).toBe(1);
      expect(result.stdout).toBe(dir + "\n");
      expect(result.stderr).toBe(dir + "\n");
      if (!hit) publish(entry, dir, "");
      return readFileSync(join(dir, "reused"), "utf8");
    };
    expect(run("one")).toBe("");
    expect(run("two")).toBe("\n");
  } finally {
    t.remove();
  }
});
