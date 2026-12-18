#!/usr/bin/env node
import { execSync } from "child_process";

const run = (cmd: string) =>
  execSync(cmd, { stdio: ["pipe", "pipe", "inherit"] }).toString().trim();

const [taskId, ...slugParts] = process.argv.slice(2);

if (!taskId) {
  console.error("Usage: node scripts/branch-from-task.ts <WF-123> [slug]");
  process.exit(1);
}

const match = taskId.match(/^wf-(\d+)$/i);

if (!match) {
  console.error("Invalid TASK_ID format. Expected WF-123");
  process.exit(1);
}

const normalizedTaskId = `WF-${match[1]}`;

const prefix = (process.env.BRANCH_PREFIX ?? "feature").toLowerCase();
if (!["feature", "hotfix", "release"].includes(prefix)) {
  console.error('BRANCH_PREFIX must be one of: "feature", "hotfix", "release"');
  process.exit(1);
}

const slug = slugParts.join("-").toLowerCase().replace(/[^a-z0-9-]/g, "");
const branchName = slug
  ? `${prefix}/${normalizedTaskId}-${slug}`
  : `${prefix}/${normalizedTaskId}`;

run("git rev-parse --is-inside-work-tree");

const branches = run("git branch --list");
if (branches.includes(branchName)) {
  console.error(`Branch "${branchName}" already exists`);
  process.exit(1);
}

console.log(`🌱 Creating branch ${branchName}`);
run(`git checkout -b ${branchName}`);
console.log(`✅ Branch created: ${branchName}`);
console.log(`👉 Next: git push -u origin ${branchName}`);
