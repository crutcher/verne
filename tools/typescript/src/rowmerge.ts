// rowmerge: merge files where every layer adds a row (#1742).
//
//   bun tools/typescript/src/rowmerge.ts --driver BASE OURS THEIRS [PATH]   git's merge driver
//   bun tools/typescript/src/rowmerge.ts --resolve FILE...                  conflict markers in place
//   bun tools/typescript/src/rowmerge.ts --install | --status              this clone's git config, with
//                                                                          the generated files' driver
//
// Two layers that each add a row to a ledger, a README table or a regression list conflict in git,
// because both add at the same place. Nearly every such conflict is resolved by keeping both sides
// (over half of about 150 conflicted files on 2026-12-24/25, #1720). A conflict is settled in two ways:
//
// - Both sides only added: past the lines its three sides share at its start and end, the base has
//   nothing left. Ours' lines stay, and theirs' follow, less any line ours already has. In a list of
//   `pub mod` lines (`specs/Lemmas.antt`) a comment belongs to the lines below it: a repeated module's
//   comment goes with it, and where the two comments differ ours stays and the output says so (#4444).
// - Table rows, against the base row by row, by each row's first cell (#4444): a row that one side
//   changed, added or removed is taken from that side, and one that both changed the same way is taken
//   once. A row that both changed differently, or one removed and the other changed, is a conflict, as
//   are rows that a side put in another order.
//
// Anything else is left as git wrote it, for a person. So is a conflict whose resolution, seen in the
// whole file, would leave a row or a module twice, bring a side's row into another table than that side
// had it in, or drop a row whose first cell some table still has. Git can take one half of a move by
// itself, so the driver also compares the three files: where a row that the base names once was changed
// by both sides, or removed by one and changed by the other, or the result doesn't hold the three-way
// merge of that row, every conflict stays (`--resolve` and `restack.ts`, which have only the markers,
// can't check this).
//
// Git merges two additions in different places without a conflict. Where both sides added the same module
// line, table row (in one table) or `.tsv` row, the driver keeps ours' and merges theirs again without its
// copy, with that module's comment if ours has the same one (#4452); a list of modules never comes out
// naming one twice without conflict markers. Other lines that git merges without a conflict are git's: it
// can list one first cell twice. A row file whose rows must stay in key order (`ORDERED`: the refusal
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
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** One conflict's three sides, as lines without their newlines. */
export interface Conflict {
    ours: string[];
    base: string[];
    theirs: string[];
}

const HEADING = /^#{1,6} /;
const DIVIDER = /^\|[-:| ]+\|\s*$/;

const ROW = /^\|.*\|\s*$/;
const MODULE = /^pub mod \S+/;
const COMMENT = /^--/;

/**
 * Theirs' lines less those that ours already has. A Markdown section that only theirs adds stays whole:
 * its table's header and divider often equal those of a section that ours adds, and aren't repeats. In a
 * section that both add, only theirs' further rows are taken, without the blank lines that would cut them
 * off from the table; `null` when theirs says something else there, which a person has to place.
 */
function unrepeated(ours: string[], theirs: string[]): string[] | null {
    const have = new Set(ours.filter((line) => line.trim() !== ""));
    const tables = theirs.some((line) => DIVIDER.test(line));
    let own = false;
    let shared = false;
    const out: string[] = [];
    let blank: string[] = [];
    for (const line of theirs) {
        if (line.trim() === "") {
            blank.push(line);
            continue;
        }
        if (tables && HEADING.test(line)) {
            own = !have.has(line);
            shared = !own;
        }
        const kept = own || !have.has(line);
        if (shared) {
            blank = [];
            if (kept && !ROW.test(line)) return null;
        }
        if (kept) {
            out.push(...blank, line);
            blank = [];
        }
    }
    return shared ? out : [...out, ...blank];
}

/** A conflict's sides past the lines that all three share at its start (`prefix`) and end (`suffix`). */
function shared(c: Conflict): Conflict & { prefix: string[]; suffix: string[] } {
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
    return {
        prefix,
        ours: ours.slice(0, ours.length - tail),
        base: base.slice(0, base.length - tail),
        theirs: theirs.slice(0, theirs.length - tail),
        suffix: base.slice(base.length - tail),
    };
}

