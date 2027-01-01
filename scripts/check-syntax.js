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

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const frontendSources = ["app.js", "modules.js", "automation.js"].map(file =>
  fs.readFileSync(path.join(root, file), "utf8")
);
const unsafePatterns = [
  ["document.write", /document\s*\.\s*write\s*\(/],
  ["innerHTML assignment", /\.innerHTML\s*=/],
  ["outerHTML assignment", /\.outerHTML\s*=/],
  ["insertAdjacentHTML", /\.insertAdjacentHTML\s*\(/]
];
for (const [label, pattern] of unsafePatterns) {
  const found = pattern.test(html) || frontendSources.some(source => pattern.test(source));
  if (found) {
    failed = true;
    process.stderr.write("[FAIL] Unsafe DOM sink found: " + label + "\n");
  } else {
    process.stdout.write("[OK] No " + label + " in page bootstrap or main frontend files (including automation.js).\n");
  }
}

if (failed) process.exit(1);
process.stdout.write("\nAll frontend and QA JavaScript files passed syntax checks.\n");
