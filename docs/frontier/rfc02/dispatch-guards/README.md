# What must be checked before reusing a call?

A more general method loses to a known winner. Leaving it out preserves
that choice. The **same method** invalidates an answer of “no method”.
A shortcut that skipped selection altogether must also check installed
rivals. Looking only at omissions would let a stronger user method pass.

[Guard](src/Guard.antt) distinguishes a known loser, a winner, a tie,
a miss and an undecided comparison. [Worlds](src/Worlds.antt) allows
every outcome for unresolved rows. [Admission](src/Admission.antt)
proves both directions of the test under an independent certificate of
liveness, bindings and eligibility. It includes the losing row above.
The model assumes the inventory and classifications are trustworthy.

## What can invalidate the answer?

1. [Adding a method](cases.jl) can make a call ambiguous, then resolve
   it. Retaining the old method body is insufficient. Checking the
   array head alone misses a distinction between two element types.
2. A miss remains valid at its original world even as the latest call
   succeeds. An empty keyword list follows the positional choice.
   A supplied keyword can choose a different method.
3. [Serializing a local function](save.jl) keeps the winners for
   an integer and a string. An explicit `invoke` on their union returns
   3 before the round trip and raises a method error afterwards.
   Covering all ordinary calls can miss an invokable signature.

## Which method changed?

[Saved observations](upgrades.tsv) group 256 calls for each of three
package upgrades. For the two consecutive upgrades of one package
(b, s) and the upgrade of another (o), 34 calls changed signature
and 25 kept their signature but changed body. Among the 34, the old
signature disappeared in 27, survived with edits in six and stayed
unchanged in one. In that last case a more specific merge for matching
dictionary types won. A further 115 unchanged selections moved source
location. A location is a poor key in either direction.

The driver recounts those groups. The [Box example](cases.jl)
reproduces the bypass independently. With matching parameters the new
method wins. The same fallback still wins on different parameters
and can be invoked directly even on the matching pair.

From the repository root with Bun, set absolute paths for `JULIA`
(1.14.0-rc1), `JULIA_RC2`, `RATTLE` and `ANTT`. Run

```sh
nice -n 19 bun docs/frontier/rfc02/dispatch-guards/check.ts
```

The last test uses rc2, the other calls rc1. The three-stage addition
isolates one effect of upgrading a library. It does not replay any
external package or establish how often upgrades change dispatch.
See also [definition order](../method-order) and [lookup order](../lookup-order).
