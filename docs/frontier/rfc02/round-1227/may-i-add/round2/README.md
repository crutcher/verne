# Reusing an answer in one world

From the repository root on the desk machine, run

```sh
nice -n 19 taskset -c 19 bun docs/frontier/rfc02/round-1227/may-i-add/round2/run.ts
```

Pick another permitted CPU if needed. The command uses the desk paths in
`antt-project.json`, Julia 1.14.0-rc1 and rc2 under `~/.local/opt`, and AnTT
under `~/.local/share/rattle-toolchains/3237c149`. It copies the definition
sources and this proof into a fresh directory under `EVAL_WORK`. This lets
it check without a project file in the original definition directory.
Each Julia run starts a new process. No compiler or library is patched.

- `src/Lib.antt` starts from the existing PushImage. It adds the type
  from Julia's test and then the global binding and the method for the type.
  It represents the initializer and later writes by choosing the cell's
  contents at entry. It runs each Base predicate from a fresh boot.
  The property code through statement 5 follows the lowered method.
  Its tail is a parameter. The correspondence with Julia is manual.
  The trace compares the state after each move to the starting state,
  ignoring task execution details and the final answer while checking
  for outside requests. The answer is checked separately.
- `flags.jl` uses four identical callers. Each first sees a different pair
  of bits. It prints the first four triples. After restoring the original
  value it prints four new triples and a control triple from copies
  without the effect declarations.
  Each triple gives the word, then the two predicates. Compare them with
  bits 3 and 7. The output bindings have types so their first assignments
  introduce no new bindings during the world counter check.
- `digits.jl` includes Julia's own test helper. It prints applicability
  of each bound, the combined query and two calls on an empty vector.
  The base 128 call should fail only while both queries are true. A third
  method overlaps the lower bound at Int8. A separate base ten call
  shows the vector after a conversion error.

The exercise covers specific lowered callers and a family of extensions.
It does not verify the exporter, prove Julia's compiler correct or decide
what type properties the Julia language should permit.
