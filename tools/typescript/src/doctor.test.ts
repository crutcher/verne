/**
 * Tests of tools/shell/doctor.sh, on a path of stand-ins, so that they need none of the tools it looks
 * for and see none of this machine's. (Ported from tools/python/doctor_test.py, #2005.)
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, lstatSync, readFileSync, realpathSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { environment, runScript, ScratchTree } from "../lib/script_test.ts";
import { ROOT } from "../lib/toolkit.ts";

const DOCTOR = join(ROOT, "tools/shell/doctor.sh");
const WANT = readFileSync(join(ROOT, "tools/reference_julia"), "utf8").trim();
/** A stand-in git whose checkout is this one, and whose every other answer is COMMIT. */
const fakeGit = (commit: string) => `#!/bin/sh\ncase "$*" in *--show-toplevel*) echo '${ROOT}';; *) echo ${commit};; esac\n`;
const NO_JULIA = "no items whose acceptance compares with Julia (difftests, conformance)";
const NO_PROBES = "no limit probes (tools/shell/probe.sh's memory caps)";

// What doctor.sh runs from the machine itself; everything it looks for is a stand-in.
const UTILITIES = ["bash", "sh", "cat", "grep", "sed", "awk", "tr", "head", "tail", "readlink", "basename", "dirname", "flock"];
const PIN = (/^\| Commit \| `([0-9a-f]{40})`/m.exec(readFileSync(join(ROOT, "docs/TOOLCHAIN.md"), "utf8")) as RegExpExecArray)[1] as string;

// Each answers `-e 'print(VERSION)'` with its version, as julia_probe.test.ts's do.
const ANSWER = '[ "$*" = "--startup-file=no -e print(VERSION)" ] && { printf %s "$version"; exit 0; }\nexit 1\n';
const JULIA = `#!/bin/sh\nversion=VERSION\ncase "$1" in +*) exit 1 ;; esac\n${ANSWER}`;
const LAUNCHER = `#!/bin/sh\nversion=1.12.6\n[ "$1" = "+${WANT}" ] && { version=${WANT}; shift; }\n${ANSWER}`;
const SYSTEMCTL = '#!/bin/sh\ncase "$*" in *is-system-running*) echo running ;; *ControlGroup*) echo /user ;; esac\n';

const which = (name: string) => {
  const path = Bun.which(name);
  if (path === null) throw new Error(`${name} isn't on this machine's path`);
  return path;
};

/** A home, a Rattle checkout and a path of stand-ins, which a test then takes pieces from. */
class Machine {
  readonly tree = new ScratchTree("doctor-");
  readonly home = this.tree.path("home");
  readonly bin = this.tree.path("bin");
  readonly rattle = this.tree.path("rattle/rattle");
  readonly cgroups = this.tree.path("cgroup");
  readonly checkout = this.tree.path("checkout");

  constructor() {
    this.tree.mkdir("home", "bin", "rattle/rattle/build", "cgroup/user", "checkout");
    this.tree.write("checkout/.bazelrc", "build --keep_going\ntry-import %workspace%/user.bazelrc\n");
    for (const name of UTILITIES) this.tree.link(`bin/${name}`, which(name));
    this.tree.link("bin/python3", which("python3"));
    this.tree.write("rattle/rattle/MODULE.bazel", 'module(name = "rattle")\n');
    this.tool("rattle/rattle/build/rattle", "#!/bin/sh\n");
    this.tree.write("home/.bazelrc", `common --override_module=rattle=${this.rattle}\n`);
    this.tree.write("cgroup/user/cgroup.controllers", "cpu memory pids\n");
    // git's two uses: the checkout the caller stands in (caller_root.sh, #3527), and the Rattle
    // checkout's commit, the pin.
    this.tool("bin/git", fakeGit(PIN));
    this.tool("bin/bazelisk", "#!/bin/sh\n");
    this.tree.link("bin/bazel", join(this.bin, "bazelisk"));
    this.tool("bin/bun", "#!/bin/sh\necho 1.4.0\n");
    this.tool("bin/julia", JULIA.replace("VERSION", WANT));
    this.tool("bin/systemd-run", "#!/bin/sh\n");
    this.tool("bin/systemctl", SYSTEMCTL);
    this.tool("bin/gh", "#!/bin/sh\n");
    this.tool("bin/kache", "#!/bin/sh\necho kache 1.2.1\n");
  }

