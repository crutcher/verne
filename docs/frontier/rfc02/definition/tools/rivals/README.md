# Check method choices on partial images

From the RFC 02 directory, set JULIA to Julia 1.14.0-rc1, EVAL_WORK
to a scratch directory and RATTLE and ANTT to the checkout and checker.
Run the [definition check](../../README.md) first to set up its mounts.

```sh
nice -n 19 bun definition/tools/rivals/smoke.ts --no-cache
nice -n 19 bun definition/tools/rivals/run.ts --no-cache
```

The short test exports [eight probes](reuse.jl) once. It then asks about
inputs outside those probes. [Smoke](Smoke.antt) uses declaration numbers
read from the fresh image. The same judge must block a stale fallback,
an ambiguity and an unseen vector element type, yet allow a new Boolean
argument. It also tests a hidden specialization on the type object Int,
a direct child of Any and a child with an inherited constructor.
It checks later removals, additions, an unsupported world and
a call that really has no method. The scanner and the theorem template
are the ones in this checkout.

The longer test rebuilds the 15 batches behind the scalar and array
examples in [unknown-base](../../../unknown-base). A scratch copy adds
observers at ordinary lookup and explicit invocation. They record the
dispatch tuple and world without adding methods to the image. The
[audit](audit.jl) asks Julia for every applicable old signature and
the chosen method on those tuples. It repeats the questions for a
second set of probes. A new tuple is counted separately.

[The checker](check.ts) matches each Julia method to its event in the
export. It generates equations for both the ordinary search and the
checked judge. A sentinel outside the event list represents any failure
to choose. For the observed omitted array constructors it also checks
strict preference directly. A new kind of overlap needs review.
The check covers only the recorded tuples. It relies on Julia for
the expected choices and on the exporter for image contents.

Pass a batch name such as `Sample` to limit the run. For a warm check
use `--check` in place of `--no-cache`. Without either flag the long
test stops after export. To check an existing export, give its directory
to `bun definition/tools/rivals/check.ts DIR --no-cache`.
