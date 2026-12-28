# 0012: An external standard is modeled from the standard; Julia's library and its bindings are implementations of it that may diverge

- **Status:** Accepted, 2026-12-28
- **Decided by:** the maintainer, on 2026-12-28:

  > "Some library problems are Julia implementations of external specs. In those situations, we
  > shouldn't attempt to construct a model of those specs through induction through the Julia
  > implementation and tests, but refer to the specs directly, and then model the Julia libs and
  > external bindings as a potentially divergent implementation of those specs"

  The first message read "didn't"; the maintainer corrected it to "shouldn't" in the next. Follow-ups
  named the two worked examples below ("For instance, Date"; "Regex is another example") and the
  structure section: "We can model this kind of library as an impedence matching domain coupling, and
  seek categories, monads, and embedding functors to shape our understanding of them. We can use these
  descriptions even outside the proof code where they help high level reasoning".
- **Survey:** #3493 lists the areas this applies to, with what each was modeled from so far.

## Context

Much of Julia's library implements a standard that Julia doesn't define: IEEE 754 arithmetic and the
accuracy of its elementary functions, Unicode and UTF-8, PCRE2's regular expressions, `printf`'s
formats, the Gregorian calendar and ISO 8601, GMP's and MPFR's arithmetic, SHA, Base64, TOML, POSIX
calls, and published random number generators.

Verne has often specified these the way it specifies the rest of Julia: by what the reference Julia
does. Its Unicode tables are generated from Julia's utf8proc, its UTF-8 decoder is "as Julia decodes
them", and RFC 09's regex spec was grown until it agreed with rc1 on 123,000 cases. That works while
Julia is right, and it has three costs:

