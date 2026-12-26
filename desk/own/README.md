# Repeating a measurement

Run from the repository root with Bun. Use the toolchain and scratch variables
in the one-evaluator README. Use a separate scratch folder for each experiment.
The scratch folder must be on local storage. Never put it in the checkout.

Obtain the inputs with the existing yardstick collector. The input script
uses the original conformance revision to keep script IDs stable. The small
Julia launcher preserves the yardstick's CPU flag and specifies one thread
and optimization level one for both the exporter and the reference runs.

```sh
W=$EVAL_WORK
D=docs/frontier/rfc02/one-evaluator
Y=$D/../yardstick/yardstick.py
export TMPDIR=$W PYTHONDONTWRITEBYTECODE=1
nice -n 19 python3 "$Y" collect "$W/raw"
nice -n 19 bun desk/own/inputs.ts
export JULIA=$PWD/desk/own/julia NPROC=3 JUDGE_ANYWAY=1
ids=C171,C053,C007,C071,C123,C145,C106,D0842,U002,C006
nice -n 19 python3 "$Y" export "$W" "$ids"
export IMAGES=$W/project/src
mkdir -p "$W/shared"
stage=port
nice -n 19 bun "$D/generate.ts" --no-cache >"$W/$stage.path"
P=$(cat "$W/$stage.path")
cp "bazel-bin/$D/observe/observe" "$W/$stage"
for id in $(echo "$ids" | tr , ' '); do
    nice -n 19 bun "$D/image.ts" "$id" --project "$P" >"$W/shared/$id"
done
nice -n 19 bun desk/own/time.ts "$stage"
nice -n 19 bun desk/own/labels.ts "$P"
nice -n 19 bun desk/own/counter.ts
nice -n 19 bun desk/own/profile.ts "$stage"
```

Build the corresponding driver first. Each case runs through its end or
100 moves, whichever comes first. These prefixes have no host requests.
Timing uses the normal compiled driver and includes loading, views and
printing. The separate counter is an unproved instrument. It attributes
each instruction to the innermost quoted definition in the code tree,
including code in saved closures. Consecutive returns and the last tick
belong to the preceding instruction. The driver owns the outer code.
The script checks that removing labels recovers both original trees and
that the measured transcript equals the ordinary transcript byte for byte.
It writes a row even for an unused definition. Suffixes on names are from
the standalone core, including generated match helpers.
