# Each Bool with matching and mismatching sizes.
t001() = length(reshape(Int[], false))
t002() = reshape([7], true)[1]
t003() = length(reshape(Int[], true))
t004() = length(reshape([1], false))
t005() = length(reshape([1, 2], true))
t006() = length(reshape([1, 2], false))
