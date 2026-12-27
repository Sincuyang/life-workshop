// Preserve the Vite CLI, but pin managed sessions to their assigned local port.
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { port, managed } = require("./run-verified-check.cjs").browserTarget();
const args = process.argv.slice(2);
if (managed && args.some(arg => /^--(?:port|host|strictPort)(=|$)/.test(arg))) {
  throw Error("托管工作树自动使用独立地址，请直接运行 npm run dev");
}
if (managed || (process.env.LW_TEST_PORT && !args.some(a => /^--port(=|$)/.test(a)))) {
  process.argv.push("--port", String(port), "--strictPort");
}
const entry = path.join(path.dirname(require.resolve("vite/package.json")), "bin", "vite.js");
process.argv[1] = entry;
import(pathToFileURL(entry).href);
