// Tests of tools/typescript/lib/inventory.ts (ported from tools/python/inventory_test.py, #829): the forms'
// gaps, a statement's verdict, the tables' counts on a small root, the coverage export, and the reading of
// the drivers' answers and of stdlib's pins. The Python-format helpers it prints with are tested here too.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  Analysis,
  classify,
  coverage,
  dumpCoverage,
  gapOf,
  ISSUES,
  issueOf,
  LIFTED,
  load,
  markdown,
  outcome,
  packageOf,
  parseVersion,
  sourceOf,
  TABLE,
} from "../lib/inventory.ts";
import { pyDict, pyDumps, pyFixed, pyThousands } from "../lib/pyrepr.ts";

type Stmt = [file: string, index: number, line: number, feats: string];

/** A measured root in D: stmts.tsv and results.tsv from (file, index, line, features) and outcomes. */
function writeRoot(d: string, stmts: Stmt[], results: string[], files: Record<string, string> = {}): string {
  const s: string[] = [];
  const r: string[] = [];
  stmts.forEach(([f, i, line, feats], k) => {
    const cols = [f, "", String(i), String(line), "0", "8", feats];
    s.push(`${cols.join("\t")}\n`);
    r.push(`${[...cols, results[k]].join("\t")}\n`);
  });
  writeFileSync(join(d, "stmts.tsv"), s.join(""));
  writeFileSync(join(d, "results.tsv"), r.join(""));
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(d, f)), { recursive: true });
    writeFileSync(join(d, f), text);
  }
  return d;
}

let tmp = "";
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "inventory-test-"));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe("gaps", () => {
  test("forms map to gaps", () => {
    expect(gapOf("macro:@doc")).toBe("docstrings");
    expect(gapOf("macro:@_foldable_meta")).toBe("annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …)");
    expect(gapOf("macro:@big_str")).toBe('string macros (`r"…"`, `big"…"`, …)');
    expect(gapOf("macro:@show")).toBe("other macro calls");
    expect(gapOf("sig:where")).toBe("methods with `where` (static parameters)");
    expect(gapOf("head:>:")).toBe("supertype tests (`a >: T`)");
    expect(gapOf("head:call")).toBeNull();
    expect(gapOf("constructor")).toBeNull();
  });

  test("every gap names its issue", () => {
    const gaps = new Set([
      ...Object.values(TABLE),
      ...["@doc", "@inline", "@eval", "@generated", "@r_str", "@ccall", "@x"].map((m) => gapOf(`macro:${m}`) ?? ""),
    ]);
    const missing = [...gaps].filter((g) => !Object.hasOwn(ISSUES, g) && g !== "adjoint (`x'`)");
    expect(missing).toEqual([]);
    expect(issueOf("adjoint (`x'`)")).toBe("none filed");
    expect([...LIFTED].every((g) => Object.hasOwn(ISSUES, g))).toBe(true);
  });
});

describe("classify", () => {
  test("lowers", () => {
    expect(classify(["head:call"], "lowers")).toEqual({ ok: true, gaps: [], raw: [] });
  });

  test("a foreign call that lowers is stopped", () => {
    const v = classify(["call:ccall"], "lowers");
    expect(v.ok).toBe(false);
    expect(v.gaps).toEqual(["foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`)"]);
  });

  test("gaps in reading order, without lifted ones", () => {
    const v = classify(["sig:anon", "macro:@doc", "sig:where", "macro:@doc"], "refused");
    expect(v.ok).toBe(false);
    expect(v.gaps).toEqual(["docstrings", "methods with `where` (static parameters)"]);
    expect(v.raw[0]).toBe("unnamed parameters (`::Type{T}`)");
  });

  test("refused with no gap is unclassified", () => {
    expect(classify(["sig:anon"], "refused-body").gaps).toEqual(["unclassified"]);
    expect(classify([], "timeout").gaps).toEqual(["lowering timeout"]);
    expect(classify(["head:module"], "module").gaps).toEqual(["modules"]);
  });
});

