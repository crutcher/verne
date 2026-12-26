#!/usr/bin/env python3
"""The inventory of Julia's own code (#1992, #2541): how much of the reference Julia's `base/` and
`stdlib/` lowers through Verne, statement by statement, and which gaps stop the rest. Its pages are
docs/design/base-inventory.md and docs/design/stdlib-inventory.md, which say what the numbers mean.

    tools/python/inventory.py sources ROOT     the code: `base/` from the Julia checkout at the reference
                                               Julia's commit; `stdlib/`'s packages, in-tree ones from the
                                               checkout and the others fetched at their pins
    tools/python/inventory.py split ROOT       the detectors' cases, then each statement and its forms
    tools/python/inventory.py measure ROOT     each file through the syntax driver, each statement through
                                               the lower driver (Base's in `Base`; about 10 minutes)
    tools/python/inventory.py analyze ROOT     the page's tables, as Markdown, and the diagnostics
    tools/python/inventory.py all ROOT...      sources, split and measure, for each ROOT in turn
    tools/python/inventory.py coverage ROOT... [--out FILE]
                                               the per-file export for the trajectory console's coverage
                                               map (default docs/design/inventory-coverage.json)

ROOT is `base` or `stdlib`. Everything is written under build/inventory/ROOT/ (git-ignored): the code
in `base/` or `stdlib/NAME/src/`, `stmts.tsv` (the split), `results.tsv` and `parse.tsv` (the
measurement) and `meta.json` (what was measured, by which Verne and Julia, when). The external
stdlib packages are shallow clones in build/inventory/cache/, kept between runs and never edited.

The drivers are `bazel-bin`'s `lower_driver_unproved` and `syntax_driver_unproved` (build them
first), or those in `--drivers DIR`. `--verne` names the Verne they were built from (default: HEAD).
Base's statements are lowered as `Base`'s own code (`ir T base`, #2449); a stdlib package's as
`Main`'s, as `lower::in_module` knows no other module. Every Julia and driver run is under
tools/shell/probe.sh's memory cap.
"""

import argparse
import collections
import datetime
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tarfile
import io

from toolkit import ROOT, reference_julia

BUILD = ROOT / "build/inventory"
CACHE = BUILD / "cache"
PROBE = ROOT / "tools/shell/probe.sh"
JULIA_PROBE = ROOT / "tools/shell/julia_probe.sh"
SPLIT = ROOT / "tools/julia/inventory_split.jl"
SPLIT_TEST = ROOT / "tools/julia/inventory_split_test.jl"
JULIA_SRC = pathlib.Path.home() / "git/julia"
COVERAGE = ROOT / "docs/design/inventory-coverage.json"
ROOTS = ("base", "stdlib")
# The module word `ir` lowers a root's statements in (#2449); none is `Main`.
MODULE = {"base": "base", "stdlib": None}

ANNOT = {"@inline", "@noinline", "@inbounds", "@boundscheck", "@propagate_inbounds", "@nospecialize", "@specialize",
         "@assume_effects", "@constprop", "@noinfer", "@nospecializeinfer", "@inline_meta", "@pure", "@nexprs_meta"}

# Every gap, in the order of the issue that would lift it, with that issue ("(survey)": a needs-survey
# issue, which files the tasks for its area). The inventory's own issues are #2076 up.
ISSUES = {
    "constructors with parameters (`T{S}(x) = …`)": "#1237",
    "`primitive type`": "#1445",
    "quoted code (`:(…)`, `quote`)": "#1447",
    "`@eval` (code generation)": "#1447",
    "other method names": "#1447",
    "other macro calls": "#1448",
    "macro definitions": "#1448",
    "string macros (`r\"…\"`, `big\"…\"`, …)": "#1448",
    "methods with `where` (static parameters)": "#1519",
    "`Float32` and `Float16` literals": "#1523",
    "closures that capture variables": "#1658",
    "`do` blocks": "#1660",
    "inner constructors": "#1700",
    "parametric types (`struct S{T}`, `abstract type A{T}`)": "#1702",
    "keyword methods": "#1851",
    "`const` globals": "#1867",
    "comprehensions and generators": "#1996 (survey)",
    "array literals": "#1996 (survey)",
    "`using`, `import`, `export`, `public`": "#1998 (survey)",
    "modules": "#1998 (survey)",
    "named tuples": "#2044",
    "a Vararg of a curly in a signature (`f(xs::Union{…}...)`)": "#1048",
    "docstrings": "#2076",
    "annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …)": "#2077",
    "unnamed parameters (`::Type{T}`)": "#2078",
    "destructuring parameters (`f((a, b)) = …`)": "#2079",
    "type assertions and typed declarations (`x::T`)": "#2080",
    "calls through a module path (`Base.f(x)`)": "#2081",
    "qualified types in a signature (`x::Base.T`)": "#2081",
    "methods of another module's function (`Base.f(x) = …`)": "#2082",
    "foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)": "#2083",
    "splatting in calls (`f(xs...)`)": "#2084",
    "return types (`f(x)::T`)": "#2085",
    "calls of a computed callee (`typeof(x)(…)`)": "#2086",
    "callable objects (`(f::F)(x) = …`)": "#2086",
    "parametric types in a signature (`x::Vector{T}`)": "#2088",
    "computed types in a signature (`x::typeof(f)`)": "#2088",
    "calls of a parametric type (`Vector{T}(…)`)": "#2089",
    "indexed assignment (`a[i] = x`)": "#2090",
    "`try`": "#2091",
    "`@generated` functions": "#2092",
    "broadcast calls and assignments (`f.(x)`, `x .= y`)": "#2093",
    "bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`)": "#2450",
    "supertype tests (`a >: T`)": "#2521",
    "unclassified": "—",
}

