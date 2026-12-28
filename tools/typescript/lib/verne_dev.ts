/**
 * Reading `verne`'s development mode (#2879): with `VERNE_DEV=1`, a failed run's report on stderr is
 * followed by lines that start `verne dev: ` (`crates/verne/cli/verne`'s README): the evaluator, the
 * exception as Verne holds it, a refusal's registry row, and the place of `in expression starting at`
 * with that statement's first line. The tools that triage refusals (`julia_tests.ts`) read them here, to
 * name a blocker for a refusal that has no code yet (#2544): its exception, where Verne holds more than
 * a bare `Unsupported`, else the statement it stopped at.
 *
 * Tests: `src/verne_dev.test.ts`.
 */

/** The environment variable, and its value, that turns the mode on. */
export const DEV_ENV = { VERNE_DEV: "1" } as const;

/** What the development mode said about a failed run; each field is absent where it wrote no such line. */
export interface DevNote {
  /** `recursion` or `machine`. */
  evaluator?: string;
  /** The exception as Verne holds it (`Exception`'s `Show`): `Unsupported`, `Unsupported(2500)`, `BoundsError(…)`. */
  exception?: string;
  /** The refusal line's text after `refusal `: `R2500 eval.eval.base_value.export (…): …`, or `with no code: …`. */
  refusal?: string;
  /** The place, `FILE:LINE`. */
  at?: string;
  /** The first line of the statement at the place, read from its file. */
  statement?: string;
}

/** A stop's short name: the refusal's code (`R2500`), else the exception, else `error` (the first `ERROR:`
 * line, for a stop the development mode doesn't describe), else "". */
export function stopNameOf(note: DevNote | undefined, error?: string): string {
  const code = /^(R\d+)/.exec(note?.refusal ?? "")?.[1];
  if (code !== undefined) return code;
  if (note?.exception !== undefined) return note.exception;
  return error ?? "";
}

const PREFIX = "verne dev: ";

/** The development mode's lines in a run's stderr, or `undefined` when it wrote none. */
export function devNote(stderr: string): DevNote | undefined {
  const note: DevNote = {};
  let any = false;
  for (const line of stderr.split("\n")) {
    if (!line.startsWith(PREFIX)) continue;
    any = true;
    const rest = line.slice(PREFIX.length);
    const field = (name: string) => (rest.startsWith(name) ? rest.slice(name.length) : undefined);
    const evaluator = field("evaluator: ");
    const exception = field("exception: ");
    const refusal = field("refusal ");
    const at = field("at ");
    if (evaluator !== undefined) note.evaluator = evaluator;
    else if (exception !== undefined) note.exception = exception;
    else if (refusal !== undefined) note.refusal = refusal;
    else if (at !== undefined) {
      // `FILE:LINE: STATEMENT`, or `FILE:LINE` where the file couldn't be read; FILE may hold `:`.
      const m = /^(.*?:\d+)(?:: (.*))?$/.exec(at);
      note.at = m?.[1] ?? at;
      if (m?.[2] !== undefined) note.statement = m[2];
    }
  }
  return any ? note : undefined;
}

/** The most characters of a statement or an exception a blocker keeps. */
export const BLOCKER_WIDTH = 72;

/** A block's keyword alone on its line: the statement's first line, saying nothing of what refused inside it. */
const OPENERS = new Set(["let", "begin", "try", "quote", "do"]);

const cut = (s: string) => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > BLOCKER_WIDTH ? `${one.slice(0, BLOCKER_WIDTH - 1)}…` : one;
};

/**
 * The blocker the development mode names for a refusal with no code: `exception:SHOW` where Verne holds
 * more than a bare `Unsupported` (a coded one, `Unsupported(N)`, has its code in the report already),
 * else `at:STATEMENT` (whitespace folded, cut at `BLOCKER_WIDTH`; the line is left out, as programs that
 * share a statement share it at different lines), else `null`. A statement whose first line is only a
 * block's keyword (`let`, `begin`: a julia_tests program's test is one `let` block) names no blocker:
 * what refused is somewhere inside it, which only Verne's frame trace will say (#2899); until then
 * `julia_tests.ts` narrows it itself (`julia_tests_narrow.ts`).
 */
export function devBlocker(note: DevNote | undefined): string | null {
  if (note === undefined) return null;
  const x = note.exception;
  if (x !== undefined && x !== "Unsupported" && !/^Unsupported\(\d+\)$/.test(x)) return `exception:${cut(x)}`;
  const statement = cut(note.statement ?? "");
  if (statement !== "" && !OPENERS.has(statement)) return `at:${statement}`;
  return null;
}

/** A refusal Verne printed with no code and no text: `not supported by verne yet` alone. */
export const UNNAMED = "(unnamed)";

/**
 * A refused program's detail, as `julia_tests.ts` keeps it in its report: what Verne named after `not
 * supported by verne yet` (`[R3001]`, `: foreign call …`, or `UNNAMED`), and for an unnamed one the
 * development mode's blocker after ` | ` (`(unnamed) | at:x = Ref(1)`), where it names one.
 */
export function refusalDetail(named: string, note: DevNote | undefined): string {
  if (named !== UNNAMED) return named;
  const b = devBlocker(note);
  return b === null ? named : `${named} | ${b}`;
}

/** The development mode's blocker in a detail `refusalDetail` wrote, or `null`. */
export function devBlockerOf(detail: string): string | null {
  const m = /^\(unnamed\) \| (.+)$/.exec(detail.trim());
  return m?.[1] ?? null;
}
