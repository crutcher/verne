# A name Base makes public without exporting it, read bare in Main (#3302): rc2 throws `UndefVarError`, whose
# report adds "Hint: a global variable of this name also exists in Base.", which Verne doesn't print yet
# (#2589), so the read is refused (R2518). Verne used to see Base's binding and print `(2,)`.
# Lifted by: #2589
try
    println(tail((1, 2)))
catch e
    println(e)
end
