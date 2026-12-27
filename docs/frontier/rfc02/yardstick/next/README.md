# What do the programs need that `main` refuses?

`main` stops at the first thing that it doesn't support. Of the yardstick's 1,241 programs it refuses 943, and 824 of those on their first line of code (737c7d809, 2026-12-26). So its refusals don't say what the rest of a program needs. These scripts find that out:

1. `record.ts` runs every program in Julia 1.14.0-rc1 and notes each call that the program's own code makes, with its argument types and values. `forms.jl` lists the forms of the language in its text.
2. `ask.ts` asks a `verne` binary each of these by itself: 11,012 small programs. What it refuses is a **blocker** of the programs that need it.
3. `features.ts` groups the blockers into features, and orders these by how soon they free programs.
4. `primitives.ts` looks one level down: which primitives RFC 02's evaluator went through when it ran a program, `Base`'s own code included.

| File | What it has |
|---|---|
| `features.txt` | The features in order; the second list takes what `Base` writes in Julia as given |
| `blockers.tsv` | All 926 blockers: how many programs need each, and with which argument types |
| `primitives.tsv` | 236 primitives and kinds of statement, how many of 699 programs went through each, and whether the binary has a name for it |

**How far to trust it.** 909 of the 943 refused programs have a blocker, and 34 have none, so their reason isn't known. A program that `main` runs right should have none: 19 of 296 have one, wrongly. The cleaned scripts gave the same records as the first run on 59 sampled programs.

**What it doesn't say**
- Most programs are examples from `Base`'s documentation, so each function has about one. The count of a function says little, and that of a feature more.
- "Free" means that nothing asked for is refused any more, not that the program then runs right.
- A blocker inside a function of `Base` isn't seen in step 2, only in step 4.
- Step 4 counts what `println` goes through in `Base`'s own code, which `main` prints natively.
- The names in step 4 are the definition's. A name that the binary lacks may be there under another.

## Again

Run here with the original inputs. `PROGRAMS` contains the saved `ID.in` files. `VERNE` is the binary being tested. `RESULTS.tsv` must give each id and that binary's verdict (`right`, `refused` or `wrong`), separated by a tab. `YARDSTICK` needs the matching `reach/` and `definition/`. These inputs are external to this folder.

```
P=PROGRAMS                                   # folders with ID.in
JULIA=julia bun record.ts OUT/rec $P
julia forms.jl $P > OUT/forms.tsv
JULIA=julia bun ask.ts VERNE OUT/rec OUT/forms.tsv RESULTS.tsv OUT
bun features.ts OUT/blocked.json --names
bun primitives.ts VERNE YARDSTICK ../table-repaired.tsv > primitives.tsv
```
