#!/usr/bin/env python3
"""How many programs that nobody of us chose does the definition get right?

    yardstick.py collect WORK            the programs: WORK/in/C001.in, ... (scripts), D0001.in, ... (examples of the documentation), and names.json
    yardstick.py rc1 WORK [NAME]         runs each as it stands in rc1, twice: WORK/rc1/ID.json (NAME: another folder, for another machine)
    yardstick.py export WORK [IDS]       lowers and exports each, with what `Base` it reaches: WORK/project/src/ID.antt and RunID.antt
    yardstick.py judge WORK [IDS]        lets the checker run them, the cheap ones first: WORK/said/ID.json
    yardstick.py patient WORK [IDS]      the same for the few that need most: no limit of time, and only as many at once as will fit (MOST, GUARD, AT_ONCE)
    yardstick.py table WORK              sorts them, and writes WORK/table.tsv
    yardstick.py reach WORK [IDS]        runs those that have an answer once more, and notes each move; `reached` sums it up
    yardstick.py needs WORK              writes needs.tsv, here: the moves, seconds and memory of each program. `judge` starts none with less than it says

Each stage keeps what is done, and does what is missing. NPROC says how many at once. A program is one image, in a Julia of its own.
`judge` needs only WORK/project, AnTT and Python, so it can run on another machine: ANTT, LIB (Rattle's antt/lib), LOGIC (rattle/logic/semantics).

**A program counts as right only if two comparisons say so:** the checker, which compares the state's ending and streams with what the image says rc1
did, and `table`, which reads what the definition wrote off the checker's answer and compares it with what rc1 wrote when it ran the untouched file.
"""
import json, math, os, pathlib, re, shutil, subprocess, sys, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor

os.umask(0o022)     # new files are rw-r--r--, as julia.Host says
HERE = pathlib.Path(__file__).resolve().parent
D = pathlib.Path(os.environ.get("DEFINITION", HERE.parent / "definition"))
sys.path.insert(0, str(HERE.parent / "definition" / "tools"))
JULIA = [os.environ.get("JULIA", os.path.expanduser("~/.local/opt/julia-1.14.0-rc1/bin/julia")), "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"]
QUICKLY = [JULIA[0], "-O0", *JULIA[2:]]       # the exporter spends its time compiling itself
NPROC, MOVES = int(os.environ.get("NPROC", 6)), int(os.environ.get("MOVES", 1000000))
stage, W = sys.argv[1], pathlib.Path(sys.argv[2]).resolve()
SEP = "\n\x01\n"

PEAK = threading.local()        # the most memory that this thread's last program held, in gigabytes
def run(cmd, cwd, limit, env=None):
    t, PEAK.gb = time.time(), None
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        p = subprocess.Popen(["nice", "-n", "19"] + cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=out, stderr=err, env=dict(os.environ, **(env or {})))
        code = None
        while code is None:
            pid, status, used = os.wait4(p.pid, os.WNOHANG)
            if pid: code = p.returncode = os.waitstatus_to_exitcode(status) if hasattr(os, "waitstatus_to_exitcode") else (os.WEXITSTATUS(status) if os.WIFEXITED(status) else -os.WTERMSIG(status))
            elif time.time() - t > limit:
                p.kill(); _, _, used = os.wait4(p.pid, 0); p.returncode, code = -9, "time"
            else: time.sleep(0.05)
        PEAK.gb = round(used.ru_maxrss / (2**30 if sys.platform == "darwin" else 2**20), 2)
        out.seek(0); err.seek(0)
        return code, out.read(), err.read(), time.time() - t

def ids(folder, end):
    have = sorted(p.name[:-len(end)] for p in (W / folder).glob("*" + end))
    return [i for i in have if len(sys.argv) < 4 or stage == "rc1" or any(re.fullmatch(p, i) for p in sys.argv[3].split(","))]

def each(f, xs):
    done, t = [], time.time()
    with ThreadPoolExecutor(NPROC) as pool:
        for r in pool.map(f, xs):
            done.append(r)
            if len(done) % 50 == 0: print(f"... {len(done)} of {len(xs)}, {time.time() - t:.0f} s", flush=True)
    return done

# ---- The programs

def inputs(block):       # as crates/verne/kernel/tests/docs/docs.py finds them: what stands after the prompts, each with its continuation lines
    out, open_ = [], False
    for line in block.split("\n"):
        if line.startswith("julia> "): out.append(line[7:]); open_ = True
        elif open_ and line.startswith("       ") and line.strip(): out[-1] += "\n" + line[7:]
        elif open_ and not line.strip(): out[-1] += "\n"
        else: open_ = False
    return [x.rstrip("\n") for x in out]

def examples(base):
    for folder, _, files in sorted(os.walk(base)):
        for f in sorted(f for f in files if f.endswith(".jl")):
            path = os.path.join(folder, f); named = {}
            for i, m in enumerate(re.finditer(r"^([ \t]*)```jldoctest([^\n]*)\n(.*?)^\1```", open(path, encoding="utf-8").read(), re.M | re.S)):
                body = "\n".join(l.removeprefix(m.group(1)) for l in m.group(3).split("\n"))
                xs = inputs(body.replace("\\\\", "\0").replace("\\$", "$").replace('\\"', '"').replace("\0", "\\"))
                if xs: named.setdefault(m.group(2).split(";")[0].strip() or str(i), []).extend(xs)
            for k, xs in named.items():
                yield f"{os.path.relpath(path, base)[:-3].replace('/', '_')}-{re.sub(r'[^A-Za-z0-9]+', '_', k)}", xs

