# Compile the vector away

*Proved* in [Emit](./round2/Emit.antt). The evaluator spec fails
on the first method at 40. A translator uses the definition’s run at 40
to write the second. **For every Int64 input, the translated method on
the evaluator matches the original on the definition in return value
and external effects.**

```julia
p(x)        = (v = [1, 2]; push!(v, x); v[3] + length(v))
p(x::Int64) = x + 3
```

*Proved* by `direct` and `compiled`. With the same `println(p(40))`
client, the first file reports “not supported by verne yet” and exits 1.
The translated file prints `43` and a newline and exits 0.

*Proved* by `code` and `both`. The template guesses addition. It gets 3
by subtracting 40 from the observed 43. The proof starts over with an
unknown word. The definition boots the original image. The evaluator
binds the word to `arg` in its fresh prelude, parses and lowers the new
text, installs the method and calls `p(arg)`. Both return the sum modulo
2⁶⁴. The definition makes no host requests. The evaluator emits no events
and preserves the state of any foreign binding. The proof never compares
the source heap to the evaluator heap.

*Read.* The source and the existing test are in
`docs/frontier/rfc02/definition/src/PushImage.antt:1–13,3139–3158,6300–6304`
and `Examples.antt:22–24`. At `512cc8b03`, under `crates/verne/`, see
`cli/specs/Session.antt:245–251`, `lower/specs/RunWith.antt:31–54`
and the contract in `eval/src/eval_ir.rt:3084–3095`. The proof uses
[stand-alone imports](./round2/README.md). It fixes the image and
entry points. Export, the generated types, the binary and reuse of
either final process remain outside it.

## What almost broke it

[Failure criteria](./round2/TEST.md) came first. One wrong state
kills replay. A host effect, refusal or wrong word kills translation.

*Proved* in [Collision](./round2/Collision.antt). A helper who had
not seen my reasoning picked two constructors. After moves 14 and 20,
both have the same world (356) and the same ordinary types, including
the callee, `(DataType, UndefInitializer, Int64)`.
They need events 243 and 244. No function of those types can dispatch
both. *Read.* These are the vector and its backing memory.
`PushImage.antt:1654–1655,3227–3242,3252–3265,6179–6180`.
`Types.antt:163–164,182,189–196` and `Calls.antt:471–474` explain why
lookup preserves which type object was called.

*Proved* in [Replay](./round2/Replay.antt). Yet **move number alone
suffices** for method and subtype decisions. Freeze 483 entries learned
at 40. Let any judge answer missing questions, differently at
every move and state. For every word, all 2,501 states equal those of
the ordinary definition at that word, heap and frames included. It
finishes after 2,365 moves. The generated Julia needs no schedule.

*Read.* One easy trap in `PushImage.antt:4` is the count of 2,361.
It belongs to the toy kernel. The current measure is `Run.antt:41–44`.

## What to build

*Read* in [aims, line 8]. The plan waits
for 40 primitives and starts with heapless programs.

*Guess.* Drop both prerequisites for translation. A private heap can
disappear entirely. Give a compiler Julia’s own array tests. Let it
propose shorter methods and check each against the original image.
Next take a caller that keeps an alias
and reads it after the call. A result-only check would miss a lost write.

*Ran* from the repository root. AnTT checked all 44 declarations and
469 dependency modules without cache or holes. The schedule contains
383 method choices and 100 subtype answers. The command also compared
both methods in Julia rc1 at 40, −1 and both signed endpoints. They agreed.

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round2/check.sh
```
