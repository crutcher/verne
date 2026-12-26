# A destructured parameter (#2079) given a number, which iterates once: a BoundsError.
f((a, b)) = a
f(1)
