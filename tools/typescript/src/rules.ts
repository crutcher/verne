#!/usr/bin/env bun
/**
 * The rulebook of Julia (#3071, part of #3070): prints the entries of `tools/typescript/lib/rules_table.ts`
 * as pages for people (docs/rules/) and as conformance programs (tests/conformance/), so that a page and
 * the program that checks it can't say different things.
 *
 *     bun tools/typescript/src/rules.ts                      write the pages and the programs
 *     bun tools/typescript/src/rules.ts --run WHO CMD...     run every entry's program with a command, and
 *                                                            compare it with what the table says of WHO:
 *                                                            `rc1`, `rc2` or `verne`
 *
 * An entry that Verne answers becomes `run/rule_SLUG.jl`, whose `.out` is Julia's answer
 * (`tests/conformance/regenerate.sh` writes it); one it refuses becomes `unsupported/rule_SLUG.jl` with its
 * `.refused`, so the page's "Verne refuses it" fails a test on the day it stops being true.
 * `generated.ts --check` (presubmit) fails when a printed file differs from the table, and `rules.test.ts`
 * holds the table to the rulebook's own rules.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { type Entry, JULIA_COMMIT, TOPICS, type Topic, type Verdict } from "../lib/rules_table.ts";
import { ROOT } from "../lib/toolkit.ts";
import { cases } from "./adr_cases.ts";

export const PAGES = "docs/rules";
export const RUN = "tests/conformance/run";
export const UNSUPPORTED = "tests/conformance/unsupported";
const SELF = "tools/typescript/src/rules.ts";
const TABLE = "tools/typescript/lib/rules_table.ts";
const REPO = "https://github.com/crutcher/verne";

/** What each verdict says of Julia, and what Verne does then. */
const VERDICTS: [Verdict, string, string][] = [
  ["promised", "Its documentation or its tests say so.", "The same."],
  ["free", "Its documentation leaves the answer open, and says so.", "One of the answers that Julia may give ([ADR 0008](../../adr/0008-fidelity-contract/README.md))."],
  ["a bug", "It breaks a promise. The entry has the number of our issue.", "What is right ([ADR 0001](../../adr/0001-fix-proven-julia-bugs/README.md))."],
  ["open", "Nothing we found settles it, or two sources disagree.", "The same as 1.14.0-rc2."],
];

export const entries = (): Entry[] => TOPICS.flatMap((t) => t.entries);

const issue = (n: number) => `[#${n}](${REPO}/issues/${n})`;
const program = (e: Entry) => e.program.trim();

/** What `who` prints for an entry, by the table. */
export function expected(e: Entry, who: "rc1" | "rc2" | "verne"): string {
  return who === "verne" ? e.answer : (e[who] ?? e.answer);
}

/** The answers, as a comment on one line: the right one, then those of a Julia that differs. */
export function answers(e: Entry): string {
  const line = (s: string) => s.split("\n").join(", then ");
  const parts = [line(e.answer)];
  if (e.rc1 !== undefined && e.rc1 === e.rc2) parts.push(`1.14.0-rc1 and rc2: ${line(e.rc1)}`);
  else {
    if (e.rc1 !== undefined) parts.push(`1.14.0-rc1: ${line(e.rc1)}`);
    if (e.rc2 !== undefined) parts.push(`1.14.0-rc2: ${line(e.rc2)}`);
  }
  return `# ${parts.join("; ")}`;
}

/** What Verne does with the program, in a few words. */
function verne(e: Entry): string {
  if (e.refused) return `Verne refuses it so far (${e.refused.liftedBy.map(issue).join(", ")})`;
  const c = e.variant && cases().find((c) => c.n === e.variant);
  return c ? `Verne is right ([case ${c.n}](../../variants/${c.file}))` : "Verne agrees";
}

/** The entry on its page, without the program: the line above it, and the reason below. */
export function prose(e: Entry): { head: string; text: string } {
  const facts = [`*${e.verdict}*`, ...(e.issue ? [issue(e.issue)] : []), e.class, verne(e)];
  const text = e.text.trim().replaceAll("](julia:", `](https://github.com/JuliaLang/julia/blob/${JULIA_COMMIT}/`);
  return { head: `**${e.rule}**\n${facts.join(" · ")}`, text };
}

/** How many words an entry has beside its program; a link counts as its text. */
export function words(e: Entry): number {
  const { head, text } = prose(e);
  const shown = `${head} ${text}`.replace(/\]\([^)]*\)/g, "]");
  return shown.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function entry(e: Entry): string {
  const { head, text } = prose(e);
  return `${head}\n\n\`\`\`julia\n${program(e)}\n${answers(e)}\n\`\`\`\n\n${text}\n`;
}

const NOTE = `<!-- Printed by ${SELF} from ${TABLE}: change the table, not this page. -->`;

export function page(t: Topic): string {
  const top = `# ${t.title}\n\n${NOTE}\n\nPart of [the rulebook of Julia](README.md), which says what the verdicts mean.\n`;
  return [top, ...t.entries.map(entry)].join("\n");
}

