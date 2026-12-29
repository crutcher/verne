// Exercise the real control flow with stand-ins for the expensive checks (#3452).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { environment, runScript, ScratchTree } from "../lib/script_test.ts";
import { ROOT } from "../lib/toolkit.ts";

const script = (name: string) => readFileSync(join(ROOT, "tools/shell", name + ".sh"), "utf8");
const head = "1".repeat(40);

test("early shares the full checks through Julia's verdict and leaves the last stamp alone", () => {
  const t = new ScratchTree();
  try {
    t.tool("tools/shell/presubmit.sh", script("presubmit"));
    t.write("tools/shell/caller_root.sh", script("caller_root"));
    t.write("MODULE.bazel", "");
    t.write("tools/reference_julia", "reference\n");
    t.write("docs/TOOLCHAIN.md", head + "\n");
    t.write("user.bazelrc", "common --override_module=rattle=compiler/rattle\n");
    t.mkdir("compiler/.git", "build/julia_tests");
    t.tool("bin/git", `#!/bin/sh
case "$*" in *--show-toplevel*) echo "${t.dir}" ;; *"rev-parse"*) echo ${head} ;; esac
`);
    for (const s of ["caller_root_test", "guard_git_sleep_test", "handoff_test", "guard_restore_test", "spec_check", "unicode_check"]) {
      t.tool("tools/shell/" + s + ".sh", "#!/bin/sh\nexit 0\n");
    }
    t.tool("tools/shell/julia_probe.sh", "#!/bin/sh\necho \"$PWD/bin\"\n");
    t.tool("bin/julia", "#!/bin/sh\necho reference\n");
    t.tool("compiler/rattle/build/rattle", "#!/bin/sh\nexit 0\n");
    t.tool("bin/python3", "#!/bin/sh\nexit 0\n");
    t.tool("bazel-bin/cli/verne/verne", "#!/bin/sh\necho 2\n");
    t.tool("bin/bazel", '#!/bin/sh\necho "bazel $*" >> calls\n');
    t.tool("bin/bun", `#!/bin/sh
echo "$*" >> calls
[ "$*" != "$FAIL_AT" ] || exit 1
case "$1" in
  */law_fixtures.ts) echo "fixtures" ;;
  */crate_dirs.ts) echo cli ;;
esac
`);
    t.tool("tests/conformance/regenerate.sh", '#!/bin/sh\necho "regenerate $CONFORMANCE_REUSE" >> calls\n');
    const run = (args: string[], fail = "", fresh = "0") => {
      t.write("calls", "");
      const result = runScript([t.path("tools/shell/presubmit.sh"), ...args], {
        env: environment({ PATH: t.path("bin") + ":/usr/bin:/bin", TMPDIR: t.dir, FAIL_AT: fail,
          PRESUBMIT_MUTANTS: "4", PRESUBMIT_FRESH: fresh }),
      });
      return { ...result, calls: readFileSync(t.path("calls"), "utf8").trim().split("\n") };
    };
    const stamp = t.write("build/presubmit.ok", "previous\n");
    const check = "tools/typescript/src/julia_tests.ts check --all";
    const early = run(["--early"]);
    expect(early.status).toBe(0);
    expect(early.stdout).toContain(head);
    expect(early.stdout).toContain("Omitted are mutants");
    expect(early.stdout).toContain("not a presubmit pass");
    expect(early.calls.slice(-3)).toEqual(["bazel build //...", "bazel test //...", check]);
    expect(readFileSync(stamp, "utf8")).toBe("previous\n");
    const failed = run(["--early"], check);
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain("expected-pass set");
    expect(readFileSync(stamp, "utf8")).toBe("previous\n");
    const full = run([]);
    expect(full.status).toBe(0);
    const mutants = full.calls.findIndex(x => x.includes("mutants.ts --changed"));
    expect(mutants).toBeGreaterThan(0);
    expect(early.calls.slice(0, -3)).toEqual(full.calls.slice(0, mutants));
    expect(full.calls.slice(mutants + 1, mutants + 3)).toEqual(early.calls.slice(-3, -1));
    expect(full.calls[full.calls.indexOf(check) - 1]).toContain("binary_check.ts");
    expect(full.calls[full.calls.indexOf(check) + 1]).toContain("stdlib_reach.ts");
    expect(readFileSync(stamp, "utf8")).toBe(head + "\n");
    const fresh = run([], "", "1");
    expect(fresh.status).toBe(0);
    expect(fresh.calls).toContain("regenerate 0");
    expect(fresh.calls).not.toContain("tools/typescript/src/conformance_reuse.ts");
  } finally {
    t.remove();
  }
}, 30000);

test("an early snapshot never copies a previous run's stamp or coverage", () => {
  const t = new ScratchTree();
  try {
    t.tool("tools/shell/presubmit_snapshot.sh", script("presubmit_snapshot"));
    t.write("tools/shell/caller_root.sh", script("caller_root"));
    t.write("MODULE.bazel", "");
    t.write("tools/reference_julia", "reference\n");
    t.tool("tools/shell/worktree.sh", "#!/bin/sh\nexit 0\n");
    t.tool("bin/git", `#!/bin/sh
case "$*" in *--show-toplevel*) echo "${t.dir}" ;; *) echo ${head} ;; esac
`);
    t.tool("snapshot/tools/shell/presubmit.sh", "#!/bin/sh\ntest \"$1\" = --early\n");
    t.write("snapshot/build/presubmit.ok", "old\n");
    const stamp = t.write("build/presubmit.ok", "current\n");
    const map = t.write("build/presubmit.coverage.json", "{}\n");
    const result = runScript([t.path("tools/shell/presubmit_snapshot.sh"), "--", "--early"], {
      env: environment({ PATH: t.path("bin") + ":/usr/bin:/bin", PRESUBMIT_WORKTREE: t.path("snapshot") }),
    });
    expect(result.status).toBe(0);
    expect(readFileSync(stamp, "utf8")).toBe("current\n");
    expect(readFileSync(map, "utf8")).toBe("{}\n");
  } finally {
    t.remove();
  }
});
