#!/usr/bin/env python3
"""Runs many small programs on the definition, in the checker, and compares how each ends, and what it writes, with rc1.

    tools/compare.py PROGRAMS.jl WORKDIR [PART|t012]     PROGRAMS.jl has functions `t001()`, `t002()`, ..., and whatever they need;
                                                    a program that leaves with `exit(n)` is called `x001()` and so on

The programs are split into parts of 20, which are exported and run side by side, 6 at a time (NPROC). PART picks one of them, from 1;
`t012` picks that program alone.
The definition is the one around this file, or the folder that DEFINITION names, such as a commit written out with `git archive`.
Needs Julia 1.14.0-rc1 (JULIA) and AnTT (as check.sh finds it).

**A program counts as right only if the checker prints a 1 for it.** Everything else is named: it ends otherwise, it writes otherwise, it stops and says
why, it isn't over after so many moves (MOVES), the checker gave no answer in time (LIMIT, in seconds), or
it ran out of memory (ROOM, such as 20GiB; the checker's own limit is 8GiB). A run of 100,000 moves takes some 5 GB and 3 minutes, and one of 400,000
takes 20 GB and 6 to 9 minutes on an idle machine. PATIENCE is how many steps a program may take in rc1, a million if nothing is said.
"""
import hashlib, json, os, pathlib, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor, as_completed

from running import RUNNER, listed, lowerings, readable

os.umask(0o022)     # new files are rw-r--r--, as julia.Host says
HERE = pathlib.Path(__file__).resolve().parent
D = HERE.parent
SRC = pathlib.Path(os.environ.get("DEFINITION", D)) / "src"
JULIA = os.environ.get("JULIA", os.path.expanduser("~/.local/opt/julia-1.14.0-rc1/bin/julia"))
NPROC, SIZE = int(os.environ.get("NPROC", 6)), 20
MOVES, LIMIT = int(os.environ.get("MOVES", 1000000)), int(os.environ.get("LIMIT", 100))       # of one program: moves, and seconds
source, work = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]).resolve()
only = sys.argv[3] if len(sys.argv) > 3 else None
ROOM = ["--memory-limit", os.environ["ROOM"]] if "ROOM" in os.environ else []

def run(cmd, cwd, limit, out=None):
    try:
        r = subprocess.run(["nice", "-n", "19"] + cmd, cwd=cwd, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=limit, env=ENV)
        return r.returncode, r.stdout, r.stderr
    except subprocess.TimeoutExpired:
        return -1, "", "no answer in %d s" % limit

# ---- the parts: what isn't a program goes into each
chunks = re.split(r"(?m)^(?=(?:function )?[tx]\d+\(\))", source.read_text())
def split_tail(c):       # lines after a one-line program, up to the next, belong to all parts
    lines = c.split("\n")
    if lines[0].startswith("function"):
        k = lines.index("end") + 1 if "end" in lines else 1
    else:
        k = 1
    return "\n".join(lines[:k]), "\n".join(lines[k:])
head, programs, extra = chunks[0], [], []
for c in chunks[1:]:
    a, b = split_tail(c)
    if not only or only.isdigit() or re.match(r"(?:function )?%s\(\)" % re.escape(only), a): programs.append(a)
    extra.append(b)
