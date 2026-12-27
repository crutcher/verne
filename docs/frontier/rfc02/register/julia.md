# What Julia's bugs say about our design

Every bug that we found in Julia is an issue with the label [`upstream-julia`](https://github.com/crutcher/verne/issues?q=label%3Aupstream-julia), some sixty by now. This page sorts them by the design choice that would have made them impossible, since that's the best argument for the choice, and the best list of edge cases to test it on.

| Id | Status | What went wrong in Julia | Our choice | The bugs | Fix first |
|---|---|---|---|---|---|
| L1 | holds | **What an operation touches is declared by hand, beside its code,** and the declaration was wrong. So the compiler folded a call that reads memory | A primitive is a program over [nine verbs](../definition/src/Verbs.antt#L5): what it touches is computed from it, and proved | crutcher/verne#2207 | fixed upstream on 2026-12-23; every version up to 1.14.0-rc1 has it |
| L2 | holds | **One operation has two definitions,** one for the interpreter and one in the compiler, and they differ | One definition, and each engine proves that it keeps to it | crutcher/verne#2208, crutcher/verne#2209, crutcher/verne#2210, crutcher/verne#2284, crutcher/verne#930, crutcher/verne#1042 | crutcher/verne#2208, crutcher/verne#2209 and crutcher/verne#2210 have a fix |
| L3 | holds | **"Can't tell" is read as "no",** or a search that gave up leaves a mark, so methods aren't found, run on values that they don't take, or crash | One judge with three answers; "can't tell" stops the run | crutcher/verne#1137 to crutcher/verne#1149, crutcher/verne#1188, crutcher/verne#1198, crutcher/verne#926, crutcher/verne#944, crutcher/verne#540, crutcher/verne#579, crutcher/verne#598, crutcher/verne#915 | crutcher/verne#540, crutcher/verne#579, crutcher/verne#926 and crutcher/verne#944 are fixed in our batch |
| L4 | holds | **An answer depends on history:** which method was there before, which of two equal types was made first, what an address is | The judge sees the live methods and the types themselves, and nothing else | crutcher/verne#1174, crutcher/verne#1151, crutcher/verne#1141, crutcher/verne#1142, crutcher/verne#1145, crutcher/verne#1146, crutcher/verne#2283, crutcher/verne#973 | crutcher/verne#1174, a regression in 1.12, has a fix; crutcher/verne#1151 is fixed in our batch |
| L5 | holds | **A limit poses as an exception,** and the compiler assumes that it can't happen, so `catch` misses it | A limit is the host's and no value; a program sees one only if the host throws it in | crutcher/verne#1655 | – |
| L6 | holds | **An optimizer's freedom shows in the result:** a lost sign of zero, one rounding or two | Numbers follow the definition; where Julia leaves a choice, ours is written down | crutcher/verne#2206, crutcher/verne#917, crutcher/verne#1010 | crutcher/verne#2206, new in 1.14; the cause is LLVM's |
| L7 | holds | **Inference's guess decides what a program computes,** such as the element type of an empty result | What inference may answer is a rule: any type that holds all results | crutcher/verne#1009, crutcher/verne#918, crutcher/verne#1014, crutcher/verne#1140 | fixed in our batch, but for crutcher/verne#1140 |
| L8 | holds | **Scope and capture are patched up statement by statement** while lowering | Lowering is proved, and a statement's names and lines come from it, as a table | crutcher/verne#936, crutcher/verne#937, crutcher/verne#951, crutcher/verne#968, crutcher/verne#970 | most are fixed in our batch |
| L9 | holds | **`<:` has no meaning beside it,** so nothing objects when it contradicts `isa`, or when a type is rewritten into one that means something else | The judge's yes is a claim about values, so a single value refutes it | crutcher/verne#2234, crutcher/verne#2235, crutcher/verne#2236, crutcher/verne#1150, crutcher/verne#2285, crutcher/verne#1485 | crutcher/verne#2234 (the same as crutcher/verne#1138) and crutcher/verne#2236 have a fix; crutcher/verne#2235 and crutcher/verne#1150 are fixed in our batch |

## Bug by bug, strictly

Ten of them were taken apart on 2026-12-25: does the choice rule the bug out, or does it only make it easier to see? **Two of the ten are in our own definition too.**

| Bug | What our choice does to it |
|---|---|
| crutcher/verne#2207 | **Ruled out:** a splat's reads are computed from its definition, so nobody can leave them out. |
| crutcher/verne#2208 | **Ruled out for the answer:** the definition has one builtin, and an engine that returned from this call would fail its proof. |
| crutcher/verne#2209 | **Ruled out,** for the same reason: there is one meaning of "defined without an import", and folding has to be proved against it. |
| crutcher/verne#2210 | **Not ruled out.** The two sides agree on the answer, and one waits forever for a flag. A proof that says "if it finishes, it's right" accepts that; only a proof that the wait ends would not. |
| crutcher/verne#2234 | **Ruled out as a wrong yes:** a yes is proved to hold for values. Our `types` has no `Vararg` with a variable count yet, so this hasn't been tested on it. |
| crutcher/verne#2235 | **Ruled out as a wrong yes,** for the same reason. |
| crutcher/verne#2236 | **Not ruled out: we have it too.** `normalize_g` in `crates/verne/types` is proved to follow Julia's rule, and the rule is wrong: it gives `AbstractVector{Tuple{T1, T1} where T1<:Integer}`, as 1.14.0-rc1 does. Its test, `may_substitute`, also lets an upper bound into another variable's lower bound, where it takes values away (read, not run). A proof that normalizing keeps a type's values (crutcher/verne#1371) can't succeed until the rule changes. |
| crutcher/verne#1174 | **Half ruled out.** The order is computed from the signatures, so none is copied. But `wins` in `crates/verne/dispatch/specs/Lib.antt` makes a method beat the replaced ones as well, so one of those can still make a call ambiguous (read, not run). |
| crutcher/verne#1150 | **Ruled out:** a match needs a value for each parameter, within its bounds, and here there is none. |
| crutcher/verne#1151 | **Ruled out if a cache is proved to answer as the judge does:** the definition takes the parameters from the call's own types, and no earlier call is among them. |

**How to find more of them.** Call the same thing twice, once at run time and once compiled with constant arguments, and compare. For 138 primitives that takes 21 seconds, and found the known ones and one more crash. The step up, from primitives to what people write around them, found the worst one in an afternoon (L1). The next step was every function of `Base` and `Core` that inference calls foldable, on arguments that can change: 52,318 such calls gave no wrong answer beyond that one, once it was fixed.
