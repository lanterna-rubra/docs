---
title: Recipes in TypeScript
description: Recipes with logic to copy, from parsing a file to building on another recipe and calling a service of yours.
sidebar:
  order: 3
---

Write a recipe in TypeScript when the rule needs logic: parsing a file, comparing values,
looking at several files, asking another system. These are complete recipes, each with what
it shows.

For how the SDK works, see [Write a recipe in TypeScript](../../guides/typescript-recipes/).
For every field and context method, see
[Recipe manifest and context API](../../reference/recipe/).

## Required sections in the README

Which headings are required is a **parameter**, so one recipe serves teams with different
conventions. The recipe **depends on** `docs.readme-exists`, the recipe `readme-exists` of
the package `@lanterna-rubra/recipes-docs`: there is no point reporting missing sections in a
README that does not exist.

```ts title="recipes/readme-has-sections/recipe.ts"
import { defineRecipe, fail, pass, z } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "readme-has-sections",
  version: "1.0.0",
  title: "README has the required sections",
  description:
    "A README that always has the same sections lets people find how to run a service, and who owns it, without reading all of it.",
  severity: "low",
  category: "documentation",

  // Evaluated only when docs.readme-exists passed; reported as "blocked" otherwise.
  dependsOn: ["docs.readme-exists"],

  // Every parameter needs a default: the recipe must be able to run unconfigured.
  params: z.object({
    sections: z.array(z.string()).default(["Getting started", "Ownership"]),
  }),

  async check(ctx) {
    const headings = (await ctx.files.read("README.md"))
      .split("\n")
      .filter((line) => /^#{1,6}\s/.test(line))
      .map((line) => line.replace(/^#+\s*/, "").trim().toLowerCase());

    const missing = ctx.params.sections.filter((section) => !headings.includes(section.toLowerCase()));
    if (missing.length === 0) return pass();

    return fail({
      message: `README.md is missing ${missing.length === 1 ? "the section" : "the sections"}: ${missing.join(", ")}`,
      evidence: missing.map((section) => ({ path: "README.md", detail: `no "${section}" heading` })),
    });
  },
});
```

The test supplies the dependency's result instead of running that recipe:

```ts title="recipes/readme-has-sections/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";
import recipe from "./recipe.ts";

const readmeExists = { "docs.readme-exists": { status: "pass" as const } };

testRecipe(recipe, {
  "passes when every section is there": {
    files: { "README.md": "# svc\n\n## Getting started\n\n…\n\n## Ownership\n\n…\n" },
    deps: readmeExists,
    expect: "pass",
  },
  "names the missing sections": {
    files: { "README.md": "# svc\n\n## Getting started\n" },
    deps: readmeExists,
    expect: "fail",
    message: "README.md is missing the section: Ownership",
  },
  "the sections are a parameter": {
    files: { "README.md": "# svc\n\n## Runbook\n" },
    deps: readmeExists,
    params: { sections: ["Runbook"] },
    expect: "pass",
  },
  "is blocked without a README": {
    files: {},
    deps: { "docs.readme-exists": { status: "fail" } },
    expect: "blocked",
  },
});
```

## A default owner in CODEOWNERS

This recipe reads what its dependency found. `ownership.codeowners-exists` passes its result
the path where it found the file, and `ctx.dep` hands it over. The SDK's CODEOWNERS parser
does the reading.

```ts title="recipes/codeowners-has-default-owner/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";
import { parseCodeowners } from "@lanterna-rubra/sdk/parsers";

export default defineRecipe({
  id: "codeowners-has-default-owner",
  version: "1.0.0",
  title: "CODEOWNERS has a default owner",
  description:
    "A `*` rule gives every file an owner. Without it, files that match no other rule have no reviewer, " +
    "and new directories are unowned until somebody remembers to add them.",
  severity: "medium",
  category: "ownership",

  dependsOn: ["ownership.codeowners-exists"],

  async check(ctx) {
    // The dependency hands over where it found the file.
    const { path } = ctx.dep<{ path: string }>("ownership.codeowners-exists").data;
    const { entries } = parseCodeowners(await ctx.files.read(path));

    // Later rules win in CODEOWNERS, so the last `*` rule is the one in effect.
    const fallback = entries.filter((entry) => entry.pattern === "*").at(-1);
    if (fallback && fallback.owners.length > 0) return pass();

    return fail({
      message: fallback
        ? `${path} has a "*" rule, but it names no owner.`
        : `${path} has no "*" rule, so files that match no other rule have no owner. Add "* @your-org/your-team" as the first line.`,
      evidence: [{ path, line: fallback?.line, detail: fallback ? "the * rule has no owners" : "no * rule" }],
    });
  },
});
```

