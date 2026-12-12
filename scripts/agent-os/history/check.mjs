import { closeSync, constants, fstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import { basename, join } from "node:path";
import { previewBatch } from "./preview.mjs";

function read(directory, name, maxBytes) {
  if (typeof name !== "string" || !name || basename(name) !== name || /[\\/:]/.test(name) ||
      !constants.O_NOFOLLOW) throw new Error();
  const fd = openSync(join(directory, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const file = fstatSync(fd);
    if (!file.isFile() || file.size > maxBytes || !file.size) throw new Error();
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

try {
  const directory = realpathSync(process.argv[2]);
  const manifest = JSON.parse(read(directory, "manifest.json", 4 * 1024 ** 2).toString("utf8"));
  const report = previewBatch(manifest, doc => {
    if (!/\.(pdf|jpe?g|png|csv|xlsx)$/i.test(doc.file)) throw new Error();
    return read(directory, doc.file, 32 * 1024 ** 2);
  });
  console.log(JSON.stringify(report, null, 2));
  if (report.flagged) process.exitCode = 2;
} catch {
  console.error("Cannot check batch. Verify manifest, local originals, file types and size limits.");
  process.exitCode = 1;
}
