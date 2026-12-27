# Can a real library call remember an earlier dispatch?

**Prediction before running.** Try to break the assumption that the latest
method table and the concrete arguments determine one answer in Julia
1.14.0-rc2. Look for three matching methods. The old winner A beats B.
B beats the incoming C. A fails to beat C. Predict an old answer after
a prior call, an ambiguity on a cold call.

## What kills the claim

Require the same final definitions, declaration order, concrete arguments
and world of observation. Use fresh single-threaded processes. Vary only
the prior lookup. Demand a real Julia library or test method in the path
and an ordinary call alongside any reflection answers. Check method
identity, world age and competing hits. If the difference disappears
under those controls, the proposed witness fails. If every real candidate
tried gives the same answer, report that. A trace with different final
tables says nothing. A genuine difference refutes a table-only model of
both executions. It does not by itself identify a faulty runtime branch.
