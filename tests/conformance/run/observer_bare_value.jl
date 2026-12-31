# A file runs this expression without displaying its value (#4037).
mutable struct C
    x::Int
end
C(1)
