# The exporter changes six answers before evaluation

**Ran.** Julia itself reproduces all six wrong closure names when
it runs the saved statements. Naming the exporter's helper fixes
three. Also saving each statement as bytes before executing the
lowered code once fixes **all six** in native replay.
[All 18 results](./replay.tsv) repeat from source with one command.

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/replay.ts --new
```

**Ran** `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/image.ts`. A new F012 image also
matched both references through the evaluator. All 61 bytes matched
with empty stderr and normal return in 77,993 moves. The original
81,413-move failure remains in the score.

**Ran.** Two lines, `println(x->x)` then `println(y->y)`, separate
two faults. Julia prints #1 and #3. The helper alone shifts the saved
names to #3 and #5. Lowering each statement twice alone gives #1
and #5. Together they give #3 and #7. See the [independent challenge](./blind/README.md).
**Read** yardstick/lower.jl lines 17, 26, 37 and 67.

## rc2 at 23:49:26 UTC

**Ran** `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/round2.ts --publish`.
All 119 started. Six workers resolved 111. 94 matched, 11 stopped,
5 had no image and C188 lost a warning. All four images saved
in round one matched. The cutoff interrupted export for D0629.
Seven images still need evaluation (D0073, D0088, D0101, D0248,
D0501, D0704 and D0743).
The separate 43 timeouts received **zero retries**.

| Programs | Right | Different | Stop | No image | Timeout | Pending |
|---|---:|---:|---:|---:|---:|---:|
| [Original 1,163](table.tsv) | **929** | 16 | 80 | 87 | 43 | 8 |
| Previously unjudged 100, included above | 73 | 0 | 5 | 0 | 22 | 0 |
| [Fresh 200](fresh200.tsv) | **134** | 6 | 32 | 27 | 1 | 0 |

**Ran.** All 1,063 matches agreed before path normalization.
[Same rules](./README.md#repeat-and-continue), both streams
against two untouched runs, warnings, exit status, uncaught type and
20 million moves. The 16 include [seven deliberate and two address cases](./exceptions.tsv).
[All reasons](./blockers.tsv) · [Unchanged first report](REPORT.md).

## Small witnesses and responsibility

**Ran.** Excluding those nine leaves 11 differences from the exporter, one comparison
fault and one definition fault. Five fresh differences passed the
wrapper check. DM160 is a sixth. ↵ separates lines and ⏎ separates prompts.

| Cases | Julia input | Where the difference enters |
|---|---|---|
| C018, F001, F012 | `println(x->x)` | Exporter. #1 becomes #3. A second line exposes the growing shift. |
| D0814, D0815, DM052 | `x->x` at a prompt | Exporter. The displayed function name shifts the same way. |
| C142, C144 | `x=0` ↵ `while false; x=1; end` | Exporter. Even an unentered loop warns. Replay loses stderr. |
| C188 | `x=0` ↵ `for i in 1; x=x; end` | Exporter. Both throw UndefVarError. Replay loses the preceding warning. |
| DM077 | `macro m() print(1) end;` ⏎ `@m` | Exporter. Expansion prints once directly, twice during lowering, zero times in replay. |
| DM021 | `typegroup` ↵ `end` | Exporter. Default parsing treats a declaration as an undefined variable. `mod=Main` selects the right edition. |
| D0193 | `t=@async print(1)` ↵ `yield()` ↵ `print(istaskdone(t))` | Comparison. Julia writes `1false` to a pipe and `1true` to a file. Only the file matches the evaluator. |
| DM160 | `struct T end; x=T(); struct T a end; x` | Definition. The old value prints as `T()`, losing the entire `@world` annotation. |

**Ran.** D0203 reduces to `c=Channel();` ⏎ `schedule(Task(()->put!(c,1)))`
⏎ `isready(c)`. Besides the task address, readiness is true on a pipe,
false on a file. D0319 reduces to `first(keys(IdDict(true=>1,1=>2)))`.
Julia gives 1, the definition gives true under its own identity hashes.

**Ran.** AnTT with and without its cache agreed with the evaluator
after 6,949 moves on the key order
test and `isdefined(convert(Core.Binding,GlobalRef(Core,:Int)),:partitions)`.
Julia says true, both say false. **Read** Bindings.antt lines 19–21 and
Fields.antt lines 461–463, 481. The missing field sends rc2's
base/show.jl lines 1173–1176 down the early return.
[Type and checker commands](./world/README.md) ·
[Stream controls](./streams/README.md). No general proof claimed.

**Guess.** Test the other five corrected replays through image generation
next. Reject the change if it breaks sharing or introduces a warning.
[Proposals](PROPOSALS.md) give the tests.
