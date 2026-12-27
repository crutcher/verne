# When to stop

Can Julia's existing tests tell a maintainer exactly which rounding choices to require in the library? Freeze a hostile panel of ten concrete Float64 assertions before executing them. A fresh reader selects them from the reference tests, without seeing the pitch or answers. Exclude the previous polynomial example and the sinpi and cospi family. Keep the comparison, including its tolerance. No replacement after selection.

Apply all three gates from the first report. Drop this route to choosing library edits if any gate fails.

1. Fewer than five of the ten have a checked answer covering all modeled choices. Count unsupported export, a missing result, a proof limit and an unhandled branch as unknown. Print the number with no choices separately.
2. No test isolates an actionable choice. Require a passing and failing evaluation of the same assertion, with a specific call whose rounding can decide it. Give the two witnesses and a sufficient restriction. Distinguish what a model permits from what a compiler actually does.
3. A reference result lies outside the checked set under the same assumptions. Track any other profile separately. An unexplained discrepancy blocks a portability claim.

Use the quiet single-thread definition, direct Float64 muladd calls only. Never count the exporter's stored answer as a proof. No changing the pass condition after seeing results. A second experiment can explain a failure but cannot rescue this score.
