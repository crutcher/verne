# Directed questions

Use the [driver](../check.sh) from the [main page](../). Compare
`old.tsv`, `new.tsv` and `wider.tsv` with the three `results.tsv` files
in the printed folder. Pair numbers start at one in `base/second.tsv` and
base/fresh.tsv. Read ab as the first method below the second and ba
as the reverse. A parenthesized entry lists arguments to pass, so
`(0)` means pass one zero. See ../base/README.md for the limits on
what the check establishes.

## How the 39 earlier gaps closed

The generated old/changes.tsv compares one switch at a time with
the baseline, then all recipe classes, all rule switches and both.
The first eleven rows below partition the 36 closed by that last
trial. The last three need the wider search or proof generator.
The groups describe sufficient changes on these examples.

| Change | Count | Questions |
|---|---:|---|
| Empty containers and zero-argument constructors | 8 | 4ab, 12ab, 27ba, 33ba, 62ba, 79ba, 94ba, 120ba |
| One-argument constructors | 9 | 3ab, 5ba, 8ab, 13ba, 14ba, 21ab, 25ba, 26ba, 42ba |
| Objects denoting types | 7 | 20ab, 37ab, 37ba, 50ab, 50ba, 61ba, 93ba |
| Recipes taking several arguments | 2 | 92ba, 114ba |
| Type plus another recipe | 2 | 6ab, 6ba |
| Local lengths inside tuples | 2 | 29ab, 29ba |
| Choose a rank for each union alternative | 1 | 44ab |
| Distribute a binder over invariant alternatives | 2 | 44ba, 75ba |
| Check a fixed atomic parameter against its upper union | 1 | 109ba |
| Carry a shared rank through the tail | 1 | 92ab |
| New list value and ordinary use of its pinned parameter | 1 | 35ab |
| Change two columns of a candidate together | 1 | 35ba |
| Match a type object by its outer constructor and check a one-element count | 1 | 47ba |
| Split the type test while retaining the pointer parameter and count | 1 | 47ab |

For 35ba the list element type must match the second argument. Pair
a list of linked list items with an actual item. In 47ba the array
test is outside the memory family while the pointer and dimension
tuple still fit the wider signature. The original generic never executes.
The generated module Old.antt contains old44ab, old92ab and old47ab.
These are the three new positive proofs. Use old/symbols.tsv to read
the codes. The other 36 rows are calls.

## What closed the 26 fresh gaps?

[new.tsv](new.tsv) keeps the first score. It covers 25 of 40 questions
chosen by argument count and 49 of 60 chosen for overlap. Nine gaps
come from Base and seventeen from libraries. [wider.tsv](wider.tsv)
answers the same questions after inspecting the failures. Only 25ab,
41ab and 44ab needed proofs of inclusion.

| Sufficient change | Count | Questions |
|---|---:|---|
| More values alone | 15 | 4ab, 5ab, 5ba, 6ab, 6ba, 7ba, 20ab, 27ba, 28ba, 30ab, 30ba, 32ba, 33ab, 47ba, 48ba |
| Matching alone | 4 | 25ba, 29ba, 34ab, 41ba |
| Both together | 4 | 28ab, 44ba, 49ab, 49ba |
| Proof generation | 3 | 25ab, 41ab, 44ab |

The driver compares the input signatures byte for byte. It runs each
change alone and both together. [causes.ts](../base/causes.ts) checks
that every proposed call from the separate runs also occurs in the
combined run. That run replays them in both orders. It checks that no
earlier answer changed. See [causes.tsv](causes.tsv) for each result.

* [Eighteen expressions](../base/wider.txt) supply the missing values.
  They include a file descriptor, a command, random samplers, a range
  and several views and adjoints of sparse arrays.
* [Matching](../base/witness.ts) tries one concrete type across a lone
  variable tail (25ba). It gives each alternative in a union a fresh
  copy of the current choices and keeps the successful one's choices
  for later positions (29ba, 34ab, 41ba, 28ab and both directions of 49).
  It also recognises literal ASCII letters and digits of type Char (44ba).
  This is a search for examples. A failed search leaves a question open.
* [The proof generator](../base/positive.ts) chooses Int64 for an empty
  tail in `vect()` (25ab). In `_A_mul_Bt_or_Bc!` it identifies local
  variables by depth and uses the parent Function of the type of
  `identity` (41ab). In `Dates.format` it recognises the parameter
  of `DatePart{'e'}` (44ab). Read the terms in `src/Wider.antt` with
  `wider/symbols.tsv` from the run.