In the test, `deps` gives the dependency's status and its `data`:

```ts title="recipes/codeowners-has-default-owner/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";
import recipe from "./recipe.ts";

const found = (path: string) => ({ "ownership.codeowners-exists": { status: "pass" as const, data: { path } } });

testRecipe(recipe, {
  "passes with a default owner": {
    files: { ".github/CODEOWNERS": "*       @acme/platform\n/docs/  @acme/writers\n" },
    deps: found(".github/CODEOWNERS"),
    expect: "pass",
  },
  "fails when the default rule names nobody": {
    files: { CODEOWNERS: "* @acme/platform\n*\n" },
    deps: found("CODEOWNERS"),
    expect: "fail",
    message: 'CODEOWNERS has a "*" rule, but it names no owner.',
    evidence: [{ path: "CODEOWNERS", line: 2 }],
  },
  "is blocked when there is no CODEOWNERS file": {
    files: { "README.md": "# x" },
    deps: { "ownership.codeowners-exists": { status: "fail" } },
    expect: "blocked",
  },
});
```

## Every Dockerfile pins its base image

`appliesTo` with globs makes a repository without any Dockerfile "not applicable". The check
reads each one and returns evidence with a path and a line, which the web UI and the pull
request show to the owner.

```ts title="recipes/dockerfile-pins-base-image/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

/** The image a `FROM` line builds on, or undefined when the line is not a `FROM`. */
export function baseImage(line: string): string | undefined {
  const match = /^\s*FROM\s+(?:--\S+\s+)*(\S+)/i.exec(line);
  return match?.[1];
}

/** Pinned means a digest, or a tag other than `latest`. */
export function isPinned(image: string): boolean {
  if (image.includes("@sha256:")) return true;
  const tag = /:([^/:]+)$/.exec(image)?.[1];
  return tag !== undefined && tag !== "latest";
}

export default defineRecipe({
  id: "dockerfile-pins-base-image",
  version: "1.0.0",
  title: "Dockerfiles pin their base image",
  description:
    "A base image without a tag, or tagged `latest`, changes underneath the build without a commit: " +
    "the same source can produce a different image tomorrow, and a broken upstream release breaks every build at once.",
  severity: "medium",
  category: "supply-chain",

  // Repositories without a Dockerfile are not applicable, rather than passing.
  appliesTo: { fileExists: ["Dockerfile", "**/Dockerfile"] },

  async check(ctx) {
    const evidence: Array<{ path: string; line: number; detail: string }> = [];

    for (const path of await ctx.files.glob(["Dockerfile", "**/Dockerfile"])) {
      const stages = new Set<string>();
      const lines = (await ctx.files.read(path)).split("\n");
      lines.forEach((line, index) => {
        const image = baseImage(line);
        if (image === undefined) return;
        const stage = /\sAS\s+(\S+)\s*$/i.exec(line)?.[1];
        if (stage) stages.add(stage.toLowerCase());
        // `scratch`, an earlier build stage and a build argument are not images to pin here.
        if (image === "scratch" || stages.has(image.toLowerCase()) || image.includes("$")) return;
        if (!isPinned(image)) evidence.push({ path, line: index + 1, detail: `${image} is not pinned to a version` });
      });
    }

    if (evidence.length === 0) return pass();
    return fail({
      message: `${evidence.length} base image${evidence.length === 1 ? " is" : "s are"} not pinned to a version. Use a specific tag (node:22.11-slim) or a digest.`,
      evidence,
    });
  },
});
```

The helpers are exported so that the test file can test them directly as well, with
`bun:test`.

## A check with a fix

`fix` records changes and returns the title and body of the pull request. It writes nothing
itself: the engine applies the changes to a copy, runs the check again, and keeps the fix
only if the check now passes.

