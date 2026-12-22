---
title: Find answers in the web UI
description: Sign in to the server's web UI and find how the organization is doing, what is wrong with a repository, where a recipe fails and what last night's run did.
sidebar:
  order: 13
---

The server comes with a web UI at its own address. It shows the same data as the API, laid out
for the questions people ask: how are we doing, what's wrong with this repository, where does
this recipe fail, what did last night's run do.

![The Overview page: the organization's score over time, repositories by grade, and open findings by severity.](../../../assets/overview-light.png)

There's nothing to install or configure. The UI is inside the server's container image, and
every page loads from the server alone, so it works on a network with no way out.

## Get in

Open `http://<server>:8080/` in a browser. The first page is the sign-in page.

- **Sign in with GitHub**, where the installation has [set it up](../../server/sign-in/).
- **Sign in with an API token**. Paste one of the tokens from `LR_API_TOKENS`, or one made on
  the **API tokens** page. This always works.

If you asked for a page before signing in, you land on that page afterwards. A link to a view
keeps its filters, so you can send it to someone else.

What you can do follows from your permissions. Someone who may only read sees no **Rescan**,
**Evaluate everywhere** or run buttons.

## Find an answer

### How are we doing?

Open the **Overview**. The large figure is the score of everything in scope today. The line
beside it is that score over time, with a mark on each day the control repo changed. A drop on
the day a recipe became enforced is the recipe, not the repositories.

Below it you'll find how many repositories have each grade, what is open by severity, and which
recipes fail in most places.

For one team or tier, choose its row under **Groups**. You get the same page for that group
alone.

### What got better or worse?

Look at **Biggest movers** on the Overview: the repositories whose score rose and fell most.
Each leads to the repository, whose own trend shows the day it moved.

### What is wrong with my repository?

1. Open **Repositories**. Type part of the name into **Name contains**, or follow any list that
   names the repository.
2. The page starts with the score. **Recipes applied here** lists what each recipe found,
   failures first, each with its message and whether it's enforced or advisory. An advisory
   failure costs no points.
3. Click **Evidence** on a row to see what the recipe saw: the file, the line, the setting.
   **Since** says when it started failing.
4. **Policies** says why each recipe applies here.
5. Once you've fixed the problem, click **Rescan** to evaluate the repository again without
   waiting for the night.

### Who still fails this recipe?

Open **Recipes**, then the recipe. You'll see its compliance over time and, under
**Repositories where it fails**, every repository it fails on.

For more ways to filter, use **Findings**: by severity, by enforcement, by age, or
**Regressions only**. **Download as CSV** gives you the filtered list as a spreadsheet.

### What is overdue?

Open **Findings**, oldest first, and set **Open for at least** to *30 days* or *90 days*.

### What have we excused, and is it still needed?

Open **Exemptions**. Each one shows its reason, its end date and what it covers. **Ending soon**
shows those about to run out. A row also says when the results it covers already pass. That
exemption is no longer needed, and you can delete it from the control repo.

### What did we open, and what became of it?

Open **Fixes** for every pull request from Lanterna Rubra. **Pull requests open longest** shows
the ones nobody has decided. **Remediation** says what the next night would open by itself and
has the switch that stops everything. See [Let it open pull requests](../fixes/).

### Did last night's run work?

A line above every page tells you when it didn't. **Runs** lists each run with its stages and
counts, and the error of one that failed. See [What a run does](../../server/runs/).

### How does a script get in?

Open **API tokens** and make a token for it. See [Use the API](../api/#make-a-token-for-automation).

## The pages

| Page | Address | What it answers |
| --- | --- | --- |
| **Overview** | `/` | The score of the whole estate today and over time, with the days the control repo changed marked. Repositories by grade, open findings by severity, Lanterna Rubra's pull requests over the period, the recipes that fail in most places, the biggest movers, and the same figures for every group. |
| **A group** | `/groups/<dimension>/<value>` | The Overview for one group, such as a team or a tier, and its repositories, lowest score first. |
| **Repositories** | `/repositories` | Every repository in scope, lowest score first. Filter by name, grade and visibility. |
| **A repository** | `/repositories/<id>` | Its score and why: every recipe a policy applies to it, with status, enforcement, the policy that decided, the message, the evidence and since when. Also the exemptions in effect, the policies that match and its fixes. **Rescan** evaluates it now. |
| **A fix** | `/repositories/<id>/fixes/<recipe>` | Reached from **Fix…** on a failing recipe that has a fix. Whether a pull request can be proposed now, and why not when it can't. **Propose fix** and **Show the change first**. The fix under way or the latest one: its state, its pull request and its change as a diff, file by file. |
| **Recipes** | `/recipes` | The catalog, with each recipe's compliance and how many repositories it fails on. |
| **A recipe** | `/recipes/<id>` | What it checks, its compliance over time, where it fails, and how it has been running: how often it ended in an error and how long it takes. **Evaluate everywhere** runs it on every repository now. For a recipe with a fix, **Its fix** shows what became of its pull requests, whether auto mode is suspended, its campaigns and the form that begins one. |
| **Fixes** | `/fixes` | Every fix across all repositories: its state, why it was rejected, its pull request and who asked (a person, a policy or a campaign). Filter by state, recipe and age. |
| **Remediation** | `/remediation` | Whether anything can be written and why not. **Pause everything** and **Resume**. The limits, what the next nightly run would open by itself and what each limit holds back. Recipes whose auto mode is suspended, the campaigns, and fixes by state. |
| **A campaign** | `/campaigns/<id>` | What it covers and how far it is, day by day. **Pause**, **Resume** and **Cancel the campaign**. |
| **Findings** | `/findings` | Every failure of an applied recipe, oldest first. Filter by state, severity, enforcement, age and regressions. Download the filtered list as CSV. |
| **Exemptions** | `/exemptions` | What is excused, why and until when, and which exemptions cover results that already pass. |
| **Runs** | `/runs`, `/runs/<id>` | What the server did: each run's stages, timings and counts, and the error of one that failed. A run in progress updates as it goes. **Start an incremental run** and **Start a full run** are here. |
| **API tokens** | `/tokens` | The tokens automation uses: who made each, what it may do, when it was last used and when it ends. Make and revoke tokens here. You see this page only if you may manage tokens. |

The groups on the Overview are connection, organization and visibility, plus each attribute
named in `rollups.dimensions` of [`lanterna-rubra.yml`](../../reference/config-file/).

**Pause everything** and **Cancel the campaign** ask you to confirm before they act.

### The line above every page

A line appears above every page when there's something to know before you read the figures.

- A run is waiting or in progress.
- The last run failed. What you see is then the last good data.
- A recipe was suspended.
- Remediation is paused or in dry-run mode.
- Nothing has been evaluated yet.

### On a read-only installation

On an installation that can't write, the UI offers none of the controls that would: proposing a
fix, beginning a campaign, pausing. In their place, the page says once that fixes need write
access and why this installation has none. **Show the change first** still works, because it
only reads.

## Read the charts

A trend has one point for each day on which a run completed. **A break in the line is a day
without one.** The line is never drawn across the gap.

Move the pointer over a chart to read a day. With a keyboard, focus the chart and use the arrow
keys. Every chart has **Show as a table** under it with the same figures.

Two markers are worth knowing.

- **Not scored** means no enforced recipe passed or failed. It isn't zero.
- **An asterisk beside a grade** means the grade is held at C because a critical recipe fails.

See [Scores, grades and history](../scores/) for how both come about.

## Show a score badge in a README

A README can show its repository's grade.

![standards: B · 84](../../../assets/badge-example.svg)

Badges are off until the installation sets `LR_BADGES=true`. Then every repository's page has a
**Badge** section with the picture and the line of Markdown to paste into the README.

:::caution[Anyone with the address can read the grade]
A provider's image proxy fetches the README's pictures, and it can't sign in. So the server
serves a badge to anyone who has its address. The address holds a key that can't be guessed, one
per repository. Whoever can read the README can read the grade and the score, and nothing else:
the picture names neither the repository nor anything a recipe said. Put the line in a README
only where its readers may know the grade.
:::

If you set `LR_BADGES` back to off, every badge address answers "not found".

Whoever fetches the picture caches it for five minutes. A provider's proxy may keep it longer.

## What your browser needs

- A current version of Chrome, Edge, Firefox or Safari, with JavaScript on.
- The pages follow your system's light or dark appearance. To choose one, use the switch at the
  foot of the navigation. The choice is kept in that browser only.
- Everything works with a keyboard alone.
- On a phone, the navigation moves from the side to the top, and a wide table scrolls inside its
  own frame.

## Behind a reverse proxy

Serve the UI at the root of its host. It doesn't work under a path prefix. Beyond that, a proxy
needs only what [sign-in needs](../../server/sign-in/): set `LR_PUBLIC_URL` to the address
people use.

Only the `api` role, and `all`, serve the UI.

## What the UI doesn't do

You can't change policies, exemptions or recipes from the UI. They're written in the control
repo. A few things are in the API and have no page, such as the audit log and previews. See
[Limits of this version](../../reference/limits/#the-web-ui) for the full list.

## Where next

- [Use the API](../api/) to get the same data into scripts and spreadsheets.
- [Scores, grades and history](../scores/) to read the figures with confidence.
- [Auto mode and campaigns](../auto-and-campaigns/) for the Remediation and campaign pages.