def collect():
    (W / "in").mkdir(parents=True, exist_ok=True)
    root, names = HERE.parents[3], {}
    for letter, folder in (("C", "run"), ("U", "unsupported")):
        for n, p in enumerate(sorted((root / "tests/conformance" / folder).glob("*.jl")), 1):
            names[f"{letter}{n:03}"] = f"{folder}/{p.stem}"
            shutil.copy(p, W / "in" / f"{letter}{n:03}.in")
    base = os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(JULIA[0]))), "share/julia/base")
    for n, (name, xs) in enumerate(examples(base), 1):
        names[f"D{n:04}"] = name
        (W / "in" / f"D{n:04}.in").write_text("".join(x + SEP for x in xs), encoding="utf-8")
    (W / "names.json").write_text(json.dumps(names, indent=0))
    print({k: sum(i[0] == k for i in names) for k in "CUD"})

# ---- rc1

def rc1(name="rc1"):
    out = W / name; out.mkdir(exist_ok=True)
    def one(i):
        if (out / f"{i}.json").exists(): return
        room = W / "room" / name / i; room.mkdir(parents=True, exist_ok=True)       # an example may write files
        cmd = JULIA + ([str(HERE / "show_inputs.jl")] if i[0] == "D" else []) + [str(W / "in" / f"{i}.in")]
        def in_a_clean_folder():        # the same path each time, since a program may print it, but nothing of the first run is there for the second
            shutil.rmtree(room); room.mkdir()
            return run(cmd, room, 60)
        a, b = in_a_clean_folder(), in_a_clean_folder()
        (out / f"{i}.json").write_text(json.dumps([dict(status=r[0], out=list(r[1]), err=r[2].decode(errors="replace"), err_bytes=list(r[2])) for r in (a, b)]))
    each(one, ids("in", ".in"))

# ---- Images

def runner_of(i, s):         # the module that runs the program of this image, and which of the image's three lists it's in
    from running import RUNNER, listed, lowerings
    as_term, terms = lambda t: "(" + " ∷ ".join(map(str, t.encode())) + " ∷ [])", []
    now = int.from_bytes(__import__("struct").pack(">d", 1.8e9), "big")
    runner = RUNNER % dict(name=i, lowerings=lowerings(i + "Image", s), moves=MOVES, now=now, time=as_term("time"))
    for part, f in (("calls", "right"), ("throws", "thrown"), ("leavers", "left")):
        if listed(s, part)[0]: terms.append(part); runner += f"\nabbrev pub answer : Report\nanswer = report {f} (nth {part} 0)\n"
    assert len(terms) == 1, (i, terms)
    # an answer shows what was written also if it's right, so that `table` can compare it with the untouched run
    runner = runner.replace("(1, n, none, [], [])", "(1, n, some x, all_said o [], all_said e [])")
    return runner, terms[0]

def rerun():            # writes the runners anew, after a change of running.py, and puts the answers aside
    for i in ids("said", ".json"):
        (W / "project/src" / f"Run{i}.antt").write_text(runner_of(i, (W / "project/src" / f"{i}Image.antt").read_text())[0])
        (W / "said-before").mkdir(exist_ok=True); (W / "said" / f"{i}.json").rename(W / "said-before" / f"{i}.json")

def export():
    src = W / "project" / "src"; src.mkdir(parents=True, exist_ok=True)
    copy = W / "project" / "julia" / "src"
    if not copy.exists():            # the definition that is measured, fixed when the first image is made
        copy.mkdir(parents=True)
        modules = [l for l in (D / "src/Lib.antt").read_text().splitlines() if not re.search(r"Image$|mod Examples$|mod Table$", l)]
        (copy / "Lib.antt").write_text("\n".join(modules) + "\n")
        for l in modules:
            if l.startswith("pub mod "): shutil.copy(D / "src" / f"{l.split()[2]}.antt", copy)
        (src / "Lib.antt").write_text("")
    for f in ("lowered", "logs"): (W / f).mkdir(exist_ok=True)
    def one(i):
        log = W / "logs" / f"{i}.export"
        if log.exists(): return
        room = W / "room" / "export" / i; shutil.rmtree(room, ignore_errors=True); room.mkdir(parents=True)       # programs write and remove files of the same name
        docs = i[0] == "D"
        code, _, err, _ = run(JULIA + [str(HERE / "lower.jl")] + ["--docs"] * docs + [str(W / "in" / f"{i}.in"), str(W / "lowered" / f"{i}.jls")], room, 60)
        cant = sorted(set(re.findall(r"^CANT (.*)", err.decode(errors="replace"), re.M)))
        if cant or code != 0:
            log.write_text("CANT " + ("; ".join(cant) or f"lowering ended with {code}: {err.decode(errors='replace')[:300]}")); return
        text = (HERE / "wrapped.jl").read_text().replace("@DOCS@", str(docs).lower()).replace("@PATH@", json.dumps(str(W / "lowered" / f"{i}.jls")))
        (W / "lowered" / f"{i}.jl").write_text(text)
        code, out, err, took = run(QUICKLY + [str(D / "tools/script.jl"), "--batch", str(W / "lowered" / f"{i}.jl"), str(src)], room, 1000)
        out, err, image = out.decode(errors="replace"), err.decode(errors="replace"), src / f"{i}Image.antt"
        left = re.findall(r"^\s+t001: (.*)", out, re.M)
        if code != 0 or left or not image.exists():
            image.unlink(missing_ok=True)
            log.write_text("CANT " + (left[0] if left else f"the exporter ended with {code}: {(err.strip().splitlines() or [''])[0][:300]}") + "\n" + out + err); return
        runner, term = runner_of(i, image.read_text())
        (src / f"Run{i}.antt").write_text(runner)
        log.write_text(f"OK {took:.0f} s {term}\n{out}{err}")
    each(one, ids("in", ".in")[::-1 if "FROM_THE_END" in os.environ else 1])       # two machines can meet in the middle
    logs = [(W / "logs" / f"{i}.export").read_text().split("\n")[0] for i in ids("logs", ".export")]
    print(len(logs), "tried,", sum(l.startswith("OK") for l in logs), "exported")

