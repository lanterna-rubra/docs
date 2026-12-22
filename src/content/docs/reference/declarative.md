---
title: Declarative recipes
description: The complete YAML format of a recipe - metadata, every check and operator, combinators, parameters, references and every fix step.
sidebar:
  order: 4
---

A declarative recipe is a YAML file under `recipes/`. It compiles to exactly what
`defineRecipe` produces, and the engine does not tell the two apart. This page is the whole
format. For a walkthrough, see [Write a recipe in YAML](../../guides/yaml-recipes/).

## The document

```yaml title="recipes/package-engines/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: package-engines
  version: 1.0.0
  title: package.json declares the Node version it needs
  description: Tools warn about an unsupported Node.js version only if the package says which it supports.
  severity: low
  category: conventions
spec:
  appliesTo:
    fileExists: package.json
  params:
    range:
      type: string
      default: ">=22"
      description: The engines.node range the fix writes.
  check:
    jsonPath:
      file: package.json
      path: engines.node
      exists: true
  failureMessage: package.json does not declare engines.node.
  fix:
    title: Declare the supported Node.js version
    body: Adds `engines.node` to package.json.
    setJsonPath:
      file: package.json
      path: engines.node
      value: "{{params.range}}"
```

`apiVersion` is always `lanterna-rubra/v1` and `kind` is always `Recipe`. A key the format
does not know is an error. Errors name the file, the YAML path and the line.

### metadata

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Kebab-case: lowercase letters, digits and dashes. |
| `version` | yes | Semver. |
| `title` | yes | One line stating what must be true. |
| `description` | no | Why it matters. Defaults to the title. |
| `severity` | yes | `low`, `medium`, `high` or `critical`. |
| `category`, `tags`, `docsUrl` | no | For grouping, and for linking to the full standard. |

### spec

