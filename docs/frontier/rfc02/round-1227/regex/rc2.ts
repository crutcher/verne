#!/usr/bin/env bun
// The yardstick chooses -O0 for exporting. Use the same -O1 profile throughout.
const julia = process.env.JULIA2 ?? process.env.HOME + "/.local/opt/julia-1.14.0-rc2/bin/julia";
const args = process.argv.slice(2).filter(a => !/^-O|^--threads|^--startup-file/.test(a));
const r = Bun.spawnSync(["timeout","265",julia,"-O1","--startup-file=no","--threads=1",...args],
  {stdin:"inherit",stdout:"inherit",stderr:"inherit",env:{...process.env,OPENBLAS_NUM_THREADS:"1", JULIA_NUM_GC_THREADS:"1"}});
process.exit(r.exitCode ?? 1);
