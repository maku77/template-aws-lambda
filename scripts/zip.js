// Creates function.zip for Lambda deployment, replacing npm-pack-zip
// (unmaintained since 2022, and the source of the vulnerable transitive
// dependencies flagged by Dependabot).
//
// The archive contains the compiled output (build/), package.json, and the
// production dependencies from node_modules. Which packages count as
// production is taken from package-lock.json (entries without "dev": true),
// so devDependencies such as archiver itself are excluded.
const fs = require("fs");
const path = require("path");
const { ZipArchive } = require("archiver");

const root = path.join(__dirname, "..");
const outputPath = path.join(root, "function.zip");

if (!fs.existsSync(path.join(root, "build"))) {
  console.error("build/ not found. Run `npm run build` first.");
  process.exit(1);
}

const lock = JSON.parse(
  fs.readFileSync(path.join(root, "package-lock.json"), "utf8")
);
const productionPackages = Object.entries(lock.packages || {})
  .filter(([name, info]) => name.startsWith("node_modules/") && !info.dev)
  .map(([name]) => name);

const output = fs.createWriteStream(outputPath);
const archive = new ZipArchive({ zlib: { level: 9 } });

output.on("close", () => {
  console.log(`function.zip created (${archive.pointer()} bytes)`);
});
archive.on("warning", (err) => {
  if (err.code !== "ENOENT") throw err;
  console.warn(err.message);
});
archive.on("error", (err) => {
  throw err;
});

archive.pipe(output);
archive.directory(path.join(root, "build"), "build");
archive.file(path.join(root, "package.json"), { name: "package.json" });
for (const pkg of productionPackages) {
  const dir = path.join(root, pkg);
  if (fs.existsSync(dir)) {
    archive.directory(dir, pkg);
  }
}
archive.finalize();
