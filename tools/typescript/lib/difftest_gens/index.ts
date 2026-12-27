/**
 * difftest's generators in TypeScript (#1971): a module for each crate, and making their cases, as
 * Python's case server (`difftest_cases.py`) made them before every crate was ported (#1995).
 *
 * **Adding a crate:** write `CRATE.ts` here, with its `GENERATORS` and its `CRATE` (the driver and each
 * operation's operand generators), using `common.ts`'s where they fit; add it to `MODULES`.
 * `difftest.ts` then lists the crate and makes its cases. `difftest_gens.test.ts` checks the tables
 * against the oracle and the driver; pin the crate's first cases at seed 1 in
 * `difftest_gens_testdata/CRATE_seed1.txt` (`fuzz`) so that a change to a draw shows.
 */
import type { PyRandom } from "../pyrandom.ts";
import * as ast from "./ast.ts";
import * as base from "./base.ts";
import * as bigfloat from "./bigfloat.ts";
import * as bigint from "./bigint.ts";
import * as cli from "./cli.ts";
import * as evalCrate from "./eval.ts";
import * as lower from "./lower.ts";
import * as syntax from "./syntax.ts";
import * as types from "./types.ts";
import * as common from "./common.ts";
import { at, Choices, type Generator, intBytes, type Operand, type OperandsGenerator, Program, type ProgramGenerator } from "./common.ts";
import * as nat from "./nat.ts";
import * as unicode from "./unicode.ts";

/** A crate's driver, and its operations: each one's operand generators, and those whose second operand is sometimes the first. */
export interface Crate {
  driver: string;
  binary: string;
  ops: Record<string, string[]>;
  same?: string[];
  /**
   * For an operation whose first operand indexes a list of names that can shift (#3113), that list: a
   * regression writes the operand `:name` (`call :BigFloat 1 …`), and `difftest.ts` resolves it.
   */
  names?: Record<string, () => string[]>;
}

/** A generator of any kind: an operand, several, or a program. */
export type AnyGenerator = Generator | OperandsGenerator | ProgramGenerator;

/** The ported crates, by name. */
export const MODULES: Record<string, { GENERATORS: Record<string, AnyGenerator>; CRATE: Crate }> = { nat, unicode, bigint, bigfloat, base, cli, syntax, types, eval: evalCrate, ast, lower };

export const CRATES: Record<string, Crate> = Object.fromEntries(Object.entries(MODULES).map(([name, m]) => [name, m.CRATE]));

/** Every ported generator, by the name operations use. */
export const GENERATORS: Record<string, AnyGenerator> = Object.assign({}, common.GENERATORS, ...Object.values(MODULES).map((m) => m.GENERATORS));

/** An operation line, as the driver and Julia read it: the operation, then each operand in hex, a program's byte by byte (Python's `line`). */
export const line = (op: string, args: Operand[]) => [op, ...args.map((a) => (a instanceof Program ? a.hex() : a.toString(16)))].join(" ");

/** The case that choices `c` make: an operation of `ops` and its operands (Python's `make_case`). */
export function makeCase(spec: Crate, ops: string[], c: Choices): [string, Operand[]] {
  const op = at(ops, c.draw(ops.length - 1));
  const kinds = spec.ops[op];
  if (kinds === undefined) throw new Error(`KeyError: '${op}'`);
  const gen = (kind: string): Operand[] => {
    const g = GENERATORS[kind];
    if (g === undefined) throw new Error(`no generator ${kind}`);
    const made = g(c);
    return Array.isArray(made) ? made : [made];
  };
  const args = gen(kinds[0] as string);
  if (kinds.length === 2 && (spec.same ?? []).includes(op) && c.draw(4) === 4n) args.push(args[0] as Operand);
  else for (const kind of kinds.slice(1)) args.push(...gen(kind));
  return [op, args];
}

/** A case as the engine takes it: its operation line, and the stream it used. */
export function made(spec: Crate, ops: string[], c: Choices): { line: string; stream: bigint[] } {
  const [op, args] = makeCase(spec, ops, c);
  return { line: line(op, args), stream: c.made };
}

/** `n` cases drawn from one `rng`, as the case server's `fuzz` draws them. */
export function fuzz(spec: Crate, ops: string[], n: bigint, rng: PyRandom): { line: string; stream: bigint[] }[] {
  const out = [];
  for (let i = 0n; i < n; i++) out.push(made(spec, ops, new Choices(null, rng)));
  return out;
}

/**
 * `ir_parity.ts`'s `n` generated programs (#1967), drawn from one `rng`: each a `lowerrun` or, one in four,
 * a `typerun`, as its bytes in hex (the case server's `ir`).
 */
export function irPrograms(n: bigint, rng: PyRandom): { line: string; stream: bigint[] }[] {
  const out = [];
  for (let i = 0n; i < n; i++) {
    const c = new Choices(null, rng);
    const t = c.draw(3) !== 0n ? lower.genLowerRunProgram(c) : lower.genTypeRunProgram(c);
    out.push({ line: Buffer.from(intBytes(t)).toString("hex"), stream: c.made });
  }
  return out;
}

export { Choices, Program };