# A gap's refusal code, once lowering names its refusals (#2544's `tests/refusals/registry.tsv`, `not
# supported by verne yet [RN]`; it covers eval's and the runtime's refusals first, lowering's later).
# The coverage export carries a gap's code beside its issue, and the console shows it; until then
# this is empty, and a file's blockers come from the detectors alone.
CODES = {}

# Gaps whose forms lower now: no statement the measurement stops holds one of them alone, and many
# that lower hold one (`analyze`'s lifted check prints both counts for every gap). A lifted gap is no
# longer charged to the statements that hold it; what else stops them is. Decided on 2026-12-26 (#2089):
LIFTED = {
    "calls of a parametric type (`Vector{T}(…)`)",   # #1659's computed callees (#2089)
    "calls of a computed callee (`typeof(x)(…)`)",   # #1659
    "unnamed parameters (`::Type{T}`)",              # #2078
    "calls through a module path (`Base.f(x)`)",     # #2351's `Base.f(args…)`
    "callable objects (`(f::F)(x) = …`)",            # #1850
    "inner constructors",                            # #1700
    "`do` blocks",                                   # #1660
    # Decided on 2026-12-26 at 7087fd688 (#2678), by the same check over Base, and by how many statements
    # each would leave unclassified (4 in all: `@nospecialize` beside an unnamed parameter or in an inner
    # constructor, and a `const` over a `do` block). `x::T` (#2080; 2 alone, 530 lower), indexed
    # assignment (#2090; 1, 197) and computed types in a signature (#2088; 2, 141) pass the first test
    # but not the second: 6, 1 and 20 more statements, from `const` fields, typed `for` variables,
    # `@inbounds a[i] = x` and `::typeof(f)` unnamed.
    "annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …)",  # #2077: 0 alone, 1,411 lower
    "`const` globals",                               # #1867: 0 alone, 696 lower
    "return types (`f(x)::T`)",                      # #2085: 0 alone, 76 lower
}

FOREIGN = ("call:ccall", "call:cglobal", "call:llvmcall")

