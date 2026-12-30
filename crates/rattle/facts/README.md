# facts: general AnTT facts that crates share

Lemmas about ℕ, its bits, lists, and binary64 floats, and a library of functional-programming structure (state
and its invariant rules, lenses, Haskell's class zoo, `Control.Monad`, Reader and Writer, containers defined by their
laws), proved once and imported by any crate that needs them. The crate has
no code: its lemmas are in `lemmas/`, which Rattle serves as `Rattle.facts.specs.Lemmas.*`.

Its FP stack follows [ADR 0007](../../../adr/0007-fp-alignment-scope/README.md): standard structures, unified locally.

**Use it when** a proof needs a fact about numbers, bits or lists that says nothing about your crate's
own types, or a spec threads state, passes a context or appends output (see `State`, `Lens`, `Control`). Search first: `bun tools/typescript/src/lemmas.ts` searches this library together with AnTT's and Rattle's, so a
fact that AnTT already has isn't added here again.

**Not for** facts about one crate's specs (limbs, tokens, trees): those stay in that crate, or in a domain
library built on this one (the limb library, #118). A fact that AnTT's `native` library should have can
start here, and be proposed upstream later.

## Using it

Depend on it in `BUILD.bazel` (`deps = ["//crates/rattle/facts", ...]`), and import by module:

```antt
from Rattle.facts.specs.Lemmas.Arith use divides-as, gcd-mod
from Rattle.facts.specs.Lemmas.Bits use count_ones-split
```

Editing a lemma's proof doesn't make the crates that import it prove theirs again: only a changed
statement does.

## Modules

**Haskell's names here.** `return`/`pure`: `ret` (State), `pure` (Zoo, `MonadCore`); `>>=`: `bind`
(State, `MonadCore`); `mapM`: `each` (State, what specs compute with) = `mapM st-core` (StateControl,
`each-is-mapM`) and its generalization to an applicative is Zoo's `traverse` (`list_traverse` with instance arguments);
`mapM_`: `each_` = `mapM_ st-core` (`each_-is-mapM_`); `>=>`: `kcomp` (Control); `foldM`, `zipWithM`, `when`, `join`, …: Control; `ExceptT e (State s)`: `St S E` (`s → (Either e a, s)`: a stop keeps the state);
`Reader`, `Writer` (as a log in a state: `MonadWriter`), `State s`: their modules (`State s` is `PlainState`); lens's `Lens`, `Optional`, `Ixed`: `Lens`, `Affine`, `Indexed`; `Ord` from `compare` alone (its minimal complete definition): `Order`'s `ord_laws`.


| Module | What it holds |
|---|---|
| `Lists` | Facts about lists; `same_by eq` (two lists the same element by element, by a comparison of the caller's) with `same_by-lengths`, `-step`, `-end` (a loop over both), `-eq` and `-refl` (from `eq`'s); `every p` (each element passes) with `every-step`, `every-end`, `-at`, `-imp`, `-both`, `-true`, `-snoc` and `-drop-false`; `same_by-flip`; `some_by p` (some element passes) (#1762); `at-drop`, `cons-of`, `rev-nonempty` (#134); `get_elem?-map` (an element of a mapped list is the element mapped; `native.List` has `length-map`, `map-take`). |
| `Arith` | Powers, the greatest common divisor, and division with remainders. |
| `Bits` | Single bits, counting ones, and logic on bits. |
| `Floats` | binary64 as RattleIeee defines it: what `odd` builds, a pattern's fields, `units`. |
| `Fuel` | Fuel stability: a fuelled recursion whose step reads only handles below its own gives one answer at any fuel above the handle. |
| `Cases` | Case splits proofs go by: `dec` for a `Bool`, `dec_opt` for an `Option`, each with its equation; `elim-some` and `elim-none`, an `elim` of an `Option` whose case is known, and `elim-some1`/`elim-none1` for one into `Type 0`; `and-l`, `and-r`, `and-both` for a `&&`. |
| `Bytes` | `same_bytes`, the crates' one equality of byte strings as a `Bool`, its law by length, and that it is equality (AnTT alone checks it). |
| `BytesLaws` | `same_bytes`' laws that need Rattle's core library: a step from `i`, the end, symmetry, transitivity. |
| `State` | State with a short circuit (`St S E A` is `S → Step E A × S`, Haskell's `ExceptT E (State S) A`: a stop keeps the state, as an imperative language keeps what ran before a throw; the file's header says why, and why the parameters come in this order): `Step`, `St`, `ret`/`bind`/`each`/`fmap`, `get`/`put`/`modify`/`throw`, the monad laws, invariants kept through `bind` and `each`, and binding through a view (`bind_view`, `each_view`) (#838). Loops over an `each`: `each_rest` with `-start`, `-step` (a stop ends the whole) and `-end`. |
| `Zoo` | Haskell's classes as records indexed by the class below: `Functor` ⊂ `Applicative` ⊂ `Monad`, each `MonadCore` all three (`core-functor`, `core-applicative`, `core-monad`); `Semigroup` ⊂ `Monoid` with the list instances; `Foldable` and `Traversable` with `Id` (#838, #864). |
| `Lens` | Lenses: a part of a state with its three laws, `compose`, `over`, `zoom`, the frame rule `keeps-zoom`, optional parts (`Affine`), and a part at each key (`Indexed`) (#838). |
| `Sequence` | Sequences by their laws: a functor naturally the same as `List`; `Traversable`, `Foldable`, length, an optional part per index and `cons`/`uncons` derived; `List`, `Rev` and `CList` (#838). |
| `Control` | Haskell's `Control.Monad` over any `MonadCore`: `join`, `void`, `liftM2`, `when`/`unless`, `kcomp` (`>=>`), `sequence`, `mapM`/`forM`, `foldM`, `zipWithM`, `replicateM`, `filterM`, with their laws (#864). |
| `StateControl` | `St S E` as a `Control` monad (`st-core`), the bridges from State's `each`/`each_` to `mapM`/`mapM_`, and `Keeps` rules for `foldM`, `zipWithM`, `when` (#864). |
| `Triple` | Triples for `St` (#1394): one, `HTriple P m Post`, whose postcondition reads the whole outcome (the step and the end state), with its rules proved once: `ht-ret`, `ht-throw`, `ht-conseq`, `ht-bind` (with `ht-bind-step`), `ht-or-pre`, `ht-carry` (the frame rule) and `ht-each` (an invariant, every result in `U`, stops in `T`, escapes in `X`). The structure is Hoare logic for exceptions with an outcome-indexed postcondition, as in Dijkstra monads (`P ⊆ wp m Post`). Postconditions: `Ends`, `Outs`, `DoneIn`, `DoneOr`, `EndIn`; `AllAt`, `Every`. Three triples are it at a shape, their rules its rules: `Triple P m Q` (done in `Q`, a stop ruled out; `triple-ret`, `triple-bind`, `triple-conseq`, `triple-each`, `triple-throw`, `triple-frame`, `triple-carry`, `triple-at`, `bind_step-done`); `TripleE X P m Q` (done in `Q` or escaped to `X`; `triplee-of`, `triplee-ret`, `triplee-escape`, `triplee-conseq`, `triplee-bind`, `triplee-carry`, `triplee-each`, …); `PTriple P I m Q` (`I` at the end either way, `Q` when done; `ptriple-ret`, `ptriple-throw`, `ptriple-bind`, `ptriple-conseq`, `ptriple-carry`, `ptriple-each` over `AllAt`). For proving that a search never gives up (#1230), and what a closing keeps of its store on every path (#1302). |
| `Reader` | The Reader monad: `ask`, `asks`, `local`, its laws by computation; lens's `magnify` (a read of the part a `Lens` sees) and `zoom-read` (a read run through `zoom` leaves the state as it was); the shape of a context passed down (reval's `RCtx`, eval's code info, the parser's `Ctx`) (#864). |
| `PlainState` | The State monad without failure (`PSt S A = S → A × S`, Haskell's `State s`): `pst-core` (its laws by computation), `get`, `gets`, `modify`; the shape of a builder threaded through a pass (#864). |
| `PlainStateControl` | `PSt S` as a `Control` monad's invariant rules (#838): `keeps-pst-pure`, `keeps-pst-gets`, `keeps-pst-modify`, `keeps-pst-bind` (transitivity alone: nothing stops) and the loops `keeps-pst-mapM`, `keeps-pst-mapM_`, `keeps-pst-foldM` over `pst-core`, with State's `Keeps`. For "every step of a builder only appends": lowering's `newvars-extends` is one `keeps-pst-mapM_`. |
| `Interning` | A store of distinct nodes as a `PSt` over it: `find_by eq`, `intern_by eq` (the first equal node's handle, or a new one at the end), `found_or_added`; `Prefix old new` (`prefix-pre`, `prefix-refl`, `prefix-trans`, `prefix-append`; read back by `prefix-at`, the same element at each old index, and `prefix-len`; `prefix-same`, a prefix as long as the list is the list), which every interning step keeps (`keeps-intern_by`), so old handles name the same nodes afterwards; `find_by-at` (what it finds is there, and equal); `find_by-step`, `-end` (a loop's walk), `-none`, `at-snoc`; `Distinct eq`, `distinct-snoc` and `keeps-distinct` (interning keeps a store distinct, for an `eq` that is reflexive and means equality). The shape of a hash-consed store of terms. |
| `Writer` | The Writer monad as a log kept in a state (mtl's `MonadWriter`), through a `Lens`: `tell_at` (any `Semigroup`; `tell_at-get`, `tell_at-tell_at`, `tell_at-list`), and for list logs `listen_at`, `censor_at` over any action `S → X × S`, with `told`, `listen_at-tell`, `censor_at-tell`; the shape of output that only grows (eval's trace) (#864). |
| `Order` | Comparison traits from one total order (#180): `OrdLaws cmp eq partial_cmp`, all six members a hand-written `Ord` owes across `PartialEq`, `Eq`, `PartialOrd` and `Ord`; `ord_laws` builds it from an `IsTotalOrder` alone, for the `eq_by` and `partial_cmp_by` read off `cmp`, and `ord_laws-matching` for an `eq` and a `partial_cmp` stated another way; `nat_ord`, `int_ord`, `nat_eqb_ord`. |
| `Mono` | Strictly increasing maps of ℕ, renamings that keep order (#3540): `StrictMono σ`; it keeps `≤` and reflects `<`, `≤` and `≡` (`mono-le`, `mono-reflect-lt`, `mono-reflect-le`, `mono-inj`), so `leb`, `ltb` and `eqb` read the same after it (`mono-leb`, `mono-ltb`, `mono-eqb`); `mono-ge` (`x ≤ σ x`); `id-mono`, `comp-mono`; `ext σ n` (`σ` up to `n`, then on by ones: `ext-below`, `ext-above`, `ext-suc`, `ext-mono`), the renaming after a version `n + 1` is appended; `TailShift n σ` (past `n`, `σ` counts on by ones: one renaming for a whole run), kept by a later newest (`tail-up`), giving each append's step (`tail-suc`), its extension past `n` is itself (`tail-ext`, `tail-ext-fn`), and any renaming's extension is one (`ext-tail`); `room-down` (room past a later version's image is room past an earlier one's). |

### `Lists`
- `replicate-snoc k x`: `replicate (k + 1) x ≡ replicate k x ++ [ x ]`. One more copy goes at the end.
- **A `Vec` used as a stack** (its end the head of a spec's reversed list, #361):
  - `snoc-rev xs x`: `reverse (xs ++ [ x ]) ≡ x ∷ reverse xs`. A push.
  - `split-last xs last`: with `x` its last, `xs ≡ take (length xs - 1) xs ++ [ x ]`. A pop, unreversed.
  - `pop-rev xs pos last`: with `xs` not empty and `x` its last, `reverse xs ≡ x ∷ reverse (take (length xs - 1) xs)`. A pop.

  A loop that pushes `none`s onto a `Vec` (a frame's undefined slots) uses `replicate-snoc`; one that
  pops a stack uses `pop-rev`. Seven crates had proved their own copies before these were shared.
- `drop-set xs i v lt`: `drop i (set xs i v) ≡ v ∷ drop (i + 1) xs`. What is left from a place just written.
- `get_or-found l i d at`: from `get_elem? l i ≡ some x`, `get_or l i d ≡ x`, whatever the default.
- **Every element, some element, and two lists element by element** (`every`, `some_by`, `same_by`;
  #1762, from `types`' `all_by`, `any_by` and `all2`, which had three copies of one lemma):
  - `every-at p xs h i x at`: the element at a place passes.
  - `every-imp p q pq xs h`: passing a test that implies `q` passes `q`; `every-both` for two tests
    that imply a third.
  - `every-true xs`, `every-snoc p xs r` (`every p (xs ++ [ r ]) ≡ (every p xs && p r)`), and
    `every-drop-false`: an element that fails at `j` fails `every p (drop j xs)`.
  - `same_by-flip`: the lists swapped and the comparison's arguments too. `same_by-lengths`, above,
    is the one for lists of different lengths.
- `at-drop l s k`: `get_elem? (drop s l) k ≡ get_elem? l (s + k)`, an element of a tail by its index in the list.
- `cons-of xs pos`: a list with `0 < length xs` is `h ∷ t`, with the equation. `rev-nonempty x xs`: `reverse (x ∷ xs)`
  is a cons too.
- **Already in the libraries, so not here:** an element at an index below the length is Rattle core's `has_some`, and
  an empty list from its length is `native.List`'s `length-eq-zero_iff`.

### `Arith`
- **Powers**
  - `square-pow b m`: `(b * b) ^ m ≡ b ^ (2 * m)`.
  - `pow-halve r b k`: `r * b ^ k ≡ (r * b ^ (k % 2)) * (b * b) ^ (k / 2)`. One step of powering by squaring: the low bit of `k` goes into `r`.
- **The greatest common divisor** (`native.Gcd`'s `gcd`)
  - `gcd-zero a`: `gcd a 0 ≡ a`.
  - `gcd-mod a b`: `gcd a b ≡ gcd b (a % b)`. Euclid's step.
- **Division and remainders**
  - `divides-as n q r d`: from `q * d + r ≡ n` and `r < d`, get `(q ≡ n / d) × (r ≡ n % d)`. A quotient and a remainder below the divisor are the division's.
  - `mod-mixed l w d p`: from `l < w` and `0 < p`, get `(l + w * d) % (w * p) ≡ l + w * (d % p)`. Cutting a number at a weight `w * p` keeps what is below `w`.
  - `mod-low x r b u`: from `b ≤ u`, get `(x + 2 ^ u * r) % 2 ^ b ≡ x % 2 ^ b`. The low bits of a number come from its part below `2 ^ u`.
- **Ratios and scaling:** two fractions `a / b` and `c / d` with `a * d ≡ c * b`, and `0 < b`, `0 < d`
  - `ratio-div`: `a / b ≡ c / d`. Equal ratios have equal quotients.
  - `ratio-rem`: `(a % b) * d ≡ (c % d) * b`. Their remainders are in the same ratio.
  - `ratio-mod-zero`: `eqb (a % b) 0 ≡ eqb (c % d) 0`. One divides evenly just when the other does.
  - `compare-ratio x y b d`: from `x * d ≡ y * b`, `x` compares with `b` as `y` with `d` (`ltb` and `eqb`).
  - `mod-scaled n k c`: `(n * c) % (k * c) ≡ (n % k) * c`, and `compare-scaled a b c`: `compare (a * c) (b * c) ≡ compare a b`, for `0 < c`.

### `Bits`
- **One bit** (`native.Bits`' `test_bit`)
  - `bit-value n i`: `n / 2 ^ i % 2 ≡ cond (test_bit n i) 1 0`. A bit as a number.
- **Counting ones** (Rattle core's `count_ones width n`, the ones below bit `width`)
  - `count_ones-same w m n`: if `m` and `n` agree on every bit below `w`, `count_ones w m ≡ count_ones w n`.
  - `count_ones-wide w j n`: from `n < 2 ^ w`, get `count_ones (w + j) n ≡ count_ones w n`. There are no ones past a number's width.
  - `count_ones-split u w x r`: from `x < 2 ^ u`, get `count_ones (u + w) (x + 2 ^ u * r) ≡ count_ones u x + count_ones w r`. Ones split at bit `u`.
  - `count_ones-le w n`: `count_ones w n ≤ w`.
- **Logic**
  - `test_bit-and_not m n k`: `test_bit (m - bit_and m n) k ≡ (test_bit m k && not (test_bit n k))`. `m - bit_and m n` keeps the bits of `m` that `n` lacks.

### `Floats`
For converting numbers to and from binary64 (RattleIeee's `Float`, with RattleSep's lemmas).
- **What `odd` builds** (a float from `q * 2 ^ k / 2 ^ l`, in lowest terms)
  - `odd-part-unique a b x y`: odd `a` and `b` with `a * 2 ^ x ≡ b * 2 ^ y` are equal, and so are `x` and `y`.
  - `odd-pos`: `odd` of a nonzero number, unfolded.
  - `odd-same d e s a i b j l`: the float depends only on the value `a * 2 ^ i`, whatever digits `d` and `e` allow.
- **Patterns and fields**
  - `of_bits-fields s x t`: a normal pattern, `sign + (x * 2 ^ 52 + t)` for a field `x` from 1 to 2046 and digits `t < 2 ^ 52`, reads as `odd 53 s (2 ^ 52 + t) (x - 1) 1074`.
  - `of_bits-normal s k m`: the same, for a 53-digit significand `m`: `sign + (k * 2 ^ 52 + m)` reads as `odd 53 s m k 1074`.
  - `of_bits-subnormal s t`: the field 0 with digits `t < 2 ^ 52`, `sign + t`, reads as `odd 53 s t 0 1074` (zero too).
  - `of_bits-units s q k`: a rounded significand `q ≤ 2 ^ 53` at `k` (its top bit set when `k > 0`), below `2 ^ 2098`, has the pattern `sign + (k * 2 ^ 52 + q)`: one formula for a subnormal, a normal value and a carry to `2 ^ 53`.
  - `of_bits-inf s`: the field all ones with no digits is `inf s`.
  - `pow-lt-index i j`: `2 ^ i < 2 ^ j` gives `i < j`.
  - `word-fields b`: a word is its sign, field and digits; `float-fields x`: a float that `fits` is what its pattern's fields spell.
- **`units`** (IEEE's `round`'s last step): `units-in` (in range it is `odd 54`) and `units-over` (past it, `inf`).

### `Fuel`
- `fuel-stable F F' R R' N s s' ag f g a h`: `F f a h ≡ F' g a h` for `h < N` and fuels `f`, `g` above `h`,
  when `F (suc f) a h ≡ R (F f) a h` and `F'`'s likewise below `N` (`Steps`), and `R` and `R'` agree at
  `h` whenever what they read agrees below `h` (`StepsAgree`). `a` is an argument that may change from
  call to call (a value); use `Unit {0}` for none. Two recursions over a store and a store that extends
  it fit, as one recursion with itself does. Users: `types`' `atoms-stab`, `by_store-ext`, `member-ext`
  (#604). A covering whose step also reads an equality of other handles (`types`' `cover-stab`) needs a
  two-level argument and doesn't fit; nor does monotonicity in fuel (`lower`'s `EvalFuel`).

### `Cases`
- `dec b : (b ≡ true) ⊎ (b ≡ false)` and `dec_opt o : ((x : A) × (o ≡ some x)) ⊎ (o ≡ none)`, for
  `elim (dec …) [ | inl yes ↦ … | inr no ↦ … ]` with the case's equation in hand (#628). The `types`,
  `ir` and `syntax` crates had written them again, `dec_opt` once for each type it split.
- `elim-some at : elim o [ | some y ↦ s y | none ↦ d ] ≡ s x`, for `at : o ≡ some x`, and `elim-none at`
  (`≡ d`, for `at : o ≡ none`): one step of a function that looks something up and branches, such as
  `types`' `atoms (suc f) L store h` at a handle that holds `n` (#712). `s` and `d` are read off the
  goal, so there is no need to write the branches, or a step lemma for each function.
- `and-l a b h`, `and-r a b h`: each half of `(a && b) ≡ true`; `and-both a b ha hb`, the `&&` from its halves (#134).
- `elim-some1 at` and `elim-none1 at`: the same for an `elim` whose branches are types (`s : A → Type 0`,
  `d : Type 0`), as a fuelled walk into `Type 0` is, such as `types`' `memG (suc f) … h` (#1761); `elim-some`'s
  result lives in `Type 0` and can't hold them. Read off the goal too, so they need a typed `let` or a
  known goal.

### `State`
- **What it is:** a spec that threads a state by hand (`let r = f s in … r.1`), with a type of its own
  for "stopped" (reval's `Flow`, `Vals`), is this monad written out. `St S E A = S → Step E A × S`; a
  `Step` is `done a` or `stop e`, and a stop passes through `bind`.
- **Combinators:** `ret`, `throw`, `get`, `put`, `modify`, `bind` (through `bind_step`, bind on an
  outcome already reached), `fmap`, `map_step` (`Step E` as a functor), `each`, which is `mapM`, and `each_`, which is `mapM_` (no list
  built; `each_-each` says it is `each` with the results dropped, and `keeps-each_` keeps invariants).
- **Laws, pointwise:** `left-id` (by `refl`), `right-id` and `assoc` (by cases on the step), with
  `-step` forms for an outcome already reached.
- **Invariants:** `Keeps R m`, for any step `m : S → X × S`: the end state is `R`-related to the start state. For `R` reflexive and
  transitive, `keeps-ret`, `keeps-throw`, `keeps-bind` and `keeps-each` prove it from the parts, so a
  spec built from these needs no invariant lemma of its own. `Pre R` bundles the two (reflexivity,
  transitivity), and `keeps-ret-pre`, `keeps-throw-pre`, `keeps-bind-pre` and `keeps-each-pre` take it
  whole (#1394); `prefix-pre` (Interning) and `same-pre` are the bundles for `Prefix` and `Same N`. `Same N` (a measure unchanged) is the
  commonest `R`, with `same-refl` and `same-trans`. A relation that changes between a `bind`'s halves: `keeps-bind-het`
  (`R1` then `R2` gives `R3`, given `R1 ⊆ R3` for a stop and `R1 ; R2 ⊆ R3`), with `keeps-bind-het-step`.
- **Through a view:** a spec whose outcome type is its own (reval's `Flow`) binds through a view
  `A → Option B` instead of converting to `Step`: `bind_view`, `cons_view` and `each_view`, with
  `keeps-bind-view` and `keeps-each-view`. They compute as the hand-written splits did, so proofs by
  `refl` keep working. A catch is a bind through another view (reval's `loop_view`). Binds through one view
  associate (`bind-view-assoc`).
- **A `Step` carrier:** `step_value` and `step_split` are `Step`'s own view and split, for a spec whose
  carrier is a `Step` (an outcome that is `Step Exception Value`, and a list of values gathered so).
- **Through a split:** a carrier with its own stops binds through `R → A ⊎ Q` (`bind_split`, with
  `keeps-split-step`). A carrier that is a `Step` with richer stops (`Step Stop A`, its cases named by
  pattern abbrevs) needs no split: it is `St` itself, and `st-core` its monad.
- **Not here:** the bridges from a crate's own carriers (`lower`'s `proofs/RevalMonad.antt`). Those
  live in that crate. #838 has the design.

### `Triple`
- **One triple underneath (#1394):** `HTriple P m Post`, from any start state in `P`, `m`'s outcome
  (its step, done or stopped, and its end state) is in `Post`. This is Hoare logic for a monad with
  exceptions, with the postcondition indexed by the outcome, as in Dijkstra monads: `P ⊆ wp m Post`,
  `wp` the predicate transformer of `ExceptT E (State S)` (ADR 0007). Its rules are proved once:
  `ht-ret`, `ht-throw`, `ht-conseq`, `ht-bind` (from a done step's `Mid` the rest, and a stop's `Mid`
  carried into `Post`; `ht-bind-step` at one step), `ht-or-pre` (a precondition `P ⊎ X`), `ht-carry`
  (the frame rule) and `ht-each` (a loop: an invariant `I`, every result in `U`, a stop in `T`, an
  escape in `X`, with `U` and `X` kept along a preorder, `Pre R`; each element may need `C`, `Every C
  xs`). The shapes of postcondition: `Ends D T` (by the step), `Outs D T X` (or an escape), `DoneIn Q`,
  `DoneOr X Q` and `EndIn I Q`, with conversions (`done-in-done`, `done-in-stop`, `done-in-ends`,
  `ends-done-in`, `end-in-ends`, `ends-end-in`). The three triples below are `HTriple` at a shape, and
  each of their rules is the `ht-` rule with `ht-conseq` around it; write a new rule for the general
  triple, not for one shape.
- **What it is:** `Triple P m Q` says that from any start state where `P` holds, `m` ends `done`, with
  a result `a` and an end state where `Q a` holds. It is total correctness: the triple proves the
  action succeeds. `Keeps` is the other half: a relation that holds on every path, a stop's included.
- **When to use it:** to prove that a search, match or check never gives up under a precondition, as a
  completeness proof needs (types' `sub_env`, #1230). For what holds whether or not an action stops, use
  `Keeps`.
- **Rules:** `triple-ret`; `triple-bind` (sequencing, the postcondition of the first the precondition
  of the rest); `triple-conseq` (strengthen the precondition, weaken the postcondition);
  `triple-each` (an invariant kept by each element's action is kept by the loop); `triple-throw` (only
  an impossible precondition); `triple-frame` (with `Keeps R m` and `R` transitive, `R s0` carries from
  start to end); `triple-carry` (with `Keeps R m` and `U` preserved along `R`, `U` carries from start
  to end beside the triple). `triple-at` gives the whole outcome at one state, and `bind_step-done` is the step a
  `bind` takes after a `done`.
- **With an escape:** `TripleE X P m Q`, from `P`, `m` ends done in `Q` or in a state `X` calls
  exceptional (a store past its handle space). Rules: `triplee-of` (from a `Triple`), `triplee-ret`,
  `triplee-escape`, `triplee-conseq`, and `triplee-bind`, which needs the rest to keep `X`
  (`EscapeKept`), with `triplee-bind-step` (and its parts `triplee-rest`, `triplee-stop`).
  `triplee-carry` is `triple-carry` with an escape, and `triplee-each` a loop over a list whose elements
  are each in `C`, with `P`, the results' `U` and `X` kept along a preorder.
- **Partial, with an end invariant:** `PTriple P I m Q`, from `P`, `m` ends in `I` whether it is done
  or stopped, and in `Q a` too when it is done with `a`. For what an action keeps of its state on every
  path together with facts of its result (types' closings keep their store well-formed and declared
  and give handles of it, #1302). Rules: `ptriple-ret`, `ptriple-throw`, `ptriple-bind` (the rest
  starts from `I` and `Q a`, with `ptriple-bind-step`), `ptriple-conseq`, `ptriple-carry` (a property a
  `Keeps` relation preserves rides along to a done end), and `ptriple-each` (each result in `U`, with
  `AllAt U`, given that `U` holds on along the `Keeps` relation).

### `Zoo`

- **What it is:** the functional-programming classes as records of operations and laws. Each class is
  indexed by the one below it (`Applicative F fu`, `Monad M fu af`), with coherence laws (`fmap-ap`,
  `ap-bind`), so Haskell's gap between `Applicative` and `Monad` can't open. `MonadCore` builds all
  three from `pure` and `bind`, every law derived (`core-functor`, `core-applicative` through the
  `rr-*` laws, `core-monad`): `st-core`, `pst-core` and `reader-core` are each a lawful functor,
  applicative and monad by these.
- **Instances:** `list-semigroup` (its `<>` is `++`, `list-<>`) and `list-monoid`; `Id` and `id-functor`,
  `id-applicative`.
- **Traversing:** `Foldable`; `Traversable T fu`, indexed by its functor, with `t-identity` and
  `fmap-traverse`; for lists, `list_traverse` (`traverse`), with `list-t-identity` and
  `list-fmap-traverse` (`fmap` is `traverse` in `Id`). `Sequence` builds its instances from these.
- **Trimmed (#864):** the classes and instances nothing used (`Category`/`Arrow`/`Kleisli`, `Valid`,
  `Option`'s instances, `Const`, `traverse_`, the rewrite rules and stream fusion) were removed; git
  history has them.
- **Friction:** a class's carrier is given explicitly; instances are opaque, so a module that needs one's
  insides cites a lemma proved beside it (`id-fmap`, `list-fmap`, `list-<>`); implicits are bound by name in clauses (`{W = W}`).

### `Lens`

- **What it is:** a `Lens S A` names a part `A` of a state `S`: `get` and `set`, with get-set, set-get
  and set-set. `compose` gives a part of a part, `over` the part changed by a function. `compose` is an
  `abbrev`, so a composed lens's `get` and `set` compute to the two lenses' in turn: a field of a part
  reads as the projections it is (`eval`'s `process_globals`, #2868).
- **The frame rule:** `zoom l m` runs an action on the part alone, and `keeps-zoom` says it keeps any
  measure of the state that setting the part doesn't change. `lower`'s reval runs builtins and global
  stores as zooms through its process (`process_lens`), so their "the locals keep their length" lemmas
  are one line each.
- **Optional parts:** `Affine S A` is at most one `A` in an `S` (an index that may be out of range):
  `preview`, and `set`, which changes nothing where nothing is, with a lens's laws weakened by that
  "if". Every lens is one (`lens-affine`).
- **`Indexed`, the weaker class:** a part at each key that may be absent (lens's `Ixed`): read or
  replace, never add or remove a key. Beyond `Affine`'s laws, a set at one key leaves every other.
  Every sequence is one (`seq-indexed`), and so is a list by
  position over native `get_elem?` and `set` (`list-indexed`): reval's locals (`local_ix`).
- **Making one:** a lens that a spec computes through is an `abbrev`.
### `Sequence`

- **What it is:** a functor `T` with `toList` and `fromList` inverse each way, and `toList` taking `fmap`
  to `map`. The rest is derived from those laws alone: `seq-traversable`, `seq-foldable`, `seq_length`,
  `seq_ix` (an index as an optional part), and `seq_cons`/`seq_uncons` with `uncons-cons` and
  `cons-uncons`.
- **Instances:** `list-sequence`, `rev-sequence` (a list kept reversed: a `Vec` used as a stack), and
  `clist-sequence` (a cons list of its own).
- **Lengths:** `ix-set-length`: a native `set` never changes a list's length.
- **An element changed:** `ix_modify f i` (the index's `over`; past the end, nothing), with `ix-modify-set`,
  `-past` and `-other`. syntax's `modify` is it (`modify-is-ix`).
- **Two lists alike:** `Forall2 R`, a recursive `Forall₂` that computes on the lists, with `forall2-refl`,
  `-len`, `-drop`, `-take` and `-set`. syntax's `Shapes` is `Forall2 SameShape`.

### `Control`

- **What it is:** Haskell's `Control.Monad`, generic over Zoo's `MonadCore`. `forever` is left out (not
  total).
- **Laws:** `join-pure`, `join-fmap-pure`; Kleisli identity and associativity (`kcomp-*`); `when-true`,
  `when-false`; `mapM-sequence`; `mapM-snoc`; `mapM_-mapM` (and State's `each_-each`, from it); `foldM-append` (a fold over `xs ++ ys` is the two folds); and, against
  plain reference functions, `filterM-pure` (`filter_b`) and `zipWithM-pure` (`zip_with`).
- **On `St` (module `StateControl`, so `Control` depends on Zoo alone):** `st-core` makes `St S E` a `MonadCore` (an `abbrev`, so the combinators compute as `St`'s
  binds), with `keeps-mapM`, `keeps-foldM`, `keeps-zipWithM` and `keeps-when`.

### `Order`

- **What it is:** Haskell's `Ord` from `compare` alone. A hand-written `Ord` in Rattle owes six ghost
  members across four traits: `Ord`'s `total`, `matches_partial_cmp` and `matches_eq`, and the `laws` of
  `PartialEq`, `Eq` and `PartialOrd`. `OrdLaws cmp eq partial_cmp` is a record of all six, one field each
  (`total`, `matches_partial_cmp`, `matches_eq`, `partial_eq_laws`, `eq_laws`, `partial_ord_laws`).
- **From one total order:** `ord_laws order : OrdLaws cmp (eq_by cmp) (partial_cmp_by cmp)`. `eq_by cmp x y`
  is `is_eq (cmp x y)` and `partial_cmp_by cmp x y` is `some (cmp x y)`, both `abbrev`, so the two
  `matches` facts hold by `refl` and the rest are core's `ties`, `of_ties` and `of_total`.
- **An `eq` stated another way:** `ord_laws-matching order mp me` takes the two `matches` facts as
  premises (`me : (x y : A) → eq x y ≡ is_eq (cmp x y)`, `mp` likewise), for an `eq` written field by
  field or with `eqb`. Core's lemmas want `eq` written as `cmp`'s; this moves the laws across.
- **Instances:** `nat_ord` (ℕ, `nat_cmp`), `int_ord` (ℤ, `int_cmp`), and `nat_eqb_ord` (ℕ with `eqb` as
  its `==`, through `ord_laws-matching`, which checks that path). An order by a key is core's
  `total_on part order`, passed to `ord_laws`.
- **The pattern, for a type `T` whose model is `M`:** `specs/Impls.antt` defines `impl-Ord-for-T-cmp`,
  then `impl-PartialEq-for-T-eq x y = order.eq_by impl-Ord-for-T-cmp x y` and
  `impl-PartialOrd-for-T-partial_cmp x y = order.partial_cmp_by impl-Ord-for-T-cmp x y`.
  `proofs/Impls.antt` states `T-ord : order.OrdLaws …` once, from `order.ord_laws` (or an instance
  above), and answers each owed member by projecting it:

  ```antt
  use Rattle.facts.specs.Lemmas.Order as order

  nat-ord : order.OrdLaws impl-Ord-for-Nat-cmp impl-PartialEq-for-Nat-eq impl-PartialOrd-for-Nat-partial_cmp
  nat-ord = order.nat_ord

  pub impl-Eq-for-Nat-laws : cmp.IsEquivalence impl-PartialEq-for-Nat-eq
  impl-Eq-for-Nat-laws = nat-ord.eq_laws
  ```

  `nat` and `bigint` are written so.
- **Why the six lines stay:** Rattle owes each member under its own name (`impl-Ord-for-T-total`), as a
  typed, opaque definition in `proofs/Impls.antt`, so that no proof picks what a contract means. A
  library can't declare another crate's owed names; what it removes is the choice of lemma for each.

### `Bytes` and `BytesLaws`
- `same_bytes a b`: whether two byte strings are the same, as a `Bool` (#811). It is lexer's `same`
  (an alias, so the crates that compare names keep their name for it), base's symbols' names, and the
  contract of eval's `define.same_handles`; before #811 each had its own copy and lemmas.
- `same_bytes-lengths`: of different lengths, they differ. `same_bytes-step a b i x y`: comparing from
  `i` is comparing the `i`th bytes, then the rest; `same_bytes-end`: past both ends, they agree. For a
  loop that compares by index.
- `same_bytes-symm`, `same_bytes-trans`: what `===` needs of it, for symbols (base's `identical`).
- `same_bytes-same a b`: strings that it finds the same are equal, `a ≡ b` (from `syntax_treeform`, whose
  parse tests compare trees by their texts).
- `Bytes` uses no core lemma, so `tools/shell/spec_check.sh` can check lexer's spec, which imports it;
  the laws that use core lemmas are in `BytesLaws`.

## How it is checked

Every lemma is proved, and the build checks each proof (`bazel build //crates/rattle/facts`). A lemma has no code
for tests or mutation runs to exercise, so a mistake shows as a statement too weak to be useful.
Before a lemma lands here, its first user has to use it. (The functional-programming modules, #838 and #864, are
library API with their laws: not every piece has a user yet.)

The laws also have cases that stay (#843), in `fixtures/`, which `bun tools/typescript/src/law_fixtures.ts
facts` checks with AnTT alone, as a presubmit stage:
- **`fixtures/accept/`:** uses that must go through, such as a composition law by `simp`, an instance found by
  search, or a fold that keeps an order.
- **`fixtures/reject/`:** false claims that must be refused, each with its error and why: a validation that
  doubles its errors, a stop that undoes the state, a lens that overwrites its neighbour. Each names its twin
  in `accept/`, mostly the same proof of the true claim, so that the refusal is about the claim.

A case can import only the modules that AnTT checks alone: not `Lists`, `Arith`, `Bits`, `Floats` or
`BytesLaws`, which use Rattle's core library or prelude. (napes wrote the cases, #1035.)

## Pitfalls

- **Two `replicate`s, two `ℕ`s.** `std.List`'s `replicate` counts with `std`'s unary `ℕ`, which isn't
  `Prim.Native.Nat`'s. Write facts against `native.List`, as the crates do.
- **The 64 is a parameter.** `mod-low` and `count_ones-split` take the word width as an argument
  (`mod-low x r b 64 …`), so they serve any width, not only limbs of 64 bits.