/** `ours`, then `added`, without doubling a blank line that only separated theirs' lines from what came before. */
function follow(ours: string[], added: string[]): string[] {
    const rest = [...added];
    while (rest.length > 0 && rest[0]!.trim() === "" && (ours.length === 0 || ours[ours.length - 1]!.trim() === "")) {
        rest.shift();
    }
    return [...ours, ...rest];
}

/**
 * The lines that resolve a conflict in which both sides only added, or `null` when a side changed
 * or removed a base line, or when theirs says more than rows in a section that both add. Lines all three sides share at the start and at the end are set aside
 * first; what is left of the base must be empty. `dedupe` drops theirs' lines ours already has (`unrepeated`), right for
 * rows and wrong for code, where two added functions share lines like `}` or `return x`: the merge queue
 * (`lib/merge3.ts`) resolves code files too, and passes false.
 */
export function bothAdded(c: Conflict, dedupe = true): string[] | null {
    const { prefix, ours, base, theirs, suffix } = shared(c);
    if (base.length !== 0) {
        return null;
    }
    const added = dedupe ? unrepeated(ours, theirs) : theirs;
    return added === null ? null : [...prefix, ...follow(ours, added), ...suffix];
}

/** A comment and the modules below it, blank lines between them included; `gap` is the blank lines above. */
interface Group {
    gap: string[];
    comment: string[];
    mods: string[];
}

function groups(lines: string[]): Group[] {
    const out: Group[] = [];
    let now: Group = { gap: [], comment: [], mods: [] };
    const next = () => {
        out.push(now);
        now = { gap: [], comment: [], mods: [] };
    };
    for (const line of lines) {
        if (line.trim() === "") {
            if (now.mods.length > 0) next();
            (now.comment.length > 0 ? now.comment : now.gap).push(line);
        } else if (COMMENT.test(line)) {
            if (now.mods.length > 0) next();
            now.comment.push(line);
        } else {
            now.mods.push(line);
        }
    }
    next();
    return out.filter((g) => g.gap.length + g.comment.length + g.mods.length > 0);
}

/**
 * Both sides' additions to a list of modules, a comment going where the lines below it go: ours, then
 * theirs' modules that ours lacks, each group under its comment. A comment whose modules are all ours'
 * already goes with them; `notes` says so when it isn't the comment that ours has. `before` is what
 * stands above the conflict, for the comment of ours' first modules, and `next` the line below it.
 * `null` for anything but such a list.
 */
function moduleList(c: Conflict, before: string[], next: string, notes: string[]): string[] | null {
    const { prefix, ours, base, theirs, suffix } = shared(c);
    const listed = (line: string) => line.trim() === "" || COMMENT.test(line) || MODULE.test(line);
    if (base.length !== 0 || ![...ours, ...theirs].every(listed) || ![...ours, ...theirs].some((l) => MODULE.test(l))) {
        return null;
    }
    const words = (g: Group) => g.comment.filter((line) => line.trim() !== "").join("\n");
    const comments = new Map<string, string>();
    for (const g of groups([...before, ...prefix, ...ours])) {
        for (const m of g.mods) comments.set(m, words(g));
    }
    const have = new Set(ours.filter((line) => MODULE.test(line)));
    // A comment at ours' end with a module below the conflict heads that module, so it stays next to it.
    const mine = groups(ours);
    const last = mine[mine.length - 1];
    const heads = MODULE.test(suffix[0] ?? next) && last !== undefined && last.mods.length === 0;
    const tail = heads && last.comment.length > 0 ? [...last.gap, ...last.comment] : [];
    const head = ours.slice(0, ours.length - tail.length);
    const added: string[] = [];
    const yours = groups(theirs);
    yours.forEach((g, i) => {
        const said = words(g);
        if (g.mods.length === 0) {
            if (tail.length > 0 && i === yours.length - 1) {
                if (said !== words(last!)) {
                    notes.push(`two comments above the same lines; kept ours, dropped theirs: ${g.comment.join(" ")}`);
                }
            } else if (said === "" || !mine.some((m) => words(m) === said)) {
                added.push(...g.gap, ...g.comment);
            }
            return;
        }
        const fresh = g.mods.filter((m) => !have.has(m));
        if (fresh.length > 0) {
            added.push(...g.gap, ...g.comment, ...fresh);
        } else if (said !== "" && g.mods.some((m) => comments.get(m) !== said)) {
            notes.push(
                `theirs' comment on ${g.mods.join(", ")} isn't ours'; ours stays, theirs was: ${g.comment.join(" ")}`,
            );
        }
    });
    return [...prefix, ...follow(head, added), ...tail, ...suffix];
}

