import { afterAll, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnRunner, type Runner } from "../lib/merge_queue.ts";
import { ScratchTree } from "../lib/script_test.ts";
import { hunks, main, type Env } from "./restack.ts";

const trees: ScratchTree[] = [];
afterAll(() => { for (const t of trees) t.remove(); });

/** A bare origin with main, and a clone `work` with identity set; `held` PR branches carry in-batch.
 * `linked`: work in a linked worktree of the clone instead, as every pool worktree is. */
function fixture(held: string[] = [], linked = false) {
  const tree = new ScratchTree("restack-");
  trees.push(tree);
  const sh = (cwd: string, ...cmd: string[]) => {
    const r = spawnRunner(cmd, cwd);
    if (r.status !== 0) throw new Error(`${cmd.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const origin = tree.mkdir("origin.git");
  let work = tree.path("work");
  sh(origin, "git", "init", "-q", "--bare", "-b", "main");
  sh(tree.dir, "git", "clone", "-q", origin, work);
  const g = (...a: string[]) => sh(work, "git", ...a);
  g("config", "user.name", "t"); g("config", "user.email", "t@t");
  const put = (f: string, text: string, msg: string) => { writeFileSync(join(work, f), text); g("add", f); g("commit", "-q", "-m", msg); };
  put("a.txt", "one\ntwo\nthree\n", "start");
  g("push", "-q", "origin", "HEAD:main");
  if (linked) { const wt = tree.path("linked"); g("worktree", "add", "-q", "--detach", wt); work = wt; }
  const run: Runner = (cmd, cwd, input) => {
    if (cmd[0] !== "gh") return spawnRunner(cmd, cwd, input);
    const b = cmd[cmd.indexOf("--head") + 1]!;
    return { status: 0, stdout: JSON.stringify(held.includes(b) ? [{ number: 9, url: "p/9", labels: [{ name: "in-batch" }] }] : []), stderr: "" };
  };
  let printed = "";
  const judged: string[][] = [];
  let verdict = 0;
  const env: Env = { run, cwd: work, out: (s) => { printed += s; }, judge: async (a) => { judged.push(a); return verdict; } };
  const go = async (...argv: string[]) => { printed = ""; const code = await main(argv, env); return { code, out: printed }; };
  /** Moves origin/main on by one commit made on a side clone. */
  const upstream = (f: string, text: string, msg: string) => {
    const side = tree.path(`side${Math.random()}`);
    sh(tree.dir, "git", "clone", "-q", origin, side);
    writeFileSync(join(side, f), text);
    sh(side, "git", "add", f);
    sh(side, "git", "-c", "user.name=u", "-c", "user.email=u@u", "commit", "-q", "-m", msg);
    sh(side, "git", "push", "-q", "origin", "HEAD:main");
  };
  return { g, put, go, upstream, work, judged, setVerdict: (v: number) => { verdict = v; } };
}

test("a stack moves onto the new main in one call, its lower branch with it", async () => {
  const f = fixture();
  f.g("switch", "-q", "-c", "l1"); f.put("b.txt", "b\n", "layer one");
  f.g("switch", "-q", "-c", "l2"); f.put("c.txt", "c\n", "layer two");
  f.upstream("z.txt", "z\n", "other work (#7)");
  const r = await f.go();
  expect(r.code).toBe(0);
  expect(r.out).toMatch(/restack: l2 onto origin\/main@\w+ \| moved: (l1 l2|l2 l1) \| checks: none \| pushed: no/);
  expect(f.g("log", "--format=%s", "l1")).toBe("layer one\nother work (#7)\nstart");
  expect(f.g("log", "--format=%s", "l2").split("\n")[0]).toBe("layer two");
});

test("a lower layer that landed as a squash merge is skipped, and the lower branch stays", async () => {
  const f = fixture();
  f.g("switch", "-q", "-c", "l1"); f.put("b.txt", "b\n", "layer one");
  f.g("switch", "-q", "-c", "l2"); f.put("c.txt", "c\n", "layer two");
  f.upstream("b.txt", "b\n", "layer one (#5)");
  const r = await f.go();
  expect(r.code).toBe(0);
  expect(r.out).toContain("moved: l2 | skipped landed: 1");
  expect(f.g("log", "--format=%s", "l2")).toBe("layer two\nlayer one (#5)\nstart");
});

test("a conflict prints its three sides and the upstream PR; --continue refuses markers, then finishes and pushes", async () => {
  const f = fixture();
  f.g("switch", "-q", "-c", "l1"); f.put("a.txt", "one\nmine\nthree\n", "my change");
  f.g("push", "-q", "-u", "origin", "l1");
  f.upstream("a.txt", "one\ntheirs\nthree\n", "their change (#7)");
  const r = await f.go("--push", "--check", "static");
  expect(r.code).toBe(1);
  expect(r.out).toContain("restack: conflict applying");
  expect(r.out).toContain("a.txt (upstream: #7)");
  expect(r.out).toMatch(/upstream:\n +theirs\n +base:\n +two\n +yours:\n +mine/);
  expect((await f.go("--continue")).out).toContain("conflict markers remain: a.txt:");
  writeFileSync(join(f.work, "a.txt"), "one\ntheirs and mine\nthree\n");
  const done = await f.go("--continue");
  expect(done.code).toBe(0);
  expect(f.judged).toEqual([["static"]]);
  expect(done.out).toMatch(/checks: pass \| pushed: l1/);
  expect(f.g("rev-parse", "origin/l1")).toBe(f.g("rev-parse", "l1"));
});

test("in a linked worktree, a conflict's state is kept in its git dir and --continue finishes", async () => {
  const f = fixture([], true);
  f.g("switch", "-q", "-c", "l1"); f.put("a.txt", "one\nmine\nthree\n", "my change");
  f.upstream("a.txt", "one\ntheirs\nthree\n", "their change (#7)");
  const r = await f.go();
  expect(r.code).toBe(1);
  expect(r.out).toContain("restack: conflict applying");
  expect(existsSync(f.g("rev-parse", "--path-format=absolute", "--git-path", "restack.json"))).toBe(true);
  writeFileSync(join(f.work, "a.txt"), "one\ntheirs and mine\nthree\n");
  const done = await f.go("--continue");
  expect(done.code).toBe(0);
  expect(done.out).toMatch(/restack: l1 onto origin\/main@\w+ \| moved: l1/);
  expect(f.g("log", "--format=%s", "l1")).toBe("my change\ntheir change (#7)\nstart");
});

test("a failing check holds the push back; a held branch is refused", async () => {
  const f = fixture(["l1"]);
  f.g("switch", "-q", "-c", "l1"); f.put("b.txt", "b\n", "mine");
  f.upstream("z.txt", "z\n", "other (#7)");
  f.setVerdict(1);
  expect((await f.go("--push", "--check", "bazel test //x/...")).out).toContain("checks: fail(bazel) | pushed: held back (checks)");
  f.setVerdict(0);
  f.upstream("y.txt", "y\n", "more (#8)");
  const r = await f.go("--push");
  expect(r.code).toBe(1);
  expect(r.out).toContain("push refused: l1: #9");
});

test("row files where both sides only added rows resolve themselves, upstream's rows first", async () => {
  const f = fixture();
  f.put(".gitattributes", "rows.md merge=rows\n", "attrs");
  f.put("rows.md", "| a |\n", "rows");
  f.g("push", "-q", "origin", "HEAD:main");
  f.g("switch", "-q", "-c", "l1"); f.put("rows.md", "| a |\n| mine |\n", "my row");
  f.upstream("rows.md", "| a |\n| theirs |\n", "their row (#7)");
  const r = await f.go();
  expect(r.code).toBe(0);
  expect(readFileSync(join(f.work, "rows.md"), "utf8")).toBe("| a |\n| theirs |\n| mine |\n");
});

test("refuses uncommitted changes and bad usage; up to date is a no-op", async () => {
  const f = fixture();
  f.g("switch", "-q", "-c", "l1"); f.put("b.txt", "b\n", "mine");
  expect((await f.go()).out).toContain("l1 is already on origin/main");
  writeFileSync(join(f.work, "b.txt"), "changed\n");
  expect((await f.go()).out).toContain("uncommitted changes");
  expect((await f.go("--bogus")).code).toBe(2);
  expect((await f.go("--continue")).out).toContain("nothing to continue");
});

test("hunks caps each side", () => {
  const text = ["x", "<<<<<<< HEAD", "1", "2", "3", "||||||| base", "b", "=======", "y", ">>>>>>> c", "z"].join("\n");
  expect(hunks(text, 2)).toEqual(["  @2-10", "    upstream:", "      1", "      2", "      … 1 more", "    base:", "      b", "    yours:", "      y"]);
});
