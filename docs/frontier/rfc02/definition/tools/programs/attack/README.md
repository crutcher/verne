# Script and prompt regressions

These are the 128 original inputs plus H1–H3 for shutdown. Keep the
sources unchanged. The descriptions below are separate so that source
lines and prompt values stay the same. The D inputs use the yardstick's
prompt separator. Each other input runs as a script in a fresh process.

From the RFC 02 folder, with Julia and the evaluator set up as in
[evaluator](../../../../evaluator/README.md), run

```sh
bun test ./definition/tools/exporter.test.ts
MOVES=4000000 PATIENCE=4000000 bun evaluator/count.ts programs definition/tools/programs/attack --cores 2
```

The first command checks shutdown and the lost macro effects directly.
The second is a longer differential test of the whole collection.
Inspect every difference in the table. Some inputs exceed the budget
or cannot be exported. N26 exposes a numeric world in a printed error.
M07 can expose an extra world in the wrapper. A refusal is distinct
from a successful comparison.

## Calls

- C01 checks calls through combinators on a new type.
- C02 calls a function object before and after adding a method.
- C03 asks for package and Base methods on a fresh type.
- C04 adds, deletes and widens a method across worlds.

## Prompt results

- D01 reads the previous result after an error.
- D02 remembers a result of nothing.
- D03 remembers a result whose display was suppressed.
- D04 assigns ans explicitly and then evaluates another expression.
- D05 looks up ans inside a new module.
- D06 records the last expression of a compound prompt.
- D07 reads the latest result from a function.
- D08 shadows ans in a local scope.
- D09 mutates an array obtained from ans.
- D10 reads ans before the first success.
- D11 keeps a function result across a failed call.
- D12 expands a macro that reads ans.
- D13 throws an integer and then catches a different error.
- D14 writes a global ans.
- D15 reads ans through eval and include_string.

## Changing definitions

- E01 adds a missing method with eval.
- E02 generates methods in a loop.
- E03 adds a Base method through include_string.
- E04 deletes a method and checks applicability.
- E05 deletes a specialization to expose an inherited method.
- E06 uses a type defined in a newer world.
- E07 adds a zero-argument call to a callable object.
- E08 compares a direct call with invokelatest.
- E09 calls in a world saved before a definition.
- E10 uses a custom printer through three entry points.
- E11 adds an ordering for a new type.
- E12 adds conversion after failed arithmetic.
- E13 observes missing iteration through a loop.
- E14 specializes on a value parameter.
- E15 adds indexing to a vector subtype.
- E16 tests inherited scalar iteration on a number subtype.
- E17 resolves an ambiguity with a third method.
- E18 distinguishes missing and unexpected keywords.
- E19 extends a constructor.
- E20 ties a vararg length to a tuple length.
- E21 invokes less specific methods explicitly.
- E22 extends an imported method in another module.
- E23 inherits a call method from an abstract function type.
- E24 checks the failed callee and arguments for a closure.
- E25 checks both orders of a promotion rule.
- E26 asks for inherited and constructor methods.
- E27 changes dispatch through a dynamically created module.
- E28 follows failed collection operations to the missing callee.

## Method errors

- M01 checks the fields and types of a method error.
- M02 displays a missing method with one candidate.
- M03 displays a missing Base method on a new type.
- M04 captures candidate text and continues.
- M05 nests two failures and runs finally.
- M06 compares applicability and method lookup.
- M07 compares error worlds before and after adding a method.
- M08 leaves a method error uncaught.
- M09 calls a method that is too new.
- M10 observes an error through a failed task.
- M11 checks arguments after map, broadcast and reduction fail.
- M12 inspects a keyword call failure.
- M13 inspects arities and signatures on a failed callee.
- M14 displays an ambiguous call and queries its methods.
- M15 checks failed built-in and constructor arguments.
- M16 recovers from errors during a sum.

## Method lookup

- N01 lists methods after replacement.
- N02 deletes and restores a method.
- N03 filters generic and specific signatures.
- N04 queries intersections of abstract argument types.
- N05 filters methods by arity.
- N06 selects a parametric vector method.
- N07 checks reflection on an ambiguity.
- N08 asks for methods before and after an extension.
- N09 prefers a fixed signature over varargs.
- N10 requires homogeneous varargs.
- N11 shares a type parameter across a tuple and varargs.
- N12 shares the number of elements across two arguments.
- N13 invokes a different signature from a fallback.
- N14 invokes an old method object after replacement.
- N15 invokes a method with keywords.
- N16 collects a new iterator before and after adding its traits.
- N17 forwards calls through a callable wrapper.
- N18 redefines a method repeatedly inside a function.
- N19 calls a function before, during and after an extension.
- N20 defines asymmetric equality and tests membership.
- N21 dispatches on type objects and unions.
- N22 distinguishes nothing, missing and the empty tuple.
- N23 extends one of two same-named functions.
- N24 observes arguments through indirect calls.
- N25 handles missing length on two new types.
- N26 prints the world stored in an error.

## Expansion and process state

- P01 prints from a hook on ordinary return.
- P02 defines a method while expanding an imported macro.
- P03 looks up a dictionary entry written during expansion.
- P04 shares a captured array with a macro.
- P05 records the syntax of two function definitions.
- P06 changes the working directory.
- P07 calls an imported counter twice.
- S01 changes the environment.
- S02 creates a file.
- S03 grows the search path.
- S04 appends to a module's array.
- S05 embeds a shared array in generated code.
- S06 increments a module's reference cell.
- S07 increments a captured integer.
- S08 sets a task-local key.
- S09 seeds the random generator.
- S10 registers a hook while expanding code.
- S11 changes process state in ordinary statements.
- S12 observes module initialization.
- S13 changes a module with eval.
- S14 creates a module during expansion.
- S15 calls a closure with private mutable state.
- S16 installs a binding in Base.
- S17 adds a specialized method in another module.
- S18 changes a reference used by dispatch.
- S19 advances the generated-name counter.
- S20 compares hygienic and escaped assignments.
- S21 updates a dictionary through a qualified macro.
- S22 assigns a module global.
- S23 advances a typed counter twice inside one statement.
- S24 appends to a file created by a previous statement.
- S25 reads a file on either side of a change.
- S26 shares a boxed object between two methods.
- S27 changes directory after reading ans.
- S28 restores the original contents of an array.
- S29 prints during expansion of a function called twice.
- S30 reads an environment variable at two expansion sites.
- S31 installs an error hint.
- S32 shares a mutable task-local counter.
- H1 registers a hook inside another hook.
- H2 passes the failure status to a hook after an error.
- H3 runs older hooks after a newer hook throws.