TABLE = {
    "head:module": "modules",
    "head:const": "`const` globals",
    "head:using": "`using`, `import`, `export`, `public`", "head:import": "`using`, `import`, `export`, `public`",
    "head:export": "`using`, `import`, `export`, `public`", "head:public": "`using`, `import`, `export`, `public`",
    "head:macro": "macro definitions",
    "sig:where": "methods with `where` (static parameters)",
    "sig:ptype-curly": "parametric types in a signature (`x::Vector{T}`)",
    "field:ptype-curly": "parametric types in a signature (`x::Vector{T}`)",
    "sig:ptype-dot": "qualified types in a signature (`x::Base.T`)",
    "field:ptype-dot": "qualified types in a signature (`x::Base.T`)",
    "sig:ptype-where": "methods with `where` (static parameters)",
    "sig:ptype-other": "computed types in a signature (`x::typeof(f)`)",
    "field:ptype-other": "computed types in a signature (`x::typeof(f)`)",
    "sig:anon": "unnamed parameters (`::Type{T}`)",
    "sig:kw": "keyword methods",
    "sig:rettype": "return types (`f(x)::T`)",
    "sig:dotted": "methods of another module's function (`Base.f(x) = …`)",
    "sig:callable": "callable objects (`(f::F)(x) = …`)",
    "sig:curly": "constructors with parameters (`T{S}(x) = …`)",
    "sig:pattern": "destructuring parameters (`f((a, b)) = …`)",
    "sig:vararg-curly": "a Vararg of a curly in a signature (`f(xs::Union{…}...)`)",
    "sig:other": "other method names",
    "dot:path": "calls through a module path (`Base.f(x)`)",
    "dot:call": "broadcast calls and assignments (`f.(x)`, `x .= y`)",
    "head:.=": "broadcast calls and assignments (`f.(x)`, `x .= y`)",
    "head:try": "`try`",
    "head:do": "`do` blocks",
    "head:comprehension": "comprehensions and generators", "head:generator": "comprehensions and generators",
    "head:typed_comprehension": "comprehensions and generators",
    "head:vect": "array literals", "head:hcat": "array literals", "head:vcat": "array literals",
    "head:typed_vcat": "array literals", "head:typed_hcat": "array literals", "head:ncat": "array literals",
    "head:typed_ncat": "array literals", "head:row": "array literals", "head:nrow": "array literals",
    "head:quote": "quoted code (`:(…)`, `quote`)", "head:$": "quoted code (`:(…)`, `quote`)",
    "struct:param": "parametric types (`struct S{T}`, `abstract type A{T}`)",
    "abstract:param": "parametric types (`struct S{T}`, `abstract type A{T}`)",
    "struct:inner": "inner constructors",
    "head:primitive": "`primitive type`",
    "head:::": "type assertions and typed declarations (`x::T`)",
    "decl:typed": "type assertions and typed declarations (`x::T`)",
    "assign:typed": "type assertions and typed declarations (`x::T`)",
    "call:ccall": "foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)",
    "call:cglobal": "foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)",
    "call:llvmcall": "foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)",
    "lit:Float32": "`Float32` and `Float16` literals", "lit:Float16": "`Float32` and `Float16` literals",
    "head:'": "adjoint (`x'`)",
    "head:...": "splatting in calls (`f(xs...)`)",
    "alias:param": "parametric types (`struct S{T}`, `abstract type A{T}`)",
    "head:named_tuple": "named tuples",
    "closure:capture": "closures that capture variables",
    "assign:index": "indexed assignment (`a[i] = x`)",
    "call:curly": "calls of a parametric type (`Vector{T}(…)`)",
    "call:computed": "calls of a computed callee (`typeof(x)(…)`)",
    "head:>:": "supertype tests (`a >: T`)",
    "expr:curly-bound": "bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`)",
    "expr:where": "bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`)",
}


def gap_of(tok):
    """The gap a feature token belongs to, or None for a feature Verne lowers."""
    kind, _, v = tok.partition(":")
    if kind == "macro":
        if v == "@doc":
            return "docstrings"
        if v in ANNOT or (v.startswith("@_") and v.endswith("_meta")):
            return "annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …)"
        if v == "@eval":
            return "`@eval` (code generation)"
        if v == "@generated":
            return "`@generated` functions"
        if v.endswith("_str") or v.endswith("_cmd"):
            return "string macros (`r\"…\"`, `big\"…\"`, …)"
        if v == "@ccall":
            return "foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)"
        return "other macro calls"
    return TABLE.get(tok)


def issue_of(gap):
    return ISSUES.get(gap, "none filed")


def classify(toks, out):
    """A statement's verdict from its forms and its outcome: (lowers, its gaps in reading order, its raw
    gaps). A statement lowers when its outcome is `lowers` and it holds no foreign call (lowered as a
    call of a global named `ccall`, not Julia's `foreigncall`, #2083). A stopped one's gaps are its
    forms' gaps, lifted ones left out; with none, `unclassified` (or `lowering error`, ...)."""
    raw = []
    for t in toks:
        g = gap_of(t)
        if g and g not in raw:
            raw.append(g)
    ok = out == "lowers" and not any(t in FOREIGN for t in toks)
    gaps = [] if ok else [g for g in raw if g not in LIFTED]
    if not ok and out in ("refused", "refused-body") and not gaps:
        gaps = ["unclassified"]
    if not ok and out in ("error", "timeout", "none", "bad-output") and not gaps:
        gaps = [f"lowering {out}"]
    return ok, gaps, raw


