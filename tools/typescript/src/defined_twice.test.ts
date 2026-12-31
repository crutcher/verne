import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { problems } from "./defined_twice.ts";

// The shape of what git made of `lower/proofs/Invariants.antt` on 31 December: a record's value, twice.
const RECORD = `abbrev pub reval-events_past {𝓁} : given.reval-events_past-given {𝓁, _}
reval-events_past = record {
  loop-i = λ now. now.out ≡ now.args;
}
`;

test("a doubled definition in an AnTT file (#4454)", () => {
  expect(problems("a.antt", `${RECORD}\n-- Between.\n${RECORD}`)).toEqual(["a.antt:1,7: `reval-events_past` is defined 2 times"]);
  expect(problems("a.antt", "data D : Type 0 where\n  c : D\nrecord D where\n")).toEqual(["a.antt:1,3: `D` is defined 2 times"]);
  expect(problems("a.antt", "pub unfolding running = (f)\npub unfolding running = (g)\n").length).toBe(1);
  expect(problems("a.antt", "pub mod Heads\npub mod Heads\n")).toEqual(["a.antt:1,2: `mod Heads` is defined 2 times"]);
  // The colon on the next line, and a `mutual` block's member.
  expect(problems("a.antt", "pub long-name {𝓁}\n  : ℕ\nlong-name = 0\npub long-name : ℕ\n").length).toBe(1);
  // Implicit binders on the lines below, and with braces inside.
  expect(problems("a.antt", "bar {a}\n  {b} : ℕ\nbar {a}\n  {b} : ℕ\n").length).toBe(1);
  expect(problems("a.antt", "foo {A} {f : {x : A} → A} : ℕ\nfoo {A} {f : {x : A} → A} : ℕ\n").length).toBe(1);
  expect(problems("a.antt", "{- a {- nested -}\nfoo : ℕ\n-}\nfoo : ℕ\n")).toEqual([]);
  expect(problems("a.antt", "abbrev mutual\n  even : ℕ → Bool\n  even n = true\neven : ℕ → Bool\n")).toEqual(["a.antt:2,4: `even` is defined 2 times"]);
});

test("what isn't a doubled definition in an AnTT file", () => {
  // A signature and its clauses, a `mutual` block, two anonymous modules, names inside modules and `where`
  // blocks, a comment, and a module beside a name.
  const text = `pub mod report
report : ℕ
report = 0

mutual
  -- even : ℕ
  even : ℕ → Bool
  even zero = true
  even (suc n) = odd n

  odd : ℕ → Bool
  odd zero = false
  odd (suc n) = even n

mod _ (x : ℕ) where
  f : ℕ
  f = x

mod _ (y : ℕ) where
  f : ℕ
  f = y

g : ℕ
g = h
  where
    h : ℕ
    h = 0

{-
g : ℕ
-}
`;
  expect(problems("a.antt", text)).toEqual([]);
});

test("a doubled item in an `.rt` file, and what isn't one", () => {
  expect(problems("lib.rt", "pub fn va_call(n: u64) -> u64 { n }\nfn va_call(m: u64) -> u64 { m }\n")).toEqual(["lib.rt:1,2: `va_call` is defined 2 times"]);
  expect(problems("lib.rt", "pub struct S;\nenum S {}\n").length).toBe(1);
  expect(problems("lib.rt", "unsafe fn z() {}\n#[test] fn z() {}\nstatic mut N: u64 = 0;\nstatic N: u64 = 0;\n").length).toBe(2);
  const fine = `const_assert!(A);
const_assert!(B);
pub const fn a() {}
pub const fn b() {}
static mut C: u64 = 0;
static mut D: u64 = 0;
#[cfg(test)]
fn h() {}
#[cfg(not(test))]
fn h() {}
pub mod report;
pub fn report() {}
macro_rules! check { () => {} }
fn check() {}
impl A {
    fn new() -> A { A }
}
impl B {
    fn new() -> B { B }
}
mod tests {
    fn report() {}
}
/*
fn report() {}
*/
const _: () = ();
const _: () = ();
`;
  expect(problems("lib.rt", fine)).toEqual([]);
});

test("run as presubmit runs it: a doubled file fails, a new one not yet tracked too", () => {
  const dir = mkdtempSync(join(tmpdir(), "twice-"));
  try {
    const run = () => spawnSync("bun", [join(import.meta.dir, "defined_twice.ts")], { cwd: dir, encoding: "utf8" });
    spawnSync("git", ["init", "-q"], { cwd: dir });
    writeFileSync(join(dir, "a.antt"), RECORD);
    expect(run().status).toBe(0);
    writeFileSync(join(dir, "b.antt"), RECORD + RECORD);
    const failed = run();
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain("b.antt:1,5: `reval-events_past` is defined 2 times");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