const cells = (row: string): string[] => row.split(/(?<!\\)\|/);
const firstCell = (row: string): string => cells(row)[1]?.trim() ?? "";

/** A side's rows by first cell; `null` unless every line is a table row with its own first cell. */
function byKey(lines: string[]): Map<string, string> | null {
    const out = new Map<string, string>();
    for (const line of lines) {
        const key = ROW.test(line) && !DIVIDER.test(line) ? firstCell(line) : "";
        if (key === "" || out.has(key)) return null;
        out.set(key, line);
    }
    return out;
}

/**
 * A conflict among rows of one table, merged against the base row by row, or `null` when it takes a
 * person: not all table rows; no base to compare with; a row that both sides changed differently, or
 * that one removed and the other changed; rows that a side put in another order or gave another number
 * of cells; or a row that both removed while a side added one of its own, which may be its new name.
 * The rows come in ours' order, and theirs' new rows after the row that theirs has them after.
 */
export function rowByRow(c: Conflict): string[] | null {
    const { prefix, ours, base, theirs, suffix } = shared(c);
    const B = byKey(base);
    const O = byKey(ours);
    const T = byKey(theirs);
    if (base.length === 0 || B === null || O === null || T === null) return null;
    for (const side of [O, T]) {
        const kept = [...side.keys()].filter((k) => B.has(k));
        if (kept.join("\n") !== [...B.keys()].filter((k) => side.has(k)).join("\n")) return null;
        if (kept.some((k) => cells(side.get(k)!).length !== cells(B.get(k)!).length)) return null;
    }
    const merged = new Map<string, string>();
    for (const key of new Set([...B.keys(), ...O.keys(), ...T.keys()])) {
        const [b, o, t] = [B.get(key), O.get(key), T.get(key)];
        let row: string | undefined;
        if (o === t || t === b) row = o;
        else if (o === b) row = t;
        else return null;
        if (row !== undefined) merged.set(key, row);
    }
    const gone = [...B.keys()].some((k) => !O.has(k) && !T.has(k));
    const alone = (side: Map<string, string>, other: Map<string, string>) =>
        [...side.keys()].some((k) => !B.has(k) && !other.has(k));
    if (gone && (alone(O, T) || alone(T, O))) return null;
    const order = [...O.keys()].filter((k) => merged.has(k));
    let after: string | undefined;
    for (const key of T.keys()) {
        if (!merged.has(key)) continue;
        if (!order.includes(key)) {
            let at = after === undefined ? 0 : order.indexOf(after) + 1;
            while (at < order.length && !B.has(order[at]!) && !T.has(order[at]!)) at++;
            order.splice(at, 0, key);
        }
        // A row that ours added too stands where ours has it, which says nothing about where theirs' next goes.
        if (B.has(key) || !O.has(key)) after = key;
    }
    return [...prefix, ...order.map((k) => merged.get(k)!), ...suffix];
}

