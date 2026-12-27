# Both arms of an ordinary recursive call. The probe is for the exporter.
down(n) = n > 0 ? down(n - 1) : n
t001() = down(3)
