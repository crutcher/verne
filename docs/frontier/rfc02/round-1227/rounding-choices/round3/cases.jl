# Untouched predicate from rc1 test/numbers.jl:2998.
t001() = 0.20675883960662367^-100 == 0.20675883960662367^-100.0
# Base's own test for accepting a complex number as real (base/complex.jl:45).
accepts(a,b,c,d) = isreal(muladd(complex(a,b),complex(c,d),0.0))
t002() = accepts(-0.6,-0.8,-0.6,0.8)
