# `throw` of Base's own `DomainError` (#2953): its own report, `DomainError with VAL:` and the message.
println(DomainError(3, "bad").val)
throw(DomainError(-2, "no good"))
