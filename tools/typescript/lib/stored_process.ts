/**
 * Whether a binary of Verne starts from the process that this tree's Base leaves. A binary holds that process as
 * bytes (`crates/verne/stored`). The build writes them anew whenever Base's text changes, but a binary built by
 * hand, or from another tree, can hold older ones: it then runs, and answers for another Base (a count was once 35
 * tests too high so).
 *
 * Two things are compared, both by looking for bytes in the binaries:
 * - the program that writes the process (`prelude_print_unproved`) and the binary hold every text of Base that
 *   the tree's `lower/src/prelude_text.rt`;
 * - the binary holds every part of the process that this program writes now.
 */

/** The texts of Base that Verne holds, by the names of their constants in `prelude_text.rt`. */
export function preludeTexts(rt: string): { name: string; text: Buffer }[] {
  return [...rt.matchAll(/^pub const (\w+): \[u8; \d+\] = \[([^\]]*)\]/gm)].map((m) => ({ name: m[1] ?? "", text: Buffer.from((m[2] ?? "").split(",").filter((b) => b.trim() !== "").map(Number)) }));
}

/** The parts of a process in the text of `bytes.rt`, those of at least `least` bytes: shorter ones say little. */
export function processParts(bytesRt: string, least = 32): Buffer[] {
  return [...bytesRt.matchAll(/const PART_\d+: \[u8; \d+\] = \[([^\]]*)\]/g)]
    .map((m) => Buffer.from((m[1] ?? "").split(",").filter((b) => b.trim() !== "").map(Number)))
    .filter((b) => b.length >= least);
}

/** Why `binary` doesn't start from the process of `texts`, which `printer` writes as `bytesRt`; undefined when it does. */
export function staleProcess(binary: Buffer, printer: Buffer, bytesRt: string, texts: { name: string; text: Buffer }[]): string | undefined {
  for (const { name, text } of texts) {
    if (!printer.includes(text)) return `the program that writes Base's process was built with another ${name}`;
    if (!binary.includes(text)) return `it was built with another ${name}`;
  }
  const parts = processParts(bytesRt);
  if (parts.length === 0) return "the program that writes Base's process gave no process";
  const lacks = parts.filter((p) => !binary.includes(p)).length;
  return lacks > 0 ? `its stored start process is not this tree's: ${lacks} of ${parts.length} parts differ` : undefined;
}
