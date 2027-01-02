/**
 * Whether a built Verne starts from the process that the tree's prelude makes (#4424).
 *
 * `verne` doesn't run the prelude at its start: it holds the process that the prelude leaves, as bytes (the crate
 * `stored`, whose tables Bazel makes with `prelude_laws/print`). Bazel keeps the two in step. A binary built another
 * way, or not built since the prelude changed, starts from an older process, and a test or a count run on it answers
 * for a Verne that isn't the tree's. So what runs Verne in numbers asks here first.
 *
 * The check is by content, since a build's times say nothing: each file of the prelude must stand in the binary, and,
 * where the tree's printer is built, so must each of the arrays of bytes that it prints now.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "./crate_dirs.ts";
import { Exit, ROOT } from "./toolkit.ts";

/** The arrays of bytes that a Rattle source names, by name. */
export function byteArrays(text: string): [string, Buffer][] {
  return [...text.matchAll(/^(?:pub )?const (\w+): \[u8; \d+\] = \[([^\]]*)\];?$/gm)]
    .map((m) => [m[1]!, Buffer.from(m[2]!.split(",").filter((x) => x.trim() !== "").map(Number))]);
}

/** The first of `arrays` that `binary` doesn't hold. A compiler may write a short array into the code, so those don't count. */
export function lacks(binary: Buffer, arrays: [string, Buffer][]): string | null {
  return arrays.find(([, bytes]) => bytes.length >= 64 && !binary.includes(bytes))?.[0] ?? null;
}

const printerPath = () => process.env.VERNE_PRINT ?? join(ROOT, "bazel-bin", cratePath("prelude_laws"), "print", "prelude_print_unproved");

/** Why `binary`'s stored process isn't the tree's, or null. */
export function staleStored(binary: string, printer: string = printerPath(), root: string = ROOT): string | null {
  const prelude = byteArrays(readFileSync(join(root, cratePath("lower"), "src", "prelude_text.rt"), "utf8"));
  const held = readFileSync(binary);
  const old = lacks(held, prelude);
  if (old !== null) return `its prelude isn't the tree's (${old})`;
  // A printer that doesn't hold the tree's prelude itself says nothing.
  if (!existsSync(printer) || lacks(readFileSync(printer), prelude) !== null) return null;
  const printed = spawnSync(printer, [], { input: "bytes\n", encoding: "utf8", maxBuffer: 1 << 28 });
  if (printed.status !== 0) return `${printer} prints no process: ${printed.stderr.slice(0, 200)}`;
  const part = lacks(held, byteArrays(printed.stdout));
  return part === null ? null : `the process it holds isn't the one that ${printer} prints (${part})`;
}

/** Refuses to go on with a binary whose stored process is stale. */
export function requireFresh(binary: string): void {
  const why = staleStored(binary);
  if (why !== null) throw new Exit(`error: ${binary}: ${why}: nothing is run on it. Build it again: bazel build //${cratePath("cli")}/verne //${cratePath("prelude_laws")}/print:prelude_print_unproved`, 2);
}
