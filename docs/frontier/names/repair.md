# A proposed change for #2983 and #3054

Against `main` at `b08fa24ea`. The 50 [pairs](programs/pairs/) were run there with both evaluators,
which agree: **12 print what rc1 prints, 26 are refused, 12 differ.** All 12 differences fall under
these two issues. The change itself is a sketch: it has not been built or run.

Files are in `crates/verne/eval/specs/` unless another path is given.

## #2983: compare what the offers hold, don't count modules

| Now | Change |
|---|---|
| `Modules.antt:192-209` (`offer`, `offer_step`, `offers`) counts the used modules that export the name and bind it | give each offer as the binding it ends at: follow explicit links first; an export with nothing behind it offers nothing |
| `Modules.antt:237-240` (`used_read`) calls two offers an ambiguity | combine them (rule 8): the same binding agrees, constants agree by `===`, anything else is ambiguous |
| `Modules.antt:213-220` (`offered`) reads an imported binding as unset | read it through its link (`imp_value`, `Modules.antt:130`) |
| `Seen.antt:64-77` (`one_offer`, `implicit_pair`) repeats the count for printing | use the same combined answer |

Keep "no value", "ambiguous" and "empty binding" apart until the error is chosen. Verne's `===` is
`identical` (`crates/verne/base/specs/Lib.antt:226`). Programs: `equal_const`, `explicit_diamond`,
`explicit_offer`, `reexport_base`, `same_cell`.

## #3054

| Item | Where | Change | Program |
|---|---|---|---|
| 1. `global x` removes an import | `Process.antt:362` (`declared_kind`) | an imported binding stays as it is for an untyped `global` | `redeclare_import` |
| 2. `x as @other` is accepted | the import and `using M: x` paths, `Modules.antt:742,772-795`; we found no check | refuse a rename that adds or drops the `@` | `macro_error` |
| 3, 6. A module doesn't export its own name | `Process.antt:722-729` (`enter_module`) | export `n` in the new module; then `bind_used` (`Modules.antt:676-682`) is not needed for relative paths | `self_public`, `alias_module` |
| 4. A type prints with its module | `Seen.antt:64-77` | as for #2983 | `seen` |
| 5. `A.x = 7` after `global x` fails | see below | | `weak_store` |
| 7. "using" in an `import` error | `Modules.antt:626-627` (`not_module`) | pass the keyword along the path walk (`:640-664`) | `path_error` |

**Item 5 has a silent side.** The declaration lands in Main, not in A:
[home.jl](programs/repro/home.jl) prints `12` in Verne, and rc1 refuses the store. Our reading:
lowering passes `Core.declare_global` the module `Main.Main` (`lower/specs/Scopes.antt:866-868`), and
`home_call` (`lower/specs/Homes.antt:22-29`) replaces it only while it is still an inline global.
In `core_call` (`lower/specs/Lower.antt:433-437`) the argument is computed first. Pass it inline for
`declare_global`, and leave other reads of the name `Main` alone.

## For the layers #2875 to #2877

- Keep how a binding was made: an explicit link with its source and `import` or `using` flag, a
  root import, a module's own name. `bind_used` and `import_root` (`Modules.antt:757-770`) store plain
  constants, and `import_source` (`Modules.antt:718-733`) can skip the middle of a chain of imports.
  Listing with `names` tells these apart, and a later age can too.
- A module's `using` list needs the age at which each entry was added.
- A frame reads links, `using`s and export flags at its age, a variable's value at the current one,
  and the public flag live.
- A constant that came after the frame's age is not seen (refuse, as #2877 says). No record of
  earlier looks is needed: see [README.md](README.md#older-ages-and-later-constants).
- Take the world counts from #2876, not from the definition here, which counts one age per statement.
