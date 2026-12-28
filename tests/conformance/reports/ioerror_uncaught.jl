# Base's `IOError` uncaught (#2416): rc2's `showerror`, `IOError: ` and its message.
f() = throw(Base.IOError("write: broken pipe (EPIPE)", -32))
f()
