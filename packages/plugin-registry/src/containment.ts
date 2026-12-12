import { realpath, stat } from "node:fs/promises";
import { sep } from "node:path";

export async function canonicalPath(path: string): Promise<string | undefined> {
  try {
    return await realpath(path);
  } catch {
    return undefined;
  }
}

export function isWithinDirectory(childReal: string, rootReal: string): boolean {
  const normalize = (value: string): string =>
    process.platform === "win32" ? value.toLowerCase() : value;
  const child = normalize(childReal);
  const root = normalize(rootReal);
  return child === root || child.startsWith(`${root}${sep}`);
}

export async function statRegularFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export async function resolveContainedRegularFile(
  containingDirReal: string,
  filePath: string,
): Promise<{ readonly realPath: string } | undefined> {
  const real = await canonicalPath(filePath);
  if (real === undefined || !isWithinDirectory(real, containingDirReal)) {
    return undefined;
  }
  return (await statRegularFile(real)) ? { realPath: real } : undefined;
}
