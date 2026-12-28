# `Base.Math.table_unpack(::Int32)` returns normally for every `Int32`

This one function looks up a number in a table of 256, for `exp`, `exp2`, `exp10` and `expm1`. Julia marks it `:nothrow`: the compiler may believe that it never throws. [marks](../marks) lists such promises, and cites a proof for this one (`Unpack.antt#table_unpack`) that wasn't in the repository. Here it is.

**The theorem** is `table_unpack` in [Unpack.antt](src/Unpack.antt): for every `Int32`, negative ones too, the run of [our definition](../definition) on Julia's lowered code ends after finitely many moves with a normal return. An exception, or a stop of the definition, wouldn't do. The index is taken modulo 256, so one lemma covers all entries ([LotLookup.antt](../unknown-inputs/src/LotLookup.antt)).

**What isn't covered:**

- **Which numbers it returns,** and how exact `exp` is.
- **`exp` itself,** or any function that calls this one.
- **Other promises** than `:nothrow`, and other versions than 1.14.0-rc1, from which `check.ts` exports the code. [marks](../marks) found the same text in rc2.
- **What you have to trust:** the script that exports the code, and that the definition does what Julia does.

## Run it

Set `RATTLE`, `ANTT` and `JULIA` as in [check-experiment.ts](../check-experiment.ts). It takes about a minute.

```sh
bun docs/frontier/rfc02/table-return/check.ts
```

7 declarations are admitted, without holes, over the definition and what it uses of [unknown-inputs](../unknown-inputs).