  /** Writes a stand-in at `rel`, inside the machine's folder. */
  tool(rel: string, text: string): void {
    this.tree.tool(rel, text);
  }

  run(...args: string[]) {
    const env = environment(
      { PATH: this.bin, HOME: this.home, VERNE_DOCTOR_CGROUP_ROOT: this.cgroups, VERNE_DOCTOR_CHECKOUT: this.checkout },
      (k) => ["JULIA", "JULIAUP_DEPOT_PATH", "VERNE_BAZEL_SLOTS", "VERNE_BAZEL_SLOT_DIR"].includes(k),
    );
    return runScript([DOCTOR, ...args], { env });
  }

  report(): [number | null, Report] {
    const run = this.run("--json");
    return [run.status, JSON.parse(run.stdout) as Report];
  }
}

type Tool = { name: string; state: string; detail: string };
type Report = { ok: boolean; except: string[]; may_claim: string; tools: Tool[] };

const states = (report: Report): Record<string, string> => Object.fromEntries(report.tools.map((t) => [t.name, t.state]));
const tool = (report: Report, name: string) => report.tools.find((t) => t.name === name) as Tool;

let machine: Machine;
beforeEach(() => {
  machine = new Machine();
});
afterEach(() => {
  machine.tree.remove();
});

test("everything present", () => {
  const [code, report] = machine.report();
  expect(code).toBe(0);
  expect(report.ok).toBe(true);
  expect(report.except).toEqual([]);
  const all = states(report);
  // The row files' merge driver is the real clone's git config, set or not (#1742).
  expect(["ok", "absent"]).toContain(all["row merge"] as string);
  delete all["row merge"];
  // So is the generated files' driver, which the same `--install` sets (#3390).
  expect(["ok", "absent"]).toContain(all["generated merge"] as string);
  delete all["generated merge"];
  expect(Object.fromEntries(Object.entries(all).filter(([, s]) => s !== "ok"))).toEqual({ "bazel slots": "absent" });
});

test("the plain report says the same", () => {
  const run = machine.run();
  expect(run.status, run.stderr).toBe(0);
  expect(run.stdout).toContain("may claim: claim:any items");
  expect(run.stdout).not.toContain("except:");
  expect(run.stdout).toMatch(new RegExp(`\\n  ok +julia +Julia ${WANT.replaceAll(".", "\\.")} as julia,`));
});

test("no julia gates the julia items", () => {
  unlinkSync(join(machine.bin, "julia"));
  const [code, report] = machine.report();
  expect([code, states(report).julia, report.except]).toEqual([0, "missing", [NO_JULIA]]);
  expect(machine.run().stdout).toContain(`  except: ${NO_JULIA}\n`);
});

test("another julia gates the julia items", () => {
  machine.tool("bin/julia", JULIA.replace("VERSION", "1.12.6"));
  const [code, report] = machine.report();
  expect([code, report.except]).toEqual([0, [NO_JULIA]]);
});

test("juliaup's launcher with another default", () => {
  machine.tool("bin/julia", LAUNCHER);
  const [code, report] = machine.report();
  expect([code, states(report).julia, report.except]).toEqual([0, "ok", []]);
});

test("no systemd-run means no limit probes", () => {
  unlinkSync(join(machine.bin, "systemd-run"));
  const [code, report] = machine.report();
  expect([code, report.except]).toEqual([0, [NO_PROBES]]);
});

test("no memory controller means no limit probes", () => {
  machine.tree.write("cgroup/user/cgroup.controllers", "cpu pids\n");
  const [code, report] = machine.report();
  expect([code, report.except]).toEqual([0, [NO_PROBES]]);
});