# ---- The checker

def free():         # gigabytes that this machine could give away now: with KEEP_FREE no program starts while there are fewer
    if sys.platform == "linux": return int(re.search(r"MemAvailable:\s+(\d+)", pathlib.Path("/proc/meminfo").read_text()).group(1)) / 2**20
    said = subprocess.run(["vm_stat"], capture_output=True, text=True).stdout
    pages = lambda what: int(re.search(what + r":\s+(\d+)", said).group(1))
    return (pages("Pages free") + pages("Pages inactive") + pages("Pages speculative")) * int(re.search(r"page size of (\d+)", said).group(1)) / 2**30

def judge():
    lib, logic, antt = (os.environ[x] for x in ("LIB", "LOGIC", "ANTT"))
    mounts = {"std": lib, "native": f"{lib}/native", "text": f"{lib}/native-text", "RattleIeee": f"{logic}/ieee", "RattleIntegers": f"{logic}/integers"}
    project, said = W / "project", W / "said"; said.mkdir(exist_ok=True)
    conf = lambda name, m: json.dumps({"name": name, "mounts": m, "native-extensions": ["nat", "char", "string"]})
    (project / "julia/antt-project.json").write_text(conf("julia", mounts))
    (project / "antt-project.json").write_text(conf("many", dict(mounts, julia=str(project / "julia"))))
    env = {"ANTT_CACHE_DIR": str(W / "cache")}
    images = [i for i in ids_all("project/src", ".antt") if i != "Lib" and not i.startswith("Reach")]
    lib_text = "".join(f"pub mod {i}\n" for i in images)
    if not (project / "src/Lib.antt").exists() or (project / "src/Lib.antt").read_text() != lib_text: (project / "src/Lib.antt").write_text(lib_text)
    # ROUNDS: gigabytes, seconds, at once
    rounds = [tuple(map(int, r.split(":"))) for r in os.environ.get("ROUNDS", "5:1000:6,10:1000:3,20:1000:1").split(",")]
    todo = [i[3:] for i in images if i.startswith("Run") and wanted(i[3:])]
    known, called = {}, json.loads((W / "names.json").read_text()) if (W / "names.json").exists() else {}
    if (HERE / "needs.tsv").exists():
        for r in (HERE / "needs.tsv").read_text().split("\n")[1:]:
            if r: known[r.split("\t")[1]] = float(r.split("\t")[5])       # by name: a new program shifts the numbers
    most = max(r for r, _, _ in rounds)
    for room, limit, at_once in rounds:
        def one(i):
            if room < min(known.get(called.get(i), 0), most): return       # it's known to need more than this round gives
            f = said / f"{i}.json"
            tried = json.loads((said / f"{i}.not").read_text()) if (said / f"{i}.not").exists() else dict(room=0, limit=0)
            if f.exists() or tried["room"] >= room and (tried["limit"] >= limit or "ResourceLimit" in tried.get("err", "")): return     # more time gives no more room
            code = -1
            while isinstance(code, int) and code < 0:       # ended from outside, to give memory back: once more, later
                while "KEEP_FREE" in os.environ and free() < float(os.environ["KEEP_FREE"]): time.sleep(5)
                if f.exists(): return
                code, out, err, took = run([antt, "nf", "--whole", "--memory-limit", f"{room}GiB", "--step-limit", "200000000000", f"src/Run{i}.antt", "answer"], project, limit, env)
            if code == 0 and out.strip():
                f.write_text(json.dumps(dict(out=out.decode(), took=round(took, 1), room=room, gb=PEAK.gb, on=sys.platform)))
            else:
                (said / f"{i}.not").write_text(json.dumps(dict(code=code, err=err.decode(errors="replace")[-600:], room=room, limit=limit, took=round(took, 1), gb=PEAK.gb, on=sys.platform)))
        t = time.time(); left = [i for i in todo if not (said / f"{i}.json").exists()][::-1 if "FROM_THE_END" in os.environ else 1]
        with ThreadPoolExecutor(at_once) as pool: list(pool.map(one, left))
        now_left = [i for i in left if not (said / f"{i}.json").exists()]
        print(f"{room} GB, {limit} s: {len(left)} to run, {len(now_left)} without an answer, {time.time() - t:.0f} s", flush=True)

GB_PER_MOVE = 6.2e-5       # measured: 3.5 to 6.5 GB for 100,000 moves
def expected(i):        # gigabytes, by the steps that the exporter counted
    m = re.search(r"  -- \d+ .*?(\d+) steps", (W / "project/src" / f"{i}Image.antt").read_text())
    return 1 + GB_PER_MOVE * int(m.group(1)) if m else 20.0

def swapped():          # gigabytes that this machine has written to its swap so far
    page = os.sysconf("SC_PAGE_SIZE") / 2**30
    if sys.platform == "linux": return page * int(re.search(r"pswpout (\d+)", pathlib.Path("/proc/vmstat").read_text()).group(1))
    return page * int(re.search(r"Swapouts:\s+(\d+)", subprocess.run(["vm_stat"], capture_output=True, text=True).stdout).group(1))

