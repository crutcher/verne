/**
 * Which statement inside a block Verne refused at (#2924): the development mode (#2879) names the
 * top-level statement a refusal with no code stopped in, and a julia_tests program's test is one `let`
 * block (its `@testset`), so for most such refusals it names only `let` (`verne_dev.ts`'s `devBlocker`
 * leaves those unnamed). Until Verne keeps an exception's frames and lines (#2899), the tool narrows
 * them itself: it runs the program cut short before each statement of that block, and the first cut that
 * refuses the same way holds the statement that refused as its last.
 *
 * The cuts come from the extractor's layout (`lib/julia_tests.ts`'s `assemble`): a frame is its header,
 * its body indented 4 spaces deeper, and `end`, so a statement of the block starts on a line indented
 * a multiple of 4 that isn't a block's own keyword (`end`, `else`…). A statement that runs over lines
 * may hold such a line too; a cut there doesn't parse, and is passed over (`narrow`).
 */

/** Lines that continue a block rather than start a statement in it. */
const CONTINUERS = /^(end|else|elseif\b|catch\b|finally)\b/;

const indentOf = (line: string) => line.length - line.trimStart().length;

/**
 * The block that starts on line `top` (1-based, a top-level statement: indented 0): the lines where a
 * statement inside it may start, in order, and the line of its closing `end`. Null when line `top`
 * starts no block that ends.
 */
export function cuts(program: string, top: number): { starts: number[]; close: number } | null {
  const lines = program.split("\n");
  const head = lines[top - 1];
  if (head === undefined || head.trim() === "" || indentOf(head) !== 0) return null;
  const starts: number[] = [];
  for (let i = top; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const n = indentOf(line);
    const text = line.trim();
    if (text === "") continue;
    if (n === 0) return text === "end" ? { starts, close: i + 1 } : null;
    if (n % 4 === 0 && !text.startsWith("#") && !CONTINUERS.test(text)) starts.push(i + 1);
  }
  return null;
}

/**
 * The program cut short before line `at` (1-based) of a block: every line before it, then an `end` for
 * each frame open there (its indentation, 4 spaces a frame); what follows the block is left out.
 */
export function cutBefore(program: string, at: number): string {
  const lines = program.split("\n");
  const depth = Math.floor(indentOf(lines[at - 1] ?? "") / 4);
  const ends = Array.from({ length: depth }, (_, k) => `${"    ".repeat(depth - 1 - k)}end`);
  return `${[...lines.slice(0, at - 1), ...ends].join("\n")}\n`;
}

/** What a cut program does, as `narrow` asks: refuses as the whole did, doesn't parse, or anything else. */
export type CutRun = "same" | "parse" | "other";

/**
 * The statement of the block at line `top` that refused, as its first line, or null: `run` says what
 * each cut program does. The cuts run in order, the block closed early before each statement (and last
 * before its `end`, the whole block); the first that refuses as the whole did ends with the statement
 * that refused, which started at the last cut before it that parsed. One that doesn't parse (a cut inside
 * a statement that runs over lines) is passed over. A refusal in the block's header itself (`for x in
 * f()`, empty) names the header.
 */
export async function narrow(program: string, top: number, run: (cut: string) => Promise<CutRun>): Promise<string | null> {
  const c = cuts(program, top);
  if (c === null) return null;
  const lines = program.split("\n");
  let start = top;
  for (const at of [...c.starts, c.close]) {
    // Before the `end`, the whole block: every line to it, and it.
    const r = await run(at === c.close ? `${lines.slice(0, at).join("\n")}\n` : cutBefore(program, at));
    if (r === "same") return start === top && at === c.starts[0] ? null : (lines[start - 1] ?? "").trim();
    if (r === "other") start = at;
  }
  return null;
}
