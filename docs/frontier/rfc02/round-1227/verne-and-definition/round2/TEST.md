# Failure criteria, before running the experiment

The target is the repository's existing PushImage. Train on its one
argument, 40. Freeze a finite list of dispatch questions and their answers.
Then start the definition again with an arbitrary Int64 in place of 40.

A stop, a hidden new lookup, dependence on the unknown input during
selection, or a wrong answer kills the proposed generalization. The
positive test must check for every word, including wraparound, with
no comparison of two possible refusals. It must compare the full final
state, heap included, against the original definition as well as check
the returned word. Refuse to infer coverage from an ordinary guard that
only stops on a miss. An unseen answer must be free to vary arbitrarily.

A table that calls the original dispatcher for each hit fails as a
replacement. A table that works only on these fixed definitions does
not license changing the world or adding methods. If the full target
fails, record which part fails before trying a smaller claim.

## Stronger second test

After checking the choice table, try to remove all three fields of Judge
from the replay, including subtype checks. Compare every state, even inside
the allocation and mutation, and allow an arbitrary Judge on every miss.
A single state that depends on a missing answer kills this version. Try
the reviewer's two constructors as a separate check of the proposed key.

## Can we throw the lookup key away as well?

Try fixed answers by move number. First detect any move which needs both
a positive and a negative subtype answer. That kills the simplest format.
In that case keep the subtype keys only for such moves. If a choice needs
two different winners in a move, the script has to fail its exact history
test. Never use it outside the entry, world and budget of its proof.

## Can the shipped evaluator run just one addition?

Propose a translation using only the result on 40. Subtract 40, then
have the evaluator add that constant to the argument. A nonconstant
difference, a definition request to its host, evaluator output or a
change to its host state kills this. Both sides must succeed for every
word. Require the same evaluator proof with any foreign binding. The
source is the real exported call, even if the evaluator cannot build
a vector. This tests translation for a fresh call whose vector dies.

## Can we remove the hand-written IR?

A direct call to Base bypasses the usual lookup of +. Require one
constant piece of Julia text, passed to the actual parser and lowerer
with x bound as the input in a fresh process. If the ordinary lookup
breaks agreement or changes the process, reject this extension. Also
check the original source in the file session to measure the gap.

Finally require a real method with an Int64 signature. Check method
installation and the call through Main on a symbolic argument. The
process may now gain the declaration. No output is allowed in this
call. Check both files with exactly the same printing client too.
