import { spawn } from "node:child_process";
import path from "node:path";

const cmd = process.argv[2] || "dev";
const extraArgs = process.argv.slice(3);
const needsWebpack = cmd === "dev" || cmd === "build";
const nextBin = path.resolve("node_modules/next/dist/bin/next");
const wasmDir = path.resolve("node_modules/@next/swc-wasm-nodejs");

const args = [nextBin, cmd];
if (needsWebpack && !extraArgs.includes("--webpack")) {
  args.push("--webpack");
}
args.push(...extraArgs);

const child = spawn(process.execPath, args, {
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_TEST_WASM_DIR: wasmDir,
  },
});

child.on("exit", (code) => process.exit(code ?? 0));