export function index(): string {
  const count = (v: Verdict, es: Entry[]) => es.filter((e) => e.verdict === v).length;
  const all = entries();
  const refused = all.filter((e) => e.refused).length;
  const row = (name: string, es: Entry[]) => `| ${name} | ${VERDICTS.map(([v]) => count(v, es)).join(" | ")} | ${es.filter((e) => !e.refused).length} of ${es.length} |`;
  return `# The rulebook of Julia

${NOTE}

What Julia 1.14 does where a reader of its manual could guess wrong. Each entry is one rule, a program that
shows it, and the place that the rule comes from. The verdict says how far you can rely on it:

| Verdict | Julia | Verne |
|---|---|---|
${VERDICTS.map(([v, julia, verne]) => `| *${v}* | ${julia} | ${verne} |`).join("\n")}

The last line of a program is a comment with the right answer, and the answer of a Julia that gives another.
Without a second answer, 1.14.0-rc1 and 1.14.0-rc2 print the first one. 1.13 stands for 1.13.5, and "every version
since 1.10" for 1.10.11, 1.11.9, 1.12.6, 1.13.5 and both release candidates. After the verdict stands how exactly Verne has to match the output
([classes](../design/fidelity.md#the-classes-of-observables)), and what Verne does with the program today.

| Topic | ${VERDICTS.map(([v]) => v).join(" | ")} | Verne answers |
|---|${VERDICTS.map(() => "---|").join("")}---|
${TOPICS.map((t) => row(`[${t.title}](${t.file})`, t.entries)).join("\n")}
${row("All", all)}

Verne answers ${all.length - refused} of the ${all.length} programs, and refuses the other ${refused}: it stops with "not supported by verne
yet" and gives no answer. Each program is a conformance test
([answered](../../${RUN}), [refused](../../${UNSUPPORTED}), named \`rule_*\`).

To add or change an entry, edit [the table](../../${TABLE}) and run
\`bun ${SELF}\`, which prints these pages and the tests.
`;
}

/** The conformance program of an entry. */
export function conformance(e: Entry, t: Topic): string {
  const lifted = e.refused ? `# Lifted by: ${e.refused.liftedBy.map((n) => `#${n}`).join(", ")}\n` : "";
  return `# ${PAGES}/${t.file} (#3071): ${e.rule}\n# Printed by ${SELF}; change its table.\n${lifted}${program(e)}\n`;
}

/** Every file printed, by its path in the repository. */
export function files(): Map<string, string> {
  const out = new Map([[`${PAGES}/README.md`, index()]]);
  for (const t of TOPICS) {
    out.set(`${PAGES}/${t.file}`, page(t));
    for (const e of t.entries) {
      const base = `${e.refused ? UNSUPPORTED : RUN}/rule_${e.slug}`;
      out.set(`${base}.jl`, conformance(e, t));
      if (e.refused) out.set(`${base}.refused`, `not supported by verne yet${e.refused.code ? ` [${e.refused.code}]` : ""}\n`);
    }
  }
  return out;
}

/** Files that look printed, but that no entry prints any more: an entry renamed, dropped, or answered at last. */
export function leftover(root: string = ROOT): string[] {
  const made = files();
  const found: string[] = [];
  for (const [dir, mine] of [[PAGES, /./], [RUN, /^rule_/], [UNSUPPORTED, /^rule_/]] as const) {
    if (!existsSync(join(root, dir))) continue;
    for (const f of readdirSync(join(root, dir)).filter((f) => mine.test(f)).sort()) {
      const path = `${dir}/${f}`;
      if (!made.has(path) && !made.has(path.replace(/\.out(@.*)?$/, ".jl"))) found.push(path);
    }
  }
  return found;
}

/** Runs every program with a command, and prints what differs from the table; the exit status. */
function run(who: string | undefined, command: string[]): number {
  const [cmd, ...args] = command;
  if ((who !== "rc1" && who !== "rc2" && who !== "verne") || !cmd) return usage();
  const dir = mkdtempSync(join(tmpdir(), "rules-"));
  const tally = { agrees: 0, refused: 0, differs: 0 };
  try {
    for (const e of entries()) {
      const file = join(dir, `${e.slug}.jl`);
      writeFileSync(file, `${program(e)}\n`);
      const r = spawnSync(cmd, [...args, file], { encoding: "utf8", timeout: 120_000 });
      const refusal = /not supported by verne yet(?: \[(R\d+)\])?/.exec(r.stderr ?? "");
      const right = who === "verne" && e.refused
        ? refusal !== null && refusal[1] === e.refused.code && r.stdout === ""
        : r.status === 0 && r.stdout === `${expected(e, who)}\n`;
      tally[!right ? "differs" : refusal ? "refused" : "agrees"]++;
      if (!right) console.log(`${e.slug}: status ${r.status}\n${r.stdout}${(r.stderr ?? "").split("\n").slice(0, 3).join("\n")}`);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
  console.log(`${who}: ${tally.agrees} agree with the table, ${tally.refused} refused as it says, ${tally.differs} differ`);
  return tally.differs === 0 ? 0 : 1;
}

function usage(): number {
  console.error(`usage: ${basename(SELF)} [--run rc1|rc2|verne CMD...]`);
  return 2;
}

export function main(argv: string[]): number {
  if (argv[0] === "--run") return run(argv[1], argv.slice(2));
  if (argv.length > 0) return usage();
  mkdirSync(join(ROOT, PAGES), { recursive: true });
  for (const [path, text] of files()) writeFileSync(join(ROOT, path), text);
  const old = leftover();
  if (old.length > 0) console.error(`no entry prints these any more, so remove them: ${old.join(" ")}`);
  return old.length > 0 ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