def package_of(f):
    """The group a measured file belongs to: a stdlib package's name, or a Base folder (`base/` for the
    files at its top)."""
    parts = f.split("/")
    if parts[0] == "stdlib":
        return parts[1]
    return "/".join(parts[:2]) + "/" if len(parts) > 2 else parts[0] + "/"


def load(d):
    """The rows of a measured root: each statement's file, index, line, outcome and verdict."""
    feats = {}
    for line in (d / "stmts.tsv").read_text().splitlines(True):
        f, mod, i, ln, start, n, fs = line.rstrip("\n").split("\t")
        feats[(f, i)] = (fs.split(), int(start), int(n))
    rows, texts = [], {}
    for line in (d / "results.tsv").read_text().splitlines(True):
        f, mod, i, ln, start, n, _, out = line.rstrip("\n").split("\t")
        toks = feats[(f, i)][0]
        ok, gaps, raw = classify(toks, out)
        if f not in texts:
            texts[f] = (d / f).read_bytes() if (d / f).exists() else b""
        include = texts[f][int(start):int(start) + int(n)].startswith(b"include(")
        rows.append(dict(f=f, mod=mod, i=int(i), line=int(ln), out=out, ok=ok, gaps=gaps, raw=raw, toks=toks,
                         include=include))
    parse = collections.defaultdict(lambda: (0, "-"))
    if (d / "parse.tsv").exists():
        for line in (d / "parse.tsv").read_text().splitlines(True):
            f, n, first = line.rstrip("\n").split("\t")
            parse[f] = (int(n), first)
    return rows, parse


class Analysis:
    """The counts every table reads, over one root's rows."""

    def __init__(self, rows, parse):
        self.rows, self.parse = rows, parse
        self.files = sorted({r["f"] for r in rows})
        self.by_file = collections.defaultdict(list)
        for r in rows:
            self.by_file[r["f"]].append(r)
        self.stopped = [r for r in rows if not r["ok"]]
        self.first = collections.Counter(r["gaps"][0] for r in self.stopped)
        self.anyg = collections.Counter(g for r in self.stopped for g in r["gaps"])
        self.alone = collections.Counter(r["gaps"][0] for r in self.stopped if len(r["gaps"]) == 1)
        self.fileany = collections.defaultdict(set)
        for r in self.stopped:
            for g in r["gaps"]:
                self.fileany[g].add(r["f"])
        self.file_stop = {}
        for f in self.files:
            s = sorted((r for r in self.by_file[f] if not r["ok"]), key=lambda r: r["i"])
            self.file_stop[f] = s[0] if s else None
        self.stopfirst = collections.Counter(s["gaps"][0] for s in self.file_stop.values() if s)

    def lower(self, rs=None):
        return sum(r["ok"] for r in (self.rows if rs is None else rs))

    def gaps(self):
        """Every gap, by the files it stops, then the statements: (gap, files, statements, first,
        files first, issue)."""
        return [(g, len(self.fileany[g]), n, self.first.get(g, 0), self.stopfirst.get(g, 0), issue_of(g))
                for g, n in sorted(self.anyg.items(), key=lambda kv: (-len(self.fileany[kv[0]]), -kv[1], kv[0]))]

    def loads(self, f, lifted):
        if self.parse[f][0]:
            return False
        return all(r["ok"] or (r["gaps"] and set(r["gaps"]) <= lifted) for r in self.by_file[f])

    def greedy(self):
        """Gaps lifted greedily, each step the one that makes the most statements lower in full: (step,
        gap, statements it frees, statements that lower, files that lower in full)."""
        lifted, freed, out = set(), 0, []
        base = self.lower()
        cands = [g for g in self.anyg if not g.startswith("lowering ") and g != "unclassified"]
        for step in range(len(cands)):
            best = None
            for g in sorted(cands):
                if g in lifted:
                    continue
                n = sum(1 for r in self.stopped if set(r["gaps"]) <= lifted | {g})
                if best is None or (n, self.anyg[g]) > best[0]:
                    best = ((n, self.anyg[g]), g, n)
            _, g, n = best
            lifted.add(g)
            out.append((step + 1, g, n - freed, base + n, sum(self.loads(f, lifted) for f in self.files)))
            freed = n
        return out

    def per_file(self):
        """(file, statements, lower, first stop's line or None, its gap or `loads`)."""
        out = []
        for f in self.files:
            s = self.file_stop[f]
            out.append((f, len(self.by_file[f]), self.lower(self.by_file[f]), s["line"] if s else None,
                        s["gaps"][0] if s else "loads"))
        return out

    def per_package(self):
        """(package, files, statements, lower, files that lower in full), by package name."""
        groups = collections.defaultdict(list)
        for f in self.files:
            groups[package_of(f)].append(f)
        out = []
        for p, fs in sorted(groups.items(), key=lambda kv: kv[0].lower()):
            rs = [r for f in fs for r in self.by_file[f]]
            out.append((p, len(fs), len(rs), self.lower(rs), sum(self.loads(f, set()) for f in fs)))
        return out


