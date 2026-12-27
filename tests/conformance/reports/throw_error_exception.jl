# `throw` of Base's own `ErrorException` (#2732): rc1 reports it by its own `showerror`, its message.
throw(ErrorException("x"))
