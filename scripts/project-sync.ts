#!/usr/bin/env node
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

type Task = { id: string; title: string; body?: string; labels?: string[] };

type Config = {
  project: { owner: string; number: number };
  repo: { owner: string; name: string };
  statusField: string;
  columns: { todo: string; inProgress: string; inReview: string; ready: string; done: string };
  tasks: Task[];
  outputMapFile?: string;
};

type MapEntry = {
  issue: { id: string; number: number; url: string };
  projectItemId: string;
  title: string;
  createdAt: string;
};
type ProjectItemsMap = Record<string, MapEntry>;

const run = (cmd: string) =>
  execSync(cmd, { stdio: ["pipe", "pipe", "inherit"] }).toString().trim();

const configPath = process.argv[2];
if (!configPath) {
  console.error("Usage: node scripts/project-sync.ts <json-file>");
  process.exit(1);
}
const config: Config = JSON.parse(fs.readFileSync(path.resolve(configPath), "utf8"));

const outputMapPath = path.resolve(config.outputMapFile ?? "planning/project-items.json");
const loadMap = (): ProjectItemsMap => (fs.existsSync(outputMapPath) ? JSON.parse(fs.readFileSync(outputMapPath, "utf8")) : {});
const saveMap = (m: ProjectItemsMap) => {
  fs.mkdirSync(path.dirname(outputMapPath), { recursive: true });
  fs.writeFileSync(outputMapPath, JSON.stringify(m, null, 2) + "\n", "utf8");
};

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");

const map = loadMap();

/** Resolve repoId + projectId */
const repoId = JSON.parse(
  run(`
gh api graphql -f query='
  query($owner:String!, $name:String!) {
    repository(owner:$owner, name:$name) { id }
  }' -f owner="${config.repo.owner}" -f name="${config.repo.name}"
`)
).data.repository.id as string;

const projectId = JSON.parse(
  run(`
gh api graphql -f query='
  query($login:String!, $number:Int!) {
    user(login:$login) { projectV2(number:$number) { id } }
  }' -f login="${config.project.owner}" -F number="${config.project.number}"
`)
).data.user.projectV2.id as string;

/** Resolve Status field + option IDs */
const fields = JSON.parse(
  run(`
gh api graphql -f query='
  query($projectId:ID!) {
    node(id:$projectId) {
      ... on ProjectV2 {
        fields(first:50) {
          nodes {
            ... on ProjectV2SingleSelectField {
              id
              name
              options { id name }
            }
          }
        }
      }
    }
  }' -f projectId="${projectId}"
`)
).data.node.fields.nodes as any[];

const statusField = fields.find((f) => f.name === config.statusField);
if (!statusField) throw new Error(`Status field "${config.statusField}" not found`);

const optionIdByName = (name: string) => {
  const opt = statusField.options.find((o: any) => o.name === name);
  if (!opt) throw new Error(`Status option "${name}" not found`);
  return opt.id as string;
};

const TODO_ID = optionIdByName(config.columns.todo);

for (const task of config.tasks) {
  const title = `${task.id} — ${task.title}`;

  if (map[task.id]) {
    console.log(`⏭️  Skipping ${task.id} (already mapped: #${map[task.id].issue.number})`);
    continue;
  }

  console.log(`🧾 Creating Issue for ${task.id}`);

  const issue = JSON.parse(
    run(`
gh api graphql -f query='
  mutation($repoId:ID!, $title:String!, $body:String!) {
    createIssue(input:{ repositoryId:$repoId, title:$title, body:$body }) {
      issue { id number url }
    }
  }' -f repoId="${repoId}" -f title="${escape(title)}" -f body="${escape(task.body ?? "")}"
`)
  ).data.createIssue.issue;

  const issueId = issue.id as string;
  const issueNumber = issue.number as number;
  const issueUrl = issue.url as string;

  if (task.labels?.length) {
    run(`gh issue edit ${issueNumber} -R ${config.repo.owner}/${config.repo.name} ${task.labels.map((l) => `--add-label "${l}"`).join(" ")}`);
  }

  console.log(`📌 Adding Issue #${issueNumber} to Project`);

  const projectItemId = JSON.parse(
    run(`
gh api graphql -f query='
  mutation($projectId:ID!, $contentId:ID!) {
    addProjectV2ItemById(input:{ projectId:$projectId, contentId:$contentId }) {
      item { id }
    }
  }' -f projectId="${projectId}" -f contentId="${issueId}"
`)
  ).data.addProjectV2ItemById.item.id as string;

  run(`
gh api graphql -f query='
  mutation($projectId:ID!, $itemId:ID!, $fieldId:ID!, $optId:String!) {
    updateProjectV2ItemFieldValue(input:{
      projectId:$projectId, itemId:$itemId, fieldId:$fieldId,
      value:{ singleSelectOptionId:$optId }
    }) { clientMutationId }
  }' -f projectId="${projectId}" -f itemId="${projectItemId}" -f fieldId="${statusField.id}" -f optId="${TODO_ID}"
`);

  map[task.id] = {
    issue: { id: issueId, number: issueNumber, url: issueUrl },
    projectItemId,
    title,
    createdAt: new Date().toISOString(),
  };
  saveMap(map);

  console.log(`✅ ${task.id} → Issue #${issueNumber} + ProjectItem ${projectItemId} → ${config.columns.todo}`);
}

console.log(`🎉 Done. Map saved at ${outputMapPath}`);