describe("packages", () => {
  test("packageOf", () => {
    expect(packageOf("stdlib/Dates/src/types.jl")).toBe("Dates");
    expect(packageOf("stdlib/Pkg/src/Registry/registry.jl")).toBe("Pkg");
    expect(packageOf("base/array.jl")).toBe("base/");
    expect(packageOf("base/compiler/ssair/ir.jl")).toBe("base/compiler/");
  });

  test("sourceOf", () => {
    const src = {
      packages: { Dates: "in-tree", Statistics: "external" },
      external: { Statistics: { sha: "59c5fece0f641364caf14f91e7d18afc3b33403d", url: "https://github.com/JuliaStats/Statistics.jl.git" } },
    };
    expect(sourceOf("Dates", src)).toBe("in-tree");
    expect(sourceOf("Statistics", src)).toBe(
      "[`59c5fece0f`](https://github.com/JuliaStats/Statistics.jl/tree/59c5fece0f641364caf14f91e7d18afc3b33403d)",
    );
  });

  test("parseVersion", () => {
    const text =
      "STATISTICS_BRANCH = master\nSTATISTICS_SHA1 = 59c5fece0f641364caf14f91e7d18afc3b33403d\n" +
      "STATISTICS_GIT_URL := https://github.com/JuliaStats/Statistics.jl.git\n" +
      "STATISTICS_TAR_URL = https://api.github.com/repos/JuliaStats/Statistics.jl/tarball/$1\n";
    expect(parseVersion(text)).toEqual({
      branch: "master",
      sha: "59c5fece0f641364caf14f91e7d18afc3b33403d",
      url: "https://github.com/JuliaStats/Statistics.jl.git",
    });
  });
});

describe("outcome", () => {
  const hx = (s: string) => Buffer.from(s).toString("hex");
  test("outcomes", () => {
    expect(outcome(hx("top\nslots \nreturn 1\n"))).toBe("lowers");
    expect(outcome(hx("top\nslots \nunreachable\nreturn nothing\n"))).toBe("refused");
    expect(outcome(hx("top\nslots \nreturn 1\nbody\nslots x\nunreachable\n"))).toBe("refused-body");
    expect(outcome("error")).toBe("error");
    expect(outcome("zz")).toBe("bad-output");
  });

  test("hex as Python's bytes.fromhex reads it: white space between pairs, not inside one", () => {
    expect(outcome(`${hx("top\n")} ${hx("unreachable\n")}`)).toBe("refused");
    expect(outcome("7 4")).toBe("bad-output");
    expect(outcome("abc")).toBe("bad-output");
  });
});

describe("analysis", () => {
  const stmts: Stmt[] = [
    ["stdlib/A/src/a.jl", 1, 1, "head:call"],
    ["stdlib/A/src/a.jl", 2, 2, "macro:@doc"],
    ["stdlib/A/src/a.jl", 3, 3, "macro:@doc sig:where"],
    ["stdlib/B/src/b.jl", 1, 1, "head:call"],
    ["stdlib/B/src/c.jl", 1, 1, "sig:where"],
  ];
  const out = ["lowers", "refused", "refused", "lowers", "refused-body"];
  const files = { "stdlib/A/src/a.jl": `include("x.jl")${" ".repeat(30)}`, "stdlib/B/src/b.jl": "f(1)", "stdlib/B/src/c.jl": "" };
  const analysis = () => {
    const { rows, parse } = load(writeRoot(tmp, stmts, out, files));
    return new Analysis(rows, parse);
  };

  test("counts", () => {
    const a = analysis();
    expect([a.rows.length, a.lower()]).toEqual([5, 2]);
    expect(Object.fromEntries(a.alone)).toEqual({ docstrings: 1, "methods with `where` (static parameters)": 1 });
    expect(a.gaps()).toEqual([
      ["methods with `where` (static parameters)", 2, 2, 1, 1, "#1519"],
      ["docstrings", 1, 2, 2, 1, "#2076"],
    ]);
    expect(a.rows[0]?.include).toBe(true);
  });

  test("greedy", () => {
    expect(analysis().greedy()).toEqual([
      [1, "docstrings", 1, 3, 1],
      [2, "methods with `where` (static parameters)", 2, 5, 3],
    ]);
  });

  test("per file and package", () => {
    const a = analysis();
    expect(a.perFile()).toEqual([
      ["stdlib/A/src/a.jl", 3, 1, 2, "docstrings"],
      ["stdlib/B/src/b.jl", 1, 1, null, "loads"],
      ["stdlib/B/src/c.jl", 1, 0, 1, "methods with `where` (static parameters)"],
    ]);
    expect(a.perPackage()).toEqual([
      ["A", 1, 3, 1, 0],
      ["B", 2, 2, 1, 1],
    ]);
  });

  test("markdown has each table, and prints as the Python tool did", () => {
    writeFileSync(join(tmp, "parse.tsv"), "stdlib/B/src/c.jl\t2\tline 1: it's bad\n");
    const md = markdown(analysis());
    for (const head of ["## Every gap", "## Alone", "## Greedy", "## Every package or folder", "## Every file"]) expect(md).toContain(head);
    // Python's `[(f, a.parse[f]) …]` and `dict(Counter(…))`, as `print` shows them
    expect(md).toContain(`- files 3, parse errors in 1: [('stdlib/B/src/c.jl', (2, "line 1: it's bad"))]\n`);
    expect(md).toContain("- outcomes {'lowers': 2, 'refused': 2, 'refused-body': 1}\n");
    expect(md).toContain("- statements 5, lower 2 (40%), stopped 3\n");
    expect(md.startsWith("\n## Summary counts\n")).toBe(true);
  });
});