/** A conflict's resolution and what to say about it, or `null` when it takes a person. */
function settle(c: Conflict, before: string[], next: string): { lines: string[]; notes: string[] } | null {
    const both = bothAdded(c);
    if (both === null) {
        const rows = rowByRow(c);
        return rows && { lines: rows, notes: [] };
    }
    const notes: string[] = [];
    return { lines: moduleList(c, before, next, notes) ?? both, notes };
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

/** A conflict block of a file: its lines with the markers, and its three sides when it has a base section. */
interface Block {
    raw: string[];
    sides: Conflict | null;
}

/** A file with diff3 conflict markers as runs of plain lines and conflict blocks. */
function blocks(lines: string[]): (string | Block)[] {
    const out: (string | Block)[] = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i]!;
        if (!/^<{7}( |$)/.test(line)) {
            out.push(line);
            i++;
            continue;
        }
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
        const stop = end >= 0 ? end : i;
        const whole = end >= 0 && sawBase;
        out.push({
            raw: lines.slice(i, stop + 1),
            sides: whole ? { ours: sides[0]!, base: sides[1]!, theirs: sides[2]! } : null,
        });
        i = stop + 1;
    }
    return out;
}

interface Place {
    /** The heading above, the table's header, and how many such tables came before. */
    table: string;
    /** Another row of the table has the same first cell. */
    twice: boolean;
}

/** Where each table row of a file stands. */
function places(lines: string[]): (Place | undefined)[] {
    const out: (Place | undefined)[] = new Array(lines.length);
    const tables = new Map<string, number>();
    let heading = "";
    for (let i = 0; i < lines.length; i++) {
        if (HEADING.test(lines[i]!)) heading = lines[i]!;
        if (!lines[i]!.startsWith("|")) continue;
        let end = i;
        while (end < lines.length && lines[end]!.startsWith("|")) end++;
        const kind = `${heading}\n${DIVIDER.test(lines[i + 1] ?? "") ? lines[i]! : ""}`;
        const nth = tables.get(kind) ?? 0;
        tables.set(kind, nth + 1);
        const seen = new Map<string, number>();
        for (let j = i; j < end; j++) seen.set(firstCell(lines[j]!), (seen.get(firstCell(lines[j]!)) ?? 0) + 1);
        for (let j = i; j < end; j++) {
            if (DIVIDER.test(lines[j]!)) continue;
            const key = firstCell(lines[j]!);
            out[j] = { table: `${kind}\n${nth}`, twice: key !== "" && seen.get(key)! > 1 };
        }
        i = end - 1;
    }
    return out;
}

/** A file as lines, with each block's range in it, and each table row's place. */
function laid(parts: (string | Block)[], of: (block: Block, k: number) => string[]) {
    const lines: string[] = [];
    const range = new Map<number, [number, number]>();
    parts.forEach((part, k) => {
        if (typeof part === "string") {
            lines.push(part);
            return;
        }
        const from = lines.length;
        lines.push(...of(part, k));
        range.set(k, [from, lines.length]);
    });
    const at = places(lines);
    const rows = new Map<string, Set<string>>();
    at.forEach((p, i) => {
        if (p) (rows.get(lines[i]!) ?? rows.set(lines[i]!, new Set()).get(lines[i]!)!).add(p.table);
    });
    return { lines, range, at, rows };
}

/**
 * The resolutions not to take, by what the whole file would be with them. A row that a resolution has
 * must be alone under its first cell in its table, and a new one in a table where its side had it. A row
 * that it drops must leave no row of its first cell anywhere: a side may have moved it. Where both sides
 * only added, every row of each side must still be in its table. A module that it brings is listed once.
 */
