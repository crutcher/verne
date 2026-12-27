# Before testing

Try to remove the need to predict an irreversible reply before admitting
a move. Given a pending write at the depth cap and one move left, can the
driver send the bytes right now? Conjecture that any normal acknowledgement
of a pending write consumes it without entering a new frame. Count a new
call as a depth increase even if it would return immediately.

Kill the rule with a real waiting write whose ordinary numeric reply pushes
a frame. Also try two ways of breaking the motivation. Can the move silently
use the answer for something else? Can it repeat effects already performed
while asking? Use the definition and its existing programs. Distinguish
reachable waits from arbitrary records and a quiescent wait from one with
intervening work. A bogus reply, a forged task or an injected exception
does not count as a counterexample to the first claim.