def patient():          # the few big ones: no limit of time, and as many at once as fit by what each is expected to need
    antt, said = os.environ["ANTT"], W / "said"
    most, guard, at_once = (float(os.environ[x]) for x in ("MOST", "GUARD", "AT_ONCE"))        # gigabytes for one; to keep free; how many
    need = {i[3:]: expected(i[3:]) for i in ids_all("project/src", ".antt") if i.startswith("Run") and wanted(i[3:]) and not (said / f"{i[3:]}.json").exists()}
    queue = sorted((i for i in need if need[i] <= most), key=need.get, reverse="SMALL_FIRST" not in os.environ)
    running, last, looked = {}, swapped(), time.time()
    say = lambda *x: print(time.strftime("%H:%M:%S"), *x, flush=True)
    say(len(queue), "to run:", " ".join(f"{i}:{need[i]:.0f}" for i in queue))
    def held():
        r = subprocess.run(["ps", "-o", "pid=,rss=", "-p", ",".join(str(p.pid) for p, *_ in running.values())], capture_output=True, text=True).stdout
        by = {int(a): int(b) / 2**20 for a, b in (l.split() for l in r.splitlines())}
        return {i: by.get(p.pid, 0) for i, (p, *_) in running.items()}
    while queue or running:
        for i, (p, out, err, t) in list(running.items()):
            pid, status, used = os.wait4(p.pid, os.WNOHANG)
            if not pid: continue
            p.returncode = os.WEXITSTATUS(status) if os.WIFEXITED(status) else -os.WTERMSIG(status)
            del running[i]; out.seek(0); err.seek(0)
            o, e, took, gb = out.read(), err.read(), round(time.time() - t, 1), round(used.ru_maxrss / (2**30 if sys.platform == "darwin" else 2**20), 2)
            good = p.returncode == 0 and o.strip()
            (said / f"{i}.{'json' if good else 'not'}").write_text(json.dumps(dict(out=o.decode(), took=took, room=most, gb=gb, on=sys.platform) if good else
                dict(code=p.returncode, err=e.decode(errors="replace")[-600:], room=most, limit=10**6, took=took, gb=gb, on=sys.platform)))
            say(i, "answered" if good else f"ended with {p.returncode}", f"after {took:.0f} s, {gb} GB; {len(queue)} wait, {len(running)} run")
        now = swapped()
        if running and (free() < guard or now - last > 0.08 * max(1, time.time() - looked)):
            i = max(running, key=lambda i: running[i][3]); p, out, err, t = running.pop(i)
            p.kill(); os.wait4(p.pid, 0); p.returncode = -9
            need[i] = min(most, need[i] * 1.3)
            if running: queue.append(i)
            say("memory is short:", i, "ended", "and waits" if running else "for good: it was alone"); time.sleep(5); now = swapped()
        last, looked = now, time.time()
        queue = [i for i in queue if not (said / f"{i}.json").exists()]        # another machine may have found it
        if queue and len(running) < at_once:
            to_come = sum(max(0, need[i] - h) for i, h in held().items()) if running else 0
            fits = [i for i in queue if free() - to_come - need[i] > guard] or ([] if running else queue[-1:])
            if fits:
                i = fits[0]; queue.remove(i); out, err = tempfile.TemporaryFile(), tempfile.TemporaryFile()
                p = subprocess.Popen(["nice", "-n", "19", antt, "nf", "--whole", "--memory-limit", f"{most:.0f}GiB", "--step-limit", "2000000000000", f"src/Run{i}.antt", "answer"],
                    cwd=W / "project", stdin=subprocess.DEVNULL, stdout=out, stderr=err, env=dict(os.environ, ANTT_CACHE_DIR=str(W / "cache")))
                running[i] = (p, out, err, time.time()); say("begins", i, f"{need[i]:.0f} GB expected")
        time.sleep(1)
    say("done")

def wanted(i): return len(sys.argv) < 4 or any(re.fullmatch(p, i) for p in sys.argv[3].split(","))
def ids_all(folder, end): return sorted(p.name[:-len(end)] for p in (W / folder).glob("*" + end))

# ---- What the programs reach: the same moves once more, with a note of each

NAMES = lambda: (W / "project/julia/src/Names.antt").read_text()
def constructors(text, data):
    return re.findall(r"^  (\S+) : ", re.split(r"\n\n|\n--", text.split(f"pub data {data} : Type 0 where\n")[1])[0], re.M)
FORMS = ["eval", "assign", "goto", "gotoifnot", "return", "enter", "enter with a scope", "leave", "pop_exception", "newvar", "latestworld", "skip", "a call that comes next", "a wait"]
RHS = ["arg", "call", "new", "splatnew", "ccall", "cfunction", "closure", "isdefined", "the_exception", "copyast", "boundscheck", "preserve"]
COMES = ["gives", "calls", "enters", "returns", "becomes", "asks", "rethrows", "chooses", "switches", "ends", "threw", "stopped"]
ARGS = ["slot", "ssa", "lit", "global", "static"]
BUILTIN, INTRINSIC, FOREIGN, METHOD = 1000, 2000, 3000, 1        # what is called