function unsound(parts: (string | Block)[], done: Map<number, string[]>): number[] {
    const result = laid(parts, (b, k) => done.get(k) ?? b.sides?.ours ?? b.raw);
    const sides = (["ours", "theirs"] as const).map((side) => laid(parts, (b) => b.sides?.[side] ?? b.raw));
    const names = new Set(result.lines.filter((_, i) => result.at[i]).map(firstCell));
    const times = new Map<string, number>();
    for (const line of result.lines) {
        const m = MODULE.exec(line)?.[0];
        if (m) times.set(m, (times.get(m) ?? 0) + 1);
    }
    const sound = (k: number, block: Block): boolean => {
        const [from, to] = result.range.get(k)!;
        const old = new Set(block.sides!.base);
        const here = new Set<string>();
        for (let i = from; i < to; i++) {
            const line = result.lines[i]!;
            const row = result.at[i];
            if (row) {
                here.add(firstCell(line));
                if (row.twice || (!old.has(line) && !sides.some((s) => s.rows.get(line)?.has(row.table)))) return false;
            }
            const m = MODULE.exec(line)?.[0];
            if (m && !old.has(line) && times.get(m)! > 1) return false;
        }
        const dropped = (line: string) => ROW.test(line) && !DIVIDER.test(line) && !here.has(firstCell(line));
        if (block.sides!.base.some((line) => dropped(line) && names.has(firstCell(line)))) return false;
        if (bothAdded(block.sides!) === null) return true;
        return sides.every((side) => {
            const [a, b] = side.range.get(k)!;
            return side.lines.slice(a, b).every((line, i) => {
                const row = side.at[a + i];
                return !row || result.rows.get(line)?.has(row.table) === true;
            });
        });
    };
    return [...done.keys()].filter((k) => !sound(k, parts[k] as Block));
}

/**
 * A file with diff3 conflict markers, each conflict settled that can be; `left` counts the conflicts
 * kept as they were, `notes` says what a resolution didn't take. Markers are recognised at the start of
 * a line, at git's default length of seven.
 */
export function resolveMarkers(text: string): { text: string; resolved: number; left: number; notes: string[] } {
    const parts = blocks(text.split("\n"));
    const done = new Map<number, string[]>();
    const said = new Map<number, string[]>();
    const before: string[] = [];
    parts.forEach((part, k) => {
        if (typeof part === "string") {
            before.push(part);
            return;
        }
        const below = parts[k + 1];
        const merged = part.sides && settle(part.sides, before, typeof below === "string" ? below : "");
        if (merged) {
            done.set(k, merged.lines);
            said.set(k, merged.notes);
        }
        before.push(...(merged?.lines ?? part.sides?.ours ?? part.raw));
    });
    for (const k of unsound(parts, done)) {
        done.delete(k);
        said.delete(k);
    }
    const out = parts.flatMap((p, k) => (typeof p === "string" ? [p] : (done.get(k) ?? p.raw)));
    const all = parts.filter((p) => typeof p !== "string").length;
    return { text: out.join("\n"), resolved: done.size, left: all - done.size, notes: [...said.values()].flat() };
}

/** A text's table rows by first cell; `null` where several rows have it. */
function named(text: string): Map<string, string | null> {
    const out = new Map<string, string | null>();
    for (const line of text.split("\n")) {
        if (!ROW.test(line) || DIVIDER.test(line)) continue;
        const key = firstCell(line);
        out.set(key, out.has(key) ? null : line);
    }
    return out;
}

/**
 * Whether a row that the base names once (and each side at most once) rules out the merged text: the two
 * sides changed it differently, removing included, or `merged` (given once no conflict is left in it)
 * doesn't hold what the three-way merge of that one row gives.
 */
function contested(base: string, ours: string, theirs: string, merged: string | null): boolean {
    const [b, o, t] = [named(base), named(ours), named(theirs)];
    const got = merged === null ? null : named(merged);
    return [...b].some(([key, was]) => {
        const [mine, yours] = [o.get(key), t.get(key)];
        if (was === null || key === "" || mine === null || yours === null) return false;
        if (mine !== was && yours !== was && mine !== yours) return true;
        return got !== null && got.get(key) !== (mine === was ? yours : mine);
    });
}

// ---- A line that both sides added, in two places (#4452)

type Merged = { text: string; resolved: number; left: number; notes: string[] };

/** A list of modules (`specs/Lemmas.antt`): `pub mod` lines, comments and blank lines, nothing else. */
const isList = (lines: string[]) =>
    lines.some((l) => MODULE.test(l)) && lines.every((l) => l.trim() === "" || COMMENT.test(l) || MODULE.test(l));

/**
 * The lines of the comment that a side added with the module at `i`, nearest first: comment lines above it
 * that the base doesn't have, past other new modules that stand under the same comment.
 */
