/**
 * Julia's General registry, read from a checkout, and the packages the corpus pins from it (#4082, #4010).
 *
 * Four parts, each usable alone:
 * - **Versions and ranges** (`parseVer`, `cmpVer`, `inRange`, `inSpec`): the registry's compressed range
 *   format, as `Compat.toml`, `Deps.toml` and `Versions.toml` use it. A range is `A-B` (from A up to every
 *   version B is a prefix of), `A` (the versions A is a prefix of) or `*`; an upper bound `*` is open.
 * - **The registry** (`Registry`): a package's UUID by name, and its release for a Julia: the newest
 *   non-yanked, non-prerelease version whose `[compat] julia` admits it, with its tree and strong deps.
 * - **The closure** (`closure`): roots with their sets, followed through their deps (weak deps and
 *   extensions are not followed), less the stdlibs; each member carries its sets, `deps` for a member
 *   no root names. Each package gets its newest admissible release alone, not by a resolve:
 *   `compatMisses` lists where that breaks a dependent's `[compat]`.
 * - **The pin of a tree** (`locate`, `fetchPinned`): the registry pins a git tree, not a commit. A
 *   commit is found by the release's tag (`vX.Y.Z`, `X.Y.Z`, `Name-vX.Y.Z`), checked by its tree (or its
 *   `subdir`'s), else by a search of the repository's history.
 *
 * Tests: `julia_registry.test.ts` (a scratch registry and a scratch repository as the remote).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { byCodePoint } from "./toolkit.ts";

// ---- Versions and ranges

/** A version's numbers, its prerelease and build parts dropped: `1.14.0-rc2` is [1, 14, 0]. */
export type Ver = number[];

export const parseVer = (s: string): Ver => (s.split("+")[0] ?? "").split("-")[0]!.split(".").map(Number);