| Field | Required | Meaning |
| --- | --- | --- |
| `check` | yes | The rule: one [check](#checks). |
| `failureMessage` | no | Replaces the generated failure message of the whole recipe. |
| `appliesTo` | no | `attributes` and `fileExists`, as in [a TypeScript recipe](../recipe/#applicability). The function form is not available. |
| `dependsOn` | no | Recipe ids that must pass first. A package's recipe is named with its namespace: `docs.readme-exists`. |
| `inputs` | no | What the result depends on. Usually left out: see below. |
| `providers` | no | `github`, `azure-devops`. |
| `network`, `ttl` | no | As in [the manifest](../recipe/#manifest-fields). |
| `params` | no | [Parameters](#parameters). |
| `fix` | no | The [fix](#fixes). |

`inputs` is derived from what the checks read. A `setting` check adds `settings` without
your having to say so, and a recipe whose checks read only settings is evaluated without
downloading the repository. A declarative recipe declares no secrets.

## Checks

A check is exactly one of the following keys. To combine several, use a
[combinator](#combinators).

| Check | Passes when |
| --- | --- |
| `fileExists: <path or glob>` | At least one file or directory matches. |
| `fileAbsent: <path or glob>` | No file matches. |
| `fileMatches: { path, pattern, flags? }` | The file exists and its content matches the regular expression. |
| `fileNotMatches: { path, pattern, flags? }` | The file's content does not match. Passes when the file is missing. |
| `jsonPath: { file, path, <operator> }` | The value at `path` in a JSON file satisfies the operator. |
| `yamlPath: { file, path, <operator> }` | The same, in a YAML file. |
| `tomlPath: { file, path, <operator> }` | The same, in a TOML file. |
| `setting: { path, <operator> }` | The value at `path` in the [repository settings](../repository-settings/) satisfies the operator. |

```yaml
check:
  allOf:
    - fileExists: "docs/**/*.md"
    - fileAbsent: .env
    - fileMatches:
        path: .nvmrc
        pattern: '^22'
    - fileNotMatches:
        path: Dockerfile
        pattern: ':latest\b'
    - jsonPath: { file: package.json, path: private, equals: true }
    - yamlPath: { file: .github/dependabot.yml, path: "updates[0].schedule.interval", oneOf: [daily, weekly] }
    - tomlPath: { file: pyproject.toml, path: project.name, matches: '^acme-' }
    - setting: { path: defaultBranch.requiredApprovals, gte: 1 }
```

### Regular expressions

`pattern` is a JavaScript regular expression. `flags` is optional and defaults to `m`, so
`^` and `$` match at every line.

### Paths into a document

`path` is dotted keys with optional indexes and quoted keys.

| Path | Reads |
| --- | --- |
| `scripts.test` | The key `test` under `scripts`. |
| `jobs.build.steps[0].uses` | An item of a list, by index. |
| `paths["a.b"].get` | A key that contains a dot. |

### Operators

`jsonPath`, `yamlPath`, `tomlPath` and `setting` take at least one operator. When you give
several, for example `gte` and `lte`, all of them must hold.

| Operator | Passes when |
| --- | --- |
| `exists: true` / `false` | The path is present / absent. |
| `equals: <value>` | The value is deeply equal. |
| `matches: <regex>` | The value is a string that matches. |
| `oneOf: [<values>]` | The value equals one of them. |
| `gt`, `gte`, `lt`, `lte: <number>` | The value is a number in range. |

- JSON files may contain comments and trailing commas.
- A missing or unparseable file fails the check with a message that says so. It is not an
  `error`.
- A setting that the provider does not report is absent: `exists: false` passes, and every
  other operator fails with a message saying the setting is missing.

### Combinators

| Combinator | Passes when |
| --- | --- |
| `allOf: [<checks>]` | Every check holds. |
| `anyOf: [<checks>]` | At least one check holds. |
| `not: <check>` | The check does not hold. |

Combinators nest freely, and failure messages say which branch failed.

```yaml
check:
  anyOf:
    - fileExists: LICENSE
    - allOf:
        - fileExists: package.json
        - not:
            jsonPath: { file: package.json, path: private, equals: false }
```

### Messages

Every check generates a failure message of its own. You can replace it at two levels.

| Where | Replaces |
| --- | --- |
| `message:` on any check, beside its key | The generated message of that check. |
| `spec.failureMessage` | The message of the whole recipe. |

```yaml
check:
  allOf:
    - fileExists: .editorconfig
    - fileMatches:
        path: .editorconfig
        pattern: '^root\s*=\s*true'
      message: .editorconfig must start with "root = true", or editors keep looking in parent directories.
```

## Parameters

`spec.params` maps a parameter's name to its definition.

| Field | Required | Meaning |
| --- | --- | --- |
| `type` | yes | `string`, `number` or `boolean`. |
| `default` | yes | The value when no policy sets one. Every parameter has a default. |
| `description` | no | What it is for. |

A policy sets values under [`params`](../policy-files/) of the entry that applies the recipe.

## References

String values in checks and fix steps may refer to `{{params.<name>}}` and
`{{repo.<field>}}`, where the fields of `repo` are those of
[`ctx.repo`](../recipe/#the-context-api), such as `{{repo.name}}`.

- A string that is exactly one reference keeps the referenced value's type. So
  `gte: "{{params.min}}"` compares against a number.
- A reference inside a longer string is replaced by its text.
- A reference to something that does not exist is an error.

## Fixes

`spec.fix` has an optional `title` and `body` for the pull request, and either one step
inline or a list of `steps` applied in order.

```yaml
fix:
  title: Tidy the package manifest
  body: Applies the organization's package.json conventions.
  steps:
    - createFile:
        path: .nvmrc
        content: "22\n"
    - deleteFile: { path: .npmrc }
    - setJsonPath: { file: package.json, path: private, value: true }
    - setYamlPath: { file: .github/dependabot.yml, path: version, value: 2 }
    - appendLine: { file: .gitignore, line: node_modules/ }
    - replaceRegex: { file: Dockerfile, pattern: 'node:20', replacement: 'node:22' }
```

| Step | Fields | What it does |
| --- | --- | --- |
| `createFile` | `path`, and exactly one of `content` or `template`; optional `vars` | Creates the file. Does nothing if it exists. |
| `deleteFile` | `path` | Deletes the file. Does nothing if it is missing. |
| `setJsonPath` | `file`, `path`, `value` | Sets a value in a JSON file. Keeps the file's indentation, key order, comments and final newline. |
| `setYamlPath` | `file`, `path`, `value` | Sets a value in a YAML file. Keeps comments, key order and the formatting of everything it does not touch when it replaces a scalar or adds a key. Replacing a whole list or mapping re-serializes the document, which keeps comments and order but may normalize spacing. |
| `appendLine` | `file`, `line` | Appends the line unless the file already contains it. |
| `replaceRegex` | `file`, `pattern`, `replacement`; optional `flags`, default `gm` | Replaces every match of the regular expression. |

Every step is idempotent: applied to content that already complies, it changes nothing.

A `template` names a file under `templates/` of the control repo, or of the package the
recipe belongs to, written in [Handlebars](https://handlebarsjs.com). It sees `repo`,
`params` and the step's `vars`.

```yaml
fix:
  title: Add a changelog
  createFile:
    path: CHANGELOG.md
    template: changelog.md.hbs
```

```handlebars title="templates/changelog.md.hbs"
# Changelog

All notable changes to {{repo.name}} are recorded in this file.

## Unreleased
```

A declarative fix is verified like any other: the engine applies it to a copy of the content
and runs the check again, and discards it unless the check passes. See
[how a fix is verified](../recipe/#fixes).

## JSON Schemas

Editors that understand YAML schemas complete and check these files as you type. The schemas
are in the product's repository.

| File | Schema |
| --- | --- |
| A recipe | [`recipe.schema.json`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/packages/declarative/schema/recipe.schema.json) |
| A policy | [`policy.schema.json`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/packages/declarative/schema/policy.schema.json) |
| An exemption | [`exemption.schema.json`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/packages/declarative/schema/exemption.schema.json) |
| `lanterna-rubra.yml` | [`config.schema.json`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/packages/declarative/schema/config.schema.json) |

A recipe scaffolded by `lr recipe new --yaml` starts with a comment that points the YAML
language server at the schema.

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/main/packages/declarative/schema/recipe.schema.json
```
