# Names bind the arguments even when the call reverses them.
# Lifted by: #1851
digits(; tens, ones) = 10 * tens + ones
println(digits(ones = 3, tens = 8))
