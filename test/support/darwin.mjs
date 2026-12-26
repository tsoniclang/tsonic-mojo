// Run one command and its descendants as a group. The caller limits concurrent jobs.
import { execFileSync, spawn } from "node:child_process";
import { constants } from "node:os";

const [seconds, mib, command, ...args] = process.argv.slice(2);
if (![seconds, mib].every(value => Number.isSafeInteger(Number(value)) && Number(value) > 0) || !command) {
    throw new Error("Expected seconds, MiB, command and its arguments");
}

const child = spawn(command, args, { detached: true, stdio: ["inherit", "pipe", "pipe"] });
let bytes = 0, failed = false;
function end(reason, code) {
    if (failed) return;
    failed = true;
    process.exitCode = code;
    if (child.pid) {
        try {
            process.kill(-child.pid, "SIGKILL");
        } catch (error) {
            if (error.code !== "ESRCH") throw error;
        }
    }
    console.error(reason);
}

function memory() {
    try {
        const table = execFileSync("/bin/ps", ["-axo", "pgid=,rss="], { encoding: "utf8", timeout: 3000 });
        let kib = 0;
        for (const line of table.trim().split("\n")) {
            const [group, rss] = line.trim().split(/\s+/).map(Number);
            if (group === child.pid) kib += rss;
        }
        if (kib > Number(mib) * 1024) end("Resident memory exceeded " + mib + " MiB", 125);
    } catch (error) {
        end("Cannot read process group sizes. " + error.message, 125);
    }
}

function copy(source, dest) {
    source.on("data", chunk => {
        bytes += chunk.length;
        if (bytes > 2 ** 28) return end("Output exceeded 256 MiB", 125);
        if (!dest.write(chunk)) {
            source.pause();
            dest.once("drain", () => source.resume());
        }
    });
}

const deadline = setTimeout(() => end("Time exceeded " + seconds + " s", 124), Number(seconds) * 1000);
const sample = setInterval(memory, 100);
for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"]) {
    process.on(signal, () => end("Interrupted by " + signal, 128 + constants.signals[signal]));
}
copy(child.stdout, process.stdout);
copy(child.stderr, process.stderr);
child.on("error", error => end(error.message, 127));
child.on("close", (code, signal) => {
    clearInterval(sample);
    clearTimeout(deadline);
    if (!failed) process.exitCode = code ?? 128 + constants.signals[signal];
});
