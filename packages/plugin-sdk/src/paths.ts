export const MAX_RELATIVE_POSIX_PATH_CODE_POINTS = 512;

const WINDOWS_INVALID_CHARACTERS = new Set([...'<>"|?*']);
const WINDOWS_RESERVED_DEVICE_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

function isControlCodePoint(code: number): boolean {
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
}

export function isSafeRelativePosixPath(value: string): boolean {
  const codePoints = [...value];
  if (codePoints.length === 0 || codePoints.length > MAX_RELATIVE_POSIX_PATH_CODE_POINTS) {
    return false;
  }
  if (value.includes("\\") || value.startsWith("/") || /^[A-Za-z]:/u.test(value)) {
    return false;
  }
  for (const char of codePoints) {
    const code = char.codePointAt(0) ?? 0;
    if (isControlCodePoint(code) || WINDOWS_INVALID_CHARACTERS.has(char) || char === ":") {
      return false;
    }
  }
  for (const segment of value.split("/")) {
    if (segment === "" || segment === "." || segment === "..") {
      return false;
    }
    if (segment.endsWith(".") || segment.endsWith(" ")) {
      return false;
    }
    const baseName = segment.split(".")[0] ?? "";
    if (WINDOWS_RESERVED_DEVICE_NAMES.has(baseName.toUpperCase())) {
      return false;
    }
  }
  return true;
}

export function isAbsolutePath(value: string): boolean {
  if (value === "") {
    return false;
  }
  if (/^\\\\[^\\/]+[\\/][^\\/]+/u.test(value)) {
    return true;
  }
  if (/^[A-Za-z]:[\\/]/u.test(value)) {
    return true;
  }
  return value.startsWith("/");
}

export function hasEntrypointExtension(value: string): boolean {
  return value.endsWith(".js") || value.endsWith(".mjs") || value.endsWith(".cjs");
}

export function hasConfigurationSchemaExtension(value: string): boolean {
  return value.endsWith(".json");
}
