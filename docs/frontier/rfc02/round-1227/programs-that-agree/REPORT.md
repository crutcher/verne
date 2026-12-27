# Can renaming a local choose a different method?

**A rule can require two programs to agree before anyone knows which answer is right.** Give it a scope, a relation on results and the authority for that relation. One expected result is the simplest case.

```julia
f(x::T=1, y=(let U=1; U end)) where {T} = y
f(::Int) = 2
g(x::T=1, y=(let T=1; T end)) where {T} = y
g(::Int) = 2
println((f(), g()))
```

*Ran.* Julia 1.14.0-rc1 and rc2 both print **`(1, 2)`**. I get the same split with two functions named `f` in separate modules. Each `let`, if reached, returns its own local 1. Neither needs the outer `T`. Yet the second spelling gives the one-argument method a chance to intervene.

*Guess.* Ask whether renaming this local, without capturing anything, must preserve the result. A yes rules out `(1, 2)` **without choosing between `(1, 1)` and `(2, 2)`**. I suspect a bug. I would enter the question as open.

## How to find it

*Read.* In rc2's `share/julia/JuliaLowering/src/desugaring.jl:30–53` a comment allows a search by spelling only where a false match is safe. Lines 2659–2669 describe adding one default per call, with grouping as an optimization. Lines 2676–2695 and 2702–2714 search before resolving scope. Seeing `T` in the second default changes the next call from two arguments to one.

*Guess.* Test that safety condition. Bind the searched name locally. **Put a competing method at the argument count the other path skips.** I chose this rename and the two possible calls. The generator searches for contexts that expose the difference.

*Read.* The rc1 manual gives `let` fresh bindings and specifies most-specific dispatch (`doc/src/manual/variables-and-scoping.md:557–569,584–586`, `methods.md:135–139`). Its example uses constant defaults and a two-argument rival (`methods.md:885–911`). Under rc2's `JuliaLowering/test/`, `functions.jl:349–355` uses a real dependency, `y=T`. For `y=x`, `functions_ir.jl:611–630` expects a direct call without a rival. The book leaves intermediate dispatch open (`docs/frontier/rfc02/round-1227/programs-that-agree/given/rules_table.ts:47–60`, `all-292-verdicts.tsv:3`).

*Guess.* The comment is evidence of intent. I would not extend those examples or the comment to a binding rule about this rename. This reading is a human input to the count.

## A denominator for this family

*Proved.* [Defaults.antt](./src/Defaults.antt) gives the RFC 02 machine both lowered wrappers. Independently add `f(::Int)=2` and `f(::Int,::Int)=3`. Call with zero, one or two copies of 1. The theorem `table` checks all 2 × 4 × 3 returns. Only two of twelve contexts distinguish the paths. Calls with supplied arguments never do here.

| Added methods | `f()` fills both defaults | `f()` fills one first |
|---|---:|---:|
| Neither | 1 | 1 |
| One-argument | 1 | 2 |
| Two-argument | 3 | 3 |
| Both | 3 | 2 |

*Proved.* If each spelling keeps its path as methods are added, agreement with just the one-argument rival implies agreement **everywhere in this family** (`recover`, `suffices`). The proof runs from hand-written images to returned integers. Source lowering and printing remain outside it.

*Read.* The definition was absent here. I used local revision `3933e3bbf`, `docs/frontier/rfc02/definition/src/Run.antt:33–39`. Its host view erases normal return values (`Meaning.antt:43–57`), hence the explicit print.

*Guess.* Fix the programs, choices and questions before applying the book. A **profile** lists all results for one way of choosing. Ask for each spelling's result and whether they agree. Drop constant questions. Count two questions once if they split the original profiles into identical groups. Adding both rivals merely relabels 1 as 3 in the distinguishing test.

Filter profiles by accepted rules. A rule is **missing** when survivors disagree on a question without explicit permission. Show the two alternatives and the distinguishing program. Count a group covered only when each member is forced or its remaining variation is expressly allowed within scope. Preserve joint permissions. For example, a rule can allow both equal pairs while forbidding mixed pairs. No survivors means conflict or an inadequate model.

*Ran.* [The generator](./survey.ts) finds four profiles, one path per spelling. Of 24 result questions and twelve comparisons, 30 are constant. Six reduce to **three distinct questions**. Any two answers determine the third. With no further forwarding rule, 0/3 are forced. Require equality and 1/3 is forced. Also require 1 for the first spelling above and 3/3 are forced. These counts apply only to this family. The script does not infer rules from the ledger.

*Ran.* The generator selected the opening pair by fewest rivals. Both releases matched all 24 values and the instruction lists used in the proof. AnTT checked 33 declarations without holes, trusting cached dependencies. From `docs/frontier/rfc02/round-1227/programs-that-agree`, with the [documented mounts](./README.md), run

```sh
nice -n 19 bun survey.ts /opt/julia-1.14.0-rc{1,2}/bin/julia
```

## Where this breaks and what to do first

*Ran.* Allow a fresh choice per method table and the same command finds 16 profiles and six distinct questions. Drop purity and even the need for a rival can disappear. In `Rebind`, an earlier default reassigns a supplied argument. The rename alone changes 2 to 1 on both releases.

*Read.* Scope also matters for R102. Its example is `round(Int,1//0)` (`docs/frontier/rfc02/round-1227/programs-that-agree/given/new-bugs-between-rules.md:48–57`). The cited tests use `Integer` or `true//false` (rc2 `test/rational.jl:111–122,530–531`). The latter has its own method (`base/rational.jl:614–625`). Other tests specify different rounding modes (`test/rounding.jl:88–91`). Extending these to the exact example needs justification, even given the tension with `base/rounding.jl:331–339`.

*Guess.* A third call shape would reopen the model. A test requiring spelling-sensitive dispatch would defeat my proposed law. First add a companion to `default_skips_method` with the pair, scope, citations and one open equality check. Keep version observations separate. A refusal on either side supplies no comparison.
