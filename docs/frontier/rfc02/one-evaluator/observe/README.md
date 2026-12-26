# Record and print a prefix

Build `nice -n 19 bazel build //docs/frontier/rfc02/one-evaluator/observe`.
The [two-program input](../prefix/demo) holds a state, a finite schedule and
a quiet entry. Calling [record](../prefix/src/lib.rt) with an empty vector
returns its last answer separately from the earlier views.

Each answer starts on a new line with a decimal move count. The next word
is `over`, `budget` or `uncovered`, followed by the final view as a tree.
If this view could not finish, the count is followed by `no-view` and
the reason from `prefix::interrupted`. This last case requires the
specific layout of `State` from the [generated project](../README.md).
The next lines are the views immediately before the completed moves,
one per move, in order.

For a quiet schedule, set `D` and `P` as in the [walkthrough](../README.md).

```sh
BUDGET=0,51 FUEL=2000000000 nice -n 19 bun "$D/schedule.ts" \
    "$P/work/step" "$P/work/see" "$EVAL_WORK/C053.shared" |
    nice -n 19 "bazel-bin/$D/observe/observe"
```

The [host](../play.ts) understands the specific observation encoding of
the definition. Its request policy, parsing and formatting are outside
the contracts on `record` and `interrupted`.