export function cmpVer(a: Ver, b: Ver): number {
  for (let i = 0; i < Math.max(a.length, b.length, 3); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Whether every number of `prefix` is `v`'s at its place. */
const hasPrefix = (v: Ver, prefix: Ver) => prefix.every((p, i) => (v[i] ?? 0) === p);

/** Whether `v` is at most the versions `hi` is a prefix of: `0` admits 0.9.9, not 1.0.0. */
function atMost(v: Ver, hi: Ver): boolean {
  for (let i = 0; i < hi.length; i++) {
    const x = v[i] ?? 0;
    if (x !== hi[i]) return x < hi[i]!;
  }
  return true;
}

/** Whether `v` is in one registry range: `A-B`, `A` or `*` (`A-*`: no upper bound). */
export function inRange(v: Ver, range: string): boolean {
  const r = range.trim();
  if (r === "*" || r === "") return true;
  const [lo, hi, extra] = r.split("-").map((x) => x.trim());
  if (extra !== undefined) throw new Error(`a registry range with two dashes: ${range}`);
  if (hi === undefined) return hasPrefix(v, parseVer(lo!));
  return (lo === "*" || cmpVer(v, parseVer(lo!)) >= 0) && (hi === "*" || atMost(v, parseVer(hi)));
}

/** Whether `v` is in a compat value: one range, or a list of them (any). */
export const inSpec = (v: Ver, spec: string | string[]) => (Array.isArray(spec) ? spec : [spec]).some((r) => inRange(v, r));

// ---- The registry

/** A package's release, as the corpus pins it. */
export interface Release {
  name: string;
  uuid: string;
  version: string;
  repo: string;
  /** The package's folder in its repository, for a repository of several packages. */
  subdir?: string;
  /** The registry's `git-tree-sha1`: the tree of the package's folder at the release. */
  tree: string;
  /** Strong deps: name → UUID. */
  deps: Record<string, string>;
  /** `[compat]` of the release, without `julia`: name → range or ranges. */
  compat: Record<string, string | string[]>;
}

const toml = (path: string): Record<string, any> => Bun.TOML.parse(readFileSync(path, "utf8")) as Record<string, any>;

/** A checkout of a registry (General's layout). Reads each package's files once. */
export class Registry {
  readonly packages: Record<string, { name: string; path: string }>;
  private readonly byName = new Map<string, string[]>();

  constructor(readonly dir: string) {
    this.packages = toml(join(dir, "Registry.toml"))["packages"] ?? {};
    for (const [uuid, p] of Object.entries(this.packages)) this.byName.set(p.name, [...(this.byName.get(p.name) ?? []), uuid]);
  }

  /** The UUID of a registered name; throws for none or several. */
  uuidOf(name: string): string {
    const us = this.byName.get(name) ?? [];
    if (us.length !== 1) throw new Error(`${name}: ${us.length === 0 ? "not in the registry" : `${us.length} packages of that name`}`);
    return us[0]!;
  }

  has = (uuid: string) => Object.hasOwn(this.packages, uuid);

  /** The merged tables of a ranged file (`Deps.toml`, `Compat.toml`) whose range admits `v`. */
  private section(file: string, v: Ver): Record<string, any> {
    if (!existsSync(file)) return {};
    const out: Record<string, any> = {};
    for (const [range, kv] of Object.entries(toml(file))) if (inSpec(v, range.split(","))) Object.assign(out, kv);
    return out;
  }

  /** The newest release that admits `julia`, or null when none does. */
  release(uuid: string, julia: Ver): Release | null {
    const p = this.packages[uuid];
    if (p === undefined) throw new Error(`${uuid}: not in the registry`);
    const d = join(this.dir, p.path);
    const pkg = toml(join(d, "Package.toml"));
    const versions = toml(join(d, "Versions.toml"));
    const newest = Object.keys(versions)
      .filter((s) => !s.includes("-") && !versions[s].yanked)
      .sort((a, b) => cmpVer(parseVer(b), parseVer(a)));
    for (const s of newest) {
      const v = parseVer(s);
      const { julia: wants, ...compat } = this.section(join(d, "Compat.toml"), v);
      if (wants !== undefined && !inSpec(julia, wants)) continue;
      return {
        name: p.name, uuid, version: s, repo: pkg["repo"], ...(pkg["subdir"] ? { subdir: pkg["subdir"] } : {}),
        tree: versions[s]["git-tree-sha1"], deps: this.section(join(d, "Deps.toml"), v), compat,
      };
    }
    return null;
  }
}

// ---- The closure

/** A root of the closure: a registered name, and the sets it is in. */
export interface Root {
  name: string;
  sets: string[];
}

/** A member of the closure: its release, its sets, and its deps inside the closure (by name). */
export interface Member extends Release {
  sets: string[];
  requires: string[];
}

/** The set a member no root names is in. */
export const DEPS_SET = "deps";

/**
 * The roots and every package they need, by strong deps, at each one's newest release for `julia`; the
 * names in `stdlib` are left out (and not followed). Sorted by name. Throws for a package with no
 * release for `julia`, naming who needs it.
 */
export function closure(reg: Registry, roots: Root[], stdlib: ReadonlySet<string>, julia: Ver): Member[] {
  const sets = new Map<string, Set<string>>();
  const why = new Map<string, string>();
  for (const r of roots) {
    const u = reg.uuidOf(r.name);
    sets.set(u, new Set([...(sets.get(u) ?? []), ...r.sets]));
    why.set(u, "a root");
  }
  const out = new Map<string, Member>();
  const queue = [...sets.keys()];
  while (queue.length > 0) {
    const u = queue.shift()!;
    if (out.has(u)) continue;
    const rel = reg.release(u, julia);
    if (rel === null) throw new Error(`${reg.packages[u]?.name}: no release admits Julia ${julia.join(".")} (${why.get(u)})`);
    const requires: string[] = [];
    for (const [name, du] of Object.entries(rel.deps)) {
      if (stdlib.has(name)) continue;
      if (!reg.has(du)) throw new Error(`${rel.name} ${rel.version}: its dep ${name} (${du}) is neither registered nor a stdlib`);
      requires.push(name);
      if (!sets.has(du)) sets.set(du, new Set());
      if (!why.has(du)) why.set(du, `needed by ${rel.name}`);
      queue.push(du);
    }
    out.set(u, { ...rel, sets: [], requires: requires.sort(byCodePoint) });
  }
  return [...out.values()]
    .map((m) => ({ ...m, sets: sets.get(m.uuid)!.size > 0 ? [...sets.get(m.uuid)!].sort(byCodePoint) : [DEPS_SET] }))
    .sort((a, b) => byCodePoint(a.name, b.name));
}

/** Where a member's pick breaks a dependent's `[compat]`: `A 1.0 wants B 0.3, has 0.4`. */
export function compatMisses(members: Member[]): string[] {
  const version = new Map(members.map((m) => [m.name, m.version]));
  const out: string[] = [];
  for (const m of members) {
    for (const [dep, spec] of Object.entries(m.compat)) {
      const v = version.get(dep);
      if (v !== undefined && !inSpec(parseVer(v), spec)) out.push(`${m.name} ${m.version} wants ${dep} ${[spec].flat().join(", ")}, has ${v}`);
    }
  }
  return out;
}

// ---- The pin of a tree

/** A git command's stdout, or null when it fails. */
export type Git = (args: string[], cwd?: string, input?: string) => string | null;

export const realGit: Git = (args, cwd, input) => {
  const r = spawnSync("git", args, { cwd, input, encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  return r.status === 0 ? r.stdout : null;
};

/** A release's commit, how it was found (`tag NAME`, or `search`), and its tree, checked. */
export interface Located {
  commit: string;
  how: string;
}

/** The tags a release may carry, most likely first. */
export const tagsOf = (name: string, version: string) => [`v${version}`, version, `${name}-v${version}`, `${name}-${version}`];

/** The tree at a commit (its subdir's, if any) in the repository at `dir`, or null. */
const treeAt = (git: Git, dir: string, commit: string, subdir?: string) =>
  git(["rev-parse", "--verify", "-q", subdir ? `${commit}:${subdir}` : `${commit}^{tree}`], dir)?.trim() ?? null;

/**
 * The commit of a release, in a git repository of its own at `dir` (made if missing): each of its tags
 * is fetched shallow and kept if its tree is the release's; failing all, the repository's whole history
 * (commits and trees, no blobs) is fetched and searched for the tree. Null when neither finds it.
 */
export function locate(git: Git, dir: string, rel: Pick<Release, "name" | "version" | "repo" | "subdir" | "tree">): Located | null {
  if (!existsSync(join(dir, ".git"))) {
    mkdirSync(dir, { recursive: true });
    git(["init", "-q"], dir);
  }
  for (const tag of tagsOf(rel.name, rel.version)) {
    if (git(["fetch", "-q", "--depth", "1", "--filter=blob:none", rel.repo, `refs/tags/${tag}`], dir) === null) continue;
    const commit = git(["rev-parse", "FETCH_HEAD^{commit}"], dir)?.trim();
    if (commit && treeAt(git, dir, commit, rel.subdir) === rel.tree) return { commit, how: `tag ${tag}` };
  }
  // A tag's shallow fetch left a boundary: the history behind it is fetched too, or the search misses it.
  const deepen = git(["rev-parse", "--is-shallow-repository"], dir)?.trim() === "true" ? ["--unshallow"] : [];
  if (git(["fetch", "-q", ...deepen, "--filter=blob:none", rel.repo, "+refs/heads/*:refs/remotes/r/*", "+refs/tags/*:refs/tags/*"], dir) === null) return null;
  const commits = (git(["rev-list", "--all"], dir) ?? "").split("\n").filter((x) => x !== "");
  // One `cat-file` for every commit's tree: `C^{tree}` or `C:subdir` a line, the object's name back (or "missing").
  const names = commits.map((c) => (rel.subdir ? `${c}:${rel.subdir}` : `${c}^{tree}`));
  const trees = (git(["cat-file", "--batch-check=%(objectname)"], dir, `${names.join("\n")}\n`) ?? "").split("\n");
  const k = trees.findIndex((t) => t.trim() === rel.tree);
  return k >= 0 && k < commits.length ? { commit: commits[k]!, how: "search" } : null;
}

/**
 * A pinned package's files: a shallow clone at `commit` in `dir`, checked out, its tree checked against
 * `tree`. Kept between runs (a clone already at the commit is reused) and never edited. Returns the
 * package's folder (its `subdir` within the clone, if any); throws when the fetch fails or the tree differs.
 */
export function fetchPinned(git: Git, dir: string, pin: { repo: string; commit: string; tree: string; subdir?: string }): string {
  const folder = pin.subdir ? join(dir, pin.subdir) : dir;
  if (existsSync(join(dir, ".git")) && git(["rev-parse", "HEAD"], dir)?.trim() === pin.commit && treeAt(git, dir, "HEAD", pin.subdir) === pin.tree) {
    return folder;
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const step = (args: string[]) => {
    if (git(args, dir) === null) throw new Error(`git ${args.join(" ")} failed in ${dir}`);
  };
  step(["init", "-q"]);
  step(["fetch", "-q", "--depth", "1", pin.repo, pin.commit]);
  step(["checkout", "-q", "--detach", "FETCH_HEAD"]);
  const tree = treeAt(git, dir, "HEAD", pin.subdir);
  if (tree !== pin.tree) throw new Error(`${pin.repo} at ${pin.commit}: tree ${tree}, the lock says ${pin.tree}`);
  return folder;
}

// ---- The corpus's files: its package roots and its lock

/** The corpus's package roots (`name`, `sets` comma-separated), and the lock `corpus_packages.ts lock` writes from them. */
export const PACKAGE_ROOTS = "tests/conformance/corpus/package_roots.tsv";
export const PACKAGES = "tests/conformance/corpus/packages.tsv";

/** A row of the lock: a member of the closure, pinned to a commit. */
export interface Pinned extends Omit<Member, "deps" | "compat"> {
  commit: string;
  /** How the commit was found: `tag NAME`, or `search`. */
  found: string;
}

/** The lock's header: the registry and the Julia it was resolved against. */
export interface LockHead {
  registry: { url: string; commit: string };
  julia: { version: string; commit: string };
}

const COLUMNS = ["name", "uuid", "version", "sets", "repo", "subdir", "tree", "commit", "found", "requires"] as const;

/** Rows of a TSV with `#` comment lines and a header row: the header's names as keys. */
function tsv(text: string, path: string): { comments: string[]; rows: Record<string, string>[] } {
  const lines = text.split("\n").filter((l) => l !== "");
  const comments = lines.filter((l) => l.startsWith("#"));
  const [head, ...body] = lines.filter((l) => !l.startsWith("#"));
  if (head === undefined) throw new Error(`${path}: no header row`);
  const names = head.split("\t");
  const rows = body.map((l, i) => {
    const cells = l.split("\t");
    if (cells.length !== names.length) throw new Error(`${path}: row ${i + 1} has ${cells.length} cells, the header ${names.length}`);
    return Object.fromEntries(names.map((n, k) => [n, cells[k]!]));
  });
  return { comments, rows };
}

const list = (cell: string) => (cell === "-" || cell === "" ? [] : cell.split(","));

/** The package roots: each name with its sets. Throws for a root named twice or with no set. */
export function readRoots(text: string, path = PACKAGE_ROOTS): Root[] {
  const seen = new Set<string>();
  return tsv(text, path).rows.map((r) => {
    const name = r["name"] ?? "";
    if (seen.has(name)) throw new Error(`${path}: ${name} is named twice`);
    seen.add(name);
    const sets = list(r["sets"] ?? "");
    if (sets.length === 0) throw new Error(`${path}: ${name} is in no set`);
    return { name, sets };
  });
}

/** The lock as text: two header comments (`# registry URL COMMIT`, `# julia VERSION COMMIT`), the columns, a row a package. */
export function writeLock(head: LockHead, rows: Pinned[]): string {
  const cell = (r: Pinned, c: (typeof COLUMNS)[number]): string => {
    if (c === "sets" || c === "requires") return r[c].length > 0 ? r[c].join(",") : "-";
    if (c === "subdir") return r.subdir ?? "-";
    return r[c];
  };
  return [
    `# The corpus's packages, pinned (#4082; the interim manifest that #4020's lock adopts). Written by`,
    `# \`bun tools/typescript/src/corpus_packages.ts lock\` from package_roots.tsv: don't edit it by hand.`,
    `# registry\t${head.registry.url}\t${head.registry.commit}`,
    `# julia\t${head.julia.version}\t${head.julia.commit}`,
    COLUMNS.join("\t"),
    ...rows.map((r) => COLUMNS.map((c) => cell(r, c)).join("\t")),
  ].join("\n") + "\n";
}

/** The lock: its header and its rows. Throws for a missing header or a malformed row. */
export function readLock(text: string, path = PACKAGES): { head: LockHead; rows: Pinned[] } {
  const { comments, rows } = tsv(text, path);
  const field = (key: string) => {
    const c = comments.find((l) => l.startsWith(`# ${key}\t`));
    if (c === undefined) throw new Error(`${path}: no \`# ${key}\` line`);
    const [, a, b] = c.split("\t");
    return [a ?? "", b ?? ""] as const;
  };
  const [url, commit] = field("registry");
  const [version, jcommit] = field("julia");
  return {
    head: { registry: { url, commit }, julia: { version, commit: jcommit } },
    rows: rows.map((r) => {
      for (const c of COLUMNS) if (!(c in r)) throw new Error(`${path}: no column ${c}`);
      if (!/^[0-9a-f]{40}$/.test(r["tree"]!) || !/^[0-9a-f]{40}$/.test(r["commit"]!)) throw new Error(`${path}: ${r["name"]}'s tree or commit isn't a SHA`);
      return {
        name: r["name"]!, uuid: r["uuid"]!, version: r["version"]!, sets: list(r["sets"]!), repo: r["repo"]!,
        ...(r["subdir"] !== "-" ? { subdir: r["subdir"]! } : {}), tree: r["tree"]!, commit: r["commit"]!, found: r["found"]!, requires: list(r["requires"]!),
      };
    }),
  };
}