function newComment(lines: string[], i: number, old: Set<string>): number[] {
    const at: number[] = [];
    let past = false;
    for (let j = i - 1; j >= 0; j--) {
        const line = lines[j]!;
        if (line.trim() === "") {
            if (at.length > 0 || past) break;
            continue;
        }
        if (old.has(line)) break;
        if (COMMENT.test(line)) at.push(j);
        else if (MODULE.test(line) && at.length === 0) past = true;
        else break;
    }
    return at;
}

/**
 * The lines (modules, table rows, a `.tsv`'s rows) that both sides added and `merged` has twice: a row
 * twice in one table, where it is a table row.
 */
function addedTwice(base: string[], ours: string[], theirs: string[], merged: string[], tsv: boolean): Set<string> {
    const old = new Set(base);
    const list = isList(ours) && isList(theirs);
    const where = (lines: string[]) => {
        const at = places(lines);
        const out = new Map<string, number>();
        lines.forEach((line, i) => {
            const table = ROW.test(line) && !DIVIDER.test(line) && !DIVIDER.test(lines[i + 1] ?? "") ? at[i]?.table : undefined;
            const row = tsv && line.includes("\t") && !line.startsWith("#");
            if (table === undefined && !row && !(list && MODULE.test(line))) return;
            const key = `${table ?? ""}\n${line}`;
            out.set(key, (out.get(key) ?? 0) + 1);
        });
        return out;
    };
    // Without its marker lines, a table with a conflict left in it is one table.
    const [mine, yours, got] = [where(ours), where(theirs), where(merged.filter((l) => !/^(<{7}|\|{7}|={7}$|>{7})( |$)/.test(l)))];
    const out = new Set<string>();
    for (const [key, times] of got) {
        const line = key.slice(key.lastIndexOf("\n") + 1);
        if (times > 1 && mine.has(key) && yours.has(key) && !old.has(line)) out.add(line);
    }
    return out;
}

/**
 * Theirs without its copies of `twice`, so that ours' place is the one. A module's comment goes with it
 * when no other module stands under it. Where that would lose what theirs says (another comment than ours
 * has on the module, or one that ours lacks altogether), the copy stays, for a person.
 */
function withoutTwins(base: string[], ours: string[], theirs: string[], twice: Set<string>, notes: string[]): string[] {
    const old = new Set(base);
    const added = (line: string | undefined) => line !== undefined && MODULE.test(line) && !old.has(line);
    const words = (lines: string[], at: number[]) => at.map((k) => lines[k]!).reverse().join("\n");
    const has = new Set(ours);
    let out = theirs;
    for (let i = 0; i < out.length; i++) {
        const line = out[i]!;
        if (!twice.has(line)) continue;
        let from = i;
        if (MODULE.test(line)) {
            const comment = newComment(out, i, old);
            const others = comment.length > 0 && (added(out[i + 1]) || added(out[i - 1]));
            if (comment.length > 0 && !others) {
                const mine = words(ours, newComment(ours, ours.indexOf(line), old));
                const lost = mine !== "" || comment.some((k) => !has.has(out[k]!));
                if (words(out, comment) !== mine && lost) continue;
                from = Math.min(...comment);
            }
        }
        out = [...out.slice(0, from), ...out.slice(i + 1)];
        notes.push(`both added \`${line}\` in different places; kept it in ours'`);
        i = from - 1;
    }
    return out;
}

