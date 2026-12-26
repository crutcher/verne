# Empty, last store, back edge. Also capture the bounds failure at a
# hypothetical loop head. No real fill! input takes the last path.
t001() = length(fill!(Int[], 4))
t002() = fill!([7], 0)[1]
t003() = fill!([1, 2, 3], -2)[3]
t004() = setindex!(Int[], 1, 1)[1]
