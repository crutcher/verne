#!/usr/bin/env python3
"""Runs Julia programs on BootKernel, and compares each with the same Julia's own `include`.

    python3 check.py --julia JULIA [--mode base|front] [--jobs N] [--limit STEPS] [--loans] FILE_OR_FOLDER...

Compared: standard output, and the first line of the exception that ended the program. Warnings go to
standard error and aren't compared.
"""

import argparse
import collections
import concurrent.futures
import os
import pathlib
import statistics
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent


def run(julia, mode, program, folder, timeout, limit):
    """How the program ended, what it printed, and the kernel's loans."""
    out = folder / f"{program.parent.name}-{program.stem}.{mode}"
    env = dict(os.environ, JULIA_LOAD_PATH=f"@stdlib:{HERE}", JULIA_DEPOT_PATH=str(folder / "depot"))
    command = [julia, "-O1", "--startup-file=no", str(HERE / "run.jl"), mode, str(program), str(out), str(limit)]
    # Into a file, not a pipe: there Julia writes through libuv and waits by switching tasks, which the
    # kernel doesn't run as data.
    printed = pathlib.Path(f"{out}.stdout")
    try:
        with printed.open("wb") as stdout:
            subprocess.run(command, env=env, stdout=stdout, stderr=subprocess.DEVNULL, timeout=timeout)
    except subprocess.TimeoutExpired:
        return "timeout", b"", {}
    ending = out.read_text() if out.exists() else "the process died"
    loans = {}
    record = pathlib.Path(f"{out}.loans")
    if record.exists():
        for line in record.read_text().splitlines():
            key, count = line.rsplit(" ", 1)
            loans[key] = int(count)
    return ending, printed.read_bytes(), loans


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--julia", default="julia")
    parser.add_argument("--mode", choices=["base", "front"], default="base")
    parser.add_argument("--jobs", type=int, default=(os.cpu_count() or 2) // 2)
    parser.add_argument("--timeout", type=int, default=900, help="seconds for one run")
    parser.add_argument("--limit", type=int, default=200_000_000, help="steps for one run")
    parser.add_argument("--loans", action="store_true", help="list everything borrowed from the host")
    parser.add_argument("programs", nargs="+", type=pathlib.Path)
    options = parser.parse_args()
    programs = []
    for path in options.programs:
        programs += sorted(path.glob("*.jl")) if path.is_dir() else [path]
    programs = [p.resolve() for p in programs]

    with tempfile.TemporaryDirectory() as temporary:
        folder = pathlib.Path(temporary)
        run(options.julia, options.mode, programs[0], folder, options.timeout, options.limit)  # compiles the kernel once

        def compare(program):
            return [run(options.julia, mode, program, folder, options.timeout, options.limit) for mode in ("native", options.mode)]

        with concurrent.futures.ThreadPoolExecutor(options.jobs) as pool:
            results = list(pool.map(compare, programs))

    same = cut = 0
    steps = []
    users = collections.defaultdict(set)
    for program, (native, ours) in zip(programs, results):
        name = f"{program.parent.name}/{program.stem}"
        if ours[0].startswith(("timeout", "BootKernel: step limit")):
            cut += 1
            print(f"cut off    {name}: {ours[0].strip()}")
        elif native[:2] == ours[:2]:
            same += 1
        else:
            print(f"different  {name}: ended {ours[0].strip()[:100]!r}, native {native[0].strip()[:100]!r}")
            for want, got in zip(native[1].splitlines(), ours[1].splitlines()):
                if want != got:
                    print(f"    native {want[:100]!r}\n    ours   {got[:100]!r}")
                    break
        steps.append(ours[2].pop("steps", 0))
        ours[2].pop("methods", None)
        for loan in ours[2]:
            users[loan].add(name)
    print(f"{options.mode}: {same} of {len(programs)} the same, {cut} cut off")
    steps.sort()
    print(f"steps: median {statistics.median(steps):,.0f}, nine in ten under {steps[int(0.9 * len(steps))]:,}, "
          f"most {steps[-1]:,}")
    kinds = collections.Counter(loan.split(" ", 1)[0] for loan in users)
    print("borrowed:", ", ".join(f"{kind} {count}" for kind, count in sorted(kinds.items())))
    if options.loans:
        for loan, names in sorted(users.items(), key=lambda item: (item[0].split(" ")[0], -len(item[1]), item[0])):
            print(f"  {loan}: {len(names)} programs")
    return 0 if same == len(programs) else 1


if __name__ == "__main__":
    sys.exit(main())
