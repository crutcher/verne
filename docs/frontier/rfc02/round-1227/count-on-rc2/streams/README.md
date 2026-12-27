# Where the writes disappear

Before probing, the prediction is that standalone rc2 loses both the soft
scope warning and the macro expansion print when replaying the serialized
thunks from the yardstick. Both happen during lowering. Replay producing
these writes would refute it. The channel test should disagree with itself
if rc2 writes to a pipe and then a plain file. Equality under the two routes
would leave this explanation unsupported.

Before the second probe, expect the original native wrappers for C142,
C144 and DM077 to agree byte for byte with the evaluator on both program
streams. For D0193, expect even the native wrapper to switch results on a
pipe. A mismatch during file replay would leave another fault to explain.

## Repeat

From the repository root, use `nice -n 19 bun docs/frontier/rfc02/round-1227/count-on-rc2/streams/probe.ts`.
The script writes into `$EVAL_WORK/streams`. For comparison against the
saved evaluator answers in the original work folder add `--saved`.
The default needs the archived D0193.in (YARD or the original work
folder), the checkout and rc2. It replays Julia's own serialized thunks.
There is no image generation and no evaluator in the loop. All these
inputs lack setup imports so a single deserialize is enough
(definition/tools/export.jl lines 862–865).

## Writes before the first move

C142 and C144 reduce to these two top-level statements.

```julia
x=0
while false; x=1; end
```

C188 has the same warning followed by an exception. Use
`for i in 1; x=x; end` instead of the while loop. DM077 reduces to the
two prompt inputs `macro m() print(1) end;` and `@m`. The semicolon
suppresses display of the macro definition.

| Observable | Direct | Lowering process | Replayed in Julia |
|---|---:|---:|---:|
| Scope warnings, even when the loop never runs | 1 | 1 | 0 |
| Copies of the macro's 1 | 1 | 2 | 0 |

The export pipeline loses these writes. See yardstick/lower.jl lines
17, 26–37 and 91–93. It calls Meta.lower and then Core.eval on source.
The phases probe places the warning in the second call. The macro print
happens in both. The ordinary print control happens in Core.eval and
is still in the runtime thunk. yardstick/yardstick.py lines 144–150
discard the first process's output except for error checks.
yardstick/wrapped.jl lines 8–14 replay only the saved steps. Adding
the lowering log to the result would double both macro and runtime
output. A faithful export needs effects attributed to single expansion
events at the correct statement boundary.

## A write can yield

D0193 reduces to the following task. Julia sends `1true` to a plain
stdout file and `1false` to a pipe.

```julia
t = @async print(1)
yield()
print(istaskdone(t))
```

| Original D0193 in rc2 | Plain stdout file | Pipe |
|---|---|---|
| Direct session | `false\nHello\ntrue\n` | `false\nHellofalse\n\n` |
| Native wrapper | `false\nHello\ntrue\n` | `false\nHellofalse\n\n` |

The comparison mixed output destinations. The definition's result
agrees with file capture. docs/frontier/rfc02/round-1227/count-on-rc2/run.ts line 42 uses a pipe in the
direct runs. The exporter uses files (definition/tools/export.jl
lines 678–692, 824 and 1324), as does the older yardstick/yardstick.py
at lines 34–35. The pipe path waits for the write in rc2's
share/julia/base/stream.jl lines 1080–1103. Plain files use
jl_fs_write in filesystem.jl lines 324–329. One thread can still
switch tasks during a write. This example cannot establish a
particular order for every run or all task programs.

The same switch accounts for a second discrepancy inside an address
exception. Use three prompts, with display enabled on the second one.

```julia
c=Channel();
schedule(Task(()->put!(c,1)))
isready(c)
```

The second prompt prints a task address. The final prompt gives false
on a file and true on a pipe, both here and in D0203. Merely masking
the addresses would still leave a difference in readiness.

C188 became available during the continuation. The --saved check now
replays it too. Check that Julia exits with status 1 and UndefVarError,
then compare the bytes before the final Julia diagnostic. They are empty,
as in the model. Both unmodified references warned before the exception.