- **A model induced from an implementation inherits its bugs, with no record.** PCRE2 10.50, which
  1.14.0-rc2 links, gives answers its own documentation contradicts (#3243, #3325, #3326, #3476). A
  spec grown to agree with rc1 would state them as the meaning of a regular expression.
- **The spec can be checked only against Julia's code.** A reviewer can't hold it to the standard,
  and a version bump can't tell a change of the standard from a change of Julia.
- **The standard's own test suites go unused**, because the spec doesn't speak the standard's terms:
  Unicode's NormalizationTest.txt, NIST's vectors, toml-test, PCRE2's test data.

Some work already goes the other way. #3157 proves Julia's `exp` within 0.54 of the last place of eˣ,
defined as Σ xᵏ/k! over the reals, not as another program. `base`'s `shortest` is defined as the
shortest decimal in the float's rounding interval, then checked against Julia's Ryu. `bigint`'s
contracts are ℤ's functions, and `bigfloat`'s are MPFR's documented rounding.

## Decision

Where a Julia library implements an external standard, Verne models it in three layers.

1. **The spec model,** built from the standard: its text, at a named version, cited by section. It is
   not induced from Julia's code, its tests or its outputs. Where the standard leaves a choice to the
   implementation (a limit, an implementation-defined result, a form it allows but doesn't require),
   the model names the choice as a parameter rather than fixing it.
2. **Implementations of it.** Julia's library (at the reference version, ADR 0008), each external
   binding it goes through (libpcre2, utf8proc, GMP, MPFR, libm, libc), and Verne's own code are each
   modeled as an implementation of the spec model: its values for the model's parameters, and its
   divergences from the model.
3. **Divergence records.** Every difference between an implementation and the model is recorded, with
   the implementation and its version, a minimal reproduction, the standard's section, what Verne
   does, and one class:
   - **choice:** the standard allows it, and the implementation picks (Julia's PCRE2 flags; year 0);
   - **extension:** outside the standard, the implementation's own (DateFormat's pattern language);
   - **restriction:** the implementation refuses what the standard allows (ISO week dates in
     `Date(::String)`);
   - **bug:** the implementation contradicts the standard (PCRE2's repeat optimization, #3243). It is
     an issue labelled `upstream-julia`, which cites the standard's section and names the project it
     belongs to (Julia, or a library Julia ships).

   The records live beside the model, in a `DIVERGENCES.md` in its crate, one row each.

**What Verne prints doesn't change.** Verne refines the reference Julia (ADR 0008), so by default it
reproduces Julia's divergences, bugs included; the record makes the copy explicit. A bug may be fixed
instead only as ADR 0001 allows, and then its case cites the record. This decision changes what
Verne's specs are made from, not what Verne prints.

**Where spec models live.** One home per standard, which its implementations depend on and never
the other way round. A model's crate is named for the standard, not for Julia's module (ISO 8601's
model, not Dates').
- A standard that is mathematics (IEEE 754's arithmetic, real functions and their error bounds,
  MPFR's correct rounding, GMP's integer functions) goes in [`crates/math`](../../crates/math/README.md),
  whose rule (no Julia specifics) already fits. A small model may be a lemmas folder, as
  [`crates/math/nat/lemmas/Ieee.antt`](../../crates/math/nat/lemmas/Ieee.antt) is for IEEE rounding.
- Any other standard gets a crate in a new group, `standards`, between `math` and `util`, under
  `math`'s rule plus one: every definition cites the standard. The group, its README and its rule in
  [`tools/typescript/src/group_check.ts`](../../tools/typescript/src/group_check.ts) are added with
  its first crate.

**How a model cites the standard.** The crate's README names the standard, its exact version
(ISO 8601-1:2019; Unicode 18.0.0; PCRE2 10.50's pcre2pattern(3); RFC 4648; FIPS 180-4), and where
its text was read. Each definition cites a section, as Verne's transcriptions of Julia cite file and
line. A new version of the standard is a new version of the model, with a list of what moved.

**How proofs are stated.** Verne's implementation is proved against the spec model plus the
reference Julia's recorded divergences: the spec, except where a record says otherwise, and there as
the record says. Each divergence a proof needs is a named definition in the model's crate, so the
proof cites it and can't hide it. Where Verne copies Julia's algorithm bit for bit (ADR 0008's rule
4, ADR 0009's observable algorithms), the copy is still an implementation, and its theorem is against
the model. #3157 is the pattern: Julia's `exp` as it is compiled, proved within a bound of the real
eˣ.

**How tests split.** Two kinds, kept apart:
- **Conformance vectors** from the standard's own suites where they exist, run against the model and
  each implementation. An implementation's failures must each match a record; a failure with no record
  is a finding (the model is wrong, or a divergence is unrecorded). The suites are data under the
  repo's generated-files rules, with their source and version.
- **Julia-agreement tests** (difftests, conformance programs and Julia's own tests, as now), which hold
  Verne to the reference Julia, divergences included.

### Structure: the library as a domain coupling

Such a library couples two domains: the standard's, and Julia's values. The mismatch between them,
the "impedance", is where divergence lives. Verne describes the coupling in the terms of category
theory and functional programming:

- **Two categories and an embedding.** The standard's domain (its objects and the operations between
  them), Julia's (its types and methods), and a functor that embeds Julia's values into the
  standard's domain: Rata Die into the calendar, a `Float64` into ℝ, a `String` into byte sequences.
  An operation is faithful where its square with the embedding commutes.
- **Effects as monads.** Parse failure is `Either` (`Except`); matching with ordered alternatives is
  the list monad of successes (backtracking); a generator's draws are `State`; a fixed precision or
  mode is a `Reader`; output is a `Writer`.
- **Round-trips as laws.** Text forms are prisms (`parse ∘ format = just`), or partial isomorphisms
  where both directions are partial; a normalization is idempotent.
- **A divergence is a law that fails** on a stated subdomain, or a naturality square that doesn't
  commute there. Where a square commutes only up to a bound (an elementary function, within so many
  ULPs), the record states the bound.

These descriptions are welcome outside proof code: in ADRs, design docs, surveys and planning,
wherever they help reasoning at a high level. Proofs use them where they fit, under
[ADR 0007](../0007-fp-alignment-scope/README.md) and the classes of
[`crates/rattle/facts`](../../crates/rattle/facts/README.md) (State, Lens, Reader, Writer, Control). A
structure no proof uses is not built as machinery (ADR 0007's rule); it can still be named in text.

### Worked example: Dates

- **The standard:** the proleptic Gregorian calendar and ISO 8601-1:2019: calendar, ordinal and week
  dates, times, basic and extended formats, expanded years. For `now` and `unix2datetime`, POSIX's
  time: seconds since the epoch, with no leap seconds.
- **The model:** a crate `iso8601` in `standards`. Day counting on the proleptic calendar (the
  leap-year rule, days in each month), the week date (week 1 holds the year's first Thursday), the
  ordinal date, and the grammar of ISO's text forms, each cited by section.
- **The coupling.** Days form a ℤ-torsor: `Date - Date` is a `Day`, and `Date + Day` is a `Date`.
  Rata Die, Julia's count with `Date(1,1,1)` as day 1, is the embedding, an isomorphism of torsors
  once the origin is fixed. Periods are not instants: `Month` addition clamps at a month's end, so it
  is not a group action (`(d + Month(1)) + Month(1)` is not `d + Month(2)` from 31 January), a known
  shape to record. ISO text is a prism: `parse ∘ format = just`, with parse failure in `Either`.
- **Julia's Dates as an implementation.** Its `week` and `dayofweek` are ISO's (rc2:
  `week(Date(2021,1,1)) == 53`). Its divergences on rc2, to be recorded and classed:
  - year 0 and negative years (`Date(0,1,1)` prints `0000-01-01`, `Date(-1,1,1)` prints
    `-0001-01-01`): ISO's astronomical numbering, allowed by agreement in the expanded representation;
  - a five-digit year prints without the `+` that ISO's expanded representation requires
    (`12345-01-01`): the format square fails above year 9999;
  - no leap seconds: `DateTime(2016,12,31,23,59,60)` throws, where ISO allows second 60;
  - `Date(::String)` and `DateTime(::String)` read one ISO form only. Week dates (`2020-W01-1`),
    ordinal dates (`2020-032`), a `Z` suffix, a comma decimal sign and a fourth fraction digit
    throw, and the basic form is read as a year: `Date("20200101") == Date(20200101,1,1)`;
  - `DateTime("2020-01-01T24:00:00")` is the next day's midnight, as ISO 8601:2004 allows;
  - DateFormat's pattern language is Julia's own: an extension, specified by Julia's docs and source.
- **Where it sits in Verne's plan.** `using Dates` (#2677, T3) holds back 2,722 of Julia's own Dates
  test programs, behind `using` (#2354) and stdlib loading (#2720, #3023). Dates' source is still
  loaded as Julia's (ADR 0009); its claims, when they come, are against the `iso8601` model and
  Dates' records.

### Worked example: Regex

- **The standard:** PCRE2's documented pattern syntax and matching semantics (pcre2pattern(3),
  pcre2matching(3), pcre2unicode(3), and pcre2api(3)'s options), at the version rc2 links: PCRE2
  10.50 (`pcre2_config`, 2026-12-28). Its options are the model's parameters: UTF and UCP mode,
  `MATCH_INVALID_UTF`, `ALT_BSUX`, and the match, depth and heap limits.
- **The model:** a crate `pcre2` in `standards`: a fuelled backtracking matcher, each construct
  defined from PCRE2's documentation. Exceeding the match limit is an outcome of the model, in
  `Except`, not a behaviour copied from a run.
- **The coupling.** Regular expressions form a Kleene algebra (a semiring with star), and the map to
  languages is a homomorphism on the regular subset: no backreferences, lookaround, atomic or
  possessive groups, or conditionals, which leave regularity. Matching with captures is a monad of
  matches, the list monad of successes, in which `|` is ordered choice: `a|b` and `b|a` match the same
  strings in the regular subset, and can capture differently anywhere. The model states the subset on
  which each law holds.
- **The implementations.** libpcre2 10.50 as Julia's build has it, its JIT included; Julia's `Regex`,
  `match`, `eachmatch`, `occursin` and `replace` over it; and Verne's matcher. Julia's flag defaults
  (`UTF | MATCH_INVALID_UTF | ALT_BSUX | UCP`) and the `a` flag, which drops UTF and UCP, are
  choices; `RegexMatch` and `SubstitutionString` are extensions. The bugs found so far are PCRE2's own
  (#3243, #3325, #3326, #3476) or the wrapper's (#3041).
- **#924's open call.** ADR 0009 left the regex subset under research on #924. This decision frames
  it: the subset's spec is a model of PCRE2's documented semantics first, then libpcre2 with Julia's
  wrapper is an implementation of it, with records. RFC 09's spec and its agreement with rc1 are
  evidence for the model, not its source: each of its "four PCRE2 rules" is found in PCRE2's
  documentation or recorded as a divergence. What stays open on #924 is whether and when to build the
  matcher, not how to specify it.

## Relations to other decisions

- **ADR 0002 (prove to a proxy at the boundary).** Where the world at a boundary implements an
  external standard (POSIX for files and the clock), the proxy's spec is that standard's model,
  restricted to what Verne needs, and the host's tests include the standard's vectors where it has
  them.
- **ADR 0008 (fidelity).** Unchanged: Verne refines the reference Julia. This decision adds that
  Julia's behaviour at an external standard is itself classed against the standard. Two Julia
  profiles that differ inside a standard's allowance (a 1-ULP `sinh` between builds) differ by a
  choice, if the bound holds for both.
- **ADR 0009 (the foreign surface).** The ledger's `crate` status (GMP, MPFR, utf8proc) means a spec
  model plus an implementation crate. [`crates/util/unicode`](../../crates/util/unicode/README.md)
  stays the one home of the Unicode tables Verne uses, still generated from the reference Julia's
  utf8proc, because they are what Julia does; the Unicode model is built from the UCD at the version
  utf8proc names, and the tables' differences from it become records. Algorithms ported verbatim
  (Ryu, Xoshiro256++) stay verbatim, and gain their theorem against the model.
- **ADR 0001 (fix proven Julia bugs).** A divergence classed as a bug, contradicting a published
  standard cited by section, is the kind of evidence ADR 0001 asks for. Fixing it is still ADR 0001's
  call, case by case, and copying stays the default.

## Consequences

- New work in any area of the survey (#3493) starts with the spec model and its citations, before
  Julia-agreement tests.
- Work modeled from Julia's implementation is reframed in the survey's order, not all at once. A
  reframe adds the model and the records, restates the implementation's contract against them, and
  keeps the Julia-agreement tests.
- The README's list of potential Julia bugs gains the bugs found this way, including those of
  libraries Julia ships.
- Surveys and design docs for these areas give the coupling's shape (embedding, effects, laws), as
  #3493 does.