common = head + "\n".join(extra)
stem = "".join(w.capitalize() for w in source.stem.split("_"))
parts = [(i // SIZE + 1, programs[i:i + SIZE]) for i in range(0, len(programs), SIZE)]
if only and only.isdigit(): parts = [p for p in parts if p[0] == int(only)]

project = work / "project"
(project / "src").mkdir(parents=True, exist_ok=True)
subprocess.run([str(D / "check.sh"), "check", "src/Lists.antt"], stdin=subprocess.DEVNULL, capture_output=True)     # writes antt-project.json
config = json.loads((D / "antt-project.json").read_text())
# a copy of the definition, so that it may be edited while this runs
copy = work / "definition" / "src"
copy.mkdir(parents=True, exist_ok=True)
modules = [l for l in (SRC / "Lib.antt").read_text().splitlines() if not re.search(r"Image$|mod Examples$|mod Table$", l)]
(copy / "Lib.antt").write_text("\n".join(modules) + "\n")
for l in modules:
    if l.startswith("pub mod "): (copy / f"{l.split()[2]}.antt").write_text((SRC / f"{l.split()[2]}.antt").read_text())
(copy.parent / "antt-project.json").write_text(json.dumps(config))
config["name"] = "many"; config["mounts"]["julia"] = str(copy.parent)
(project / "antt-project.json").write_text(json.dumps(config))
ENV = dict(os.environ, ANTT_CACHE_DIR=str(work / "cache"))
ANTT = os.environ.get("ANTT", os.path.expanduser("~/.local/share/rattle-toolchains/3237c149/antt"))

EXPORTER = "".join((D / f).read_text() for f in ("tools/export.jl", "tools/toy.jl", "tools/coverage.jl", "tools/live.jl", "tools/omitted.jl", "tools/paths.jl", "tools/setup.jl", "tools/known.txt", "prelude/Prelude.jl"))
def one_part(p):
    n, progs = p
    name = f"{stem}{n}"
    text = common + "\n" + "\n".join(progs) + "\n"
    key = hashlib.sha1((text + EXPORTER).encode()).hexdigest()
    (work / f"{name}.jl").write_text(text)
    kept, log = work / f"{name}.key", work / f"{name}.log"
    if kept.exists() and kept.read_text() == key:
        code, out, err = 0, log.read_text(), ""
    else: code, out, err = run([JULIA, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", str(HERE / "export.jl"), "--batch", str(work / f"{name}.jl"), str(project / "src")], work, 400)
    (work / f"{name}.log").write_text(out + err)
    image = project / "src" / f"{name}Image.antt"
    if code == 0 and image.exists(): kept.write_text(key)
    if code != 0 or not image.exists(): return name, 0, 0, len(progs), [f"{name}: not exported ({err.strip().splitlines()[0][:200] if err.strip() else code})"], []
    left = [l.strip() for l in out.splitlines() if re.match(r"\s+[tx]\d+", l)]
    as_term = lambda t: "(" + " ∷ ".join(map(str, t.encode())) + " ∷ [])"
    now = int.from_bytes(__import__("struct").pack(">d", 1.8e9), "big")
    s = image.read_text(); terms = []
    runner = RUNNER % dict(name=name, lowerings=lowerings(name + "Image", s), moves=MOVES, now=now, time=as_term("time"))
    notes = {}
    for part, f in (("calls", "right"), ("throws", "thrown"), ("leavers", "left")):
        k, notes[part] = listed(s, part)
        for i in range(k):
            terms.append(f"{part}_{i}"); runner += f"\nabbrev pub {part}_{i} : Report\n{part}_{i} = report {f} (nth {part} {i})\n"
    (project / "src" / f"Run{name}.antt").write_text(runner)
    return name, sum(listed(s, x)[0] for x in ("calls", "throws", "leavers")), terms, len(progs), left, notes

KINDS = {"as in rc1": 0, "end otherwise": 0, "write otherwise": 0, "stop and say why": 0, "aren't over after the moves": 0, "no answer in time": 0, "out of memory": 0}
def judge(out):          # what the checker printed for one program: its kind, and what to show
    m = re.match(r"\s*\((\d+), (\d+), (.*)\)\s*$", re.sub(r"\b(?:julia\.State|std\.Option|std\.List)\.", "", readable(out)))
    if not m or m.group(1) not in "1234": return "no answer in time", out[:300]
    rest = m.group(3)
    if m.group(1) == "1": return "as in rc1", MOVES - int(m.group(2))
    if m.group(1) == "3": return "aren't over after the moves", rest[-200:]
    if m.group(1) == "4": return "write otherwise", rest[:400]
    return ("stop and say why" if re.match(r"some \(+stops\b", rest) else "end otherwise"), rest[:400]

total, moves = 0, []
with ThreadPoolExecutor(NPROC) as pool:
    results = list(pool.map(one_part, parts))
    (project / "src" / "Lib.antt").write_text("".join(f"pub mod {r[0]}Image\npub mod Run{r[0]}\n" for r in results if r[2]))
    for r, (code, out, err) in zip(results, pool.map(lambda r: run([ANTT, "check", f"src/Run{r[0]}.antt"], project, 400) if r[2] else (0, "", ""), results)):
        if code != 0: sys.exit(f"{r[0]} doesn't check, so nothing was run:\n" + "\n".join((out + err).splitlines()[:8])[:1500])
    for r in results: total += r[1]
    print(f"{total} programs to run", flush=True)
    done = 0
    waiting = {pool.submit(run, [ANTT, "nf", "--whole", *ROOM, "--step-limit", "200000000000", f"src/Run{r[0]}.antt", t], project, LIMIT): (r, t) for r in results if r[2] for t in r[2]}
    for w in as_completed(waiting):
        (r, t), (code, out, err) = waiting[w], w.result()
        part, i = t.split("_"); done += 1
        kind, shown = judge(out) if out.strip() else ("out of memory" if "--memory-limit" in err else "no answer in time", err.strip()[-160:])
        KINDS[kind] += 1
        if kind == "as in rc1": moves.append(shown)
        else: print(f"{kind.upper()}: {r[0]} {r[5][part].get(int(i), t)[:130]}\n      {shown}", flush=True)
        if done % 25 == 0: print(f"... {done} done, {KINDS['as in rc1']} as in rc1", flush=True)
for r in results:
    for l in r[4]: print("left out:", l[:200])
assert sum(KINDS.values()) == total, "each program is counted once"
print(f"{total} programs ran: " + ", ".join(f"{n} {k}" for k, n in KINDS.items() if n or k == "as in rc1") + f"; {sum(r[3] for r in results) - total} left out" +
    (f"; the longest took {max(moves)} moves" if moves else ""))
