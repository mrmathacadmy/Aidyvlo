const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const files = [
  "app.js",
  "modules.js",
  "automation.js",
  "playwright.config.js",
  ...fs.readdirSync(path.join(root, "tests"))
    .filter(name => name.endsWith(".js"))
    .map(name => path.join("tests", name))
];

let failed = false;
for (const relative of files) {
  const result = spawnSync(process.execPath, ["--check", path.join(root, relative)], {
    encoding: "utf8"
  });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write("\n[SYNTAX ERROR] " + relative + "\n");
    process.stderr.write(result.stderr || result.stdout || "Unknown syntax error\n");
  } else {
    process.stdout.write("[OK] " + relative + "\n");
  }
}
if (failed) process.exit(1);
process.stdout.write("\nAll frontend and QA JavaScript files passed syntax checks.\n");
