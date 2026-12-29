# NaNs compare equal under isequal.
# Lifted by: #2925
println(isequal((:a, NaN), (:a, NaN)))
