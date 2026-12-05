import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { includeSource, protectPrompt } from "../lib/ai/privacy.ts";
import { parseRepository } from "../lib/parser/index.ts";
import { downloadArchive } from "../lib/pipeline/github.ts";

test("protects source and metadata before model requests", () => {
  const sample = ["password=example-only", "Authorization: Bearer dummy-value", "redis://sample:fixture@localhost/db"].join("\n");
  const protectedText = protectPrompt(sample);
  for (const fixture of ["example-only", "dummy-value", "sample:fixture"]) {
    assert.equal(protectedText.includes(fixture), false);
  }
  assert.equal(protectPrompt("export function greet() {}"), "export function greet() {}");
  const original = process.env.CARTOGRAPH_AI_INCLUDE_SOURCE;
  try {
    delete process.env.CARTOGRAPH_AI_INCLUDE_SOURCE;
    assert.equal(includeSource(), false);
    process.env.CARTOGRAPH_AI_INCLUDE_SOURCE = "true";
    assert.equal(includeSource(), true);
  } finally {
    if (original === undefined) delete process.env.CARTOGRAPH_AI_INCLUDE_SOURCE;
    else process.env.CARTOGRAPH_AI_INCLUDE_SOURCE = original;
  }
});

test("a regular gzip source archive extracts its files and skips symbolic links", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "cartograph-test-"));
  try {
    const source = path.join(directory, "wrapper");
    const dest = path.join(directory, "output");
    await mkdir(source);
    await mkdir(dest);
    await writeFile(path.join(source, "file.ts"), "export {}");
    const { symlink } = await import("node:fs/promises");
    await symlink("file.ts", path.join(source, "alias.ts"));
    const archive = execFileSync("tar", ["-czf", "-", "-C", directory, "wrapper"]);
    t.mock.method(globalThis, "fetch", async () => new Response(archive));
    assert.equal(await downloadArchive({ owner: "sample", name: "project" }, "a".repeat(40), dest), archive.length);
    assert.equal(await readFile(path.join(dest, "file.ts"), "utf8"), "export {}");
    await assert.rejects(readFile(path.join(dest, "alias.ts")), { code: "ENOENT" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the parser resolves local inherited configuration and aliases inside the repository", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "cartograph-parser-"));
  try {
    await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "shared.json"), JSON.stringify({
      compilerOptions: { paths: { "@app/*": ["./src/*"] } },
    }));
    await writeFile(path.join(root, "tsconfig.json"), JSON.stringify({ extends: "./shared.json" }));
    await writeFile(path.join(root, "src", "value.ts"), "export const value = 1;");
    await writeFile(path.join(root, "main.ts"), 'import { value } from "@app/value";');
    const result = parseRepository(root);
    assert.equal(result.coverage.imports.total.internal, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a standalone analysis uses only configuration inside its project root", async () => {
  const workspace = await mkdtemp(path.join(tmpdir(), "cartograph-workspace-"));
  try {
    const project = path.join(workspace, "project");
    await mkdir(project);
    await writeFile(path.join(workspace, "shared.json"), '{"compilerOptions":{}}');
    await writeFile(path.join(project, "tsconfig.json"), '{"extends":"../shared.json"}');
    await writeFile(path.join(project, "one.ts"), 'import "./two";');
    await writeFile(path.join(project, "two.ts"), "export {};");
    const result = parseRepository(project);
    assert.equal(result.coverage.imports.total.internal, 1);
    assert.ok(result.configs[0].errors.some((error) => error.includes("shared.json")));
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});
