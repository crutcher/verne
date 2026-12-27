# Predictions and reasons to stop

1. Use two independent spellings of a closed tuple family. I expect Julia
   to say the types are identical but their variables differ. Test both
   directions with Base.has_typevar on the open bodies. If the variables
   always match or the closed types differ, this pair does not work.
2. Export the same calls together, including controls with a genuinely
   shared variable. I expect the exporter to keep the calls with the right
   expected answers, but the definition to answer as if all variables were
   shared. A refusal or a matching return kills this example. Look at the
   actual constants before blaming method selection.
3. Try keeping distinct variables during export. This must repair the
   crossed calls without changing identity on closed types or breaking
   the controls. Changing the program, expected answers, or definition
   would not count. Try to defeat a fix that looks only at one outer
   binder by hiding the difference inside another type.

4. The first compiled constructor check gave four true answers. Compare
   fresh processes in opposite call orders, with and without compilation.
   I expect one wrapper specialization to reuse the first answer because
   the types compare identical. If swapping the order has no effect, drop
   that explanation. Compare a direct expression and a call through a
   function. Make the same comparison under a barrier against inference.

5. Calling a function on a dynamic pair did not depend on the order.
   With literal arguments in two separate callers at top level it did.
   The two optimized bodies for samevar callers each had one constant
   return. I expect compiling just one caller with precompile before any
   calls will suffice. Try code_typed alone too. If either leaves the
   pair unchanged, it cannot serve as the cause in this experiment.
6. For each history get the actual two constant returns. Compare them to
   both images. Expect both true to pass twice on the ordinary export and
   once on the repair. Expect both false to pass zero times and once.
   Kill the comparison on different code shapes, missing bindings, calls
   that do not return, or effects in these two callers. If the images
   differ outside B and R, isolate those changes before blaming them.

7. Try a client with no field accesses. Serialization may save a back
   reference when a variable is shared. Expect the byte lengths of (A,A)
   and (A,B) to differ even when the tuples compare identical. Then ask
   whether compiling two wrappers conflates the results. Equal lengths
   kill the first claim. Stable correct lengths in the wrappers kill
   the second. The byte format itself need not be canonical.

8. Try removing call history. At a branch on an unknown Bool, inference
   may merge A and B. If optimized code still uses the input to choose
   the right answer, drop this explanation. Check both inputs, both
   branch orders and a different variable name. Check a library caller
   that measures bytes without using a field.

9. Make the Boolean branch the main test. I expect the emitted
   unconditional true to agree with the stock image for every input,
   but only on true with the repaired image. Expect the one-statement
   replacement returning the argument to agree on both inputs of the
   repaired image. Require return to a common caller with no other
   changes. A lost effect or a mismatch on either input kills that claim.

10. Remove all but the two calls to branch. Give B its own variable in
    one program and make B an alias of A in another. Use the same basename.
    I expect the stock image, recorded answers, methods and optimized
    returns to coincide, but different answers under --compile=min.
    A difference in either image or any recorded value kills this claim.
    Check comments separately. A diagnostic could still tell them apart.

11. Julia defines consistency on pairs of egal inputs. Ask infer_effects
    for the unannotated variable comparison on two UnionAlls. Expect
    consistent, despite different dynamic results. Reject the claim if
    the bit is conditional, the arguments are not egal, the world
    counter changes, or a single dynamic caller does not distinguish them.
