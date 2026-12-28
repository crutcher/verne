import {julia,rc1,rc2,model} from "../check-alone";
model(import.meta.dir);
for (const bin of [rc1,rc2]) julia(import.meta.dir,"cases.jl",bin);
julia(import.meta.dir,"search.jl");
