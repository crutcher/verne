// Use --types to specialize a generic method in a standalone image, e.g. Bool,Int.
// List the actual arguments of a Vararg method, including zero trailing arguments.
// The term reader handles both prefix and infix arithmetic in probes.
// A thrown struct without references can pass through the proof as a Val.
// Number, Real and Integer specialize to Int64 for this command.
// Vector loops accept --loop FUNCTION:LINE (matched by name and arity) and --window for a nonzero Memory offset.
// A loop head can have several checked layouts, such as an iterator pair and nothing.
// With --loop-only the caller supplies the proof up to the first visit.
// --replay Proof --bind Old=New,... checks the same proof with other module imports.
// Keep a refusal on one line. TRACE includes the normal forms and checker diagnostic.
try {
  const args = process.argv.slice(2);
  if (["--build", "--all", "--base", "--growth"].includes(args[0]!)) (await import("./workflow")).workflow(args);
  else {
    const { job, replay } = await import("./input");
    const { generate } = await import("./checker");
    if (replay) generate((await import("./replay")).build, true);
    else if (job.proof === "grow") generate((await import("./growth")).build, true);
    else if (job.proof === "pop") generate((await import("./pop")).build, true);
    else if (job.proof === "builder") generate((await import("./builder")).build, true);
    else if (job.proof === "collect") generate((await import("./range")).build, true);
    else if (job.proof === "resize") generate((await import("./resize")).build, true);
    else if (job.proof === "push") generate((await import("./push")).build, true);
    else if (job.proof === "append") generate((await import("./append")).build, true);
    else if (job.proof === "filter") generate((await import("./filter")).build, true);
    else await import("./emit");
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(process.env.TRACE ? error : message.replace(/^stops: /, "").replace(/\s+/g, " ").slice(0, 360));
  process.exitCode = 1;
}
