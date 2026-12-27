# Running the five groups

The patches apply in order to a **copy** of the RFC 02 definition. The runner uses the
existing TypeScript packer and Rattle evaluator. It needs Bun, AnTT, Julia 1.14.0-rc2,
the compiled evaluator and the saved inputs from the earlier count. It needs no build.
Set `EVAL_WORK` to a fresh scratch folder. Use the root of the checkout.

```sh
export IMAGES=/opt/verne-yardstick/images
export EVAL_BIN="$HOME/src/crutcher/jattle/.claude/worktrees/plan-images/bazel-bin/docs/frontier/rfc02/evaluator/evaluator_unproved"
nice -n 19 bash docs/frontier/rfc02/round-1227/missing-rules/prepare.sh Public
nice -n 19 bash docs/frontier/rfc02/round-1227/missing-rules/export.sh Public
nice -n 19 bun docs/frontier/rfc02/round-1227/missing-rules/run.ts Public
nice -n 19 bun docs/frontier/rfc02/round-1227/missing-rules/table.ts
```

With no argument `prepare.sh` applies all five patches. With a group name
it stops after that group. To reproduce the separate measurements, use
fresh folders for Public, Stream, Lower, Methods and Llvm. Keep each
`results/` directory and copy its JSON files into one `$EVAL_WORK/results/`
directory before running the table command to combine groups.

Use the same export and run commands for each available group. Give `run.ts` one or
more IDs after the group to run only those. Use `own` for the 20 tests.
Each example comes from `all442/in`. Its saved image comes from
`all442/count/work/project/src` or `big/project/src`. An image is a slice of Base,
selected by the exporter's execution. Preparing a test image uses Julia too.
The comparison always evaluates the definition first. Each independent reference
run uses a fresh folder and the original source.

The runner uses 20 million moves. It asks AnTT to print the program with the
definition, then packs and runs it. It decodes the ending, stdout and stderr
with `evaluator/answer.ts:89–154`. A right answer requires the expected normal return,
the image streams, and exit zero with the same two streams from rc2. Documentation
examples catch and print errors, as in `yardstick/show_inputs.jl`.
Stopping is no answer. A different prefix is flagged. The evaluator and exporter
are trusted tools. This experiment does not prove Julia equivalence.

`out/table.tsv` identifies the image version and the first 12 hexadecimal digits
of SHA-256 over the definition's sorted source files for each measurement.
The last three columns give the rc2 exit status and stream lengths in bytes.
The result files, raw answers and streams stay under `EVAL_WORK`.

## Public

The directory contains the union of public and exported names. A missing name
is private. An entry without the export flag is public. An exported name may
come from an implicit re-export, so the rule refuses it. It also refuses Main
and missing directories. It uses the module's snapshot directly. The caller's
world selects the export partition but does not select the public bit.
An exact answer in the refused cases needs a public bit per directory entry.
The rule assumes no changes to those bits after the snapshot.

## Stream

Use group `Stream`. The definition asks the host for the path and four flags
in `ios_file`. On success the host returns a fresh number of at least three.
The rule writes it in the first eight bytes of the stream, as expected by
`Outside.stream`, and returns the original pointer. A host must keep those
numbers distinct even after close. This subset declines failed opens and does
not expose the C layout of a stream.

`Files.antt` is a test host. `streams.antt.in` adds it to the usual runner.
It models a clean flat directory of regular files. No directories, links,
concurrent writers, partial writes, permission errors or OS buffering are
modeled. Data is visible on write. An open handle has a position and mode.
Opening in append mode seeks to the end separately. Only descriptors 1 and 2
feed the output comparison. The environment is empty. File metadata is
synthetic, with zero times, for this virtual filesystem. These examples
inspect file kind or existence. They cannot establish real file times,
ownership or allocation. Unsupported file requests stop. The comparison
covers console output and termination. It does not compare leftover files.

The reference for opening and closing is Julia v1.14.0-rc2,
`base/iostream.jl:88–106,311–339,477–490,586–596` and
`src/support/ios.c:396–405,706–726,969–1015`. The delimiter operations
and stat buffer follow `src/sys.c:173–199,232–304,352–432` and the bundled
64-bit `include/julia/uv.h:361–388`. The stat getters load only the bytes
returned by that ABI. Nonzero times are refused.

The evaluator gets 255 seconds per program. A timeout has no move count.
Use `MOVES=100000 nice -n 19 bun docs/frontier/rfc02/round-1227/missing-rules/run.ts Stream D0386` for the
short run of the long example. A move cutoff is separate from an unsupported
operation.

## Lower

These examples had no usable image. First use `bash docs/frontier/rfc02/round-1227/missing-rules/lower.sh D0172`
with the same niceness as above, once per ID in the Lower group. Then use
`export.sh Lower` and `run.ts Lower`. If export rejects a program, the runner
records the rejection before it runs the reference. It never evaluates a
partial image. The supplied tests ask Base to lower syntax and report the
resulting argument count, varargs flag and code length. The examples also
run generated code. The first three tests use module editions 1.13 and 1.14,
including both in a single execution.

