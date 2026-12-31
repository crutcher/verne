// rowmerge: merge files where every layer adds a row (#1742).
//
//   bun tools/typescript/src/rowmerge.ts --driver BASE OURS THEIRS [PATH]   git's merge driver
//   bun tools/typescript/src/rowmerge.ts --resolve FILE...                  conflict markers in place
//   bun tools/typescript/src/rowmerge.ts --install | --status              this clone's git config, with
//                                                                          the generated files' driver
//
// Two layers that each add a row to a ledger, a README table or a regression list conflict in git,
// because both add at the same place. Nearly every such conflict is resolved by keeping both sides
// (over half of about 150 conflicted files on 2026-12-24/25, #1720). This does that, and only that:
// a conflict is resolved when, past the lines its three sides share at its start and end, the base
// has nothing left, so each side only added lines. Then ours' lines stay, and theirs' follow, less
// any line ours already has. A conflict where a side changed or removed a line is left as git
// wrote it, for a person. A row file whose rows must stay in key order (`ORDERED`: the refusal
// registry, by code) is sorted after a clean merge, since keeping both sides puts theirs after ours.
//
// `.gitattributes` gives the row files `merge=rows`. A clone runs this for them once `--install` has
// set `merge.rows.driver` in its git config (shared by its worktrees); without that, git merges them
// as it always did. Nothing runs `--install` for you: it changes how every merge in the clone
// behaves, so whoever owns the clone runs it once (`doctor.sh` says whether it is set). `--resolve` does the same to files that already hold conflict markers, in diff3
// style (`merge.conflictstyle diff3`, which `--install` also sets): markers without a base section
// are left alone, since without the base an edit can't be told from an addition.
//
// `--install` also sets `merge.generated.driver` (#3390): the files `.gitattributes` marks `merge=generated`,
// every generator's outputs, are never merged by lines. The driver (`generated.ts --driver`) keeps one side,
// and `generated.ts --fix` reruns the generators on the merged inputs.
//
// Exit status: `--driver` and `--resolve` exit 0 when no conflict is left, 1 when some are, as git
// expects of a driver; 2 for a usage or git error.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

/** One conflict's three sides, as lines without their newlines. */
export interface Conflict {
    ours: string[];
    base: string[];
    theirs: string[];
}

const HEADING = /^#{1,6} /;
const DIVIDER = /^\|[-:| ]+\|\s*$/;

/**
 * Theirs' lines less those that ours already has. A Markdown section that only theirs adds stays whole:
 * its table's header and divider often equal those of a section that ours adds, and aren't repeats.
 */
function unrepeated(ours: string[], theirs: string[]): string[] {
    const have = new Set(ours.filter((line) => line.trim() !== ""));
    const tables = theirs.some((line) => DIVIDER.test(line));
    let own = false;
    return theirs.filter((line) => {
        if (tables && HEADING.test(line)) own = !have.has(line);
        return own || !have.has(line);
    });
}

/**
 * The lines that resolve a conflict in which both sides only added, or `null` when a side changed
 * or removed a base line. Lines all three sides share at the start and at the end are set aside
 * first; what is left of the base must be empty. `dedupe` drops theirs' lines ours already has (`unrepeated`), right for
 * rows and wrong for code, where two added functions share lines like `}` or `return x`: the merge queue
 * (`lib/merge3.ts`) resolves code files too, and passes false.
 */
export function bothAdded(c: Conflict, dedupe = true): string[] | null {
    let { ours, base, theirs } = c;
    let head = 0;
    while (
        head < base.length &&
        head < ours.length &&
        head < theirs.length &&
        ours[head] === base[head] &&
        theirs[head] === base[head]
    ) {
        head++;
    }
    const prefix = base.slice(0, head);
    ours = ours.slice(head);
    theirs = theirs.slice(head);
    base = base.slice(head);
    let tail = 0;
    while (
        tail < base.length &&
        tail < ours.length &&
        tail < theirs.length &&
        ours[ours.length - 1 - tail] === base[base.length - 1 - tail] &&
        theirs[theirs.length - 1 - tail] === base[base.length - 1 - tail]
    ) {
        tail++;
    }
    const suffix = tail === 0 ? [] : base.slice(base.length - tail);
    if (base.length !== tail) {
        return null;
    }
    ours = ours.slice(0, ours.length - tail);
    theirs = theirs.slice(0, theirs.length - tail);
    const added = dedupe ? unrepeated(ours, theirs) : [...theirs];
    // A blank line that only separated theirs' rows from what came before isn't doubled.
    while (added.length > 0 && added[0]!.trim() === "" && (ours.length === 0 || ours[ours.length - 1]!.trim() === "")) {
        added.shift();
    }
    return [...prefix, ...ours, ...added, ...suffix];
}