# A note is what's called + 10^4 * (the form + 1) + 10^6 * (the right side + 1) + 10^8 * (what comes next + 1) + 10^10 * (its operands, a bit each)
QUALIFIED = "\n".join(f"use julia.{m} as {a}" for m, a in dict(Names="N", State="S", Known="K", Lists="L", Verbs="V", Intrinsics="I", Calls="C", Step="M", Maps="P", Types="T").items())
def noting(i):
    names = NAMES()
    of = lambda f, base, cs: "\n".join(f"{f} N.{c} = {base + n}" for n, c in enumerate(cs))
    by_case = lambda x, cs: f"elim {x} [ " + " | ".join(f"{c} ↦ {v}" for c, v in cs) + " ]"
    rhs = ["arg a", "call xs", "new xs", "splatnew t a", "ccall f t ts xs", "cfunction xs", "closure xs", "isdefined a", "the_exception", "copyast a", "boundscheck", "preserve xs"]
    operands = ["one a", "all xs", "all xs", "bits_or (one t) (one a)", "bits_or (one f) (all xs)", "all xs", "all xs", "one a", "0", "one a", "0", "all xs"]
    callee = ["0", "head xs", "0", "0", "first_of f", "0", "0", "0", "0", "0", "0", "0"]
    comes = ["gives v", "calls f vs w", "enters fr", "returns v", "becomes t", "asks q", "rethrows e", "chooses r", "switches", "ends n"]
    text = (W / "project/src" / f"Run{i}.antt").read_text()
    text = text.replace("from julia.State use\n", QUALIFIED + "\nfrom julia.State use\n", 1).replace("from Prim.Native.Nat use ℕ, suc, zero, ", "from Prim.Native.Nat use ℕ, suc, zero, ◌+◌, ", 1)
    return text + f"""
abbrev n_of_builtin : N.Builtin → ℕ
{of("n_of_builtin", BUILTIN, constructors(names, "Builtin"))}

abbrev n_of_foreign : N.Foreign → ℕ
{of("n_of_foreign", FOREIGN, [c for c in constructors(names, "Foreign") if c != "other"])}
n_of_foreign (N.other x) = {FOREIGN + 999}

abbrev one : S.Arg → ℕ
one (S.slot n) = 1
one (S.ssa n) = 2
one (S.lit v) = 4
one (S.global m x) = 8
one (S.static n) = 16

-- both sets of bits, for sets of five
abbrev bits_or : ℕ → ℕ → ℕ
bits_or m n = bit 1 + bit 2 + bit 4 + bit 8 + bit 16
  where
    bit : ℕ → ℕ
    bit k = cond (leb k (m % (2 * k)) || leb k (n % (2 * k))) k 0

abbrev all : List S.Arg → ℕ
all [] = 0
all (a ∷ xs) = bits_or (one a) (all xs)

abbrev head : List S.Arg → Option S.Arg
head [] = none
head (a ∷ xs) = some a

abbrev n_of_callee : S.Defs → Val → ℕ
n_of_callee D (S.ptr t (S.entry g) n) = n_of_foreign g
n_of_callee D (S.bits t n) = cond (T.alike K.IntrinsicFunction t) ({INTRINSIC} + n) {METHOD}
n_of_callee D v = elim (C.builtin_of D v) [ some b ↦ n_of_builtin b | none ↦ {METHOD} ]

abbrev n_of_arg : S.Ref → State → S.Frame → Option S.Arg → ℕ
n_of_arg me s fr none = 0
n_of_arg me s fr (some a) = let (g, s2) = V.perform me (M.operand fr a) s in elim g [ V.got v ↦ n_of_callee s.defs v | _ ↦ 0 ]

abbrev n_of_rhs : S.Ref → State → S.Frame → S.Rhs → ℕ
""" + "\n".join(f"n_of_rhs me s fr {'(S.' + r + ')' if ' ' in r else 'S.' + r} = n_of_arg me s fr {'none' if c == '0' else '(some f)' if c == 'first_of f' else '(head xs)'} + {1000000 * (n + 1)} + 10000000000 * ({o})"
        for n, (r, o, c) in enumerate(zip(rhs, operands, callee))) + f"""

abbrev n_of_stmt : S.Ref → State → S.Frame → S.Stmt → ℕ
n_of_stmt me s fr (S.eval r) = 10000 + n_of_rhs me s fr r
n_of_stmt me s fr (S.assign n r) = 20000 + n_of_rhs me s fr r
n_of_stmt me s fr (S.goto n) = 30000
n_of_stmt me s fr (S.gotoifnot a n) = 40000 + 10000000000 * one a
n_of_stmt me s fr (S.return a) = 50000 + 10000000000 * one a
n_of_stmt me s fr (S.enter n none) = 60000
n_of_stmt me s fr (S.enter n (some a)) = 70000
n_of_stmt me s fr (S.leave n) = 80000
n_of_stmt me s fr (S.pop_exception n) = 90000
n_of_stmt me s fr (S.newvar n) = 100000
n_of_stmt me s fr S.latestworld = 110000
n_of_stmt me s fr S.skip = 120000

abbrev n_of_doing : S.Ref → State → S.Task → S.Doing → ℕ
n_of_doing me s t S.statement = elim t.stack [ [] ↦ 0 | fr ∷ below ↦ elim (L.at1 fr.body.code fr.pc) [ some x ↦ n_of_stmt me s fr x | none ↦ 0 ] ]
n_of_doing me s t (S.calling f vs w) = 130000 + n_of_callee s.defs f
n_of_doing me s t (S.waiting q) = 140000

abbrev n_of_next : V.Got C.Next → ℕ
n_of_next (V.got n) = elim n [ {" | ".join(f"C.{c} ↦ {100000000 * (n + 1)}" for n, c in enumerate(comes))} ]
n_of_next (V.threw e) = {100000000 * 11}
n_of_next (V.stopped w) = {100000000 * 12}

-- `move`, of Step.antt, line by line, with the note
abbrev noted : S.Input → State → ℕ × State
noted u s = elim s.over [
    some e ↦ (0, s)
  | none ↦ elim (L.nth s.threads 0) [
    none ↦ (0, s)
  | some th ↦ elim (P.get th.runs s.tasks) [
    none ↦ (0, move careful 0 u s)
  | some t ↦ let (g, s') = V.perform th.runs (M.does careful th t t.doing u) s in
      (n_of_doing th.runs s t t.doing + n_of_next g, M.settled 0 th (M.outcome th.runs t g) s')
  ] ] ]

-- Each note is worked out at once, so that it doesn't keep the state that it's about. They come in lists of 10,000: a longer one is too deep to print.
abbrev follow : ℕ → ℕ → List ℕ → List (List ℕ) → State → List (List ℕ)
follow zero k ns done s = (0 ∷ ns) ∷ done
follow (suc n) k ns done s = elim s.over [
    some e ↦ ns ∷ done
  | none ↦ elim (asked (view s)) [
      some q ↦ let (m, after) = noted (answers (host k q)) s in cond (eqb m 0) (ns ∷ done)
        (cond (eqb (n % 10000) 0) (follow n (suc k) [] ((m ∷ ns) ∷ done) after) (follow n (suc k) (m ∷ ns) done after))
    | none ↦ let (m, after) = noted quiet s in cond (eqb m 0) (ns ∷ done)
        (cond (eqb (n % 10000) 0) (follow n k [] ((m ∷ ns) ∷ done) after) (follow n k (m ∷ ns) done after))
    ]
  ]

abbrev followed : {{A : Type 0}} → Option (Val × A × List ℕ × List ℕ) → List (List ℕ)
followed none = []
followed (some (f, v, out, err)) = follow {MOVES} 0 [] [] (booted image f [])

abbrev pub notes : List (List ℕ)
notes = followed ({text[text.rindex("(nth ") + 1:].strip().rstrip(")")})
"""

