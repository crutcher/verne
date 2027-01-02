// codes.json: what Base's methods are lowered to, one entry for each call of calls.txt that enters a body. It is read from
// the prelude by `prelude_laws/print`, which runs Base's own source with Verne's compiled code; nobody edits it by hand.
import type { Code } from "./evaluate";

const file = new URL("codes.json", import.meta.url).pathname, calls = new URL("calls.txt", import.meta.url).pathname;
const root = new URL("../../../../", import.meta.url).pathname;
const target = "crates/verne/prelude_laws/print";

export const stored = async (): Promise<Code[]> => await Bun.file(file).json();

type Answer = Code | { f: string; args: string; none: string };
const key = (c: { f: string; args: string }) => `${c.f} ${c.args}`;

/** An argument without a name gets one with a number that counts all of them, so another file of Base changes it. */
const unnumbered = (slot: string): string => slot.replace(/#unused#\d+$/, "#unused#");

/** The entries of the printer's answer, one a line, and the calls that enter no body, each with the reason. */
export const split = (answer: string): { codes: Code[]; none: { call: string; why: string }[] } => {
  const all = answer.split("\n").filter(Boolean).map(l => JSON.parse(l) as Answer);
  return { codes: all.filter((a): a is Code => !("none" in a)).map(c => ({ ...c, slots: c.slots.map(unnumbered) })), none: all.flatMap(a => "none" in a ? [{ call: key(a), why: a.none }] : []) };
};

/** `settled` is only the printer's guess: it can't tell that a method with `where` misses the call by more than one argument's
 *  type alone. So a call that is stored as unsettled stays so; to try it again, take its entry out. A wrong "settled" is
 *  refused by the proof. */
export const cautious = (before: Code[], now: Code[]): Code[] => {
  const unsettled = new Set(before.filter(c => !c.settled).map(key));
  return now.map(c => unsettled.has(key(c)) ? { ...c, settled: false } : c);
};

/** What is new, gone or different in `now`, a word for each call. */
export const changes = (before: Code[], now: Code[]): string[] => {
  const old = new Map(before.map(c => [key(c), JSON.stringify(c)])), names = new Set(now.map(key));
  return [...now.flatMap(c => { const o = old.get(key(c)); return o === undefined ? ["new: " + key(c)] : o === JSON.stringify(c) ? [] : ["changed: " + key(c)]; }),
    ...before.map(key).filter(k => !names.has(k)).map(k => "gone: " + k)];
};

/** Builds the printer, asks it for every call of calls.txt, and writes codes.json. */
export const readCodes = async () => {
  const built = Bun.spawnSync(["bazel", "build", `//${target}:prelude_print_unproved`], { cwd: root, stdout: "inherit", stderr: "inherit" });
  if (built.exitCode !== 0) throw new Error("the printer doesn't build");
  const run = Bun.spawnSync([`${root}bazel-bin/${target}/prelude_print_unproved`], { stdin: Buffer.from("codes\n" + await Bun.file(calls).text()) });
  const answer = run.stdout.toString();
  if (run.exitCode !== 0) throw new Error(answer.trim() || "the printer failed");
  const before = await stored(), { codes: read, none } = split(answer), codes = cautious(before, read), what = changes(before, codes);
  await Bun.write(file, `[\n${codes.map(c => JSON.stringify(c)).join(",\n")}\n]\n`);
  for (const c of what) console.log(c);
  console.log(`${codes.length} bodies, ${what.length} changes; ${none.length} calls enter none`);
};
