import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capturing } from "../lib/output.ts";
import {
  agree,
  applyProfileDifferences,
  BadModes,
  FLOAT_ULPS,
  floatsAgree,
  floatTokens,
  main,
  type Mode,
  profileDifferences,
  STRUCTURE_CASES,
  STRUCTURE_RECORDED,
  structureDifferences,
  structureExpectations,
  structureTrees,
  cutAtError,
  cutFrames,
  untraced,
  userFrames,
  folderDefaults,
  headerModes,
  modesOf,
  normalize,
  parseModes,
  renameAddresses,
  renameGensyms,
  renameWorlds,
  writePaths,
} from "./compare.ts";
import { ROOT } from "../lib/toolkit.ts";

const DATA = join(import.meta.dir, "compare_testdata");
const recorded = (name: string) => readFileSync(join(DATA, name)).toString("latin1");
const PLACE = (name: string) => ({ path: `/home/user/prog/${name}.jl`, home: "/home/user" });

describe("the header", () => {
  test("names modes, by spaces or commas", () => {
    expect(headerModes("# compare: paths frames\nprintln(1)\n")).toEqual(["paths", "frames"]);
    expect(headerModes("# A program.\n\n#compare: worlds,gensyms\nx = 1\n")).toEqual(["worlds", "gensyms"]);
  });
  test("is optional", () => {
    expect(headerModes("# A program.\nprintln(1)\n")).toBeNull();
  });
  test("is refused after code, twice, or with a mode that isn't one", () => {
    expect(() => headerModes("x = 1\n# compare: paths\n")).toThrow(BadModes);
    expect(() => headerModes("# compare: paths\n# compare: frames\n")).toThrow(/second/);
    expect(() => headerModes("# compare: path\n")).toThrow(/no mode `path`/);
  });
  test("keeps `exact` alone, names each mode once, and keeps `float` and `structure` apart", () => {
    expect(parseModes("exact")).toEqual(["exact"]);
    expect(() => parseModes("exact paths")).toThrow(/alone/);
    expect(() => parseModes("paths paths")).toThrow(/twice/);
    expect(parseModes("paths structure")).toEqual(["paths", "structure"]);
    expect(() => parseModes("float structure")).toThrow(/don't go together/);
    expect(() => parseModes("")).toThrow(BadModes);
  });
});

describe("a program's modes", () => {
  test("the folder defaults are today's rules", () => {
    const d = folderDefaults();
    expect(d.get("tests/conformance/run")).toEqual(["paths", "merged"]);
    expect(d.get("tests/conformance/syntax_errors")).toEqual(["paths"]);
    expect(d.get("tests/conformance/reports")).toEqual(["paths", "frames", "untraced"]);
  });
  test("its header's, else its folder's, else the fallback", () => {
    expect(modesOf(join(ROOT, "tests/conformance/reports/divide_error.jl"))).toEqual(["paths", "frames", "untraced"]);
    const dir = mkdtempSync(join(tmpdir(), "compare-"));
    try {
      writeFileSync(join(dir, "a.jl"), "println(1)\n");
      writeFileSync(join(dir, "b.jl"), "# compare: gensyms\nprintln(1)\n");
      expect(modesOf(join(dir, "a.jl"))).toEqual(["exact"]);
      expect(modesOf(join(dir, "a.jl"), ["paths", "frames"])).toEqual(["paths", "frames"]);
      expect(modesOf(join(dir, "b.jl"), ["paths", "frames"])).toEqual(["gensyms"]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
  test("every conformance program's header reads", () => {
    for (const folder of ["run", "reports", "syntax_errors", "unsupported"]) {
      for (const f of new Bun.Glob("*.jl").scanSync(join(ROOT, "tests/conformance", folder))) {
        expect(() => modesOf(join(ROOT, "tests/conformance", folder, f))).not.toThrow();
      }
    }
  });
});

describe("each mode on Julia's recorded output", () => {
  test("`paths` writes the program's path FILE, in full and with `~`", () => {
    const out = writePaths(recorded("frames.stderr"), PLACE("frames"));
    expect(out).not.toContain("prog/frames.jl");
    expect(out).toContain("   @ Main FILE:1\n");
    expect(out).toContain("   @ Main FILE:2:8\n");
    expect(out).toContain("in expression starting at FILE:4\n");
    // Another file's path, and no home directory: only the full path.
    expect(writePaths("/home/user/prog/other.jl ~/prog/frames.jl", PLACE("frames"))).toBe("/home/user/prog/other.jl FILE");
    expect(writePaths("~/prog/frames.jl", { path: "/home/user/prog/frames.jl", home: "" })).toBe("~/prog/frames.jl");
  });

  const framesOf = (name: string) => {
    const out = normalize(recorded(`${name}.stderr`), ["paths", "frames"], PLACE(name)).split("\n");
    const at = out.indexOf("Stacktrace:");
    return at < 0 ? [] : out.slice(at, out.findIndex((l) => l.startsWith("in expression starting at ")));
  };

  test("`frames` keeps the user's frames of rc1's traces, renumbered, and drops Base's (#1544)", () => {
    // An error at top level, thrown by Base's `error`: Base's frame goes, the top-level scope's stays.
    expect(recorded("frames_top.stderr")).toContain(" [1] error(s::String)\n   @ Base error.jl:56\n [2] top-level scope");
    expect(framesOf("frames_top")).toEqual(["Stacktrace:", " [1] top-level scope", "   @ FILE:3:1"]);
    // Two calls deep: name, signature, module, file:line:column of each.
    expect(framesOf("frames_deep")).toEqual([
      "Stacktrace:",
      " [1] inner(x::Int64)",
      "   @ Main FILE:2:12",
      " [2] outer(x::Int64)",
      "   @ Main FILE:4:5",
      " [3] top-level scope",
      "   @ FILE:7:1",
    ]);
    // Base frames between the user's (`map` over a tuple), and `[inlined]` on the user's own frame.
    expect(recorded("frames_base.stderr")).toContain(" [2] map(f::typeof(check), t::Tuple{Int64, Int64, Int64})\n   @ Base tuple.jl:366 [inlined]");
    expect(framesOf("frames_base")).toEqual([
      "Stacktrace:",
      " [1] check(x::Int64)",
      "   @ Main FILE:2:20",
      " [2] total(xs::Tuple{Int64, Int64, Int64})",
      "   @ Main FILE:3:17",
      " [3] top-level scope",
      "   @ FILE:4:1",
    ]);
    expect(recorded("frames_inlined.stderr")).toContain("   @ Main ~/prog/frames_inlined.jl:2:19 [inlined]");
    expect(framesOf("frames_inlined")).toEqual([
      "Stacktrace:",
      " [1] half(x::Int64)",
      "   @ Main FILE:2:19",
      " [2] whole(x::Int64)",
      "   @ Main FILE:4:5",
      " [3] top-level scope",
      "   @ FILE:6:1",
    ]);
  });

  test("`frames` keeps a fold's frames once, with no count", () => {
    expect(recorded("frames_repeated.stderr")).toMatch(/repeated 79984 times/);
    expect(framesOf("frames_repeated")).toEqual(["Stacktrace:", " [1] down(n::Int64)", "   @ Main FILE:2:11", " (repeated)"]);
    // A fold two frames long, and the frames Julia lists after it, numbered 79983 and 79984 there.
    expect(recorded("frames_mutual.stderr")).toMatch(/repeated 39991 times\n   \[79983\] pong/);
    expect(framesOf("frames_mutual")).toEqual([
      "Stacktrace:",
      " [1] pong(n::Int64)",
      "   @ Main FILE:3:11",
      " [2] ping(n::Int64)",
      "   @ Main FILE:2:11",
      " (repeated)",
      " [3] pong(n::Int64)",
      "   @ Main FILE:3:11",
      " [4] ping(n::Int64)",
      "   @ Main FILE:2:11",
    ]);
    // Another count, and another depth of the same fold, is the same trace.
    const other = recorded("frames_repeated.stderr").replace("repeated 79984 times", "repeated 12 times");
    expect(normalize(other, ["paths", "frames"], PLACE("frames_repeated"))).toBe(normalize(recorded("frames_repeated.stderr"), ["paths", "frames"], PLACE("frames_repeated")));
  });

  test("`frames` on its own reads the path in full or with `~`; a trace of Base alone is cut whole", () => {
    const place = PLACE("frames_deep");
    const alone = userFrames(recorded("frames_deep.stderr"), place);
    expect(alone).toContain(" [1] inner(x::Int64)\n   @ Main FILE:2:12\n");
    expect(alone).not.toContain("error.jl");
    expect(userFrames("ERROR: x\nStacktrace:\n [1] f()\n   @ Main /home/user/prog/frames_deep.jl:3:1\nin expression starting at q\n", place)).toContain(" [1] f()\n   @ Main FILE:3:1\n");
    // No frame of the program's: nothing is left of the block, as when the whole trace was cut.
    const base = "ERROR: x\nStacktrace:\n [1] error(s::String)\n   @ Base error.jl:56\n [2] g()\n   @ Main /other/file.jl:1:1\nin expression starting at q\n";
    expect(userFrames(base, place)).toBe("ERROR: x\nin expression starting at q\n");
    // With no end line, the block runs to the end.
    expect(userFrames("a\nStacktrace:\n [1] f()\n   @ Base x.jl:1\n", place)).toBe("a");
    // A line of the block that is no frame is kept, so a trace this can't read shows as a difference.
    expect(userFrames("a\nStacktrace:\n something new\nin expression starting at q\n", place)).toBe("a\nStacktrace:\n something new\nin expression starting at q\n");
    // The same frames, numbered and marked differently on the two sides, are one trace.
    const julia = "Stacktrace:\n [1] error(s::String)\n   @ Base error.jl:56\n [2] f(x::Int64)\n   @ Main FILE:2:3 [inlined]\n [3] top-level scope\n   @ FILE:4:1\nin expression starting at FILE:4\n";
    const verne = "Stacktrace:\n [1] f(x::Int64)\n   @ Main FILE:2:3\n [2] top-level scope\n   @ FILE:4:1\nin expression starting at FILE:4\n";
    expect(userFrames(julia, place)).toBe(verne);
    expect(userFrames(verne, place)).toBe(verne);
    expect(userFrames(verne.replace("FILE:2:3", "FILE:2:4"), place)).not.toBe(verne);
    // A multi-file program's frames in its own files, under `DIR/` (#2355), are kept with their paths.
    const included = "Stacktrace:\n [1] top-level scope\n   @ DIR/sub/p.jl:3:1\n [2] include(mapexpr::Function, mod::Module, _path::String)\n   @ Base Base.jl:359\n [3] top-level scope\n   @ DIR/main.jl:2:1\nin expression starting at DIR/sub/p.jl:3\n";
    expect(userFrames(included, place)).toBe("Stacktrace:\n [1] top-level scope\n   @ DIR/sub/p.jl:3:1\n [2] top-level scope\n   @ DIR/main.jl:2:1\nin expression starting at DIR/sub/p.jl:3\n");
  });

  test("`untraced`: the expectation's trace is cut for a program Verne can't trace yet, and a trace on Verne's side fails", () => {
    const modes = parseModes("paths frames untraced");
    const expected = normalize(recorded("frames_deep.stderr"), ["paths", "frames"], PLACE("frames_deep"));
    const verne = "ERROR: LoadError: too deep: 2\nin expression starting at FILE:7\n";
    expect(expected).toContain("Stacktrace:");
    expect(agree(expected, verne, modes, "reports/p.jl", [])).toBeNull();
    // Without the mark, the missing frames are a difference.
    expect(agree(expected, verne, ["paths", "frames"], "reports/p.jl", [])).toMatch(/^the text differs/);
    // With the mark the rest is still compared,
    expect(agree(expected, verne.replace("too deep: 2", "too deep: 3"), modes, "reports/p.jl", [])).toMatch(/^the text differs/);
    // and a trace on Verne's side, even the right one, says the mark is stale.
    expect(agree(expected, expected, modes, "reports/p.jl", [])).toMatch(/is `untraced`, and the output has a stack trace/);
    expect(agree(expected, expected, ["paths", "frames"], "reports/p.jl", [])).toBeNull();
    expect(() => parseModes("paths untraced")).toThrow(/goes with `frames`/);
  });

  test("reports/ and broken_pipe/ are untraced by default, and their expectations record user frames", () => {
    const all = untraced();
    expect(all.length).toBeGreaterThan(50);
    expect(all.every((u) => u.program.startsWith("reports/") || u.program.startsWith("broken_pipe/"))).toBe(true);
    // Every runtime error has at least the frame of its top-level expression to record.
    expect(all.filter((u) => u.frames === 0)).toEqual([]);
    // Each recorded frame is the program's own: no Base path, no `[inlined]`, no count.
    for (const u of all) {
      const err = readFileSync(join(ROOT, "tests/conformance", u.program.replace(/\.jl$/, ".err")), "latin1");
      const lines = err.split("\n");
      const at = lines.slice(lines.indexOf("Stacktrace:") + 1).filter((l) => l.startsWith("   @ "));
      expect([u.program, at.filter((l) => !/^   @ (\S+ )?FILE:\d+(:\d+)?$/.test(l))]).toEqual([u.program, []]);
      expect(err).not.toMatch(/repeated \d+ times|\[inlined\]/);
    }
  });

  test("the cut of a whole trace, which `untraced` applies, runs to the line before `in expression starting at`", () => {
    const out = cutFrames(recorded("frames.stderr"));
    expect(out).not.toContain("Stacktrace:");
    expect(out).not.toContain(" [1] g(x::Int64)");
    expect(out.split("\n").slice(-3)).toEqual(["", "in expression starting at /home/user/prog/frames.jl:4", ""]);
    expect(out).toContain("Closest candidates are:\n  h(!Matched::String)\n   @ Main ~/prog/frames.jl:1\n");
    // As the `sed` it replaces: with no end line, to the end.
    expect(cutFrames("a\nStacktrace:\n [1] f\n")).toBe("a");
  });

  test("`paths` and `frames` together give a reports/ expectation", () => {
    expect(normalize(recorded("frames.stderr"), ["paths", "frames"], PLACE("frames"))).toBe(
      [
        "ERROR: LoadError: MethodError: no method matching h(::Int64)",
        "The function `h` exists, but no method is defined for this combination of argument types.",
        "",
        "Closest candidates are:",
        "  h(!Matched::String)",
        "   @ Main FILE:1",
        "",
        "Stacktrace:",
        " [1] g(x::Int64)",
        "   @ Main FILE:2:8",
        " [2] top-level scope",
        "   @ FILE:4:1",
        "in expression starting at FILE:4",
        "",
      ].join("\n"),
    );
  });

  test("`worlds` renames world numbers in order of first appearance (#956)", () => {
    const out = renameWorlds(recorded("worlds.stderr"));
    expect(recorded("worlds.stderr")).toContain("@world(Point, 44544:44548)");
    expect(out).toContain("  f(!Matched::@world(Point, 1:2))\n");
    expect(renameWorlds("@world(A, 7:9) @world(B.C, 9:12) @world(A, 7:9)")).toBe("@world(A, 1:2) @world(B.C, 2:3) @world(A, 1:2)");
    expect(renameWorlds("7:9 world(A, 7:9)")).toBe("7:9 world(A, 7:9)");
  });

  test("`gensyms` renames gensym numbers, not closure names", () => {
    expect(renameGensyms(recorded("gensyms.stdout"))).toBe('##1 ##x#2 ##1\nSymbol("##x#2") var"#1#2" #h##0#h##1\n');
  });

  test("`addresses` renames 16-digit hex numbers in order of first appearance", () => {
    expect(renameAddresses(recorded("addresses.stdout"))).toBe(
      "Ptr{Nothing}(0x0000000000000001)\nPtr{Nothing}(0x0000000000000002) Ptr{Nothing}(0x0000000000000001)\n",
    );
    expect(renameAddresses("0x1f 0x00000000000000001")).toBe("0x1f 0x00000000000000001");
  });

  test("`merged` cuts the merged stream before its first `ERROR: `", () => {
    const out = normalize(recorded("merged.both"), ["paths", "merged"], PLACE("merged"));
    expect(Buffer.from(out, "latin1").toString("utf8").split("\n")).toEqual([
      "1",
      expect.stringMatching(/^┌ Warning: Assignment to `x` in soft scope/) as unknown as string,
      "└ @ FILE:4",
      "2",
      "",
    ]);
    expect(cutAtError("ERROR: x\n")).toBe("");
    expect(cutAtError("a\nb\n")).toBe("a\nb\n");
    // Julia's report after a `print` that didn't end its line (run/kwcall_callee_last.jl).
    expect(cutAtError("12ERROR: LoadError: UndefVarError\nStacktrace:\n")).toBe("12");
  });

  test("`exact` changes nothing", () => {
    expect(normalize(recorded("frames.stderr"), ["exact"], PLACE("frames"))).toBe(recorded("frames.stderr"));
  });
});

/** The rows of tests/conformance/compare_cases.txt, which run_check's `the_float_relation` runs too (#1771). */
function compareCases(): { line: number; verdict: string; expected: string; ours: string }[] {
  const text = readFileSync(join(ROOT, "tests", "conformance", "compare_cases.txt"), "utf8");
  const cases = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (line === "" || line.startsWith("#")) continue;
    const fields = line.split(" | ");
    if (fields.length !== 3) throw new Error(`compare_cases.txt:${i + 1}: not VERDICT | JULIA'S | VERNE'S`);
    const [verdict, expected, ours] = fields.map((f) => f.replace(/^ +| +$/g, "").replaceAll("\\n", "\n")) as [string, string, string];
    cases.push({ line: i + 1, verdict, expected, ours });
  }
  return cases;
}

/** The rows of tests/conformance/rename_cases.txt, which run_check's `the_renaming_modes` runs too (#1571). */
function renameCases(): { line: number; modes: string; text: string; renamed: string }[] {
  const text = readFileSync(join(ROOT, "tests", "conformance", "rename_cases.txt"), "utf8");
  const cases = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (line === "" || line.startsWith("#")) continue;
    const fields = line.split(" | ");
    if (fields.length !== 3) throw new Error(`rename_cases.txt:${i + 1}: not MODES | TEXT | RENAMED`);
    const [modes, before, renamed] = fields.map((f) => f.replace(/^ +| +$/g, "").replaceAll("\\n", "\n")) as [string, string, string];
    cases.push({ line: i + 1, modes, text: before, renamed });
  }
  return cases;
}

describe("the renaming modes' shared cases (#1571)", () => {
  const cases = renameCases();
  const latin1 = (s: string) => Buffer.from(s, "utf8").toString("latin1");
  test("the shared case file reads, and names every renaming mode", () => {
    expect(cases.length).toBeGreaterThan(15);
    for (const m of ["worlds", "gensyms", "addresses"]) expect(cases.some((c) => parseModes(c.modes).includes(m as Mode))).toBe(true);
  });
  test.each(cases)("rename_cases.txt:$line: $modes", ({ modes, text, renamed }) => {
    // As `normalize` takes output: bytes, a character each.
    expect(normalize(latin1(text), parseModes(modes), { path: "/nowhere/x.jl", home: "" })).toBe(latin1(renamed));
  });
});

describe("the float relation (`float`, #1634)", () => {
  // The verdicts both implementations are held to. The tests after it hold compare.ts's reasons.
  const cases = compareCases();
  test("the shared case file reads, and has every verdict", () => {
    expect(cases.length).toBeGreaterThan(20);
    expect([...new Set(cases.map((c) => c.verdict))].sort()).toEqual(["agree", "agree-f32", "differ"]);
  });
  test.each(cases)("compare_cases.txt:$line: $verdict", ({ verdict, expected, ours }) => {
    // `agree-f32`: agreement here, where Float32s are compared in their own floats; run_check differs.
    expect(floatsAgree(expected, ours) === null).toBe(verdict !== "differ");
  });
  test("a near miss agrees: 0.1 + 0.2 printed, against 0.3, one float apart", () => {
    expect(floatsAgree("x = 0.30000000000000004\n", "x = 0.3\n")).toBeNull();
    // Four floats apart, the tolerance, and five, past it: 1.0's neighbours above are 1 + k·2^-52.
    expect(floatsAgree("1.0", "1.0000000000000009")).toBeNull();
    expect(floatsAgree("1.0", "1.000000000000001")).toMatch(/5 floats apart \(at most 4\)/);
    expect(FLOAT_ULPS).toBe(4n);
  });
  test("a real difference fails, and says where", () => {
    expect(floatsAgree("(1, 2.5)\n", "(1, 2.6)\n")).toMatch(/^2\.5 against 2\.6: \d+ floats apart/);
    expect(floatsAgree("1.0e-5", "1.0e-6")).toMatch(/floats apart/);
  });
  test("any NaN agrees with any NaN of its type, and NaN against a number fails", () => {
    expect(floatsAgree("NaN NaN32", "NaN NaN32")).toBeNull();
    expect(floatsAgree("NaN", "0.0")).toMatch(/NaN against a number/);
    expect(floatsAgree("1.5", "NaN")).toMatch(/NaN against a number/);
    expect(floatsAgree("NaN", "NaN32")).toMatch(/Float64 against a Float32/);
  });
  test("Inf agrees only with Inf, though floatmax is one float below it", () => {
    expect(floatsAgree("Inf", "Inf")).toBeNull();
    expect(floatsAgree("Inf", "1.7976931348623157e308")).toMatch(/Inf against a finite/);
  });
  test("everything but the floats stays byte for byte: signs, integers, text, the count of floats", () => {
    expect(floatsAgree("-0.0", "0.0")).toMatch(/text differs at byte 0/);
    expect(floatsAgree("5.0e-324", "-5.0e-324")).toMatch(/text differs/);
    expect(floatsAgree("3", "4")).toMatch(/text differs/);
    expect(floatsAgree("M(2, 2.5)", "N(2, 2.5)")).toMatch(/text differs/);
    expect(floatsAgree("2.5\n", "2.5\n2.5\n")).toMatch(/text differs/);
    // Zero and the smallest subnormal are one float apart, and of one sign.
    expect(floatsAgree("0.0", "5.0e-324")).toBeNull();
  });
  test("Float32 is compared as Float32, in its own floats", () => {
    // 1.0f0's next Float32 above is 1.0000001f0.
    expect(floatsAgree("1.0f0", "1.0000001f0")).toBeNull();
    expect(floatsAgree("1.0f0", "1.0000006f0")).toMatch(/5 floats apart/);
    expect(floatsAgree("1.0f0", "1.0")).toMatch(/Float32 against a Float64/);
  });
  test("reads only what `show` writes as a float: not names, integers or versions", () => {
    const spans = (t: string) => floatTokens(t).map((k) => t.slice(k.start, k.end));
    expect(spans("x1.5 a_2.5 Info NaNs 1.14.0 7 2.5. Float16(1.5) -3.0e-7 Inf16")).toEqual(["2.5", "1.5", "3.0e-7", "Inf16"]);
  });
  test("`agree`: byte for byte for an exact program, and the relation for a float one", () => {
    expect(agree("2.5\n", "2.5000000000000004\n", ["paths", "merged"], "p.jl", [])).toMatch(/differs at byte 3/);
    expect(agree("2.5\n", "2.5000000000000004\n", ["paths", "merged", "float"], "p.jl", [])).toBeNull();
    expect(agree("2.5\n", "2.5\n", ["exact"], "p.jl", [])).toBeNull();
  });
});

describe("the structure relation (`structure`, #1537)", () => {
  test("`agree` applies it: a reordered Dict agrees, a wrong value and a float one off don't", () => {
    const modes = parseModes("structure");
    expect(agree('ok\nDict("b" => 2, "a" => 1)\n', 'ok\nDict("a" => 1, "b" => 2)\n', modes, "run/p.jl", [])).toBeNull();
    expect(agree('Dict("a" => 1)\n', 'Dict("a" => 2)\n', modes, "run/p.jl", [])).toMatch(/^line 1: the values differ/);
    expect(agree("[0.30000000000000004]\n", "[0.3]\n", modes, "run/p.jl", [])).toMatch(/the values differ/);
    // Without the mode the reordered Dict is a difference, and with `float` the near float isn't.
    expect(agree('Dict("b" => 2, "a" => 1)\n', 'Dict("a" => 1, "b" => 2)\n', ["exact"], "run/p.jl", [])).not.toBeNull();
    expect(agree("[0.30000000000000004]\n", "[0.3]\n", ["float"], "run/p.jl", [])).toBeNull();
    // A profile difference is applied first, as for every mode.
    const entry = [{ program: "run/p.jl", julia: "Set([1])", verne: "Set([2, 3])", why: "a test" }];
    expect(agree("Set([1])\n", "Set([3, 2])\n", modes, "run/p.jl", entry)).toBeNull();
  });
  test("two recorded runs of Julia, ordered by address, agree by the relation and not by bytes", () => {
    const [first, again] = [recorded("structure_dict.stdout"), recorded("structure_dict.again")];
    const modes = modesOf(join(DATA, "structure_dict.jl"));
    expect(modes).toEqual(["structure"]);
    expect(first).not.toBe(again);
    expect(agree(first, again, modes, "structure_dict.jl", [])).toBeNull();
    expect(agree(first, again, ["exact"], "structure_dict.jl", [])).toMatch(/^the text differs at byte/);
    // One value changed in one of the eight pairs: a difference, on its line.
    expect(agree(first, again.replace("K(5) => 50", "K(5) => 51"), modes, "structure_dict.jl", [])).toMatch(/^line 1: the values differ/);
    // A pair dropped from the Set: a difference too.
    expect(agree(first, again.replace(/Set\(K\[K\(\d\), /, "Set(K["), modes, "structure_dict.jl", [])).toMatch(/^line 2: the values differ/);
    expect(STRUCTURE_RECORDED.map((f) => readFileSync(f).toString("latin1"))).toEqual([first, again]);
  });
  test("the reader's trees are written as structure_trees.jl writes Julia's", () => {
    expect(structureTrees("f", "1\nhello world\n[1, 2]\n")).toEqual(["f:1\t(int 1)", "f:2\t-", "f:3\t(vect (int 1) (int 2))"]);
  });
  test("the check: a value Julia reads otherwise fails, and text Julia reads as a value is counted", () => {
    const dir = mkdtempSync(join(tmpdir(), "structure-"));
    try {
      const file = join(dir, "p.out");
      writeFileSync(file, "1\n1e5\n[1, 2]\nhello world\n");
      const julia = (trees: string[]) => () => trees.map((t, i) => `${file}:${i + 1}\t${t}`);
      const same = ["(int 1)", "(f64 40f86a0000000000)", "(vect (int 1) (int 2))", "-"];
      expect(structureDifferences([file], julia(same))).toEqual({ bad: [], values: 2, stricter: 1 });
      const other = ["(int 1)", "-", "(vect (int 1) (int 3))", "-"];
      expect(structureDifferences([file], julia(other)).bad).toEqual([`${file}:3: the reader gives (vect (int 1) (int 2)), and Julia (vect (int 1) (int 3))`]);
      const refused = ["-", "-", "(vect (int 1) (int 2))", "-"];
      expect(structureDifferences([file], julia(refused)).bad).toEqual([`${file}:1: the reader gives (int 1), and Julia -`]);
      expect(structureDifferences([file], julia(same.slice(0, 3))).bad).toEqual(["the reader saw 4 lines, and Julia 3"]);
      // The cases file's two parts: read before the line, refused after it.
      const cases = join(dir, "cases.txt");
      writeFileSync(cases, "# a comment\n1\nhello world\n# Not values:\n2\ntext here\n");
      const got = structureDifferences([cases], () => ["-", "(int 1)", "-", "-", "(int 2)", "-"].map((t, i) => `${cases}:${i + 1}\t${t}`), cases);
      expect(got.bad).toEqual([
        `${cases}:3: the reader refuses a line it must read: "hello world"`,
        `${cases}:5: the reader reads a line it must refuse: "2"`,
      ]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
  test("the expectations it checks are those of the `structure` programs", () => {
    const dir = mkdtempSync(join(tmpdir(), "structure-"));
    try {
      mkdirSync(join(dir, "run"));
      writeFileSync(join(dir, "run/a.jl"), "# compare: structure\nprintln(1)\n");
      writeFileSync(join(dir, "run/a.out"), "ok\n1\n");
      writeFileSync(join(dir, "run/a.err"), "");
      writeFileSync(join(dir, "run/b.jl"), "println(1)\n");
      writeFileSync(join(dir, "run/b.out"), "ok\n1\n");
      expect(structureExpectations(dir)).toEqual([join(dir, "run/a.out"), join(dir, "run/a.err")]);
      expect(STRUCTURE_CASES.endsWith("tests/conformance/structure_cases.txt")).toBe(true);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

describe("the known profile differences", () => {
  const entries = profileDifferences();
  test("each entry reads, with a reason, and names a program that exists or `-`", () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) {
      expect(e.why.length).toBeGreaterThan(10);
      if (e.program !== "-") expect(Bun.file(join(ROOT, e.program)).size).toBeGreaterThan(0);
    }
    expect(entries.some((e) => e.julia === "0" && e.verne === "-9223372036854775808" && /fptosi/.test(e.why))).toBe(true);
  });
  test("an entry turns Julia's whole line into Verne's, for its program alone", () => {
    const fptosi = [{ program: "run/p.jl", julia: "0", verne: "-9223372036854775808", why: "fptosi" }];
    expect(applyProfileDifferences("ok\n0\n10\n", "run/p.jl", fptosi)).toBe("ok\n-9223372036854775808\n10\n");
    expect(applyProfileDifferences("ok\n0\n", "run/q.jl", fptosi)).toBe("ok\n0\n");
    expect(agree("0\n", "-9223372036854775808\n", ["exact"], "run/p.jl", fptosi)).toBeNull();
    expect(agree("0\n", "-9223372036854775808\n", ["exact"], "run/q.jl", fptosi)).not.toBeNull();
    // Not absorbed by the float relation either: the cancellation entry is far past the tolerance.
    expect(floatsAgree("0.0", "5.551115123125783e-17")).toMatch(/floats apart/);
  });
  test("a malformed entry is refused", () => {
    expect(() => profileDifferences("- | 0 | 1\n")).toThrow(/PROGRAM \| JULIA/);
    expect(() => profileDifferences("- | 0 | 0 | same\n")).toThrow(/Julia's line is Verne's/);
  });
});

describe("the command line", () => {
  const run = (args: string[], input = "") => {
    const out: string[] = [];
    const err: string[] = [];
    const [log, error] = [console.log, console.error];
    console.log = (s: string) => void out.push(`${s}\n`);
    console.error = (s: string) => void err.push(`${s}\n`);
    try {
      const kept = capturing(() => main(args, () => Buffer.from(input, "latin1")));
      out.push(kept.out.toString("latin1"));
      return { code: kept.result, out: out.join(""), err: err.join("") };
    } finally {
      [console.log, console.error] = [log, error];
    }
  };
  const report = join(ROOT, "tests/conformance/reports/divide_error.jl");

  test("`modes` prints each file's modes", () => {
    expect(run(["modes", report])).toEqual({ code: 0, out: `${report}\tpaths frames untraced\n`, err: "" });
  });
  test("`normalize` reads stdin, by the file's modes, as the path given", () => {
    const got = run(["normalize", "--as", "/x/p.jl", report], "at /x/p.jl\nStacktrace:\n [1] error(s::String)\n   @ Base error.jl:56\n [2] f()\n   @ Main /x/p.jl:2:1\nin expression starting at /x/p.jl:2\n");
    expect(got).toEqual({ code: 0, out: "at FILE\nStacktrace:\n [1] f()\n   @ Main FILE:2:1\nin expression starting at FILE:2\n", err: "" });
    expect(run(["normalize", "--as", "/x/p.jl", "--without", "paths", report], "/x/p.jl\n").out).toBe("/x/p.jl\n");
  });
  test("`--merged` needs a `merged` program", () => {
    expect(run(["normalize", "--merged", report], "").code).toBe(2);
    const merged = join(ROOT, "tests/conformance/run/streams_order.jl");
    expect(run(["normalize", "--merged", "--as", "/p.jl", merged], "1\nERROR: x\n").out).toBe("1\n");
  });
  test("`agree` exits 0 on a near miss of a float program, 1 on a difference", () => {
    const dir = mkdtempSync(join(tmpdir(), "compare-"));
    try {
      writeFileSync(join(dir, "p.jl"), "# compare: float\nprintln(0.1 + 0.2)\n");
      writeFileSync(join(dir, "julia"), "0.30000000000000004\n");
      writeFileSync(join(dir, "near"), "0.3\n");
      writeFileSync(join(dir, "far"), "0.31\n");
      const files = (side: string) => ["agree", join(dir, "p.jl"), join(dir, "julia"), join(dir, side)];
      expect(run(files("near")).code).toBe(0);
      const far = run(files("far"));
      expect(far.code).toBe(1);
      expect(far.err).toMatch(/0\.30000000000000004 against 0\.31: \d+ floats apart/);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
  test("a bad mode or call is refused with 2", () => {
    expect(run(["normalize", "--fallback", "nope", report]).code).toBe(2);
    expect(run(["modes"]).code).toBe(2);
  });
});
