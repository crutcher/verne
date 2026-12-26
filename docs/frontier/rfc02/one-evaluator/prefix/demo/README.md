# Run a schedule

Build and run from the repository root.

```sh
D=docs/frontier/rfc02/one-evaluator/prefix/demo
bazel build //$D
bazel-bin/$D/demo <<'ROWS'
3 2 1 4 0 1
6 0 0 0 1 0 8 0 9 1 1 2 1 0 3
5
1 3 0 1 4 5 0
1 3 0 1 4 5 1 4
2 3 0 1 4 5 1 4
1 3 2 1 4 5 0
0 2 0 1 4 5 0
ROWS
```

The [instruction and value tables](../../demo/README.md) use the same
format as the single-call driver. Next comes the number of requests.
Each request is a row of unsigned 64-bit decimal numbers, in this order

```text
budget fuel step view initial quiet count entry ...
```

`step` and `view` index the instruction table. `initial`, `quiet` and
the `count` entries index the value table. Each entry holds a thread
number paired with an input. The quiet default is a complete entry too.
Whitespace separates numbers. Every request starts from its own initial
image.

In this example the move selects its log entry as the next state.
Identity displays that state. The log runs out after at most one entry.
The default then ends the run. The fourth request adds a composition to
the move, so fuel suffices only for the observation. The last request
has too little fuel for the observation itself.

```text
1 over (0 9)
1 budget (1 8)
2 over (0 9)
0 uncovered (1 8)
0 no-view
```

These are tests of the [loop](../README.md) on small trees. The driver
accepts any two programs and supplies no evidence about their meanings.
It prints the final view and omits the state. The Rattle library caller
retains the state. The [shared reader](../wire) buffers input and output.
