---
title: Auto mode and campaigns
description: Have fix pull requests opened without anyone asking, either for every repository that fails a recipe or as a paced rollout to a chosen set.
sidebar:
  order: 12
---

Once your installation [can open pull requests](../fixes/), you can stop asking for them one at
a time. **Auto mode** opens a pull request whenever a repository fails a recipe. A **campaign**
rolls one recipe's fix out to a set of repositories at a pace you choose. Both stay inside
limits you set.

## Choose a fix mode

A policy entry says how a recipe's fix is used wherever that policy applies.

```yaml title="policies/baseline.yml"
spec:
  recipes:
    - id: license-exists
      enforcement: enforced
      fix:
        mode: auto
```

| `fix.mode` | What it means |
| --- | --- |
| `manual` | The default. A person may ask for the fix. Nothing is opened by itself. |
| `auto` | Every nightly run opens pull requests for repositories that fail the recipe. A person may ask as well. |
| `disabled` | Nobody can ask, no campaign covers the recipe there, and a pull request that is open for it is closed. |

See [Decide where a standard applies](../policies/) for the rest of a policy entry.

## How auto mode works

### Who gets a pull request

A nightly run, `incremental` or `full`, opens a pull request for a repository and a recipe when
all of this holds.

- The recipe fails there and isn't exempt.
- Its fix mode is `auto`, or an active campaign covers the pair.
- The connection can be written to.
- No fix for the pair is under way, and none of its pull requests is open.
- No cool-down is running after a declined pull request.
- The last attempt didn't already show that another would do no better.

That last point covers two cases. A fix that was rejected isn't tried again until the
repository's head or the recipe changes. A pull request that was merged without making the check
pass isn't followed by a second one.

### In which order

The run picks by severity, critical first. Then enforced before advisory, the oldest finding
first, and finally by name. The order is the same every time, so you can see it beforehand.

```bash
lr server remediation
```

This command, and the **Remediation** page of the web UI, show what the next nightly run would
open and what each limit would hold back.

### How many

