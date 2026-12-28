// The native tests and the header model are independent checks.
import {cpSync} from "node:fs";
import {check, julia, project, scratch} from "../check-experiment";
project("own",scratch,{});
cpSync(import.meta.dir + "/src", scratch + "/src", {recursive:true});
julia(scratch, import.meta.dir + "/cases.jl");
check(scratch);