def pct(n, d):
    return f"{100 * n / d:.0f}%" if d else "—"


def source_of(p, sources):
    """A stdlib package's source, for its row: `in-tree`, or its pinned commit linked."""
    kind = (sources.get("packages") or {}).get(p, "in-tree")
    if kind != "external":
        return kind
    pin = sources["external"][p]
    return f"[`{pin['sha'][:10]}`]({pin['url'].removesuffix('.git')}/tree/{pin['sha']})"


def markdown(a, title="", sources=None):
    """The page's tables, and the diagnostics it reads its notes from. With a stdlib root's `sources`
    (its meta's), the package table says where each package's code came from."""
    total, low = len(a.rows), a.lower()
    full = [f for f in a.files if a.loads(f, set())]
    none = [f for f in a.files if a.lower(a.by_file[f]) == 0]
    half = [f for f in a.files if 2 * a.lower(a.by_file[f]) >= len(a.by_file[f])]
    out = [f"# {title}" if title else "", "## Summary counts", "",
           f"- files {len(a.files)}, parse errors in {sum(1 for f in a.files if a.parse[f][0])}: "
           f"{[(f, a.parse[f]) for f in a.files if a.parse[f][0]][:10]}",
           f"- statements {total:,}, lower {low:,} ({pct(low, total)}), stopped {total - low:,}",
           f"- outcomes {dict(collections.Counter(r['out'] for r in a.rows))}",
           f"- lower but hold a foreign call: {sum(1 for r in a.rows if r['out'] == 'lowers' and not r['ok'])}",
           f"- `include(…)` calls that lower: {sum(1 for r in a.rows if r['ok'] and r['include'])}",
           f"- files that lower in full ({len(full)}): {', '.join(full)}",
           f"- files that lower nothing: {len(none)}; half or more: {len(half)}",
           "", "## Every gap", "",
           "| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |",
           "|---:|---|---:|---:|---:|---:|---|"]
    out += [f"| {k} | {g} | {nf} | {n} | {fi} | {ff} | {iss} |" for k, (g, nf, n, fi, ff, iss) in enumerate(a.gaps(), 1)]
    out += ["", "## Alone", "", "| # | Gap | Statements it stops alone | Statements it stops in all | Issue |",
            "|---:|---|---:|---:|---|"]
    alone = sorted((g for g in a.anyg if g != "unclassified"), key=lambda g: (-a.alone[g], -a.anyg[g], g))
    out += [f"| {k} | {g} | {a.alone[g]} | {a.anyg[g]} | {issue_of(g)} |" for k, g in enumerate(alone, 1)]
    out += ["", "## Greedy", "",
            f"| Step | Gap lifted | Statements it frees | Statements that lower, of {total:,} | Files that lower in full, of {len(a.files)} |",
            "|---:|---|---:|---:|---:|"]
    out += [f"| {s} | {g} | {fr} | {lo:,} | {nf} |" for s, g, fr, lo, nf in a.greedy()]
    src = sources if sources and "packages" in sources else None
    out += ["", "## Every package or folder", "",
            f"| Package |{' Source |' if src else ''} Files | Statements | Lower | % | Files that lower in full |",
            f"|---|{'---|' if src else ''}---:|---:|---:|---:|---:|"]
    out += [f"| {p} |{f' {source_of(p, src)} |' if src else ''} {nf} | {n:,} | {lo:,} | {pct(lo, n)} | {full} |"
            for p, nf, n, lo, full in a.per_package()]
    out += ["", "## Every file", "", "| File | Statements | Lower | First stop (line) | Its gap |", "|---|---:|---:|---:|---|"]
    out += [f"| `{f}` | {n} | {lo} | {ln if ln is not None else '—'} | {g} |" for f, n, lo, ln, g in a.per_file()]
    out += ["", "## Unclassified", ""]
    out += [f"- {r['f']}:{r['line']} {r['out']} {' '.join(r['toks'])[:160]}"
            for r in a.stopped if r["gaps"] == ["unclassified"]][:40]
    out += ["", "## Detector check: gaps in statements that lower (lifted ones too)", ""]
    fp = collections.Counter((g, t) for r in a.rows if r["out"] == "lowers" for t in r["toks"] if (g := gap_of(t)))
    out += [f"- {n} {t} {g}" for (g, t), n in fp.most_common()]
    out += ["", "## Lifted check: gap | stopped statements holding it | holding nothing else | that lower holding it | lifted", ""]
    stops = collections.Counter(g for r in a.stopped for g in r["raw"])
    ralone = collections.Counter(r["raw"][0] for r in a.stopped if len(r["raw"]) == 1)
    held = collections.Counter(g for r in a.rows if r["ok"] for g in r["raw"])
    out += [f"| {g} | {n} | {ralone[g]} | {held[g]} | {'yes' if g in LIFTED else ''} |" for g, n in stops.most_common()]
    return "\n".join(out) + "\n"