Three [limits](#limits) bound a run: `maxNewPerRun` in total, `maxNewPerRecipePerRun` for one
recipe, and `maxOpenPerRepository` open in one repository at a time. What doesn't fit waits for
the next run, in the same order.

A pull request from an earlier night that is merged or generated again tonight takes nothing
from what tonight may open.

### A fix that doesn't hold isn't tried everywhere

A run tries a recipe's fix on three repositories before it asks for more. If all three are
rejected, for example because the check still fails after the change, the run stops asking for
that recipe and says so in its `remediate` stage. The recipe's page counts the rejections. No
other recipe is affected.

### Dry-run mode still applies

With `remediation.dryRun: true`, the fixes a night would open are generated, checked and kept as
diffs. The server makes no request that changes anything.

## When people keep saying no

Sometimes reviewers close a recipe's pull requests without merging, again and again. The server
takes the hint.

A recipe's auto mode is **suspended** when the share of its pull requests that were declined
passes `remediation.declineThreshold`. The share is counted over those decided in the last
thirty days, and only once at least `remediation.declineMinSample` were decided. With the
defaults, that's more than 30% declined after at least 10 decisions.

When this happens:

- The run that notices says so.
- The Remediation page and the recipe's page show it with the figures.
- The audit log records it.

Nothing else changes. Open pull requests stay open, a person can still ask for the fix, a
campaign still covers the recipe, and no other recipe is touched.

Look at the recipe's fix and its description before you resume. Then let it open pull requests
by itself again in one of these ways.

- Click **Resume auto mode** on the Remediation page or the recipe's page.
- Run the command below.
- Call `POST /remediation/recipes/{id}/resume`.

```bash
lr server remediation resume --recipe license-exists --reason "The fix now keeps the existing header"
```

A new version of the recipe also resumes it: a changed recipe is a different fix. What was
declined before isn't counted against it a second time.

## Run a campaign

A campaign rolls the fix of one recipe out to the repositories a selector covers, at a rate: so
many new pull requests in every run. The selector is the same as a policy's. You name attributes
that must all hold, and repositories to leave out.

The recipe's fix mode doesn't have to be `auto`. A campaign is how you roll a fix out on
purpose, once.

### 1. Ask what it would cover

Add `--dry-run`. Nothing is begun.

```bash
lr server campaign start --recipe license-exists --rate 10 --attribute tier=1 --dry-run
```

```text
A campaign for license-exists over tier=1 would cover 212 repositories.
  64 fail the recipe now; a pull request could be opened for 61 of them.
Nothing was begun.
```

### 2. Begin it

Run the same command without `--dry-run`. You can also start one in the web UI: open the
recipe's page, go to **Its fix** and fill in the campaign form. It asks for the same things and
shows the same figures before you can click **Start the campaign**.

```bash
lr server campaign start --recipe license-exists --rate 10 --attribute tier=1
```

Use `--exclude <repo>` to leave repositories out and `--name` to give the campaign a name.

The campaign opens its first pull requests at once, in a run of its own kind, `campaign`. It
opens more in every nightly run, in the same [order](#in-which-order) and within the same
[limits](#limits) as any run.

### 3. Watch it

```bash
lr server campaign show 4
```

This command and the campaign's page in the web UI say how far it is: covered, opened, merged,
declined, open, rejected and remaining, as totals and day by day. `lr server campaign list`
lists every campaign.

### 4. Pause, resume or cancel

| Action | Effect |
| --- | --- |
| **Pause** | A paused campaign opens nothing. |
| **Resume** | It goes on at once. |
| **Cancel** | It opens nothing more, for good. |

```bash
lr server campaign pause 4
```

```bash
lr server campaign resume 4
```

```bash
lr server campaign cancel 4
```

None of these closes a pull request that is open. Each is in the audit log with who and why.

A campaign **completes** by itself when no repository it covers is left to open a pull request
for: each has one, has passed, or has decided otherwise. A repository whose pull request was
declined isn't asked again by the campaign. Pull requests a campaign opened are followed like
any others, also after it ends.

:::note[On a read-only installation]
You can begin a campaign on an installation that can't write. It waits and opens nothing.
:::

## From a first fix to a first campaign

This is a careful path from nothing to automatic pull requests.

1. Make the installation able to write, in dry-run mode. See
   [Let it open pull requests](../fixes/#before-you-start).
2. Ask for one fix and read its diff. Click **Show the change first**, or run
   `lr server fix <repository> <recipe> --preview`.
3. Turn dry-run mode off. Ask for the same fix again. Review the pull request as its owners will
   see it: the title, the body, the commit marked **Verified**. Merge it. The next run closes
   the finding and says that this pull request fixed it.
4. Ask what a campaign would cover with `--dry-run`. Begin it at a rate its reviewers can keep
   up with. Watch the first run's pull requests before the night opens more. You can pause a
   campaign at any time.
5. When the merge rate says the fix is wanted, set the recipe's `fix.mode` to `auto` in the
   policy. Repositories that fail it later get the pull request without anybody asking.

## Read the figures

| Where | What you see |
| --- | --- |
| **Overview**, and a group's page | Pull requests from Lanterna Rubra over the period shown: opened, merged and their share of those decided, declined, open now, findings fixed by one of them, and the mean time from opening to merging. |
| **A recipe's page**, or `GET /recipes/{id}/fixes` | What became of the recipe's fixes: opened, merged, declined, open, rejected. Also the merge rate, findings fixed by a pull request and fixed otherwise, whether auto mode is suspended, and its campaigns. |
| **Fixes**, or `lr server fixes` | Every fix by state, recipe and age, and the pull requests that have been open longest. |
| **Findings** | Whether a finding has a fix, the state of its fix, whether its pull request was declined and until when nothing is proposed again. Once closed, which pull request fixed it. |
| **A run** | In `health.remediation`: what reading the open pull requests found, what the run opened by itself and for whom, and what each limit held back. See [What a run does](../../server/runs/). |

A pull request is merged or declined when a person decides, and a day's figures are written by
that day's run. Both are counted on the day the server learned of them.

The **Fixes** page with **Pull requests open longest** is worth a look now and then. It lists
the pull requests nobody has decided.

## Limits

All of these live in the `remediation` section of
[`lanterna-rubra.yml`](../../reference/config-file/).

| Setting | Default | What it limits |
| --- | --- | --- |
| `maxOpenPerRepository` | 3 | Open pull requests from Lanterna Rubra in one repository, whoever asked. |
| `maxNewPerRun` | 50 | New pull requests one run opens by itself, for `auto` and campaigns together. |
| `maxNewPerRecipePerRun` | 20 | The same, for one recipe. |
| A campaign's rate | — | New pull requests for that campaign in one run. |
| `declineCooldownDays` | 30 | After a pull request was closed without merging, how long nothing is proposed by itself for that finding. |
| `declineThreshold`, `declineMinSample` | 0.3, 10 | When a recipe's auto mode is [suspended](#when-people-keep-saying-no). |
| `maxFiles`, `maxChangeSetMb`, `forbiddenPaths` | 100, 1, none | What one fix may change. |
| `dryRun`, `paused` | off | Deliver nothing; write nothing at all. |

A fix a person asks for isn't counted against the limits of a run. `maxOpenPerRepository`
applies to everybody.

Writing is also paced per connection. At the default pace, the fifty new pull requests a run may
open take three to four minutes to deliver, and the hourly limit allows about a hundred an hour.
What doesn't fit waits, and its fix says what it's waiting for.

## Where next

- [Roll out a standard](../roll-out/) to see where a campaign fits between advisory and enforced.
- [Find answers in the web UI](../web-ui/) for the Fixes, Remediation and campaign pages.
- [Best practices for pull requests](../../practices/pull-requests/) for habits that keep reviewers on your side.
