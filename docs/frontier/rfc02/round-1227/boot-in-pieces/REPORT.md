# What a Julia boot has to remember

**Julia still calls Scheme for scope resolution after it switches to JuliaLowering.**
One early definition can run its macros twice, on opposite sides of that switch.
Keep Julia's execution order. Test this long dependency first. If we save only
lowered code and method tables, we may reach the end of Base before learning
that we must recapture early syntax and macro effects.

Julia paths refer to 1.14.0-rc1 source. `boot-load/` is under `docs/frontier/rfc02/`.
[Proofs, probes and limits](./README.md) are in `docs/frontier/rfc02/round-1227/boot-in-pieces`.

## One method crosses the boot

*Read.* The existing prefix reaches `base/Base_compiler.jl:168`
(`boot-load/README.md:75–78`). Lines 139–168 include several files, switch the
`@doc` handler and include `essentials.jl`. Its lines 408–419 document `nameof`.
The handler arranges to install the method and save **its original syntax** and
text in a list (`base/docs/core.jl:14–34`). The comparison keeps only module,
file and line per record (`boot-load/observe.c:147–155`, `boot-load/compare.ts:128–139`).
Whether the tree survived is unchecked.

*Read.* `base/Base_compiler.jl:408–418` calls the compiler and installs **flisp
wrappers** (`base/flfrontend.jl:5–28`). The build crosses a saved image
(`sysimage.mk:169–183`, `base/sysimg.jl:3`). At `base/Base.jl:329–340` Julia enables
JuliaSyntax, loads and enables JuliaLowering, then processes the saved list.
A file can span a switch. C parses once and lowers each form in turn
(`src/toplevel.c:889–918`).

*Read.* Even with redefinition disabled, `Docs.loaddocs` expands the tree and
calls `Core.eval` on registration code (`base/docs/Docs.jl:692–697,809–821`).
By default `macroexpand` copies, expands recursively in the latest world and
calls Scheme for legacy scope (`base/expr.jl:209–210`, `src/ast.c:1131–1141`).

*Ran.* [again.jl](./again.jl) used those exact `nameof` lines in a private
module in warm Julia. A wrapper logged the real `@_total_meta` result. It ran at
lowering and registration, never during thunk execution. The saved tree matched.
The control returned `false` twice. Marking the private module named `Compiler`
as a top module before registration changed the second result to metadata.
Both registered the docs. *Read.* Compiler makes this change (`Compiler/src/Compiler.jl:88–95`).
In Base itself the name test bypasses the flag (`base/essentials.jl:190–208`).

*Proved.* [Late.antt](./src/Late.antt) checks the definition's foreign lookup
and call. For an Expr reference, module and those default flags, every call context
gives `unsupported "jl_macroexpand"`. The query `jl_base_relative_to` also stops.
These results isolate boundaries without predicting the first stop of a full load.

## Which checkpoints suffice?

*Proved* on small inputs to the existing loader and definition.

| Equal data | What distinguishes the histories |
|---|---|
| `Loader.conclusion` plus return value | [Shared.antt](./src/Shared.antt) supplies identical code returning 7. One supplier writes a global while producing it. The same later lookup gives 0 or 1. |
| `Loader.Result`, including the heap | [Caller.antt](./src/Caller.antt) pauses after the child returns 7, before `closing`. The same suffix gives 1 or 2 in continuous runs. No function of this result alone recovers both answers. Cutting after the outermost close avoids this case. |
| Full replay cursor below | [Top.antt](./src/Top.antt) marks different modules as top. After one common thunk the cursors agree. The requests differ. The comparison tracks flags separately (*read*, `boot-load/compare.ts:344–351`). |

*Ran.* [top.jl](./top.jl) shows why that matters. With tree, module and world
counter fixed, changing the flag changes which `getproperty` flisp selects.
Executing both thunks **after** the change gives 7 and 11 on a test container.
Both probes agreed across releases.

*Proved.* [Cut.antt](./src/Cut.antt) retains the full result, waiting task
maps and failure status. For any fixed list of lowered forms, starting state
and per-form fuel, split between any two forms. Resumption gives exactly
`Loader.load`'s result, including on failure. This excludes diagnostic rows.

*Ran.* [roundtrip.ts](./roundtrip.ts) printed both example cursors with `nf`
(358,960 bytes each before shortening names). A fresh process checked the
suffixes from disk against [Snapshot.antt](./src/Snapshot.antt). Another
checked equality to each prefix and linked both proofs. In the scratch project
`nice -n 19 "$A" nf --shared -j 1 --process-memory 2GiB src/Start.antt input1`
refused to print records. Space use at Base scale remains open.

*Proved.* [Supply.antt](./src/Supply.antt) gives a conditional boot theorem.
At every reached input the supplier must give the claimed next control state,
shared Julia state **after expansion**, and entire form. Join segments at exactly
equal endpoints. Require explicit end of input, success and no waiting caller.
Then on-demand execution gives the certified endpoint. Plain replay claims
no shared change during production. `Shared.cannot_reuse` rules that out for
the writing supplier.

## Seed and build order

*Guess.* Pin bytes, arguments, profile and outside inputs. Trust the checker,
reviewed runtime seed, primitive and initial syntax rules, and timed C patches.
The 333 initial bindings are an inventory, with no minimality proof (*read*,
`boot-load/seed.ts:84–90`). C changes supertypes after `boot.jl` (*read*,
`src/init.c:614–620`, `src/jltypes.c:4479–4485`).

1. Extend the printer to a captured `coreio.jl` include using the existing seed
   and forms. Share unchanged tables by name. Cut before and after the close
   (*read*, `boot-load/run.ts:52–57`). Measure peak memory through printing,
   import and linking. If linking retains the history, this fails as a space solution.
2. Compare all five documentation fields through restart. Check both expansions
   and registration. A missing second call in a cold trace would refute the
   transfer from the warm probe.
3. Extend by files. A source supplier must track positions, hooks, flags,
   host effects and pending work. It must justify nested callbacks too. Today's
   generator replaces the `eval` operand (*read*, `boot-load/generate.ts:267–280,300–305`).
   Keep compiler activation explicit. It installs callbacks and defines a method
   (*read*, `Compiler/src/bootstrap.jl:8–15,118–126`). A supplier that echoes a
   capture still trusts it. No Julia source supplier is proved here.

*Ran* from the repository root. AnTT accepted 82 declarations without holes
and 10 more in the disk test under `EVAL_WORK`.

```sh
cd docs/frontier/rfc02/round-1227/boot-in-pieces
A=antt
nice -n 19 timeout 114s "$A" check -j 2 --process-memory 4GiB --no-cache src
nice -n 19 timeout -k 2s 270s bun roundtrip.ts
for v in rc1 rc2; do
  j=/opt/julia-1.14.0-$v/bin/julia
  nice -n 19 timeout 45s "$j" -O1 --startup-file=no --threads=1 again.jl
  nice -n 19 timeout 45s "$j" -O1 --startup-file=no --threads=1 again.jl --switch
  nice -n 19 timeout 45s "$j" -O1 --startup-file=no --threads=1 top.jl
done
```
