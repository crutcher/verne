// Each family gets a fresh Julia. Pin all test files that supply Julia text.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

export const home = homedir();
export const reference = "1.14.0-rc1";
const install = (v: string) => home + "/.local/opt/julia-" + v;
const files = ["strings/basic", "strings/util", "strings/stringview", "strings/types",
  "sorting", "arrayops", "testhelpers/ImmutableArrays", "testhelpers/OffsetArrays",
  "subarray", "offsetarray", "strings/annotated", "strings/search", "iterators"];
const sources = files.map(f => readFileSync(install(reference) + "/share/julia/test/" + f + ".jl", "utf8"));
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
assert.equal(hash(sources.join("")), "dcab2699cd9da91cbe6c024c98e6a9cfb9bbcbd42295aba1867f9561bf1ffc50");

export const raw = (file: string) => sources[files.indexOf(file)];
export function line(file: string, n: number) {
  return raw(file).split("\n")[n - 1].trim();
}
export function test(file: string, n: number) {
  const s = line(file, n);
  assert(s.startsWith("@test "));
  return s.slice(6);
}

export function run(label: string, code: string, version = reference) {
  console.log("==", label, version);
  const env = { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_PRECOMPILE_TASKS: "1" };
  const flags = version === reference ? ["--compiled-modules=existing"] : [];
  if (label === "source") flags.push("-C", "x86-64");
  const result = Bun.spawnSync(["/usr/bin/time", "-f", label + " elapsed=%e user=%U system=%S max_KiB=%M",
    "timeout", "-k", "3s", "95s", install(version) + "/bin/julia", "-O1",
    "--startup-file=no", "--threads=1", ...flags, "-"], {
    env, stdin: Buffer.from(code), stdout: "inherit", stderr: "inherit",
  });
  assert.equal(result.exitCode, 0, label);
}