def where():            # where each stood when it was over: the innermost frames, and what the first was called with
    antt, src = os.environ["ANTT"], W / "project/src"
    images = [i for i in ids_all("project/src", ".antt") if i != "Lib" and not i.startswith(("Reach", "Where"))]
    todo = ids("said", ".json")
    (src / "Lib.antt").write_text("".join(f"pub mod {i}\n" for i in images + [f"Where{i}" for i in todo]))
    def one(i):
        text = (src / f"Run{i}.antt").read_text().replace("from julia.State use\n", QUALIFIED + "\nfrom julia.State use\n", 1)
        term = text[text.rindex("(nth ") + 1:].strip().rstrip(")")
        (src / f"Where{i}.antt").write_text(text + f"""
abbrev frames : ℕ → List S.Frame → List (Text × Text × ℕ)
frames zero fs = []
frames (suc n) [] = []
frames (suc n) (fr ∷ fs) = let p = M.spot_of fr in (p.name, p.file, p.line) ∷ frames n fs

abbrev Place : Type 0
Place = S.Doing × List Ty × Option (Option S.Stmt) × List (Text × Text × ℕ)

abbrev stands : S.Doing → List S.Frame → Place
stands d [] = (d, [], none, [])
stands d (fr ∷ fs) = (d, fr.called, some (L.at1 fr.body.code fr.pc), frames 8 (fr ∷ fs))

abbrev at_end : {{A : Type 0}} → Option (Val × A × List ℕ × List ℕ) → Place
at_end none = (S.statement, [], none, [])
at_end (some (f, v, out, err)) = let (n, o, e, s) = play {MOVES} 0 [] [] (booted image f []) (host_of f) in elim (L.nth s.threads 0) [
    none ↦ (S.statement, [], none, []) | some th ↦ elim (P.get th.runs s.tasks) [ none ↦ (S.statement, [], none, []) | some t ↦ stands t.doing t.stack ] ]

abbrev pub place : Place
place = at_end ({term})
""")
        code, o, err, _ = run([antt, "nf", "--whole", "--memory-limit", "8GiB", "--step-limit", "200000000000", f"src/Where{i}.antt", "place"], W / "project", 300, {"ANTT_CACHE_DIR": str(W / "cache")})
        o = re.sub(r"(?:\d+\s+∷\s+)+\[\]", lambda k: bytes(int(n) for n in re.findall(r"\d+", k.group(0))).decode(errors="replace"), o.decode())
        print(i, re.sub(r"\s+", " ", o or err.decode()[-400:])[:900], flush=True)
    with ThreadPoolExecutor(NPROC) as pool: list(pool.map(one, todo))

def needs():            # what each program took, so that the next count starts each with enough room
    names, rows = json.loads((W / "names.json").read_text()), []
    for i in names:
        f = [p for p in (W / "said" / f"{i}.json", W / "said" / f"{i}.not") if p.exists()]
        if not f: continue
        d, log = json.loads(f[0].read_text()), (W / "logs" / f"{i}.export").read_text().split("\n")[0]
        ended = "answered" if f[0].suffix == ".json" else "time" if d["code"] == "time" else "memory" if "ResourceLimit" in d["err"] else f"code {d['code']}"
        again = W / "reach" / f"{i}.need"            # the same moves once more, with a note of each: for answers from before memory was measured
        if d.get("gb") is None and ended == "answered" and again.exists(): d |= dict(gb=json.loads(again.read_text())["gb"])
        gb, made = d.get("gb"), re.match(r"OK (\d+) s", log)
        room = 2 * d["room"] if ended == "memory" else d["room"] if gb is None or ended != "answered" else min(d["room"], math.ceil(gb * 1.2))        # a fifth more than it held
        rows.append((i, names[i], ended, sort_one(i)[2], d["took"], room, "" if gb is None else gb, d.get("on", ""), made.group(1) if made else ""))
    head = ("id", "program", "ended", "moves", "seconds", "gb_to_give", "gb_held", "on", "seconds_to_export")
    (HERE / "needs.tsv").write_text("\n".join("\t".join(map(str, r)) for r in [head] + rows) + "\n")
    print(len(rows), "programs;", sum(r[6] != "" for r in rows), "with the memory that they held")

