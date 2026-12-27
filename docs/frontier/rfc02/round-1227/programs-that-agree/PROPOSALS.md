# Issues to file, best first

Julia paths refer to the installed 1.14.0-rc1 `share/julia` and its source
tree’s `doc/src`. [One replay](./round3/README.md) covers all the runs.

## 1. Even an empty StringView can fail to supply the empty product

```julia
s = StringView(0x01:0x00)
one(s)
prod(typeof(s)[])
```

*Ran.* Run the last two lines separately. Both throw on rc2. The explicit
`prod(typeof(s)[]; init="")` works. Versions 1.10.11 and 1.13.5
lack StringView.

*Read.* `one` promises a multiplicative identity, with the same type if
possible (`base/number.jl:368–385`). Julia accepts a one-based byte
vector here. Its test even uses a range (`test/strings/stringview.jl:45–50`).
Yet `base/strings/stringview.jl:97–102` tries to call the backing type with
no arguments. UnitRange and SubArray lack that constructor.

*Guess.* Start with the two calls above plus a nonempty range and a view.
Return the existing typed identity where available and allow `""` as a
fallback for `one`. Keep the stricter question of what `oneunit` must
return separate. Close when both products agree and the left and right
identity laws pass across the backings. Check the failing constructor
directly so a broad exception handler cannot hide other errors.

## 2. Some reversed strings contain a character with no original index

```julia
s = "\xa5\xc3"
s[reverseind(s,1)] == reverse(s)[1]
```

*Ran.* False on all three releases. Neither input character is “å”.
*Read.* The equation in `base/strings/basic.jl:724–728` has no exception.
The longest-prefix rule in `manual/strings.md:410–424` explains the result.

*Guess.* Start by guaranteeing the equation for valid UTF-8. Document
how to preserve malformed characters with `Iterators.reverse`. Keep one
malformed success and the failure above in the tests. Close when the two
docstrings, including `base/strings/stringview.jl:32–43`, and the tests
agree on the domain. Widen that domain only with evidence for the decoder.

## 3. Decide what filtering a malformed string preserves

```julia
q = filter(!isvalid, "\xc3x\xa5")
(q, filter(!isvalid, q))
```

*Ran.* This gives `("å", "")` on all three releases. On rc1 the lazy
operation preserved the selected characters on every attaching byte pair.
*Read.* The implementation copies the selected bytes together
(`base/strings/substring.jl:309–320`). The generic contract speaks of
elements (`base/array.jl:3019–3022`). The manual warns about concatenating
malformed strings but leaves this choice implicit (`manual/strings.md:482–508`).

*Guess.* First put the eager result beside
`collect(Iterators.filter(!isvalid, "\xc3x\xa5"))` in the string manual.
Close when the contract names the preserved quantity and a regression
test checks both answers. This is a clarification request.

## 4. Generate tests for the pairs of values a result type cannot hold

*Proved.* [The decoder model](./round3/src/Lib.antt) constructs a
representative for every legal tag sequence. *Ran.* Its table predicted
404 failures on the longer draw. We still supply the projection and
choose the consumer by hand.

*Guess.* Start with one other representation. For views, project each
result to its keys, the values in iteration order and the declared key
type. Ask which consumers must translate keys when the origin changes.
Compare each answer with a fresh run on the translated input. Drop the
projection if it cannot predict held-out differences more precisely
than checking ordinary value equality.

## 5. Tell archive readers which checker attempt counts

*Ran.* In `corrected/said`, 272 of 273 ids with a `.not` file also have
a `.json` answer. Only C105 has just the attempt record. C099 has both.
The replay’s `archive` option counts names without changing the archive.

*Read.* The yardstick README, lines 15–19, describes two alternatives.
The actual sorter gives the answer priority
(`3933e3bbf:docs/frontier/rfc02/yardstick/yardstick.py:517–523`).
I found no evidence of a wrong official count.

*Guess.* Document that priority in the archive and ship one status per
id alongside the attempt history. Test a reader on C099 and C105.
Close when a fresh reader can recover the same 1,163 answer files and
one id with only an attempt record without inferring status from timestamps.
