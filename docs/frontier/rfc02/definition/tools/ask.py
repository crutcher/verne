#!/usr/bin/env python3
"""Asks the definition what tools/questions.jl has asked rc1, and prints each question that it answers otherwise or not at all.

    tools/ask.py WORKDIR N SEED...      N questions to a list, and a file of questions for each seed

Four lists: is a type below another (`is_below`), is a signature more specific than another (`beats`), which method runs (`choose`), and does a call fit
one signature, with which static parameters (`fit`)?
Needs Julia 1.14.0-rc1 (JULIA) and AnTT (as check.sh finds it). Runs 4 processes side by side (NPROC).
"""
import collections, json, os, pathlib, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
D = HERE.parent
JULIA = os.environ.get("JULIA", os.path.expanduser("~/.local/opt/julia-1.14.0-rc1/bin/julia"))
ANTT = os.environ.get("ANTT", os.path.expanduser("~/.local/share/rattle-toolchains/3237c149/antt"))
NPROC, SIZE = int(os.environ.get("NPROC", 4)), 25
work, n, seeds = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2], sys.argv[3:]
project = work / "project"
(project / "src").mkdir(parents=True, exist_ok=True)
subprocess.run([str(D / "check.sh"), "check", "src/Lists.antt"], stdin=subprocess.DEVNULL, capture_output=True)     # writes antt-project.json
config = json.loads((D / "antt-project.json").read_text())
config["name"] = "asked"; config["mounts"]["julia"] = os.environ.get("DEFINITION", str(D))     # or another folder, such as a commit written out
(project / "antt-project.json").write_text(json.dumps(config))
ENV = dict(os.environ, ANTT_CACHE_DIR=str(work / "cache"))

def run(cmd, limit=110):
    try:
        r = subprocess.run(["nice", "-n", "19"] + cmd, cwd=project, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=limit, env=ENV)
        return r.stdout, r.stderr
    except subprocess.TimeoutExpired:
        return "", "no answer in %d s" % limit

ASKER = '''from Prim.Native.Nat use ℕ
from native.Bool use eqb
from std.Bool use Bool, cond, false, true, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
from julia.State use Text, Ty, Val, named, typ, var
from julia.Known use Tuple′
from julia.Types use has_ty, members, pack, same_ty, same_val
from julia.Rows use Choice, Verdict, fails, holds, nobody, runs, several, unsettled, unsure
from julia.Lists use each, from, len, upto
from julia.Choice use PATIENCE, ask, beats, choose, doubtful, fit, fits, is_below, misses
from asked.Questions%(seed)s use choices, defs, fitted, specific, subtypes

-- 0 no, 1 yes, 2 unsure and why
abbrev said : Verdict → ℕ × ℕ × Text
said fails = (0, 0, [])
said holds = (1, 0, [])
said (unsure why) = (2, 0, why)

abbrev below : Ty × Ty × Bool → ℕ × ℕ × Text
below (a, b, _) = said (is_below defs a b)

abbrev before : Ty × Ty × Bool → ℕ × ℕ × Text
before (a, b, _) = said (beats (ask PATIENCE defs) defs a b)

abbrev all_same : List (Option Val) → List (Option Val) → Bool
all_same [] [] = true
all_same (none ∷ l) (none ∷ m) = all_same l m
all_same (some a ∷ l) (some b ∷ m) = same_val a b && all_same l m
all_same _ _ = false

-- 1 as rc1, 3 the same method with other static parameters, 4 another method and which, 5 none fits, 6 ambiguous, 2 unsure and why
abbrev against : Choice → Choice → ℕ × ℕ × Text
against (runs i s) (runs j t) = cond (eqb i j) (cond (all_same s t) ((1, i, [])) ((3, i, []))) ((4, i, []))
against (runs i s) _ = (4, i, [])
against nobody nobody = (1, 0, [])
against several several = (1, 0, [])
against nobody _ = (5, 0, [])
against several _ = (6, 0, [])
against (unsettled why) _ = (2, 0, why)

abbrev called : List Ty × Choice → ℕ × ℕ × Text
called (ts, c) = against (choose defs (len defs.events) ts) c

-- A union's members are put in rc1's order by the call, which needs declarations with their fields. Here any order will do.
abbrev same_given : Val → Val → Bool
same_given (typ t) (typ u) = same_ty t u || eqb (len (members t [])) (len (members u [])) && all_in (members t [])
  where
    all_in : List Ty → Bool
    all_in [] = true
    all_in (x ∷ xs) = has_ty x (members u []) && all_in xs
same_given a b = same_val a b

abbrev all_given : List (Option Val) → List (Option Val) → Bool
all_given [] [] = true
all_given (none ∷ l) (none ∷ m) = all_given l m
all_given (some a ∷ l) (some b ∷ m) = same_given a b && all_given l m
all_given _ _ = false

-- 1 as rc1, 3 it fits with other static parameters, 4 it fits and shouldn't, 5 it doesn't and should, 2 unsure and why
abbrev one_fits : List Ty × Ty × Option (List (Option Val)) → ℕ × ℕ × Text
one_fits (ts, sig, want) = elim (fit (ask PATIENCE defs) defs [] (named Tuple′ (pack (each typ ts))) sig) [
    fits vs _ _ ↦ elim want [ some ws ↦ cond (all_given vs ws) ((1, 0, [])) ((3, 0, [])) | none ↦ (4, 0, []) ]
  | misses ↦ elim want [ some ws ↦ (5, 0, []) | none ↦ (1, 0, []) ]
  | doubtful why ↦ (2, 0, why)
  ]
'''
LISTS = {"subtypes": "below", "specific": "before", "choices": "called", "fitted": "one_fits"}
FITS = {2: "unsure", 3: "fits with other static parameters", 4: "fits, and not in rc1", 5: "doesn't fit, but in rc1"}
MEANS = {0: "no", 1: "yes", 2: "unsure", 3: "the same method, other static parameters", 4: "another method", 5: "none fits", 6: "ambiguous"}

