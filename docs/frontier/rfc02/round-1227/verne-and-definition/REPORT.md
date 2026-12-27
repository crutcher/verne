# Prove the call before counting primitives

Start with one overloaded function. Prove what both machines return for
every input of the chosen types, starting **before method selection**.
A fallback can hide a missing method even when callers pass the same type.

```julia
pick(x::Int64) = x + 1
pick(x) = 99
via(b) = pick(b ? 41 : true)
```

*Ran.* I exported these three lines twice with different clients. The
small image came from calling only `via(false)`. The larger one came from
printing both results. [Reproduction commands](#reproduction) are below.

*Proved* in [Single](./src/Single.antt), [Overload](./src/Overload.antt)
and [Guard](./src/Guard.antt).

| Call | Shipped evaluator spec | Larger image | Small image with existing check | Small image with new guard |
|---|---:|---:|---:|---:|
| `via(false)` | 99 | 99 | 99 | 99 |
| `via(true)` | 42 | 42 | **99** | **stops** |

*Read.* In `docs/frontier/rfc02/`, `definition/tools/export.jl:1075–1092,1113–1117`
gathers methods and signatures for the calls it saw.
`evaluator/theorem/Claim.antt:48–52` guards a lookup that finds nobody.
Here the generic method wins. Reusing that image beyond its probe is the
error. See the two method lists in the generated
`SingleImage.antt:3917–3918` and `CallsImage.antt:8501–8503,8648`.

## The theorem I would ship first

*Proved* in [Setup](./src/Setup.antt) and Overload.
**On both sides, `pick` returns the successor with 64-bit wraparound
for every Int64, and 99 for either Boolean.** The evaluator parses and
installs the declarations over its prelude, then executes a hand-written IR
call through Main. The definition boots a call in the larger image. The
traces are empty. The evaluator's host state is unchanged for any binding.
Each call starts fresh. Reusing the final process remains open.

*Proved* in [Lookups](./src/Lookups.antt) and Guard. Four lookup
answers suffice for that family and both `via` calls. They are
`via(Bool)`, `pick(Bool)`, `pick(Int64)` and `+(Int64, Int64)` from Base.
Fix the image. Any two definition judges giving the specified winners
and static arguments in this world reach the same entire definition state
after 24 moves. `Lookups.follows` joins their answers to the evaluator.
The two guards use hand-written lists of allowed signatures in a world.
One admits all four, one only the first two. The proof fixes image identity.
The guard alone establishes neither identity nor winner correctness.
Printing has further dependencies.

*Proved* in [Bridge](./src/Bridge.antt), [File](./src/File.antt),
[Image](./src/Image.antt) and [Names](./src/Names.antt).
For [calls.jl](./calls.jl) followed by `t001()`, the file session
and the definition starting at `Main.t001` both finish normally. They
write exactly `42\n99\n` on stdout and nothing on stderr. The session
writes two lines and an empty stderr report. The definition writes each
number and newline separately. Compare bytes in order, tagged by stream,
with all writes accepted. Two refusals cannot pass. Every ready engine
of the definition agrees by 7,000 moves under this host. The evaluator
has a separate proof for this file. It has no general engine proof here.

## Where this reaches the executable

*Read.* At local commit `512cc8b03`, under `crates/verne/`,
`cli/specs/Session.antt:245–251,308–312` uses the prelude and a host.
`lower/specs/RunWith.antt:32–34` selects `eval_ir_in_with` with bodies.
Its contract is `eval/src/eval_ir.rt:3084–3095`.
*Proved* in Setup. This prelude has 37 bodies, then 41 after installation.

*Proved* in [Collect](./src/Collect.antt). Any finished collection
satisfying the session's opening and step equations gives the same bytes,
with host state carried between steps. *Read* in `cli/src/session.rt:626–630,848–856`,
`semantics/src/profile.rt:63–70` and `cli/verne/src/main.rt:87–109,156–185`.
Default output is eager. The host can fail a write. The proof concerns
intended effects.

## Reproduction

*Ran* from the root using the [local toolchains](./README.md).
Both image digests matched on repetition. Julia rc1 and
rc2 printed the six bytes. AnTT checked without holes or cache in 92 seconds
on this machine, including the imported specs. I did not build the binary.

```sh
images=$(mktemp -d "$EVAL_WORK/images-XXXXXX")
nice -n 19 bash docs/frontier/rfc02/round-1227/verne-and-definition/export.sh "$images"
nice -n 19 bash docs/frontier/rfc02/round-1227/verne-and-definition/check.sh "$images"
nice -n 19 bash docs/frontier/rfc02/round-1227/verne-and-definition/reference.sh
```

The claims fix the source and image as a pair. They leave the stand-alone
type declarations, export, correspondence of the two starts and fidelity
to Julia outside the proof.

## What to build next

*Guess.* Replace the forty-row gate with this test. Have the exporter
record reached dispatch tuples and worlds. Check winners and static arguments
against a wider table, including successful lookups. Stop on an uncovered
query. Bind the evidence to the image. Expose the evaluator's session and
call contracts with their generated types. Recheck both calculations
on each revision. No relation between private fields has to survive.

Try a new overload between calls. A stale winner, a missed path that still
returns, or a need to relate heaps to prove the next call would defeat
this extension. A deliberate variant should fail this equality too.
