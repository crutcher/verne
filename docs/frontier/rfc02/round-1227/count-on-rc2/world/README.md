# Two boundaries in type examples

Forecast before execution on rc2. A bare typegroup should succeed with
include_string and fail before any image is needed in the yardstick's
Meta.parseall route. If mod=Main makes no difference, look at syntax
object conversion instead. An old value after an incompatible redefinition
should print a world annotation in both rc2 paths, which the definition
should lose because its Binding has a gap where the partitions field
belongs. If the wrapped rc2 path also loses it, this attribution fails.

Before the reduced export, expect three independent inputs to show
a spurious UndefVarError, false instead of true on the binding probe,
and T() instead of @world(T, lo:hi)(). A matching input or a stop would
prevent using that witness. Repeat with
`nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/world/witness.ts` from the repository root
with a fresh EVAL_WORK. The short run has a 105 second wall budget.

For the parser control, the only changed argument is mod. Expect the first
non-line node to change from a bare identifier to a typegroup expression,
allowing ordinary evaluation of the mutual declarations. A second failure
with mod=Main would mean that changing the parser edition alone is not
enough. This control does not claim the resulting image is supported.
Use `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/world/parser.ts` in the same environment.

If the 105 seconds run out after export, repeat the command. The preserved
image can go straight to evaluation. Expect the same three outputs.
A divergent wrapped answer on the last prompt that also omits @world
would undermine attribution to the definition.

## Check the fields directly

Run `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/world/check.ts` with EVAL_WORK set as
above. This makes one small script image under world/short. The first
line tests binding partitions. The second observes the identity
dictionary order in D0319 using just two keys. The expectation is true
and 1 from the reference and native wrapper, false and true from the
definition. Different native and wrapper bytes would implicate export.
Different evaluator and AnTT results would invalidate the attribution
to the definition.

Run again with `--cold` to ask `antt nf --whole --no-cache` to recheck
and reduce the image from scratch. Compare both streams, the ending,
verdict and move count. This removes the diagnostic image when done.
Use a fresh EVAL_WORK to rebuild it. This comparison checks one image.
It supplies no proof about other Julia programs.

Binding construction is in definition/src/Bindings.antt lines 19–21,
reached through Runtime.antt line 296. Fields.antt lines 461–463 and
481 convert a gap to false. See rc2 share/julia/base/show.jl lines
1173–1190 and 1204–1205 for the early return and the missing marker.
For the parser default see share/julia/base/meta.jl lines 308–313
and 430–433 and loading.jl line 3677. The exporter omits mod in
yardstick/lower.jl line 69. Numeric identity hashes are a deliberate
choice in definition/DECISIONS.md line 27.