def text(s): return bytes(int(x) for x in re.findall(r"\d+", s)).decode("utf8", "replace")

def questions(seed):
    path = project / "src" / f"Questions{seed}.antt"
    out, err = run([JULIA, "-O1", "--startup-file=no", "--threads=1,0", str(HERE / "questions.jl"), n, seed, str(path)])
    if not out: sys.exit(f"questions.jl {n} {seed}: {err[:600]}")
    s, asked, asker = path.read_text(), {}, ASKER % dict(seed=seed)
    for l, f in LISTS.items():
        part = s[s.index(f"abbrev pub {l} :"):]
        part = part[:part.index("\n]")]
        asked[l] = [(m[1].endswith(", true"), m[2]) for m in re.finditer(r"(?m)^  \((.*)\),?  -- \d+ (.*)$", part)]
        for i in range(0, len(asked[l]), SIZE):
            asker += f"\nabbrev pub {l}_{i} : List (ℕ × ℕ × Text)\n{l}_{i} = each {f} (upto {SIZE} (from {i} {l}))\n"
    (project / "src" / f"Ask{seed}.antt").write_text(asker)
    return seed, asked, re.findall(r"(?m)^  a_method .*  -- \d+ (.*)$", s)

table, differing = collections.Counter(), collections.defaultdict(list)
with ThreadPoolExecutor(NPROC) as pool:
    files = list(pool.map(questions, seeds))
    (project / "src" / "Lib.antt").write_text("".join(f"pub mod Questions{s}\npub mod Ask{s}\n" for s, _, _ in files))
    for (seed, _, _), (out, err) in zip(files, pool.map(lambda f: run([ANTT, "check", f"src/Ask{f[0]}.antt"]), files)):
        if " 0 rejected" not in out + err: sys.exit(f"Ask{seed}.antt: " + (out + err)[:1500])
    terms = [(f, l, i) for f in files for l in LISTS for i in range(0, len(f[1][l]), SIZE)]
    for ((seed, asked, methods), l, i), (out, err) in zip(terms, pool.map(lambda t: run([ANTT, "nf", "--whole", f"src/Ask{t[0][0]}.antt", f"{t[1]}_{t[2]}"]), terms)):
        got = re.findall(r"\((\d+), (\d+), (\[\]|\(?[\d ∷\[\]]*\)?)\)", out)
        here = asked[l][i:i + SIZE]
        if len(got) != len(here):
            table[l, "no answer"] += len(here); print(f"seed {seed}, {l} {i}: no answer, {err.strip()[-200:]}"); continue
        for k, ((code, place, why), (yes, note)) in enumerate(zip(got, here), i):
            code = int(code)
            if l in ("choices", "fitted"): key = "as rc1" if code == 1 else (MEANS if l == "choices" else FITS)[code]
            else: key = ("yes" if yes else "no") + " in rc1, here " + MEANS[code]
            table[l, key] += 1
            if code == 2 or (code != 1 if l in ("choices", "fitted") else code != yes):
                also = ": " + text(why) if code == 2 else ": " + methods[int(place)] if code == 4 and l == "choices" else ""
                differing[l, key + (also if code == 2 else "")].append((len(note), f"  {seed}/{k} {note}" + (f"\n        {also[2:]}" if code == 4 and l == "choices" else "")))
for (l, key), notes in sorted(differing.items()):
    print(f"\n{l}, {key}: {len(notes)}")
    for _, note in sorted(notes)[:int(os.environ.get("SHOW", 8))]: print(note)
print()
for (l, key), k in sorted(table.items()): print(f"{k:6} {l}: {key}")
