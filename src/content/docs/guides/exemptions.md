---
title: Excuse a repository
description: Write an exemption that excuses a repository from one recipe, for a stated reason and a limited time, and keep the register of exemptions tidy.
sidebar:
  label: Exemptions
  order: 7
---

Sometimes a standard is right and one repository still can't meet it yet. An **exemption**
excuses that repository from one recipe, for a reason you state and until a date you choose.
It is a file in the control repo, so asking for one is a pull request and granting one is a
review.

## Write an exemption

Create a YAML file under `exemptions/`. One file can hold several exemptions separated by
`---`.

```yaml title="exemptions/billing.yml"
apiVersion: lanterna-rubra/v1
kind: Exemption
metadata:
  name: billing-codeowners
spec:
  recipe: ownership.codeowners-exists
  repos:
    - "github:acme/billing-api"
    - "github:acme/billing-worker"
  reason: Ownership moves to the payments team with the reorganization.
  ticket: PLAT-482
  expires: 2027-03-31
```

| Field | What to write |
| --- | --- |
| `metadata.name` | Optional. A name for the exemption. Without it, one is derived from the recipe and the repositories. |
| `spec.recipe` | The one recipe the exemption is about. |
| `spec.repos` | A list of repositories as `<provider>:<owner>/<name>`, with `*` as a wildcard. Or a selector, as in a [policy](../policies/). |
| `spec.reason` | Required. It is shown wherever the exemption is. |
| `spec.ticket` | Optional. A reference to wherever the decision was made. |
| `spec.expires` | The last day the exemption holds, as `YYYY-MM-DD`. |
| `spec.permanent` | `true` in place of `expires`, for what will never apply. |

Every exemption needs either `expires` or `permanent: true`.

Check the file before you open the pull request.

```bash
lr validate
```

## Exempt a group of repositories

Give `repos` a selector to cover every repository with an attribute. This one is permanent.

```yaml title="exemptions/fixtures.yml"
apiVersion: lanterna-rubra/v1
kind: Exemption
spec:
  recipe: docs.license-exists
  repos:
    attributes:
      kind: fixture
  reason: Test data, never distributed.
  permanent: true
```

Use `permanent` sparingly. A permanent exemption has no review date, and it is shown as
permanent wherever it appears.

## What an exemption does

- **The recipe is still evaluated.** The repository's result becomes `exempt`, and beside it
  you see what the recipe itself found: whether it still fails or passes by now.
- **An `exempt` result is outside the score.** It counts as neither a pass nor a failure.
- **Only `pass` and `fail` become `exempt`.** An error stays an error.
- **It ends by itself.** On the day after `expires`, the result is `fail` again without anyone
  touching anything. The score trend carries an annotation that says the exemption expired.

:::tip[Exemption or `off`?]
To leave a whole class of repositories out of a standard, give a higher-priority policy an
entry with `enforcement: off`. For a single repository with a reason and an end date, use an
exemption. `off` is silent. An exemption is on record.
:::

## How long an exemption can run

An exemption can run for at most `exemptions.maxDays` days from today. The default is 180,
and you can change it in [`lanterna-rubra.yml`](../../reference/config-file/#exemptions). A
longer one fails validation with `exemption_too_long`.

To extend an exemption, change its `expires` in a new commit. That means a new review, which
is the point. `permanent: true` is not limited by `maxDays`.

Dates are read in the time zone of `schedule.timezone`.

## Keep the register tidy

The server keeps a register of every exemption it has seen: the commit of the control repo
that introduced it, when it was first and last in force, and how many results it covers
today.

In the [web UI](../web-ui/), open **Exemptions**. Each row shows the reason, the end and what
the exemption covers. **Ending soon** lists those about to run out. A row also tells you when
the results it covers already pass. Such an exemption is no longer needed, and you can delete
it from the control repo.

From a script, ask the [API](../api/) for the exemptions that end soon.

```bash
curl -s -H "Authorization: Bearer $LR_API_TOKEN" "$LR_SERVER_URL/api/v1/exemptions?state=expiring" \
  | jq '.items[] | {id, recipeId, expires, daysLeft, reason}'
```

Watch for these three cases.

| What you see | What it means | What to do |
| --- | --- | --- |
| `lr validate` warns `exemption_expired` | The end date has passed. The exemption does nothing. | Remove the file, or extend it on purpose. |
| `lr validate` warns `unknown_recipe` | The exemption names a recipe that is no longer in the catalog. | Remove it, or write it for the recipe's new id. |
| A run logs `Exemption "…" of <recipe> matches no repository in scope` | A name was mistyped, or the repository was renamed or archived. The exemption excuses nothing. | Fix the name or delete the exemption. The run's health counts these as `exemptions.unmatched`. |

An exemption that matches nothing doesn't stop the catalog from being built. It only warns.

## Limits of this version

- **Exemptions are files.** You can't create one through the API or the web UI. People ask
  for an exemption with a pull request to the control repo. To tell them how, put your own
  words in `remediation.exemptionHelp`: they appear in every pull request Lanterna Rubra
  opens.
- **Who approved an exemption isn't recorded** beyond the commit that introduced it. Read the
  commit's author and reviewers at your Git host.

## Where next

- [Decide where a standard applies](../policies/) covers selectors and `enforcement: off`.
- [Scores, grades and history](../scores/) shows how an exempt result stays out of the score.
- [Policy and exemption files](../../reference/policy-files/) is the complete format.
