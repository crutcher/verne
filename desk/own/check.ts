// Check a terms module in a fresh copy of the fixed libraries.
import {stage} from "../../docs/frontier/rfc02/one-evaluator/print"
const r=Bun.spawnSync([process.env.ANTT!, "check", "-j", "1", "--process-memory", "2GiB", "src/"+process.argv[2]+".antt"],
    {cwd:["Cache","Kinds"].includes(process.argv[2])?stage().machine:stage().terms,stderr:"inherit",stdout:"inherit"})
process.exit(r.exitCode??1)