Julia v1.14.0-rc2 `src/ast.c:1197–1226` calls the active lowerer with the
module, expression, world, warning flag and source location.
`base/boot.jl:1330–1340` and `src/module.c:783–790` give the packed edition
of that module. A generated body uses only the first item of the response
and updates its flags and edges (`base/expr.jl:1853–1902`). See also the
BitArray generator in `base/multidimensional.jl:1624–1637`.

Keep the existing constructor path. For a generated body ask the host twice
through the existing system request. First get the edition. Then pass it
with the lowering arguments, identifying the tree by its allocation number
in the main task. Require the current world and no warnings. Rebuild a fresh
CodeInfo from statements, slot names and argument count. This projection
serves execution. It cannot describe full debug or optimizer metadata.
An arbitrary call to the lowerer is outside this rule.

The test host replays a separate transcript per program. At export the toy
reads the actual module edition and calls Julia's lowerer at the point of
the request. The reply includes the input tree and location. The host checks
the order, module and edition. The definition checks the location and
compares the syntax recursively, with a depth limit of 128. The transcript
uses objects from this image. It supplies no output or return value of the
program. It is trusted for the code and for correspondence of the current
world with Julia's snapshot. The two world counters use different numbering.
There is no general bridge for a changed snapshot, new modules or macros
with effects. An unrecorded request stops.

D0662 has an indeterminate read. See `base/refpointer.jl:19–25,75`.
The toy and rc2 printed 0 and 3 at that point. The exporter declines the
image when their streams differ (`tools/export.jl`, the branch containing
`JUDGE_ANYWAY`). Leave that override unset. A different process may see
different bits or even get agreement by chance.

For a long group, give the runner one ID per invocation. For example,

```sh
nice -n 19 timeout 289s bun docs/frontier/rfc02/round-1227/missing-rules/run.ts Lower D0174
MOVES=200000 nice -n 19 timeout 289s bun docs/frontier/rfc02/round-1227/missing-rules/run.ts Lower D0174
```

The second command replaces the result with a bounded observation. A timeout
has no answer. At a move limit the runner can still compare both output
prefixes with the reference. A zero-length prefix says nothing about the
eventual answer.

## Methods

`base/runtime_internals.jl:1795–1816,1842–1846` asks for all calls of a
function, with initially unbounded validity. A saved image can omit methods.
Use a function created by this run, the current world and the ordinary table.
A quantified closure of a different named type cannot match this function.
Keep other uncertain heads as candidates.

For several candidates require two through seven definitions, no replacements,
no limit and distinct fixed signatures made of ordinary concrete argument
types. Reject tuples, kinds, varargs and free variables as arguments.
The matches are disjoint. Give each its signature, empty static parameters,
method object and false coverage. Advance the lower world bound to the last
definition. Leave the upper bound alone. These are the two separate cells
used by Base. This does not implement general intersection or ambiguity
sorting.

In Julia v1.14.0-rc2 `src/typemap.c:12,698–706,1616–1628,1649–1662,1762–1779`
a leaf signature is inserted at the front. Before insertion eight the list
has seven entries and splits. The visitor sees an unsplit list newest first.
With no specificity edges the sort preserves that order
(`src/gf.c:5752–5785,6013–6025,6203–6241,6405–6428`). The tests include
reversed insertions, a replacement, different arities and both sides of the
split threshold.

## Llvm

Use `nice -n 19 bun docs/frontier/rfc02/round-1227/missing-rules/bodies.ts` after preparing this group.
It resolves the literal String arguments of direct llvmcall sites in the
five saved images. It compares bytes with `src/Simd.antt` in the prepared
copy. A site in a saved image need not run on every call.

Julia v1.14.0-rc2 `src/ccall.cpp:843–888` distinguishes a function body from
a whole module and requires static types. See also `src/builtins.c:2866–2871`
for the run time error on indirect calls. The rule needs a direct call, a
literal string, constant types and eight UInt64 lanes. It recognizes four
exact strings. A value with a different signature, text or vector width
stops. There is no general compiler here.

See Julia's `stdlib/Random/src/XoshiroSimd.jl:11–21,33–38,64–93,115–124`.

| Body | Per-lane result |
|---|---|
| `ir_add` | Sum modulo 2^64 |
| `ir_xor` | Bitwise exclusive or |
| `ir_shl17` | Left shift by 17, keeping the low 64 bits |
| `ir_double` | Binary64 bits of the high 53 bits divided by 2^53 |

The conversion is exact. For a nonzero 53-bit integer whose highest bit
is at position e, counting from zero, the biased exponent is 970 + e.
Shifting the integer left by 52 − e supplies the significand, including
the implicit bit. Adding 969 + e in the exponent field accounts for that
extra bit. Zero maps to positive zero.

The rotations are separate `llvm.fshl.v8i64` foreign calls, with the same
word twice. Shift the pair left by the count modulo 64 and take the high
word. The examples use 23 and 45. They observe sizes, bounds or equality
within one array. The tests print every lane as an integer, including the
bit patterns after conversion. The last three try another operation, a
different width and a Float32 conversion.