```ts title="recipes/nvmrc-exists/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "nvmrc-exists",
  version: "1.0.0",
  title: "Node projects pin their Node version",
  description: "An .nvmrc makes every developer and every CI job use the same Node.js version.",
  severity: "medium",
  appliesTo: { fileExists: "package.json" },

  async check(ctx) {
    return (await ctx.files.exists(".nvmrc")) ? pass() : fail({ message: "No .nvmrc found." });
  },

  async fix(ctx, result) {
    // `result` is what check() returned: its message, evidence and data.
    ctx.changes.write(".nvmrc", "22\n");
    return { title: "Pin the Node.js version", body: `${result.message}\n\nThis adds an \`.nvmrc\` for Node.js 22.` };
  },
});
```

```ts title="recipes/nvmrc-exists/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";
import recipe from "./recipe.ts";

testRecipe(recipe, {
  "passes when pinned": { files: { "package.json": "{}", ".nvmrc": "22\n" }, expect: "pass" },
  "fails when not, and the fix pins it": {
    files: { "package.json": "{}" },
    expect: "fail",
    message: "No .nvmrc found.",
    fix: { files: { ".nvmrc": "22\n" } },
  },
  "does not apply outside Node projects": { files: { "go.mod": "module x" }, expect: "not_applicable" },
});
```

## A check that asks another system

A recipe that calls a service declares three things: the `external` input, the hosts in
`network`, and a `ttl` that says how long a result stays valid. `ctx.http.fetch` reaches only
the declared hosts.

```ts title="recipes/service-registered/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "service-registered",
  version: "1.0.0",
  title: "The repository is registered in the service catalog",
  description: "On-call and ownership are looked up in the service catalog; a repository missing from it has neither.",
  severity: "medium",
  inputs: ["external"],
  network: ["catalog.example.com"],
  ttl: "12h",

  async check(ctx) {
    const response = await ctx.http.fetch(`https://catalog.example.com/api/services/${ctx.repo.name}`);
    return response.status === 200 ? pass() : fail({ message: `The service catalog has no entry named ${ctx.repo.name}` });
  },
});
```

Choose the longest `ttl` for which a wrong result is acceptable. Without one the result
would never be looked at again, and with a short one every repository is evaluated often.

Locally, `lr run` lets a recipe reach its declared hosts only with `--allow-network`.

## A check that needs a token

A service that wants a token gets it from a **secret**. The recipe declares the secret by
name and is handed that one and no other. On a server the value is the workers' environment
variable `LR_SECRET_QUALITY_TOKEN`, and for `lr run` it is the same variable in your shell.

```ts title="recipes/quality-gate/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "quality-gate",
  version: "1.0.0",
  title: "The quality gate is open",
  description: "A repository whose analysis fails the gate is not released.",
  severity: "high",
  inputs: ["external"],
  network: ["quality.example.com"],
  secrets: ["QUALITY_TOKEN"],
  ttl: "6h",

  async check(ctx) {
    const token = await ctx.secrets.get("QUALITY_TOKEN");
    const response = await ctx.http.fetch(`https://quality.example.com/api/gate?project=${ctx.repo.name}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`The quality service answered ${response.status}`);
    const gate = await response.json<{ open: boolean }>();
    return gate.open ? pass() : fail({ message: "The quality gate is closed" });
  },
});
```

Throwing when the service misbehaves makes the result an `error`, which says nothing about
the repository and stays out of its score. Returning `fail` there would blame the repository
for the service's bad day.

In a test, the case supplies the secret and stands in for the network:

```ts title="recipes/quality-gate/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";
import recipe from "./recipe.ts";

testRecipe(recipe, {
  "passes when the gate is open": {
    files: {},
    secrets: { QUALITY_TOKEN: "a-test-value" },
    http: () => ({ status: 200, json: { open: true } }),
    expect: "pass",
  },
  "fails when it is closed": {
    files: {},
    secrets: { QUALITY_TOKEN: "a-test-value" },
    http: () => ({ status: 200, json: { open: false } }),
    expect: "fail",
    message: "The quality gate is closed",
  },
});
```

Give the workers only secrets you would give the catalog as a whole, scoped to reading:
[Recipe isolation and secrets](../../server/isolation/) says why.

## Where next

- [Test a recipe](../../guides/test-recipes/): every kind of case.
- [Write recipes people can act on](../../practices/recipes/): messages, evidence, inputs.
