import "./sites-env.mjs";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const cli = new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url);
const envFile = fileURLToPath(new URL("../.dev.vars", import.meta.url));
const args = [
  fileURLToPath(cli), "dev",
  "--config", "dist/server/wrangler.json",
  "--env-file", envFile,
  "--local", "--persist-to", ".wrangler/state",
  "--ip", "127.0.0.1", "--inspector-port", "0",
];
const child = spawn(process.execPath, args, { stdio: "inherit" });
child.on("error", error => { console.error(error.message); process.exitCode = 1; });
child.on("exit", code => { process.exitCode = code ?? 1; });