test("no kache loses nothing", () => {
  unlinkSync(join(machine.bin, "kache"));
  const [code, report] = machine.report();
  expect([code, states(report).kache, report.except]).toEqual([0, "absent", []]);
});

test("a missing required tool fails", () => {
  for (const name of ["bun", "python3", "flock"]) {
    const path = join(machine.bin, name);
    const target = lstatSync(path).isSymbolicLink() ? realpathSync(path) : null;
    unlinkSync(path);
    const [code, report] = machine.report();
    expect([code, report.ok, states(report)[name]], name).toEqual([1, false, "missing"]);
    expect(report.may_claim, name).toBe("nothing until the required tools are present");
    expect(report.except, name).toEqual([]);
    if (target !== null) machine.tree.link(`bin/${name}`, target);
    else machine.tool(`bin/${name}`, "#!/bin/sh\necho 1.4.0\n");
  }
});

test("bazel that isn't bazelisk fails", () => {
  unlinkSync(join(machine.bin, "bazel"));
  unlinkSync(join(machine.bin, "bazelisk"));
  machine.tool("bin/bazel", "#!/bin/sh\n");
  const [code, report] = machine.report();
  expect([code, states(report).bazel]).toEqual([1, "missing"]);
});

test("rattle without a compiler fails", () => {
  unlinkSync(join(machine.rattle, "build/rattle"));
  const [code, report] = machine.report();
  expect([code, states(report).rattle]).toEqual([1, "missing"]);
});

test("rattle off its pin fails", () => {
  machine.tool("bin/git", fakeGit("0123456789abcdef0123456789abcdef01234567"));
  const [code, report] = machine.report();
  const rattle = tool(report, "rattle");
  expect([code, rattle.state]).toEqual([1, "missing"]);
  expect(rattle.detail).toContain(`not the pin ${PIN}`);
});

test("rattle override is read from bazelrc", () => {
  machine.tree.write("home/.bazelrc", "common --override_module=rattle=/nowhere/rattle\n");
  const [code, report] = machine.report();
  const rattle = tool(report, "rattle");
  expect([code, rattle.state]).toEqual([1, "missing"]);
  expect(rattle.detail).toContain("/nowhere/rattle");
});

test("a --config no bazelrc defines fails (#2818)", () => {
  machine.tree.write("home/.bazelrc", `common --override_module=rattle=${machine.rattle}\nbuild --config=remote\n`);
  const [code, report] = machine.report();
  const rc = tool(report, "user.bazelrc");
  expect([code, rc.state]).toEqual([1, "missing"]);
  expect(rc.detail).toContain("Config value 'remote' is not defined");
  machine.tree.write("checkout/user.bazelrc", "build:remote --show_timestamps\n");
  const [again, fixed] = machine.report();
  expect([again, tool(fixed, "user.bazelrc").state]).toEqual([0, "ok"]);
});

test("a worktree without the main checkout's user.bazelrc fails, naming worktree.sh (#2818)", () => {
  machine.tree.mkdir("main/.git/worktrees/w");
  machine.tree.write("main/user.bazelrc", "build:remote --show_timestamps\n");
  machine.tree.write("checkout/.git", `gitdir: ${machine.tree.path("main/.git/worktrees/w")}\n`);
  const [code, report] = machine.report();
  const rc = tool(report, "user.bazelrc");
  expect([code, rc.state]).toEqual([1, "missing"]);
  expect(rc.detail).toContain("tools/shell/worktree.sh");
  machine.tree.write("checkout/user.bazelrc", "build:remote --show_timestamps\n");
  expect(machine.report()[0]).toBe(0);
});

test("slot directory is read, not made", () => {
  const slots = join(machine.home, ".cache/verne/bazel-slots");
  machine.report();
  expect(existsSync(slots)).toBe(false);
  machine.tree.write("home/.cache/verne/bazel-slots/slots", "3\n");
  const [code, report] = machine.report();
  expect([code, tool(report, "bazel slots").detail]).toEqual([0, "~/.cache/verne/bazel-slots: 3 at once (tools/shell/bazel_slots.sh sets it)"]);
});
