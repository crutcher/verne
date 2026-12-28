# A typed literal whose element doesn't fit (#2061): rc2's `setindex!` converts it, and `convert` throws
# `InexactError`.
x = UInt8[1, 300]
