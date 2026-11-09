import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

/** Execute the actual production modules, with explicit boundary mocks only. */
export function moduleLoader(mocks = {}) {
  const cache = new Map();
  function load(file) {
    file = path.resolve(file);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const native = createRequire(file);
    const require = (name) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name.startsWith("@/") || name.startsWith(".")) {
        const base = name.startsWith("@/") ? path.resolve(name.slice(2)) : path.resolve(path.dirname(file), name);
        const target = [base, base + ".ts", base + ".tsx", path.join(base, "index.ts")].find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
        if (target && /\.tsx?$/.test(target)) return load(target);
      }
      return native(name);
    };
    const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    new Function("require", "module", "exports", "__filename", "__dirname", compiled)(require, module, module.exports, file, path.dirname(file));
    return module.exports;
  }
  return load;
}
