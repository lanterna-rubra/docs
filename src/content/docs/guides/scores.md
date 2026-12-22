---
title: Scores, grades and history
description: How a repository's score and grade are computed, what stays out of them, how to change what counts, and how findings and trends record what happened over time.
sidebar:
  label: Scores and history
  order: 8
---

Every repository gets one number from 0 to 100, and a grade from A to F. This page shows how
both are computed, so that you can explain any score to the team that owns the repository, and
how to read the history behind it.

## The formula

A repository's score is the weight of what it passes, out of the weight of what it passes or
fails. Only its **enforced** recipes take part.

```text
score = 100 × Σ weight(passed) ÷ Σ weight(passed + failed)
```

A recipe's weight comes from its severity, unless the [policy](../policies/) entry that
applies it sets a `weight` of its own.

| Severity | Weight |
| --- | --- |
| critical | 10 |
| high | 5 |
| medium | 2 |
| low | 1 |

## A worked example

Take a repository with the topic `service`, under the two policies of
[Decide where a standard applies](../policies/), and with an
[exemption](../exemptions/) for `ownership.codeowners-exists`.

| Recipe | Severity | Enforcement | Weight | Result | Passed | Failed |
| --- | --- | --- | --- | --- | --- | --- |
| `docs.readme-exists` | medium | enforced | | pass | 2 | |
| `contents.gitignore-exists` | low | enforced | | pass | 1 | |
| `contents.no-large-files` | low | enforced | | pass | 1 | |
| `contents.ci-pipeline-exists` | high | enforced | | fail | | 5 |
| `docs.security-policy-exists` | medium | enforced | 10 | fail | | 10 |
| `docs.license-exists` | medium | advisory | | fail | — | — |
| `ownership.codeowners-exists` | high | enforced | | exempt | — | — |
| `ownership.codeowners-syntax-valid` | medium | enforced | | blocked | — | — |

100 × 4 ÷ (4 + 15) = **21.1**, grade **F**.

## What stays out of the score

| Result | Why it doesn't count |
| --- | --- |
| **Advisory** | That is what advisory means: shown, not scored. |
| **Exempt** | Your organization decided not to hold the repository to the recipe for now. |
| **Blocked** | The recipe it waits for already counts as the failure. |
| **Not applicable** | The recipe is not about this repository. |
| **Error** | A recipe that could not be evaluated says nothing about the repository. Errors are counted and shown on their own. |

A repository where nothing counts, because no enforced recipe has passed or failed, is
**unscored**. The web UI shows it as **Not scored**. It is not a zero and not a hundred, and
it is left out of every average.

## Grades and the critical cap

A grade is a band of the score.

| Grade | Score |
| --- | --- |
| A | 90 and above |
| B | 75 and above |
| C | 60 and above |
| D | 40 and above |
| F | below 40 |

One rule sits on top. While an enforced recipe of severity **critical** fails, the grade is at
most **C**, whatever the number says. A repository that passes two hundred small checks and
commits its credentials is not an A.

The cap changes the grade, never the score. A capped grade is marked wherever it is shown. In
the web UI, look for an asterisk beside the grade.

## Scores of groups

The score of a group is the plain average of the scores of its scored repositories. A
repository with three recipes weighs as much as one with thirty. A group score answers how
the repositories are doing, not how the checks are doing.

Lanterna Rubra always keeps group scores for everything together, and per connection,
organization and visibility. To keep them for a team or a tier as well, name the attribute in
`lanterna-rubra.yml`.

```yaml title="lanterna-rubra.yml"
rollups:
  dimensions: [team, tier]
```

A dimension is a repository attribute: a custom property such as `team`, or `topics` or
`languages`. A repository with several values counts under each.

## Change what counts

Weights, grade bands and the cap live in the `scoring` section of
[`lanterna-rubra.yml`](../../reference/config-file/#scoring). The values below are the
defaults.

```yaml title="lanterna-rubra.yml"
scoring:
  weights:
    critical: 10
    high: 5
    medium: 2
    low: 1
  grades:
    A: 90
    B: 75
    C: 60
    D: 40
  criticalCap: C        # "none" turns the cap off
```

To change the weight of a single recipe, set `weight` on the policy entry that applies it.

`lr run` and `lr validate` read the same settings, so the score you see on your machine is
the score the server stores.

:::note[A change moves every score at once]
A new weight, band or cap changes every score in the next run. The day it happens carries an
annotation, `scoring_changed` or the policy that changed. A score that moved by decree should
not be read as work done or neglected.
:::

## What a change costs

Most changes to policies, exemptions and scoring evaluate nothing. The server derives the
new statuses, findings and scores from the results it already has.

| Change | What the next run does |
| --- | --- |
| Enforcement, weight, priority or selector of a policy. An exemption added, extended or removed. Anything in `scoring`. | Evaluates nothing. Statuses, findings and scores are derived again from the stored results. |
| Parameters of a recipe in a policy | Evaluates that recipe again on the repositories whose resolved parameters changed. |
| A policy starts applying a recipe to repositories it was not evaluated on | Evaluates it there. |
| A recipe stops applying to a repository | Removes its result there. The history keeps a transition to `retired`. |

Promoting a recipe from advisory to enforced across ten thousand repositories is therefore a
matter of seconds, not of a night.

## Findings

A **finding** is one period during which a repository failed one recipe that a policy applies
to it. It opens when the failure is first seen. It closes when the failure is fixed, exempted,
or no longer applies.

- A finding that opens again after having been fixed is a **regression**.
- Findings of advisory recipes are listed too, marked as advisory.
- The daily figures count the enforced ones: open, opened, fixed, regressions and time to
  resolve.

In the [web UI](../web-ui/), **Findings** lists them across all repositories, by age,
severity, recipe or attribute, and downloads the filtered list as CSV. The [API](../api/)
serves the same list from `GET /findings`.

## Trends and annotations

Every run ends by storing the day's figures: each repository's score, each group's score and
each recipe's compliance. A second run on the same day replaces the first.

From these snapshots you get:

- **Trends** of a repository, a group or a recipe, one point per day on which a run completed.
- **Biggest movers**: the repositories whose score rose and fell most between two days.
- **Annotations**: what changed in the control repo on each day. Recipes, policies, scoring,
  and exemptions that began, were extended, ended or expired.

Read a step in a trend together with the annotation of that day. A drop on the day a recipe
became enforced is the recipe, not the repositories.

The web UI draws these on the **Overview** and on each repository, group and recipe page. The
[REST API](../../reference/api/) serves them as `/repositories/{id}/trend`,
`/rollups/{dimension}/trend`, `/recipes/{id}/trend`, `/movers` and `/annotations`.

:::note[History from before policies existed]
An installation upgraded from a version without policies and scores gets its findings and
trends derived from the record of status changes, using today's attributes and scoring rules.
See [Upgrade](../../server/upgrading/).
:::

## Where next

- [Decide where a standard applies](../policies/) to choose what is enforced and how much it
  weighs.
- [Roll out a standard](../roll-out/) without turning scores red overnight.
- [Find answers in the web UI](../web-ui/) to read scores, findings and trends.