describe("coverage", () => {
  const ROOTS: [string, Stmt[], string[], object][] = [
    [
      "base",
      [
        ["base/a.jl", 1, 1, "macro:@doc"],
        ["base/a.jl", 2, 2, "head:call"],
        ["base/x/b.jl", 1, 1, "macro:@doc sig:where"],
      ],
      ["refused", "lowers", "refused"],
      { julia: "1.14.0-rc1", verne: "abc", measured: "2026-12-26", module: "Base", sources: { julia_ref: "31c5" } },
    ],
    [
      "stdlib",
      [["stdlib/P/src/p.jl", 1, 1, "sig:where"]],
      ["refused-body"],
      {
        julia: "1.14.0-rc1",
        verne: "abc",
        measured: "2026-12-25",
        module: "Main",
        sources: { julia_ref: "31c5", packages: { P: "in-tree" }, not_measured: { Q: "no src/ at the pin" } },
      },
    ],
  ];
  const exported = (codes: Record<string, string> = {}) => {
    for (const [root, stmts, out, meta] of ROOTS) {
      const d = join(tmp, root);
      mkdirSync(d);
      writeRoot(d, stmts, out);
      writeFileSync(join(d, "meta.json"), JSON.stringify(meta));
    }
    return coverage(["base", "stdlib"], tmp, codes);
  };

  test("export", () => {
    const c = exported();
    expect([c.measured, c.verne, c.julia, c.julia_commit]).toEqual(["2026-12-26", "abc", "1.14.0-rc1", "31c5"]);
    expect(c.gaps).toEqual([
      ["docstrings", "#2076"],
      ["methods with `where` (static parameters)", "#1519"],
    ]);
    // each file's gaps: the gap's index and the statements it stops there, most first
    expect(c.files).toEqual([
      ["base", "base/", "base/a.jl", 2, 1, [[0, 1]]],
      ["base", "base/x/", "base/x/b.jl", 1, 0, [[0, 1], [1, 1]]],
      ["stdlib", "P", "stdlib/P/src/p.jl", 1, 0, [[1, 1]]],
    ]);
    // the statements that lower in files that parse clean (#4010's D2)
    expect(c.roots.stdlib).toEqual({ module: "Main", packages: { P: "in-tree" }, not_measured: { Q: "no src/ at the pin" }, grounded: { lower: 0 } });
    expect(c.roots.base).toEqual({ module: "Base", packages: null, not_measured: {}, grounded: { lower: 1 } });
  });

  test("the dump is a line a file, and reads back", () => {
    const c = exported();
    const text = dumpCoverage(c);
    expect(JSON.parse(text)).toEqual(c);
    expect(text.split("\n").length - 1).toBe(1 + c.gaps.length + c.files.length);
    expect(text.split("\n")[0]).toBe(
      '{"measured": "2026-12-26", "verne": "abc", "julia": "1.14.0-rc1", "julia_commit": "31c5", "roots": {"base": {"module": "Base", "packages": null, "not_measured": {}, "grounded": {"lower": 1}}, "stdlib": {"module": "Main", "packages": {"P": "in-tree"}, "not_measured": {"Q": "no src/ at the pin"}, "grounded": {"lower": 0}}},',
    );
  });

  test("a file that doesn't parse clean carries its parse errors", () => {
    for (const [root, stmts, out, meta] of ROOTS) {
      const d = join(tmp, root);
      mkdirSync(d);
      writeRoot(d, stmts, out);
      writeFileSync(join(d, "meta.json"), JSON.stringify(meta));
    }
    writeFileSync(join(tmp, "base", "parse.tsv"), "base/x/b.jl\t2\tline 1: it's bad\nbase/a.jl\t0\t-\n");
    writeFileSync(join(tmp, "stdlib", "parse.tsv"), "stdlib/P/src/p.jl\t-1\ttimeout\n");
    const c = coverage(["base", "stdlib"], tmp, {});
    expect(c.files.map((f) => [f[2], f[6]])).toEqual([["base/a.jl", undefined], ["base/x/b.jl", 2], ["stdlib/P/src/p.jl", -1]]);
    expect(c.files[0]).toHaveLength(6);
    expect(c.roots.base?.grounded).toEqual({ lower: 1 });
    // a file that lowers a statement but doesn't parse clean keeps its measured count, ungrounded
    writeFileSync(join(tmp, "base", "parse.tsv"), "base/x/b.jl\t0\t-\nbase/a.jl\t1\tline 2: no\n");
    const d = coverage(["base"], tmp, {});
    expect(d.files[0]?.[4]).toBe(1);
    expect(d.roots.base?.grounded).toEqual({ lower: 0 });
  });

  test("a gap with a refusal code carries it", () => {
    expect(exported({ docstrings: "R7" }).gaps).toEqual([
      ["docstrings", "#2076", "R7"],
      ["methods with `where` (static parameters)", "#1519"],
    ]);
  });

  test("a meta with no Verne is Python's None", () => {
    for (const [root, stmts, out] of ROOTS) {
      const d = join(tmp, root);
      mkdirSync(d);
      writeRoot(d, stmts, out);
      writeFileSync(join(d, "meta.json"), "{}");
    }
    const c = coverage(["base", "stdlib"], tmp, {});
    expect([c.verne, c.julia, c.measured, c.julia_commit]).toEqual(["None", "None", "", ""]);
  });
});

describe("Python's formats", () => {
  // The expected values are Python 3's.
  test("json.dumps, flat and indented, with and without ensure_ascii", () => {
    expect(pyDumps({ a: [1, "é"], b: null, c: true }, { ensureAscii: true })).toBe('{"a": [1, "\\u00e9"], "b": null, "c": true}');
    expect(pyDumps({ a: [1, "é"], b: {} }, { indent: 1, ensureAscii: true })).toBe('{\n "a": [\n  1,\n  "\\u00e9"\n ],\n "b": {}\n}');
    expect(pyDumps("é\u2028\x01", { ensureAscii: true })).toBe('"\\u00e9\\u2028\\u0001"');
    expect(pyDumps(["é", []])).toBe('["é", []]');
  });

  test("a percentage's tie goes to the even digit, as format(x, '.0f') does", () => {
    expect([pyFixed(100 / 8), pyFixed(300 / 8)]).toEqual(["12", "38"]);
  });

  test("thousands and a dict's repr", () => {
    expect([pyThousands(1234567), pyThousands(999), pyThousands(0)]).toEqual(["1,234,567", "999", "0"]);
    expect(pyDict([["x", 1], ["y's", 2]])).toBe(`{'x': 1, "y's": 2}`);
  });
});
