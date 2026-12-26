# Shared tables

Both the [single-call driver](../../demo) and the [schedule driver](../demo)
use this reader and renderer. See those pages for commands and examples.
Build the reader from the repository root with

```sh
bazel build //docs/frontier/rfc02/one-evaluator/prefix/wire
```

The reader loads the two common tables, calls the driver's function for
the remaining input and rejects trailing tokens. It releases table entries
in reverse order, while their children are still held by the tables. The
renderer uses an explicit stack. It expands shared pairs on each occurrence
and prints a closure only as `clos`. The input and output must fit in memory.

The evaluator's theorem assumes in-memory trees. No theorem identifies
the input bytes with the intended terms or the output bytes with a sight.