def reach():
    from collections import Counter
    antt, out = os.environ["ANTT"], W / "reach"; out.mkdir(exist_ok=True)
    room, limit, at_once = map(int, os.environ.get("ROUNDS", "4:1000:6").split(":"))
    lib = W / "project/src/Lib.antt"; images = [i for i in ids_all("project/src", ".antt") if i != "Lib" and not i.startswith("Reach")]
    todo = [i for i in ids_all("said", ".json") if wanted(i) and not (out / f"{i}.json").exists()]
    for i in todo: (W / "project/src" / f"Reach{i}.antt").write_text(noting(i))
    lib.write_text("".join(f"pub mod {i}\n" for i in images + [f"Reach{i}" for i in todo]))
    if "FROM_THE_END" in os.environ: todo.reverse()
    def one(i):
        while "KEEP_FREE" in os.environ and free() < float(os.environ["KEEP_FREE"]): time.sleep(5)
        if (out / f"{i}.json").exists(): return         # another machine may have done it
        code, o, err, took = run([antt, "nf", "--whole", "--memory-limit", f"{room}GiB", "--step-limit", "200000000000", f"src/Reach{i}.antt", "notes"], W / "project", limit, {"ANTT_CACHE_DIR": str(W / "cache")})
        (out / f"{i}.need").write_text(json.dumps(dict(gb=PEAK.gb, took=round(took, 1), on=sys.platform)))
        if code == 0 and o.strip(): (out / f"{i}.json").write_text(json.dumps(Counter(map(int, re.findall(rb"\d+", o)))))
        else: (out / f"{i}.not").write_text(f"{code} {took:.0f} s\n" + err.decode(errors="replace")[-1500:])
    with ThreadPoolExecutor(at_once) as pool: list(pool.map(one, todo))
    print(len(todo), "tried,", len(ids_all("reach", ".json")), "noted")

