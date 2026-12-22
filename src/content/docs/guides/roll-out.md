---
title: Roll out a standard
description: Introduce a new standard in steps, from a preview that records nothing, through advisory and a campaign of fixes, to enforced.
sidebar:
  order: 9
---

A new recipe that is enforced on its first night turns scores red for something nobody was
told about. You don't have to do that. This guide takes a standard from an idea on a branch to
enforced everywhere, one small commit at a time, so that teams see it coming and you see its
effect before it counts.

The example is a recipe named `nvmrc-exists`, which asks Node projects to pin their Node
version. You need a running server, a control repo, and `lr` on your machine with
`LR_SERVER_URL` and `LR_API_TOKEN` set.

## The steps at a glance

| Step | What you change | What teams notice |
| --- | --- | --- |
| 1. Preview | Nothing. A branch of the control repo. | Nothing. |
| 2. Advisory | The policy entry, as `advisory`. | Failures are listed. No score moves. |
| 3. Campaign | Nothing in the control repo. | A pull request with the fix. |
| 4. Enforced for some | A higher-priority policy with a selector. | Scores move for those repositories. |
| 5. Enforced | The entry in the wide policy. | Scores move everywhere. |
| 6. Off where it doesn't belong | A policy or an exemption. | The standard stops applying there. |

Each step after the first is one commit in the control repo.

## 1. Preview it

Before the recipe is in the catalog at all, ask the server what it would find. Push the
recipe, and the policy entry that applies it, to a branch of the control repo. Then run a
preview from that branch.

```bash
lr preview --recipe nvmrc-exists --ref add-nvmrc --fixes 20
```

```text
preview 7  nvmrc-exists at add-nvmrc (4c1d9e2): completed
  Node projects pin their Node version — severity medium, version 1.0.0 — new: the catalog does not have it yet
  applied to 412 of 980 repositories in scope; evaluated on 412
  pass 268, fail 131, not applicable 13
  would newly fail: 131   would newly pass: 0
    fail  your-organization/billing-api  No .nvmrc found.
    …
  fix: held on 20 of the 20 failures it was tried on
Nothing was recorded.
```

The server builds a catalog from that branch and evaluates the one recipe wherever the
branch's policies apply it. It reports the split, and which repositories would newly fail or
newly pass compared with what is stored.

Nothing is recorded. No result, finding, score or snapshot changes, and the catalog the
server runs with stays what it was.

| Option | What it does |
| --- | --- |
| `--ref <ref>` | The branch, tag or commit of the control repo to build from. |
| `--sample <n>` | Try the recipe on that many repositories spread over the estate, in place of all of them. |
| `--fixes <n>` | Try the recipe's fix on that many of the failures and say on how many it holds. Nothing is delivered. |
| `--attribute <name>=<value>`, `--exclude <repo>` | Narrow the preview to some repositories. Both can be repeated. |
| `--no-wait` | Return at once. The report is on the preview when its run has ended. |

A preview costs what evaluating one recipe everywhere costs. It also works for a recipe that
changed: the report then says who would newly fail under the new version.

:::note
`lr preview` needs the ref to exist at the control repo the server reads, and a token with the
`preview:run` permission. What exists only on your machine, try with `lr run`. The web UI has
no page for previews: `lr preview` prints the report, and the API returns it.
:::

## 2. Merge it as advisory

Merge the branch with the recipe as `advisory`.

```yaml title="policies/baseline.yml"
    - id: nvmrc-exists
      enforcement: advisory
```

From the next run the recipe is evaluated everywhere the policy applies. Its failures are
listed with evidence, and no score moves.

Now you have a list of repositories to talk to. In the [web UI](../web-ui/), open **Recipes**,
choose the recipe and look at **Repositories where it fails**. From a script, ask the
[API](../api/) for `GET /recipes/{id}/results?status=fail`.

Tell the teams what the standard is, why it exists and when it will count. The recipe's
description and its failure message are what they will read, so make both worth reading.

## 3. Run a campaign, if the recipe has a fix

Where the recipe comes with a [fix](../write-fixes/), don't ask every team to do the same
edit. Start a campaign. Each failing repository gets one pull request, so many per run, and
what is merged passes from the next run on.

```bash
lr server campaign start --recipe nvmrc-exists --rate 10 --dry-run
```

`--dry-run` only says what the campaign would cover. Run the command again without it to
begin. Campaigns need an installation that can write. See
[Let it open pull requests](../fixes/) and
[Auto mode and campaigns](../auto-and-campaigns/).

## 4. Enforce it for some

Start where the standard matters most, or with a team that volunteered. Give a policy of
higher priority, with a selector, an `enforced` entry.

```yaml title="policies/tier-1.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: tier-1
  priority: 30
spec:
  selector:
    attributes:
      tier: 1
  recipes:
    - id: nvmrc-exists
      enforcement: enforced
```

For these repositories the higher priority decides, so the recipe counts. Everywhere else it
stays advisory. See [how a repository's policies are resolved](../policies/#how-a-repositorys-policies-are-resolved).

## 5. Enforce it everywhere

When the list of failures is short enough, change the entry in the wide policy.

```yaml title="policies/baseline.yml"
    - id: nvmrc-exists
      enforcement: enforced
      fix:
        mode: auto
```

From the next run the recipe counts. Remove the entry from the narrow policy of step 4: it
has nothing left to add, and while it stays, its whole entry keeps deciding for those
repositories, fix mode included.

`fix: { mode: auto }` is optional. With it, a repository that fails the recipe later gets the
pull request without anybody asking, within the limits of the installation. Leave it out to
keep fixes on request only.

## 6. Turn it off where it doesn't belong

Some repositories are not what the standard is for.

- **A class of repositories:** add a policy of higher priority with `enforcement: off` for
  them.
- **One repository, for a reason, until a date:** write an [exemption](../exemptions/).

`off` is silent. An exemption is on record, and it ends.

## Read the effect

Promoting a recipe evaluates nothing. The next run derives scores again from the stored
results, in seconds. See [what a change costs](../scores/#what-a-change-costs).

On the day each step takes effect, the trend of every score carries an annotation that says
which policy changed and how. When someone asks why a score dropped on Tuesday, the annotation
answers: the recipe became enforced, the repositories did not get worse.

## Where next

- [Decide where a standard applies](../policies/) for selectors and priorities.
- [Auto mode and campaigns](../auto-and-campaigns/) for rolling out the fix.
- The [practices for pull requests](../../practices/pull-requests/), before your first
  campaign.