/** Conflict markers around every copy of a module that a list still names twice outside a conflict. */
function markTwice(base: string[], merged: Merged): Merged {
    const old = new Set(base);
    const lines = merged.text.split("\n");
    const at = new Map<string, number[]>();
    let inside = false;
    lines.forEach((line, i) => {
        if (/^<{7}( |$)/.test(line)) inside = true;
        else if (/^>{7}( |$)/.test(line)) inside = false;
        const name = MODULE.exec(line)?.[0];
        if (!inside && name) (at.get(name) ?? at.set(name, []).get(name)!).push(i);
    });
    const twice = [...at].filter(([, where]) => where.length > 1);
    if (twice.length === 0) return merged;
    const spans = new Map<number, number>();
    for (const [, where] of twice) {
        for (const i of where) {
            // The comment goes into the block too, when this module alone stands under it.
            const comment = newComment(lines, i, old);
            const from = comment.length > 0 ? Math.min(...comment) : i;
            const next = lines[i + 1] ?? "";
            const alone = lines.slice(from, i).every((l) => !MODULE.test(l)) && !(MODULE.test(next) && !old.has(next));
            spans.set(alone ? from : i, i);
        }
    }
    const out: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        const to = spans.get(i);
        if (to === undefined) {
            out.push(lines[i]!);
            continue;
        }
        out.push("<<<<<<< listed twice: keep one", ...lines.slice(i, to + 1), "||||||| base", "=======", ">>>>>>> rowmerge");
        i = to;
    }
    const notes = twice.map(([name]) => `\`${name}\` is listed twice: keep one`);
    return { ...merged, text: out.join("\n"), left: merged.left + twice.length, notes: [...merged.notes, ...notes] };
}

/** git's own merge of three files, then each conflict settled that can be; `name` stands for theirs' file. */
function threeWay(base: string, ours: string, theirs: string, name = theirs): Merged {
    const labels = ["-L", ours, "-L", base, "-L", name];
    const run = spawnSync("git", ["merge-file", "-p", "--diff3", ...labels, ours, base, theirs], {
        encoding: "utf8",
        maxBuffer: 1 << 28,
    });
    if (run.status === null || run.status < 0 || run.status > 127) {
        throw new Error(`git merge-file failed: ${run.stderr}`);
    }
    if (run.status === 0) {
        return { text: run.stdout, resolved: 0, left: 0, notes: [] };
    }
    const merged = resolveMarkers(run.stdout);
    const read = (path: string) => readFileSync(path, "utf8");
    if (merged.resolved > 0 && contested(read(base), read(ours), read(theirs), merged.left === 0 ? merged.text : null)) {
        return { text: run.stdout, resolved: 0, left: merged.left + merged.resolved, notes: [] };
    }
    return merged;
}

/**
 * Three versions of a file merged (`threeWay`), and then no line that both added is there twice: git takes
 * two additions in different places without a conflict (#4452), so theirs is merged again without its
 * copy. A list that would still name a module twice, whatever the cause, gets conflict markers around the
 * copies. `path` is the file's name in the tree.
 */
export function mergeThree(base: string, ours: string, theirs: string, path = ""): Merged {
    let merged = threeWay(base, ours, theirs);
    const [was, mine, yours] = [base, ours, theirs].map((file) => readFileSync(file, "utf8").split("\n")) as [
        string[],
        string[],
        string[],
    ];
    const twice = addedTwice(was, mine, yours, merged.text.split("\n"), path.endsWith(".tsv"));
    if (twice.size > 0) {
        const notes: string[] = [];
        const rest = withoutTwins(was, mine, yours, twice, notes);
        if (rest.length < yours.length) {
            const dir = mkdtempSync(join(tmpdir(), "rowmerge-"));
            try {
                writeFileSync(join(dir, "theirs"), rest.join("\n"));
                const again = threeWay(base, ours, join(dir, "theirs"), theirs);
                merged = { ...again, notes: [...again.notes, ...notes] };
            } finally {
                rmSync(dir, { recursive: true, force: true });
            }
        }
    }
    return isList(mine) && isList(yours) ? markTwice(was, merged) : merged;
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
        const merged = mergeThree(base, ours, theirs, rest[3]);
        writeFileSync(ours, merged.left === 0 && rest[3] ? ordered(rest[3], merged.text) : merged.text);
        if (merged.resolved > 0) {
            console.error(`rowmerge: ${rest[3] ?? ours}: settled ${merged.resolved} conflict(s)`);
        }
        for (const note of merged.notes) console.error(`rowmerge: ${rest[3] ?? ours}: ${note}`);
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
            for (const note of merged.notes) console.log(`${path}: ${note}`);
            left += merged.left;
        }
        return left === 0 ? 0 : 1;
    }
    if (mode === "--install" && rest.length === 0) {
        const a = gitConfig(["merge.rows.name", "merge added and one-sided rows (rowmerge.ts)"]);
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
