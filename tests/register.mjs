import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const src = pathToFileURL(`${process.cwd()}/src/`);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, src).href, context);
    return next(specifier, context);
  },
});
