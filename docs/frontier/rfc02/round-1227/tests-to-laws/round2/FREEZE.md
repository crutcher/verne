# Protocol before drawing

This is a blind test of a rule on a bounded library panel. No Julia
implementation, docstring or test for the draw was consulted this round.
The frame is a hand-built list of public names with safe finite input
recipes. It is influenced by prior knowledge, including the first round.
Exclude gcd, lcm, the two power functions and the earlier string-view
cases. Do not infer a rate for the library at large.

Draw functions before opening sources. In each stratum in run.ts, sort by
SHA-256 of the previous hand-in's full commit ID, a slash and the name.
Take the first ceiling of three quarters. Small strata are censuses.
Keep the draw even if a proposed rule, a call signature or a seed turns
out to be useless. No replacement. Each name has a candidate deciding
value or a two-input and longer form. A decision may determine only a
projection, such as emptiness or the last absolute path component.
The reduction and map profiles insert into the data, keeping callbacks
and options fixed. The position includes both ends. Only direct calls
test dispatch on an extra positional argument.

Each recipe supplies two finite alternatives per seed. Evaluate both.
When exactly one throws, keep that pair. If both throw, use the first
return in that function and recipe as control for each, reporting reuse.
If no control exists, keep the throwing rows visible as unmatched.
If neither throws, log the pair outside the experiment. Run the same
deciders in the same positions for both arms. Test each unique throwing
seed once per recipe. A control may differ in value and type. Count both
expected answers missed and new exceptions as leads. Inspect all leads,
including a control that returns a wrong value.

Score a point only for a concrete contradiction of a sentence in the
rc1 manual or docstring, on legal inputs. Missing methods, ambiguous
duplicate fields, malformed inputs, unspecified overflow and a partial
callback reached before any promised short circuit do not earn points
on their own. Require an explicit evaluation guarantee when suppressing
an exception would require one. A mathematical unconditional answer on
valid data is also a promise. Count each broken promise once per arm,
merging repetitions across seeds, positions, representations and shared
manual rules. A promise can score in both. No credit for a bare suspicion.

Prediction before the run: many exceptions will persist, but at most
two distinct promises will fail. The idea ends if the throwing arm
does not strictly beat the control. The proof question is separate:
try a non-arithmetic law that survives the observations, preferably a
selector on every triple of optional machine words. Failure to export
or a premise on the payload means this proof attempt stays open.