def reached():           # of the written primitives and of the step's cases, how many; and what is run most
    from collections import Counter
    text, names = NAMES(), {}
    for base, data in ((BUILTIN, "Builtin"), (INTRINSIC, "Intrinsic"), (FOREIGN, "Foreign")):
        names |= {base + n: (data.lower(), c) for n, c in enumerate(constructors(text, data)) if c != "other"}
    rows = [r.split("\t") for r in (HERE.parent / "definition/table.tsv").read_text().split("\n")[1:] if r]
    written = {(r[1], r[0]) for r in rows if r[10] != "-"}
    notes, programs, runs = Counter(), Counter(), ids_all("reach", ".json")
    for i in runs:
        c = Counter({int(k): n for k, n in json.loads((W / "reach" / f"{i}.json").read_text()).items()})
        notes += c; programs += Counter({k: 1 for k in {k % 10000 for k in c}})
    by = lambda f: sum((Counter({f(k): n}) for k, n in notes.items()), Counter())
    callee, form, rhs, comes = by(lambda k: k % 10000), by(lambda k: k // 10000 % 100), by(lambda k: k // 1000000 % 100), by(lambda k: k // 100000000 % 100)
    args = {a: sum(n for k, n in notes.items() if k // 10000000000 >> b & 1) for b, a in enumerate(ARGS)}
    print(len(runs), "programs,", sum(notes.values()), "moves")
    prims = {names[k]: n for k, n in callee.items() if k in names}
    print("written primitives reached:", len(written & set(prims)), "of", len(written), "| asked for, and not written:", " ".join(sorted(c for d, c in set(prims) - written)))
    print("written, not reached:", " ".join(sorted(c for d, c in written - set(prims))))
    # every written primitive, and how often it ran, in how many programs: also those that no program reaches
    count = {names[k]: (n, programs[k]) for k, n in callee.items() if k in names}
    row_of = {(r[1], r[0]): r[10] for r in rows}
    (HERE / "reach.tsv").write_text("primitive\tkind\trow\truns\tprograms\n" + "".join(f"{c}\t{d}\t{row_of[d, c]}\t{n}\t{p}\n"
        for (n, p), d, c in sorted(((count.get((d, c), (0, 0)), d, c) for d, c in written), key=lambda x: (-x[0][0], x[1], x[2]))))
    for title, table, count in (("statement", FORMS, form), ("right side", RHS, rhs), ("comes next", COMES, comes)):
        print(title, "|", ", ".join(f"{x} {count[n + 1]}" for n, x in enumerate(table)))
    print("operand |", ", ".join(f"{a} {n}" for a, n in args.items()))
    print("most run |", ", ".join(f"{c} {n} ({programs[k]})" for k, (c, n) in sorted(((k, (names[k][1], n)) for k, n in callee.items() if k in names), key=lambda x: -x[1][1])[:30]))

# ---- The table

def read_answer(text):       # what the checker printed: its verdict, the moves left, the ending, and the two texts
    t = re.sub(r"\s+", " ", re.sub(r"\b(?:julia\.State|std\.Option|std\.List)\.", "", text)).strip()
    m = re.fullmatch(r"\((\d+), (\d+), (.*), ((?:\d+ ∷ )*\[\]), ((?:\d+ ∷ )*\[\])\)", t)
    if not m: return None
    as_bytes = lambda x: bytes(int(n) for n in re.findall(r"\d+", x))
    readable = lambda x: re.sub(r"\((?:\d+ ∷ )+\[\]\)", lambda k: '"' + as_bytes(k.group(0)).decode(errors="replace") + '"', x)
    return int(m.group(1)), int(m.group(2)), readable(m.group(3)), as_bytes(m.group(4)), as_bytes(m.group(5))

# Read by hand, each against what rc1 prints. The class that a comparison gives them would be wrong.
FUSED, ONE_NAN = "`muladd` rounds once here (DECISIONS.md, 3), so another number is printed", "there is one NaN here, without a sign or a payload (DECISIONS.md, 3)"
BOUNDS, INFERRED = "`@boundscheck` always runs here (DECISIONS.md, 10)", "`Base.return_types` and what asks it says `Any` about something that the program made (DECISIONS.md)"
# By name, since a new program shifts the numbers.
BY_HAND = {"unsupported/boundscheck": ("on purpose", BOUNDS), "array-13": ("on purpose", INFERRED), "run/intrinsics": ("on purpose", ONE_NAN),
    "unsupported/intrinsic_top_level_muladd": ("on purpose", FUSED), "unsupported/intrinsic_value_muladd": ("on purpose", FUSED), "unsupported/intrinsic_top_level_profile": ("on purpose", ONE_NAN), "unsupported/intrinsic_value_profile": ("on purpose", ONE_NAN),
    "cmd-0": ("stops", 'unsupported: "jl_global_event_loop" (it writes two lines in either order, by chance, and this is the beginning of one)'),
    "run/type_error": ("right", "rc1's own message is this one; the expected value in the image is the exporter's mistake")}

CALLED = json.loads((W / "names.json").read_text()) if (W / "names.json").exists() else {}
def sort_one(i):         # its class, why, and its moves
    c, why, moves = by_comparison(i)
    name = CALLED[i]
    return (*BY_HAND[name], moves) if name in BY_HAND and "AS_COMPARED" not in os.environ and c in ("differs", "stops", "wrapping") else (c, why, moves)

def by_comparison(i):
    a, b = json.loads((W / "rc1" / f"{i}.json").read_text())
    want, log = bytes(a["out"]), (W / "logs" / f"{i}.export").read_text().split("\n")[0]
    same_twice = (a["out"], a["status"], a["err"]) == (b["out"], b["status"], b["err"])
    if log.startswith("CANT over"): return "too long", log[5:] + " of the exporter's", ""
    if log.startswith("CANT"): return "not wrapped", log[5:], ""
    f = W / "said" / f"{i}.json"
    if not f.exists():
        n = W / "said" / f"{i}.not"
        if not n.exists(): return "not run", "", ""
        n = json.loads(n.read_text())
        return "too long", f"no answer in {n['took']:.0f} s, with {n.get('gb') or n['room']} GB", ""
    got = read_answer(json.loads(f.read_text())["out"])
    if got is None: return "not read", "", ""
    verdict, left, ending, out, err = got
    moves = MOVES - left
    if verdict == 3: return "too long", f"not over after {MOVES} moves", moves
    m = re.match(r"some \(*stops \(?(\w+)(.*)", ending)
    if m:           # what it had written has to be a beginning of what rc1 wrote
        begins = want.startswith(out) or bytes(b["out"]).startswith(out)
        return ("stops" if begins else "differs"), f"{m.group(1)}: {m.group(2).strip(' ()')[:300]}" + ("" if begins else f"; after writing {out[-80:]!r}"), moves
    if not same_twice: return "chance", "rc1 itself prints something else each time", moves
    # Every byte counts, also of what looks like an address: Julia writes any `UInt64` that way. What an uncaught error prints is rc1's own doing after the program:
    # here the exception is compared, field by field, and the untouched run has to end with status 1.
    uncaught, printed = re.match(r"some \(*uncaught", ending) is not None, a["err"]
    if uncaught and "ERROR: LoadError: " in printed: printed = printed[:printed.index("ERROR: LoadError: ")]
    if verdict == 1 and out == want and a["status"] != (1 if uncaught else 0): return "wrapping", f"the untouched run ends with status {a['status']}", moves
    if verdict == 1 and out == want and err.decode(errors="replace") != printed:
        return "wrapping", f"as the wrapped program in rc1, but the untouched one writes {printed[:160]!r} to stream 2, not {err[:160]!r}", moves
    if verdict == 1 and out == want: return "right", "", moves
    if verdict == 1: return "wrapping", f"as the wrapped program in rc1, but the untouched one writes {want[-80:]!r}, not {out[-80:]!r}", moves
    if verdict == 4 and out == want: return "differs", f"on stream 2 only: {err[-160:]!r}", moves
    k = next((k for k in range(min(len(out), len(want))) if out[k] != want[k]), min(len(out), len(want)))
    return "differs", (f"at byte {k}: {out[max(0, k-30):k+60]!r}, rc1 {want[max(0, k-30):k+60]!r}" if out != want else f"writes the same, and ends otherwise: {ending[:200]}"), moves

def table():            # with REPAIRED, another work folder that has some of the programs with a repaired definition: those come from there
    global W
    from collections import Counter
    names = json.loads((W / "names.json").read_text()); rows = {i: sort_one(i) for i in names if (W / "logs" / f"{i}.export").exists()}
    if "REPAIRED" in os.environ:
        here, W = W, pathlib.Path(os.environ["REPAIRED"]).resolve()
        again = {i: sort_one(i) for i in names if (W / "said" / f"{i}.json").exists()}
        W = here
        for i in again:
            if again[i][:2] != rows[i][:2]: print(i, names[i], "|", *rows[i][:2], "->", *again[i][:2])
        print(len(again), "judged again")
        rows |= again
    (W / ("table-repaired.tsv" if "REPAIRED" in os.environ else "table.tsv")).write_text("".join(f"{i}\t{names[i]}\t{c}\t{m}\t{w}\n" for i, (c, w, m) in rows.items()))
    kinds = ["right", "stops", "too long", "differs", "on purpose", "wrapping", "chance", "not wrapped", "not run", "not read"]
    print("| | tried | " + " | ".join(kinds) + " |")
    for part, letters in (("run", "C"), ("unsupported", "U"), ("documentation", "D"), ("all", "CUD")):
        c = Counter(r[0] for i, r in rows.items() if i[0] in letters)
        ended = c["right"] + c["stops"] + c["differs"]
        print(f"| {part} | {sum(c.values())} | " + " | ".join(str(c[k]) for k in kinds) + f" | right of ended or stopped: {100 * c['right'] / max(1, ended):.1f}%")

if __name__ == "__main__":
    {"collect": collect, "rc1": lambda: rc1(*sys.argv[3:4]), "export": export, "judge": judge, "patient": patient, "rerun": rerun, "where": where, "reach": reach, "reached": reached, "needs": needs, "table": table}[stage]()
