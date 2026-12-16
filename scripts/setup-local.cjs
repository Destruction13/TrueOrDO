// First run in a fresh clone. Never migrate a database provided by the caller.
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { execFileSync } = require("node:child_process");

const cwd = path.resolve(__dirname, "../server");
const envPath = path.join(cwd, ".env");
const dbPath = path.join(cwd, "prisma", "dev.db");
if (process.env.DATABASE_URL !== undefined || fs.existsSync(envPath) || fs.existsSync(dbPath)) {
  console.error("Setup requires a fresh clone without DATABASE_URL, server/.env or server/prisma/dev.db. See docs/DEVELOPER_HANDOVER.md.");
  process.exit(1);
}
const template = fs.readFileSync(path.join(cwd, ".env.example"), "utf8");
const settings = template.replace(/^SESSION_SECRET=.*$/m, "SESSION_SECRET=" + randomBytes(32).toString("hex"));
fs.writeFileSync(envPath, settings, { flag: "wx", mode: 0o600 });
// Prisma 5 on Windows can fail during migrate deploy if the file is missing.
fs.closeSync(fs.openSync(dbPath, "wx", 0o600));
const options = {
  cwd, stdio: "inherit", windowsHide: true,
  env: { ...process.env, DATABASE_URL: "file:./dev.db" },
};
execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), "migrate", "deploy"], options);
execFileSync(process.execPath, ["prisma/seed.js"], options);
console.log("Local database ready. See docs/DEVELOPER_HANDOVER.md to start the server and Vite.");
