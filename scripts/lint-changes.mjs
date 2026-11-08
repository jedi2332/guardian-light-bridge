import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ESLint } from "eslint";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const base = git("merge-base", process.env.LINT_BASE_REF || "origin/main", "HEAD").trim();
const files = git("diff", "--name-only", "--diff-filter=ACMR", "-z", base, "--")
  .split("\0")
  .filter((file) => /\.(?:[cm]?js|[jt]sx?)$/.test(file));
const eslint = new ESLint();
let failures = 0;
let historicalErrors = 0;

for (const file of files) {
  const diff = git("diff", "--no-ext-diff", "--no-color", "--unified=0", base, "--", file);
  const ranges = [...diff.matchAll(/^@@ .* \+(\d+)(?:,(\d+))? @@/gm)]
    .map((match) => ({ start: Number(match[1]), count: Number(match[2] ?? 1) }))
    .filter(({ count }) => count > 0);
  const [result] = await eslint.lintText(readFileSync(file, "utf8"), { filePath: file });
  for (const message of result.messages) {
    if (message.severity !== 2) continue;
    const touched =
      message.fatal ||
      !message.line ||
      ranges.some(
        ({ start, count }) =>
          message.line <= start + count - 1 && (message.endLine ?? message.line) >= start,
      );
    if (touched) {
      failures++;
      console.error(
        `${file}:${message.line ?? 1}:${message.column ?? 1} ${message.ruleId ?? "parse"}: ${message.message}`,
      );
    } else {
      historicalErrors++;
    }
  }
}

console.log(
  `Lint checked ${files.length} changed files: ${failures} errors on changed lines; ${historicalErrors} existing errors outside this change.`,
);
process.exitCode = failures ? 1 : 0;
