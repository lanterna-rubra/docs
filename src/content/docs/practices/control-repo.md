---
title: Look after the control repo
description: Review, CI, versions and housekeeping for the repository that decides what your organization is held to.
sidebar:
  order: 4
---

The control repo decides what every repository is held to, and its recipes run inside your
installation with access to your code. Treat it like the production code it is.

## Decide who may merge

Whoever can merge to the control repo can change every score, excuse any repository, add
code that reads every repository, and, on an installation that writes, cause pull requests
across the organization.

- Protect its default branch and require review.
- Keep write access to the people you trust to change your standards.
- Use CODEOWNERS to send recipes, policies and exemptions to the right reviewers. An
  exemption is a decision, and the commit that introduced it is the only record of who made
  it.

## Check every pull request

A control repo that fails validation fails the next run at its first stage. Nothing is
evaluated, and results stay as the last valid version left them. Keep that from happening:

```bash
bun install --frozen-lockfile
lr validate
lr test
```

`lr validate` reports every problem at once: schemas, ids, the dependency graph, parameter
defaults, policies, exemptions, the packages the control repo names and the templates fixes
render. `lr test` runs every recipe's tests.

Pin the version of `lr` in CI to the version of your server, so the check that passes in CI
is the check the server makes.

## Preview before you merge

`lr validate` says a change is well-formed. It does not say what the change does to four
hundred repositories. For a new or changed recipe, push the branch and ask the server:

```bash
lr preview --recipe nvmrc-exists --ref add-nvmrc --fixes 20
```

The report says how many repositories would newly fail or newly pass, and on how many
failures the fix holds. Nothing is recorded. Paste the summary into the pull request so the
reviewer approves the effect and not only the code.

## Commit the lockfile, and read what you add

- Commit `bun.lock`. A control repo with a `package.json` and no lockfile is refused, because
  every build must install the same dependencies.
- The server installs exactly what the lockfile lists and runs no package scripts. A new
  version of a package of recipes arrives only when you update it: `bun update`, a commit, a
  review.
- A package's recipes run in your workers, and their fixes propose changes to your
  repositories. Read what you name, as you would any dependency.
- After you upgrade the server, update the packages and run `lr validate` before the server
  meets them. A package that says it does not work with the installation's SDK version is
  refused.

## Let your editor check the files

JSON Schemas are published for recipes, policies, exemptions and `lanterna-rubra.yml`. With a
YAML language server, a comment at the top of a file turns on completion and checking:

```yaml title="recipes/changelog-exists/recipe.yml"
# yaml-language-server: $schema=https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/v%LR_VERSION%/packages/declarative/schema/recipe.schema.json
apiVersion: lanterna-rubra/v1
kind: Recipe
```

## Keep policies readable

- One policy per audience: a baseline for everyone, then one per group that differs.
- Leave gaps between priorities (0, 10, 20), so a policy can be put between two others
  later.
- Two policies of the same priority may not mention the same recipe. `lr validate` reports
  it as `priority_tie`.
- The entry of the highest matching policy decides as a whole. Do not expect parameters from
  a lower policy to carry over.
- Use `description` to say who the policy is for.

## Keep exemptions honest

- Always give a reason a stranger can understand, and a `ticket` where the decision was
  discussed.
- Prefer a date to `permanent: true`. An exemption that expires gets looked at again.
- Delete exemptions that are no longer needed. The **Exemptions** page says when the results
  an exemption covers already pass, and **Ending soon** shows those about to run out.
- Watch for exemptions that match nothing: a mistyped name excuses nobody, and every run
  says so in its log and counts it as `exemptions.unmatched`.

## Change scoring rarely, and say so

A change to weights, grade bands or the cap changes every score at once, in the next run.
The trend carries an annotation on that day, but people still read a drop as their fault.
Announce it before you merge it.

## Move shared recipes out

A recipe that is not particular to your organization can live in a package: your own, for
several control repos, or the [community library](https://github.com/lanterna-rubra/recipes).
The control repo keeps what only your organization needs.

## Where next

- [Roll out a standard](../../guides/roll-out/)
- [Use and publish packages of recipes](../../guides/recipe-packages/)
- [A complete control repo](../../examples/control-repo/)
