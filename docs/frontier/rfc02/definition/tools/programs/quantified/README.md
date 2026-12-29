# Tuples and type variables

Run from the RFC 02 folder with the evaluator built and Julia 1.14.0-rc1.

```sh
bun evaluator/count.ts programs definition/tools/programs/quantified --cores 1
```

* Lower checks both directions of inclusion and a covariant tuple.
  Shared builds two chains of thirty lower bounds.
* I001 checks a repeated covariant variable in both orders. I006 and
  I014 pin an invariant parameter. I009 and I011 inspect binders in the
  intersection of singleton types, including a newly formed union.
* I012 changes the constructor. I013 conflicts at a repeated position.
  Both must stop unless the checker can establish the intersection.
* Observations counts reads of a type's name. Walking the type graph
  must use the actual fields. Calling the program's getproperty method
  here would change the count from zero.
* ObserveSet installs a membership method in setup. It must never see
  the private set used to follow a variable's bounds.