/**
 * Row files whose rows must stay in key order, by path: a merge that keeps both sides' rows puts theirs
 * after ours, and git's own merge puts a row where its side had it, so two layers that each add codes
 * can leave them out of order (B79: `refusals.ts --check` failed on R4520 after R4001). Each sorts the
 * rows below its header by their first cell, a number, stably.
 */
export const ORDERED: Record<string, (text: string) => string> = {
    "tests/refusals/registry.tsv": (text) => sortRows(text, 1),
};

/** `text`'s lines past the first `header`, sorted by their first tab-separated cell as a number; blank lines and a final newline kept. */
export function sortRows(text: string, header: number): string {
    const end = text.endsWith("\n");
    const lines = (end ? text.slice(0, -1) : text).split("\n");
    const rows = lines.slice(header).filter((l) => l.trim() !== "");
    const key = (l: string) => Number(l.split("\t")[0]);
    if (rows.some((l) => Number.isNaN(key(l)))) return text;
    rows.sort((a, b) => key(a) - key(b));
    return [...lines.slice(0, header), ...rows].join("\n") + (end ? "\n" : "");
}

/** `text` as the row file at `path` must be ordered: unchanged for a path that has no order. */
export function ordered(path: string, text: string): string {
    const f = ORDERED[path.replace(/^\.\//, "")];
    return f ? f(text) : text;
}

/**
 * A file with diff3 conflict markers, each both-added conflict resolved; `left` counts the
 * conflicts kept as they were. Markers are recognised at the start of a line, at git's default
 * length of seven.
 */
export function resolveMarkers(text: string): { text: string; resolved: number; left: number } {
    const lines = text.split("\n");
    const out: string[] = [];
    let resolved = 0;
    let left = 0;
    let i = 0;
    while (i < lines.length) {
        const line = lines[i]!;
        if (!/^<{7}( |$)/.test(line)) {
            out.push(line);
            i++;
            continue;
        }
        const start = i;
        const sides: string[][] = [[], [], []];
        let side = 0;
        let sawBase = false;
        let end = -1;
        for (let j = i + 1; j < lines.length; j++) {
            const l = lines[j]!;
            if (/^<{7}( |$)/.test(l)) {
                break; // a nested or broken block: leave it
            }
            if (side === 0 && /^\|{7}( |$)/.test(l)) {
                side = 1;
                sawBase = true;
            } else if (side <= 1 && /^={7}$/.test(l)) {
                side = 2;
            } else if (side === 2 && /^>{7}( |$)/.test(l)) {
                end = j;
                break;
            } else {
                sides[side]!.push(l);
            }
        }
        const merged = end >= 0 && sawBase ? bothAdded({ ours: sides[0]!, base: sides[1]!, theirs: sides[2]! }) : null;
        if (merged === null) {
            left++;
            const stop = end >= 0 ? end : start;
            for (let j = start; j <= stop; j++) {
                out.push(lines[j]!);
            }
            i = stop + 1;
        } else {
            resolved++;
            out.push(...merged);
            i = end + 1;
        }
    }
    return { text: out.join("\n"), resolved, left };
}

/** Three versions of a file merged: git's own merge, then each both-added conflict resolved. */
export function mergeThree(base: string, ours: string, theirs: string): { text: string; resolved: number; left: number } {
    const run = spawnSync("git", ["merge-file", "-p", "--diff3", ours, base, theirs], {
        encoding: "utf8",
        maxBuffer: 1 << 28,
    });
    if (run.status === null || run.status < 0 || run.status > 127) {
        throw new Error(`git merge-file failed: ${run.stderr}`);
    }
    if (run.status === 0) {
        return { text: run.stdout, resolved: 0, left: 0 };
    }
    return resolveMarkers(run.stdout);
}

// A commit from before this tool has no file to run, so the driver falls back to git's own merge
// there; a driver that only failed would leave "ours" in the file with no markers.
export const DRIVER =
    "sh -c 'if [ -f tools/typescript/src/rowmerge.ts ]; then exec bun tools/typescript/src/rowmerge.ts --driver \"$1\" \"$2\" \"$3\" \"$4\"; " +
    "else exec git merge-file --diff3 \"$2\" \"$1\" \"$3\"; fi' rowmerge %O %A %B %P";

/** The generated files' driver (#3390): one side kept, never a conflict (`generated.ts --driver`). */
export const GENERATED_DRIVER =
    "sh -c 'if [ -f tools/typescript/src/generated.ts ]; then exec bun tools/typescript/src/generated.ts --driver \"$1\" \"$2\" \"$3\" \"$4\"; " +
    "else exec git merge-file --diff3 \"$2\" \"$1\" \"$3\"; fi' generated %O %A %B %P";

function gitConfig(args: string[]): { status: number; out: string } {
    const run = spawnSync("git", ["config", ...args], { encoding: "utf8" });
    return { status: run.status ?? 2, out: run.stdout.trim() };
}

function main(argv: string[]): number {
    const [mode, ...rest] = argv;
    if (mode === "--driver" && rest.length >= 3) {
        const [base, ours, theirs] = rest as [string, string, string];
        const merged = mergeThree(base, ours, theirs);
        writeFileSync(ours, merged.left === 0 && rest[3] ? ordered(rest[3], merged.text) : merged.text);
        if (merged.resolved > 0) {
            console.error(`rowmerge: ${rest[3] ?? ours}: kept both sides of ${merged.resolved} conflict(s)`);
        }
        return merged.left === 0 ? 0 : 1;
    }
    if (mode === "--resolve" && rest.length >= 1) {
        let left = 0;
        for (const path of rest) {
            const merged = resolveMarkers(readFileSync(path, "utf8"));
            if (merged.resolved > 0) {
                writeFileSync(path, merged.text);
            }
            console.log(`${path}: ${merged.resolved} resolved, ${merged.left} left`);
            left += merged.left;
        }
        return left === 0 ? 0 : 1;
    }
    if (mode === "--install" && rest.length === 0) {
        const a = gitConfig(["merge.rows.name", "keep both sides where each only added rows (rowmerge.ts)"]);
        const b = gitConfig(["merge.rows.driver", DRIVER]);
        const c = gitConfig(["merge.conflictstyle", "diff3"]);
        const d = gitConfig(["merge.generated.name", "keep one side of a generated file; generated.ts --fix reruns it"]);
        const e = gitConfig(["merge.generated.driver", GENERATED_DRIVER]);
        if (a.status !== 0 || b.status !== 0 || c.status !== 0 || d.status !== 0 || e.status !== 0) {
            console.error("rowmerge: git config failed");
            return 2;
        }
        console.log("rowmerge: merge.rows.driver and merge.generated.driver are set for this clone and its worktrees");
        return 0;
    }
    if (mode === "--status" && rest.length === 0) {
        const now = gitConfig(["--get", "merge.rows.driver"]);
        const gen = gitConfig(["--get", "merge.generated.driver"]);
        if (now.status === 0 && now.out === DRIVER && gen.status === 0 && gen.out === GENERATED_DRIVER) {
            console.log("rowmerge: installed");
            return 0;
        }
        if (now.status === 0 && now.out === DRIVER) {
            console.log("rowmerge: merge.rows.driver is set, but not merge.generated.driver (#3390): rerun --install");
            return 1;
        }
        console.log(
            now.status === 0
                ? `rowmerge: merge.rows.driver is something else: ${now.out}`
                : "rowmerge: not installed (bun tools/typescript/src/rowmerge.ts --install); row files merge as plain text",
        );
        return 1;
    }
    console.error(
        "usage: rowmerge.ts --driver BASE OURS THEIRS [PATH] | --resolve FILE... | --install | --status",
    );
    return 2;
}

if (import.meta.main) {
    process.exit(main(process.argv.slice(2)));
}
