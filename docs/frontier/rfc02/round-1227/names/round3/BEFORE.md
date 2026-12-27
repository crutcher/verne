# Predictions before the checks

1. Each recursive target has a finite witness in the event prefix. Delete
   each active place as we descend. A target with no such witness or a
   branch that can expand the same place twice would kill this measure.
2. After filtering empty declarations, combining offers should be
   associative, with (x y) x = x y. Test this with the exact first
   representative and source. Failure would kill the algebraic shortcut.
3. A completed visit covers a later visit in the same or a weaker mode.
   Compare exact Found and the source on success against every old search
   that finished. Include partial images, cycles, aliases and unequal
   representations of equal constants. A single disagreement kills it.
4. The new answer should retain the first binder in changed and the
   incomplete-image notice in lost. It should reach the original Source
   on the 19-relay destination before the second import. Different answers
   here, or any residual dependence on a caller's search limit, kill the
   executable version.

5. On the checked-in LengthImage, Main.length should resolve to Base
   despite the incomplete image. A fresh spelling should report a gap.
   A different binding or source, or treating that gap as a known miss,
   would refute the executable test.

6. The rows at the visited, unblocked places should suffice for exact
   reuse in another world. A changed result, even a different representative
   or a changed successful owner, with those rows equal would kill this law.
   The row includes ordered enabled edges and the local partial-image test.
7. If the order and multiplicity of enabled children alone change, the
   winner may change. Agreement, the source on success and whether the
   image is missing data should survive. A change in any of those kills
   the weaker law. An added conflict should be irreversible under adding
   still more plain offers, with all local decisions fixed.
8. Following explicit imports to repetition and using the new search for
   every value query should fix the 19-relay decision. Expect to install
   Reexporter in both editions. A rejected replacement, a wrong event or
   a change on fully searched old inputs kills the proposed rule.

9. Expect rc2's RebindingAmbiguousSource, ExportSeveralNames and
   ReimportSource to pass unchanged. In the second example observing
   between the two exports should give 1 after x alone, then ambiguity.
   Reverse the two providers and expect the same. An earlier or later
   winner or a disappearance of the clash on exporting another name would
   break this test. RebindingAmbiguousSource instead changes a local row,
   and should recover 2 for a user.

10. Count a place each time its row is expanded. The low list receives
    an entry on every expansion, even a high one. For every key its final
    count there must be at most two above the starting count. A path,
    reordering or alias giving three fresh entries would kill the bound.

11. In the saved LengthImage declarations a closed unary tuple around
    a bits type should still be bits. I expect is_bits to switch to false
    on the thousandth wrapper, and rc2 to continue reporting true. If
    rc2 refuses the tower or switches there too, or if the definition
    stops instead of returning a Boolean, withdraw the corresponding
    discrepancy. This tests the layout predicate, not a compiled program.

12. The public flags field has its own guard. Instead put 999 unary
    tuples into Wrap{T}, an immutable with field x::T. I expect Julia
    to accept this eight-byte value as a parameter of Core.TypeEq but
    the definition's apply_type row to throw TypeError. A Julia rejection,
    a stop at that row, or an accepted application refutes this witness.

13. Direct execution should check the marks before looking at a row,
    recurse only on enabled children, and need no prebuilt tree. Expect
    exactly the compiled traversal’s marks and accumulator, and the same
    bare declaration from the initial aliases. Any difference, even a
    spurious blank from an already visited sibling, defeats that interface.

14. Try shrinking the round-one binder test to two identical unary
    UnionAll expressions and a single read in each order. Expect equal
    types with distinct binders and rc2 choosing the later binder. Shared
    binders or an unchanged answer across orders kills this reduction.

15. The saved length image contains Base.+ but omits its real export.
    The old destination check might turn not_here into a conflict, even
    with the depth limit removed. Predict a completed read of 2 against
    the original image, and of Base.+ with the single verified export
    supplied. Expect rc2 to keep Base.+. Equal answers, a stop, or a
    different actual source in Julia kills that counterexample.

16. Offer a second, distinct + through P, then reimport from P. On the
    partial image A should already appear to supply P.+. I expect every
    endpoint search to avoid not_here and the client to keep P.+ = 1.
    With the one true export supplied I expect a clash, the alias to A
    to survive, and both this image and rc2 to read 2. Any incomplete
    endpoint, equal outcomes, or disagreement with rc2 defeats this
    attack on a guard that stops on not_here.

17. Expect the two ordinary endpoint traversals alone to certify the
    whole import. Preserve each local binding and compiled row seen by
    either traversal. Other changes, including arbitrary new names,
    should not affect the event or stop, even with masking or loops.
    An extra dependency of the route, loop test or masked lookup kills
    this stronger claim. For export-only completions, try collecting
    the negative questions encountered on those two traversals.

18. Assume the ordered uses, partial markers and known absences stay
    put. Allow any extra exports and local bindings in partial modules.
    Ask about missing bindings and export bits seen at those modules
    even if the answer succeeded. Expect a single question, Base.+,
    on the hidden reimport. After the export is supplied expect none.
    An unasked change which can still alter the decision, a missed
    question here, or no progress on the repaired example kills it.

19. Predict an adjacent-swap test even for two reimports. Start with
    two successful requests at fixed keys. If each destination is
    absent from the two traversals for the other request, expect both
    orders to produce the same individual writes and every subsequent
    lookup and fixed request to agree. A different event, stop or
    successful source defeats it. Try the two independent clients in
    Julia's ReimportSource. The redirection in the relay test may
    violate a simpler test that only compares destinations.

20. Move the Reexporter import from Julia's ReimportSource past the
    ImportImport client's second import. Without that first edge the
    client should reject the new source. Julia's later replacement of
    Reexporter.a by 2 should reach the client only in the original
    order, so I expect 2 versus 1. Equal answers or an aborted order
    disqualifies the example.

21. Remove both imports. Load one fresh provider of + into the
    initial Main of the saved length image, which already uses Base.
    Predict isdefined(Main, :+) returns true in the definition,
    false on Julia and false after filling Base's export bit. A
    stop or agreement on the original answers kills the reduction.

22. Run all Julia probes in the same process except for the capped
    tuple probe. Expect all the same answers as in isolation. A new
    conflict leaking out of Main, or different results from changes to
    world age, would require isolation. Finally check from scratch.
    A rejection, a hole or a timeout invalidates the reported check.

23. Review found that a baremodule client uses Core. The image has
    only part of Core, so including this edge could add a notice to
    the first destination search. Match the empty provider lists of
    the proof exactly by constructing Client and P with both module
    flags false. Expect Julia still to return 2, with an ignored
    reimport. Any change defeats the correspondence. Record the
    Base module binding from using Base as well. Repeat from scratch
    after this correction, with all the preceding checks still required.
