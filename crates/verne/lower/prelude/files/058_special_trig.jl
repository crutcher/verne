# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acscd(x) = rad2deg.(acsc(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acotd(x) = rad2deg.(acot(x))

#@ base/special/trig.jl:1600-1600
atand(y)    = rad2deg.(atan(y))

#@ base/special/trig.jl:1601-1601
atand(y, x) = rad2deg.(atan(y,x))

#@ base/special/trig.jl:1604-1606 made 1605 in Math
sind(x::Float16) = if isinf(x)
        throw_finite_domainerror(:sind, x)
    else
        Float16(sind(Float32(x)))
    end

#@ base/special/trig.jl:1604-1606 made 1605 in Math
cosd(x::Float16) = if isinf(x)
        throw_finite_domainerror(:cosd, x)
    else
        Float16(cosd(Float32(x)))
    end

#@ base/special/trig.jl:1604-1606 made 1605 in Math
tand(x::Float16) = if isinf(x)
        throw_finite_domainerror(:tand, x)
    else
        Float16(tand(Float32(x)))
    end

#@ base/special/trig.jl:1607-1609 made 1608 in Math
asind(x::Float16) = Float16(asind(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acosd(x::Float16) = Float16(acosd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
asecd(x::Float16) = Float16(asecd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acscd(x::Float16) = Float16(acscd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acotd(x::Float16) = Float16(acotd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
atand(x::Float16) = Float16(atand(Float32(x)))

#@ base/special/trig.jl:1610-1610
atand(y::Float16, x::Float16) = Float16(atand(Float32(y), Float32(x)))
