// Block the CLI at page-sized writes. Read its CPU clock and memory while it sleeps.
// Linux charges a task's running time in schedstat when the scheduler switches it out.
import { closeSync, constants, openSync, readFileSync, readSync, readdirSync, unlinkSync, writeSync } from "node:fs";
import { join } from "node:path";

const { O_WRONLY, O_RDWR, O_NONBLOCK } = constants;
const page = Buffer.alloc(4096, "z");
export const mark = 'print("z" ^ 4096)';
const read = (path: string) => readFileSync(path, "utf8");
const load = () => Number(read("/proc/loadavg").split(" ")[0]);
function snapshot(root: string, tasks: string[]) {
  const status = read(root + "/status");
  const cpu = tasks.reduce((sum, task) => sum + Number(read(task + "/schedstat").split(" ")[0]), 0);
  return {
    ms: cpu / 1e6,
    rss: Number(read(root + "/smaps_rollup").match(/^Rss:\s+(\d+)/m)![1]),
    peak: Number(status.match(/^VmHWM:\s+(\d+)/m)![1]),
    load: load(),
  };
}

export async function measure(binary: string, path: string, stages: string[], expected?: string) {
  const fifo = join(process.env.EVAL_WORK!, "markers-" + process.pid);
  if (Bun.spawnSync(["mkfifo", fifo]).exitCode !== 0) throw Error("Cannot create " + fifo);
  const fd = openSync(fifo, O_RDWR | O_NONBLOCK);
  const out = openSync(fifo, O_WRONLY);
  unlinkSync(fifo);
  let pages = 0;
  try {
    while (writeSync(fd, page) === page.length) pages++;
  } catch (e: any) {
    if (e.code !== "EAGAIN" || !pages) throw e;
  }
  const startLoad = load();
  const child = Bun.spawn([binary, path], { stdout: out, stderr: "inherit" });
  closeSync(out);
  const root = "/proc/" + child.pid;
  const data: Record<string, ReturnType<typeof snapshot>> = {};
  const buf = Buffer.alloc(page.length);
  const drain = () => {
    if (readSync(fd, buf) !== page.length || !buf.equals(page)) throw Error("Invalid marker");
  };
  try {
    for (const [i, label] of stages.entries()) {
      const start = performance.now();
      while (true) {
        await Bun.sleep(performance.now() - start > 50 ? 10 : 1);
        if (child.exitCode !== null || child.signalCode) throw Error("Early exit at " + label);
        if (performance.now() - start > 180000) throw Error("Timeout at " + label);
        const tasks = readdirSync(root + "/task").map(t => root + "/task/" + t);
        if (!tasks.some(t => read(t + "/wchan").includes("pipe_write"))) continue;
        // The previous marker must have completed before we sample the next one.
        if (Number(read(root + "/io").match(/^wchar:\s+(\d+)/m)![1]) !== i * page.length) continue;
        data[label] = snapshot(root, tasks);
        // In a parse-only run stop at the first marker, before the library can run.
        if (expected === undefined) return { startLoad, data };
        drain();
        break;
      }
    }
    // Release another page for the final answer after the last full-page marker.
    if (pages < 2) throw Error("Need a pipe of at least two pages");
    drain();
    if (await child.exited !== 0) throw Error("CLI failed");
    for (let i = 0; i < pages - 1; i++) drain();
    const answer = buf.toString("utf8", 0, readSync(fd, buf));
    if (answer !== expected) throw Error("Unexpected answer " + JSON.stringify(answer));
    return { startLoad, data };
  } finally {
    if (child.exitCode === null && !child.signalCode) child.kill("SIGKILL");
    closeSync(fd);
    await child.exited;
  }
}
