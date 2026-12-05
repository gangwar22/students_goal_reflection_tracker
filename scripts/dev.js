const { spawn } = require("child_process");
const path = require("path");

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function startService(name, cwd) {
  const child = spawn(npmCmd, ["run", "dev"], {
    cwd: path.resolve(process.cwd(), cwd),
    stdio: "inherit",
    shell: isWin,
  });

  child.on("exit", (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });

  return child;
}

console.log("Starting ReflectAI Backend (port 5000) and React Frontend (port 5173)...");
const backend = startService("backend", "backend");
const frontend = startService("frontend", "frontend");

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