def coverage(roots):
    """The per-file export the trajectory console's coverage map reads (`trajectory.py --coverage`,
    #2541): each file's root, group (`package_of`), statements and statements that lower, and every gap
    that stops its statements, as an index into `gaps` and the statements it stops there, most first;
    with what was measured, by which Verne and Julia, and when. A gap is [name, issue], or [name, issue,
    refusal code] when `CODES` has one."""
    index, files, out_roots, metas = {}, [], {}, []
    for root in roots:
        d = BUILD / root
        meta = json.loads((d / "meta.json").read_text())
        metas.append(meta)
        a = Analysis(*load(d))
        for f in a.files:
            rs = a.by_file[f]
            stops = collections.Counter(g for r in rs if not r["ok"] for g in r["gaps"])
            gaps = [[index.setdefault(g, len(index)), n] for g, n in sorted(stops.items(), key=lambda kv: (-kv[1], kv[0]))]
            files.append([root, package_of(f), f, len(rs), a.lower(rs), gaps])
        src = meta.get("sources", {})
        out_roots[root] = {"module": meta.get("module"), "packages": src.get("packages"),
                           "not_measured": src.get("not_measured") or {}}
    one = lambda k: " / ".join(sorted({str(m.get(k)) for m in metas}))
    return {"measured": max(m.get("measured", "") for m in metas), "verne": one("verne"), "julia": one("julia"),
            "julia_commit": " / ".join(sorted({m.get("sources", {}).get("julia_ref", "") for m in metas})),
            "roots": out_roots, "gaps": [[g, issue_of(g)] + ([CODES[g]] if g in CODES else []) for g in index],
            "files": files}


def dump_coverage(c):
    """The export as JSON with a gap or a file a line, so that a regeneration's diff shows what moved."""
    head = json.dumps({k: v for k, v in c.items() if k not in ("gaps", "files")}, ensure_ascii=False)
    rows = lambda xs: ",\n ".join(json.dumps(x, ensure_ascii=False) for x in xs)
    return f'{head[:-1]},\n"gaps": [{rows(c["gaps"])}],\n"files": [{rows(c["files"])}]}}\n'


# --- the code -----------------------------------------------------------------------------------------


def julia_commit():
    """The reference Julia's commit, as it reports it."""
    p = subprocess.run([str(JULIA_PROBE), "-e", "print(Base.GIT_VERSION_INFO.commit)"], capture_output=True,
                       text=True, check=True)
    return p.stdout.strip()


