# Sixteen scalar accumulators

Start at `openbase.PlainBits.exact`. For every length, input and choice
of binary32 or binary64, the scalar loop gives the bits of
`PlainBits.definition`. Length zero gives +0. A singleton copies the
word, preserving even a signaling NaN. For other lengths `Kind.run`
uses the reference addition, including its canonical arithmetic NaN.

* `Plain.slot` describes each initialized slot after any number of
  individual writes, even in the middle of a row. After `i` writes the
  last word in column `j` had offset `j + 16 * ((i-j-1) ÷ 16)`. Loading
  the first row seeds the slots. No zero is added.
* `Plain.full` uses four scalar passes in place, pairing column `i`
  with `i+s` at strides 8, 4, 2 and 1. The writes earlier in a pass
  cannot have touched either operand. `Plain.leaf` handles short
  blocks and the independent serial remainder. `Plain.same` lifts
  equality of addition trees through every split at any depth.
* `PlainBits.fusion` says that asking for each raw mapped word on
  demand gives exactly the answer of the definition on a collected
  list of length `n`. `Fusion.inside` shows that every index used by
  a nonempty tree is in its interval and that no pad occurs. The value
  returned by `Fusion.get` outside that list is therefore irrelevant.

The map and source are pure functions, with a fixed output precision
and the same word at an index whether fetched eagerly or on demand.
This proof concerns the scalar algorithm and reference arithmetic.
It does not certify the generated Julia code for a map or generator,
evaluation of arbitrary user code, compiler contraction of a map into
an addition, or effects of changing iteration order.
