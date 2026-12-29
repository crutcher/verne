function f(n); x = 1; while 0 < n; x = (1664525 * x + 1013904223) & 4294967295; n = n - 1; end; x; end
