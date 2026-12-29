# Base's `IOError` uncaught with a `~` in its message but another code than ENOENT (#2416): no hint.
throw(Base.IOError("write ~: broken pipe (EPIPE)", -32))
