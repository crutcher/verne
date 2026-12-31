# Issues, stacks, landing and probing

Read this when planning work, opening a stack, landing a feature, or writing a probe of what Verne
runs. The whole cycle, with every per-event and periodic duty, is
[docs/META_CYCLE.md](../../../../docs/META_CYCLE.md).

- **Issues are the plan.** Start at the pinned entry issue, #246: the plan's epics, the process, and
  how to re-enter. File each new issue under the epic it serves. Recheck open issues periodically.
  Decisions for the maintainer go on issues with the `decision` label. Before each new cycle, check
  those issues for the maintainer's answers (`gh issue list --label decision --json number,comments`),
  and act on any answer at once.
- **More than one step: a stack** (`gh stack init`, `submit --auto --open`, `merge TOP --squash --yes`).
  Run `tools/shell/presubmit.sh --static` on the layers below and the full `tools/shell/presubmit.sh`
  on the top only; if the top fails, halve to the first failing layer, with only the failing targets
  (#3680). Put changes to low crates' public specs in the lowest layer (#3679, advice). `git fetch --prune` first if `submit` reports stale info.
- **When a feature lands**, grep `tests/conformance/unsupported/` for programs that use it (spill
  022): one that Verne now runs fails the check until it moves to `run/` with Julia's output.
- **What Verne can't run yet** (spill 026): closures, keyword methods, and strings past literals: a
  string or `Char` prints, shows, interpolates, meets `==`, `===`, `*`, `string`, `repr`, `length`,
  indexing, `thisind`, `nextind`, `for`, `<` and `isequal` (#744), but any other operation on one
  (`'a' + 1`, `codeunit`, `"a" < 'b'`) is refused. Probe with numbers, tuples, ranges, string
  literals and `print`/`println` of those, or a probe stops at "not supported by verne yet".
