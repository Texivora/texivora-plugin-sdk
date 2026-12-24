import { z } from 'zod';

const packagePath =
  /^(?:\.\/|@[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*\/|[a-z0-9][\w.-]*\/)(?:\w[\w.-]*\/)*\w[\w.-]*$/i;

/**
 * Where a file is, as an import specifier: `./icons.json` in the plugin's own
 * package, or `@scope/package/icons.json` in one it depends on. Parent
 * directories, absolute paths and web addresses are refused.
 */
export function packageFile(extension: RegExp) {
  return z.string().max(200).regex(packagePath).regex(extension);
}
