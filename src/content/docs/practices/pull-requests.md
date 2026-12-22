---
title: Open pull requests without surprises
description: A careful path from a read-only installation to auto mode, and what to watch once it writes.
sidebar:
  order: 3
---

An installation that opens pull requests across an organization is visible to everyone in
it. These practices keep the first weeks uneventful. The mechanics are in
[Let it open pull requests](../../guides/fixes/) and
[Auto mode and campaigns](../../guides/auto-and-campaigns/).

## Look before you make a connection read-write

A policy may have said `fix.mode: auto` for a long time without consequence. From the first
night on which a connection can be written to, it is acted on.

While the installation is still read-only, run:

```bash
lr server remediation
```

It says how many pull requests would be opened by themselves were the connection read-write.
The **Remediation** page shows the same. If the number is not what you want, set those policy
entries to `manual` first.

## Spend the first week in dry-run mode

Set `remediation.dryRun: true` in `lanterna-rubra.yml`. Everything happens except delivery:
fixes are generated, checked, stored and shown as diffs, and no request that changes anything
is made. Read what the nights produce. Turn it off when the diffs are what you expect.

## Go one, then some, then all

1. **One fix, as a diff.** **Show the change first** in the web UI, or
   `lr server fix <repository> <recipe> --preview`.
2. **One pull request.** Ask for the same fix for real and review it as its owners will see
   it: the title, the body, the commit. Merge it. The next run closes the finding and records
   that this pull request fixed it.
3. **A campaign, at a rate reviewers can keep up with.** Ask what it would cover with
   `--dry-run`, then begin it. Watch the first run's pull requests before the night opens
   more. A campaign can be paused at any time.
4. **Auto mode, when the merge rate says the fix is wanted.** Set the recipe's `fix.mode` to
   `auto` in the policy, so that repositories that fail later get the pull request without
   anybody asking.

## Tell people before the first one arrives

A pull request from a bot nobody announced is closed. Before a campaign:

- Run the recipe as `advisory` for a while, so its failures are already visible.
- Put your own words in `remediation.exemptionHelp`. They appear in every pull request and
  say how to ask for an exemption instead.
- Keep `remediation.titlePrefix` recognizable, so people can filter on it.
- Create the labels `lanterna-rubra` and the recipe's category in repositories where you want
  them at GitHub. The server puts on labels that exist and creates none.

## Set the limits for your reviewers, not for the server

The defaults allow 50 new pull requests in a run, 20 of one recipe and 3 open in one
repository. The server can deliver far more than people can review. Lower
`remediation.maxNewPerRun` and a campaign's rate to what the teams on the receiving end can
decide in a day.

`maxOpenPerRepository` is the limit the owner of one repository feels. Three open pull
requests from a bot is already a lot.

## Keep automation away from what it should not touch

- List paths no fix may change in `remediation.forbiddenPaths`.
- Leave `allowWorkflows` off unless a fix has to change files under `.github/workflows/`,
  and grant the App the Workflows permission only then.
- Set `fix.mode: disabled` in a policy for the repositories where a recipe's fix must never
  be proposed.

## Treat a declined pull request as an answer

A person who closes a pull request is saying *not this, not now*. The server proposes
nothing for that finding by itself for `remediation.declineCooldownDays`, 30 by default. The
finding stays open and keeps counting. The next step is a conversation, a change to the
recipe, or an exemption.

When more than 30% of a recipe's decided pull requests were declined, after at least ten,
its auto mode is suspended. That is information about the recipe: look at its fix and its
description before you resume it.

## Know where the stop switch is

Two switches stop every write to every repository at once, including work under way:

```bash
lr server remediation pause --reason "Reviewing the license fix"
```

or `remediation.paused: true` in the control repo. A pause declared in the control repo can
only be lifted there. Both are in the audit log with who and why.

## Look at two lists now and then

- **Fixes**, with *Pull requests open longest*: pull requests nobody has decided. They are
  the ones to chase or to close.
- **Remediation**: what the next night would open, what each limit holds back, and any recipe
  whose auto mode is suspended.

Where you collect [metrics](../../server/observability/), alert on a connection that is
declared read-write and cannot be written to, and on a recipe whose auto mode was suspended.

## Where next

- [Fixes that get merged](../fixes/)
- [Harden an installation](../security/): keeping the credentials that write in one place.
