# rc2 reads the callee last. Verne reports the undefined name before any argument prints (#3596, case 0015).
let h
    h((println(1); 2); x = (println(3); 4))
end
