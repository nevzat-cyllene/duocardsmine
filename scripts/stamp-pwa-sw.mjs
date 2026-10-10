import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const build =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  `local-${Date.now()}`;

const template = readFileSync(join(root, "public/pwa-sw.template.js"), "utf8");
writeFileSync(join(root, "public/pwa-sw.js"), template.replaceAll("__BUILD_ID__", build));
console.log("[stamp-pwa-sw]", build);
