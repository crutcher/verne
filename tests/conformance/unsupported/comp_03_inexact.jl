# An unfiltered fractional result raises InexactError during collection.
# Also needs typed vector storage and try/catch.
# Lifted by: #2070
try
    Int[x * x for x in (1.0, 1.5)]
catch err
    println(typeof(err))
end
