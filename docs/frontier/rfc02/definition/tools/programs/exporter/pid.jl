# Loading depends on the host process. A fresh run must write different bytes.
const host = getpid()
t017() = print(host)