def archive(src, ref, path, dest):
    """`git archive REF PATH` of the Julia checkout, unpacked into DEST (read-only for the checkout)."""
    data = subprocess.run(["git", "-C", str(src), "archive", ref, path], capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        t.extractall(dest, filter="data")


def parse_version(text):
    """A stdlib `NAME.version` file's pin: {"sha": …, "url": …, "branch": …}."""
    out = {}
    for line in text.splitlines():
        m = re.match(r"\s*([A-Z0-9_]+?)_(SHA1|GIT_URL|BRANCH)\s*:?=\s*(\S+)", line)
        if m:
            out[{"SHA1": "sha", "GIT_URL": "url", "BRANCH": "branch"}[m.group(2)]] = m.group(3)
    return out


def fetch(name, pin):
    """A shallow clone of an external stdlib package at its pinned commit, in the cache. Returns its
    directory, or raises CalledProcessError."""
    d = CACHE / f"{name}-{pin['sha'][:12]}"
    if (d / ".git").exists() and subprocess.run(["git", "-C", str(d), "rev-parse", "HEAD"], capture_output=True,
                                                 text=True).stdout.strip() == pin["sha"]:
        return d
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    git = ["git", "-C", str(d)]
    subprocess.run(git + ["init", "-q"], check=True)
    subprocess.run(git + ["fetch", "-q", "--depth", "1", pin["url"], pin["sha"]], check=True)
    subprocess.run(git + ["checkout", "-q", "--detach", "FETCH_HEAD"], check=True)
    return d


def sources(root, src, ref):
    """The code of ROOT under build/inventory/ROOT/, and what it is: returns the meta's `sources`."""
    d = BUILD / root
    shutil.rmtree(d / root, ignore_errors=True)
    d.mkdir(parents=True, exist_ok=True)
    if root == "base":
        archive(src, ref, "base", d)
        return {"julia_ref": ref}
    tmp = d / "tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    archive(src, ref, "stdlib", tmp)
    packages, external, skipped = {}, {}, {}
    for p in sorted((tmp / "stdlib").iterdir()):
        if p.is_dir() and (p / "src").is_dir():
            shutil.copytree(p / "src", d / "stdlib" / p.name / "src", ignore=keep_jl)
            packages[p.name] = "in-tree"
        elif p.suffix == ".version":
            name, pin = p.stem, parse_version(p.read_text())
            try:
                c = fetch(name, pin)
            except (subprocess.CalledProcessError, KeyError) as e:
                skipped[name] = f"not fetched: {e}"
                continue
            if not (c / "src").is_dir():
                skipped[name] = "no src/ at the pin"
                continue
            shutil.copytree(c / "src", d / "stdlib" / name / "src", ignore=keep_jl)
            packages[name] = "external"
            external[name] = pin
    shutil.rmtree(tmp)
    return {"julia_ref": ref, "packages": packages, "external": external, "not_measured": skipped}


def keep_jl(dirpath, names):
    """copytree's filter: only `.jl` files, and the directories that may hold them."""
    return [n for n in names if not (n.endswith(".jl") or (pathlib.Path(dirpath) / n).is_dir())]


def split(root):
    d = BUILD / root
    subprocess.run([str(PROBE), "--mem", "1G", str(JULIA_PROBE), str(SPLIT_TEST)], check=True)
    with open(d / "stmts.tsv", "w") as out:
        subprocess.run([str(PROBE), "--mem", "1G", str(JULIA_PROBE), str(SPLIT), str(d / root)], stdout=out,
                       check=True)


def outcome(line):
    """A driver's answer to `ir`, read: `lowers`, `refused` (an `unreachable` in the top code),
    `refused-body` (in a method body only), `error`, `none` or `bad-output`."""
    if line in ("error", "none"):
        return line
    try:
        t = bytes.fromhex(line).decode(errors="replace")
    except ValueError:
        return "bad-output"
    if any(x == "unreachable" for x in t.splitlines()):
        top = t.split("\nbody\n")[0]
        return "refused" if "unreachable" in top.splitlines() else "refused-body"
    return "lowers"


def run_driver(prog, inp, timeout):
    try:
        p = subprocess.run([str(PROBE), "--mem", "1G", str(prog)], input=inp, capture_output=True, text=True,
                           timeout=timeout)
        return p.stdout.splitlines()
    except subprocess.TimeoutExpired:
        return None


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def measure(root, drivers, reuse=False):
    """Each file through the syntax driver (`validate`; parse.tsv: the file, its error count or -1 when
    the driver timed out or gave no answer, and the first error), each statement through one lower driver
    session a file (`ir`, which lowers a statement with the globals defined so far and runs it).
    Writes results.tsv: stmts.tsv's columns, then the outcome (`timeout`, or `module` for a module
    statement, measured by its body's statements). With `reuse`, a file whose statements (their byte
    ranges) are those of the last measurement, made by the same drivers, keeps its outcomes and its parse
    row: only its forms are read again. Returns the drivers' digests, for meta.json."""
    d = BUILD / root
    lower, syntax = drivers / "lower_driver_unproved", drivers / "syntax_driver_unproved"
    hashes = {"lower": digest(lower), "syntax": digest(syntax)}
    old, old_parse = collections.defaultdict(list), {}
    meta = json.loads((d / "meta.json").read_text()) if (d / "meta.json").exists() else {}
    if reuse and (d / "results.tsv").exists() and meta.get("drivers") == hashes:
        for line in (d / "results.tsv").read_text().splitlines():
            r = line.split("\t")
            old[r[0]].append(r)
        for line in (d / "parse.tsv").read_text().splitlines(True):
            old_parse[line.split("\t")[0]] = line
    word = f" {MODULE[root]}" if MODULE[root] else ""
    rows = [x.split("\t") for x in (d / "stmts.tsv").read_text().splitlines()]
    by_file = collections.defaultdict(list)
    for r in rows:
        by_file[r[0]].append(r)
    with open(d / "results.tsv", "w") as out, open(d / "parse.tsv", "w") as parse:
        for f, rs in sorted(by_file.items()):
            if f in old_parse and [r[:6] for r in old[f]] == [r[:6] for r in rs]:
                parse.write(old_parse[f])
                out.writelines("\t".join(r + [p[7]]) + "\n" for r, p in zip(rs, old[f]))
                continue
            text = (d / f).read_bytes()
            v = run_driver(syntax, f"validate {text.hex()}\n", 300)
            if not v:  # a timeout, or no answer: the file counts as not parsed (-1)
                parse.write(f"{f}\t-1\t{'timeout' if v is None else 'no answer'}\n")
            else:
                errs = [x for x in v[0].split(";") if ",error," in x]
                parse.write(f"{f}\t{len(errs)}\t{errs[0] if errs else '-'}\n")
            todo = [r for r in rs if "head:module" not in r[6].split()]
            ir = [f"ir {text[int(r[4]):int(r[4]) + int(r[5])].hex()}{word}\n" for r in todo]
            got = run_driver(lower, "".join(ir), 300) if todo else []
            if got is None or len(got) != len(todo):
                got = []
                for line in ir:
                    g = run_driver(lower, line, 60)
                    got.append(g[0] if g else "timeout")
            res = dict(zip((r[2] for r in todo), (g if g == "timeout" else outcome(g) for g in got)))
            for r in rs:
                out.write("\t".join(r + [res.get(r[2], "module")]) + "\n")
            out.flush()
            print(f, len(rs), file=sys.stderr)
    return hashes


def git_head():
    return subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--short=10", "HEAD"], capture_output=True,
                          text=True, check=True).stdout.strip()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0], formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=("sources", "split", "measure", "analyze", "all", "coverage"))
    ap.add_argument("roots", nargs="+", choices=ROOTS)
    ap.add_argument("--julia-src", type=pathlib.Path, default=JULIA_SRC, help="a checkout of JuliaLang/julia")
    ap.add_argument("--ref", help="its commit to read (default: the reference Julia's)")
    ap.add_argument("--drivers", type=pathlib.Path,
                    help="a directory with lower_driver_unproved and syntax_driver_unproved (default: "
                         "bazel-bin's, copied to build/inventory/bin)")
    ap.add_argument("--verne", help="the Verne the drivers were built from (default: HEAD)")
    ap.add_argument("--reuse", action="store_true",
                    help="measure: keep the last outcomes of each file whose statements and drivers are unchanged")
    ap.add_argument("--out", type=pathlib.Path, default=COVERAGE, help="where `coverage` writes")
    args = ap.parse_args(argv)
    if args.command == "coverage":
        args.out.write_text(dump_coverage(coverage(args.roots)))
        return
    drivers = args.drivers
    if drivers is None and args.command in ("measure", "all"):
        drivers = BUILD / "bin"
        drivers.mkdir(parents=True, exist_ok=True)
        for k in ("lower", "syntax"):
            # Bazel's outputs are read-only, and a copy keeps the mode: the last run's copy is removed
            # first, or this one can't overwrite it.
            (drivers / f"{k}_driver_unproved").unlink(missing_ok=True)
            shutil.copy(ROOT / f"bazel-bin/crates/verne/{k}/driver/{k}_driver_unproved", drivers)
    for root in args.roots:
        d = BUILD / root
        meta_path = d / "meta.json"
        meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
        if args.command in ("sources", "all"):
            ref = args.ref or julia_commit()
            meta = {"root": root, "julia": reference_julia(), "sources": sources(root, args.julia_src, ref)}
            d.mkdir(parents=True, exist_ok=True)
            meta_path.write_text(json.dumps(meta, indent=1) + "\n")
        if args.command in ("split", "all"):
            split(root)
        if args.command in ("measure", "all"):
            hashes = measure(root, drivers, args.reuse)
            meta.update(verne=args.verne or git_head(), measured=datetime.date.today().isoformat(),
                        module="Base" if MODULE[root] else "Main", drivers=hashes)
            meta_path.write_text(json.dumps(meta, indent=1) + "\n")
        if args.command == "analyze":
            sys.stdout.write(markdown(Analysis(*load(d)), title=root, sources=meta.get("sources")))


if __name__ == "__main__":
    main()
