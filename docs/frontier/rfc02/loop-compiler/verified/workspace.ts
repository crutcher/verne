// Shared by verified/check.ts and reuse/check.ts: the pinned Verne tree,
// the tools and one way to run a command with its time.
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

export const folder = "docs/frontier/rfc02/loop-compiler";
export const root = resolve(import.meta.dir, "../../../../..");
export const revision = "92cd401b1784fbfc40c6932d00aa5e62f86c83c1";
export const rattle = resolve(process.env.RATTLE_ROOT ?? resolve(root, "../rattle"));
export const antt = process.env.ANTT ?? "antt";
export const env: Record<string, string | undefined> =
  { ...process.env, GIT_NO_LAZY_FETCH: "1", RATTLE_ROOT: rattle, ANTT: antt };

export function run(cwd: string, cmd: string[], capture = false) {
  const start = performance.now();
  const child = Bun.spawnSync(cmd, { cwd, env, stdout: capture ? "pipe" : "inherit", stderr: "inherit" });
  const text = capture ? child.stdout.toString() : "";
  if (capture) process.stdout.write(text);
  if (!child.success) throw Error(cmd.join(" ") + " failed");
  console.log(cmd[0], ((performance.now() - start) / 1000).toFixed(1) + " s");
  return text;
}

// The proofs are about the crates at the pin, and other checkouts skip these
// folders (.bazelignore). So build in a copy of the pinned tree with them added.
export function workspace(): string {
  const copy = mkdtempSync(resolve(process.env.EVAL_WORK ?? tmpdir(), "loop-build-"));
  console.log("Building in a copy of the pinned tree", copy);
  run(root, ["git", "archive", "--output=" + copy + "/tree.tar", revision]);
  run(copy, ["tar", "-xf", "tree.tar"]);
  for (const part of ["verified", "reuse"])
    cpSync(resolve(root, folder, part), resolve(copy, folder, part), { recursive: true });
  return copy;
}

export function build(repo: string, project: string, targets: string[], jobs = 1) {
  run(repo, ["bazel", "build", "--noshow_progress", "--jobs=" + jobs,
    // Fetch the verdict file too when it comes from the cache.
    "--remote_download_outputs=all",
    "--override_module=rattle=" + resolve(rattle, "rattle"),
    "--package_path=%workspace%:" + resolve(project, "packages"), ...targets]);
}

// The linked binary has to be the one that the proofs were checked for.
export function checked(repo: string, pkg: string, name: string) {
  const exe = resolve(repo, "bazel-bin", pkg, name);
  run(repo, ["cmp", exe + ".verdict", exe]);
  run(repo, [exe]);
}
