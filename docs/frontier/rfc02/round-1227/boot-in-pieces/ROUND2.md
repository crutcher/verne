# Can we retire Scheme for the pending documentation?

**Kill test, written before the experiment.** The bet (*guess*) is that the
second pass over the pending documentation of `essentials.jl` can use Julia
code alone for expansion and scope. A single real entry for which this
changes what is registered, changes a macro effect, raises a new exception,
or still secretly calls the legacy expander kills that claim. A match only
on the printed result does not count. Test with the original module and real
macros. If a stored tree is reconstructed, distinguish that from an actual
checkpoint.

**Ran.** A [30-line replacement](./second/second.jl#L7-L36) registered
**374 records with zero observed calls to Scheme** during the second pass.
The original made **389**. This covers all 37 entries from `essentials.jl`
and extends through `strings/lazy.jl`. Equal macro effects remain unproved.

## Two real records the boot check would confuse

*Ran.* My source scan missed two entries. I ran Julia's own loop at
`base/int.jl:671–697` with the early documentation handler. It executes
`@eval @doc` twice. Both records say `Base`, `int.jl`, line 672. Even the
text matches. Only the saved tree differs. One registers
`rem(x::Integer, T::Type{<:Integer})`, the other `mod` on the same arguments.
Both keys survive in the installed image.

*Read.* Today's boot check stops at `essentials.jl`. It compares module,
file and line for each entry (`docs/frontier/rfc02/boot-load/README.md:3–6`,
`observe.c:147–155`, `compare.ts:128–139`). Extended unchanged, it could
accept two copies of one tree and lose the other binding. Even adding the
text would miss that. **Check the trees before loading another file.**

## What ran in Julia

*Ran.* In separate warm processes on Julia 1.14.0-rc1 and rc2, I rebuilt
the pending list for 23 included files with Julia's parser and early enqueue
calls. I ran `Docs.loaddocs` and the replacement in Base, Base.GC and
Base.Rounding, through the final `Core.eval`. Each matched the installed
image on binding, signature lookup and order, text, cached object, metadata
and which keys share a document.

| Per release, 370 pending entries | Original | Replacement |
|---|---:|---:|
| Calls to the legacy macro expander | 378 | 0 |
| Calls to Scheme on syntax trees | 389 | 0 |
| Entries to the Scheme context | 389 | 0 |
| World and gensym counter changes, module counter calls | 0 each | 0 each |

*Ran.* Next, expanding bare `Pairs` the old way hit all three GDB breakpoints
once. The trace excludes parsing and reconstruction. No cold restart was tested.

*Ran.* A helper who saw the kill test without my reasons predicted the
first failure. Converting whole trees back to expressions throws on
`nameof` and `reinterpret`. Their bodies cross scopes. I expanded each
definition with JuliaLowering, then converted just the signature. For
structs I stopped at the first constructor. The `@atomic` field in
`LazyString` changed macro origin but kept its scope. I checked the layer,
edition and internal flag and converted the field in its own context.

*Ran.* Skipping expansion preserves the signatures tested in `essentials.jl`
but loses type information in six later ones. For `isconst`, `Tuple{Type, Symbol}`
becomes `Tuple{Any, Symbol}`. Another surprise was that `Pair` and `=>` share
one mutable document. Its binding says `=>` even under the key `Pair`.

*Ran.* For four inner macro sites in `essentials.jl`, expanded expressions
matched after erasing contexts for comparison only. *Read.* JuliaLowering
can select a different method of `@nospecialize`
(`JuliaLowering/src/macro_expansion.jl:238–265`, `syntax_macros.jl:18–30`).

## What to build next

*Proved in round one.* [Late.antt](./src/Late.antt) shows that our
definition stops at the usual `jl_macroexpand` call on an expression.

*Guess.* Before implementing that primitive, try eliminating this use of
it. Build a documentation reader over scoped syntax. Capture the real list
across the image switch. Start with line 672 and follow both trees to their
distinct keys. Require a proof that the two readers agree on registrations,
shared objects and observable effects, even when macro dispatch differs.

*Ran* from the repository root. [Method and sources](./second/README.md).

```sh
(for v in rc1 rc2; do
  nice -n 19 taskset -c 23 timeout -k 2s 90s env DEBUGINFOD_URLS= \
    gdb -q -nx -batch -x docs/frontier/rfc02/round-1227/boot-in-pieces/second/trace.gdb --args \
    "$HOME/.local/opt/julia-1.14.0-$v/bin/julia" -O1 --startup-file=no \
    --threads=1 docs/frontier/rfc02/round-1227/boot-in-pieces/second/second.jl || exit 1
done)
```
