import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(import.meta.dirname, "..");

function resolveTypeScriptPath(path) {
  if (!extname(path)) {
    for (const extension of [".ts", ".tsx", ".js", ".mjs"]) {
      if (existsSync(`${path}${extension}`)) return `${path}${extension}`;
    }
    for (const extension of ["index.ts", "index.tsx", "index.js", "index.mjs"]) {
      if (existsSync(resolve(path, extension))) return resolve(path, extension);
    }
  }
  return path;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return {
        url: pathToFileURL(resolve(projectRoot, "tests/helpers/server-only.ts")).href,
        shortCircuit: true,
      };
    }

    if (specifier === "next/navigation") {
      return {
        url: pathToFileURL(
          resolve(projectRoot, "node_modules/next/dist/client/components/navigation.react-server.js"),
        ).href,
        shortCircuit: true,
      };
    }

    if (specifier.startsWith("@/")) {
      return {
        url: pathToFileURL(resolveTypeScriptPath(resolve(projectRoot, "src", specifier.slice(2)))).href,
        shortCircuit: true,
      };
    }

    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
      const candidate = resolveTypeScriptPath(resolve(fileURLToPath(new URL(".", context.parentURL)), specifier));
      if (candidate !== resolve(fileURLToPath(new URL(".", context.parentURL)), specifier)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }

    return nextResolve(specifier, context);
  },
});
