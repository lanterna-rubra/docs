---
title: Let it open pull requests
description: Take a read-only installation to its first fix pull request, and learn what the server checks, what it sends and what it does afterwards.
sidebar:
  order: 11
---

A recipe can come with a fix: a change that makes its own check pass. On a server, a fix becomes
**one pull request** for people to review. This guide takes you from a read-only installation to
that first pull request, then shows what happens to it after it's open.

Lanterna Rubra never merges anything. People do.

:::note[Looking for something else?]
To write a fix, see [Give a recipe a fix](../write-fixes/). To have pull requests opened without
anyone asking, see [Auto mode and campaigns](../auto-and-campaigns/).
:::

## How a fix reaches a repository

Three things can ask for a fix.

| Who asks | What happens |
| --- | --- |
| **A person** | One failing recipe in one repository gets a pull request, or only the change as a diff. |
| **A policy** | Where a policy sets `fix.mode: auto`, each nightly run opens pull requests for repositories that fail the recipe. |
| **A campaign** | An operator rolls one recipe's fix out to a chosen set of repositories, a few per run. |

Whoever asks, it's the same fix, checked the same way and delivered as the same pull request.
The server never trusts a fix. It applies the change to a copy of the repository, then runs the
check again along with every recipe the check depends on. Only a change that makes all of them
pass is delivered.

## Before you start

An installation writes nothing until three things are true. Until then, every run behaves
exactly as it did before, and the server makes no request that can change anything.

### 1. Give the App write permissions

On GitHub, add these repository permissions to [the GitHub App](../../server/github-app/).

| Permission | Level | Used for |
| --- | --- | --- |
| **Contents** | Read and write | The branch and the commit of a fix. |
| **Pull requests** | Read and write | Opening, updating, commenting on and closing its pull requests. |
| **Workflows** | Read and write | Only if fixes should change files under `.github/workflows/`. See [Workflow files](#workflow-files). |

An organization owner has to approve the new permissions for each organization the App is
installed on. Until then, the App keeps what it had. The server notices what was granted within
a minute.

For repositories at Azure DevOps, the remediator needs a token that can write instead. See
[Connect Azure DevOps](../../server/azure-devops/).

### 2. Declare the connection read-write

In the control repo, set the connection's mode.

```yaml title="lanterna-rubra.yml"
connections:
  - id: main
    provider: github
    organization: your-organization
    mode: read-write        # the default is read-only
```

The mode in effect is the lesser of what you declare and what the provider grants. A connection
declared `read-write` whose App lacks a permission stays read-only and tells you which one is
missing.

### 3. Run a remediator

The `remediator` is the only part of the server that writes to repositories. The `all` role
includes it, so a single-container installation already has one. In a deployment split by roles
it's a process of its own. See [Roles and deployments](../../server/roles/).

:::caution[A personal token never writes]
An installation that uses `LR_GITHUB_TOKEN` in place of a GitHub App can't open pull requests,
whatever the connection declares.
:::

### Check what the server can do

```bash
lr server remediation
```

```text
Writing is not paused.
  remediator: server-1-4f2a…
  connection main: read-write
  fixes: none
```

A connection that can't be written to is listed as `read-only` with the reason: not declared, a
permission not granted, or no remediator running. The **Remediation** page of the web UI shows
the same.

## Start in dry-run mode

For the first week, set `remediation.dryRun: true` in the control repo.

```yaml title="lanterna-rubra.yml"
remediation:
  dryRun: true
```

Everything happens except delivery. Fixes are generated, checked, stored and shown as diffs, and
the server makes no request that changes anything. When the diffs show what you expect, turn
dry-run mode off.

:::caution[Policies that already say auto]
A policy may have said `fix.mode: auto` long before the installation could write. From the first
night on which a connection is read-write, the server acts on it. Before you change the
connection, run `lr server remediation` or open the **Remediation** page. Both say how many pull
requests would be opened if the connection were read-write. If the number isn't what you want,
set those policy entries to `manual` first, or begin in dry-run mode.
:::

## Ask for a fix

### In the web UI

Open a repository's page. Each failing recipe that comes with a fix has a **Fix…** link. The
page behind it has two buttons.

- **Propose fix** generates the change, checks it and opens the pull request.
- **Show the change first** stops at the checked change and shows it as a diff. Nothing is
  delivered. This works on a read-only connection too, because it only reads.

### From a terminal

Look at the change first with `--preview`.

```bash
lr server fix your-organization/billing-api license-exists --preview
```

```text
fix 12  license-exists on your-organization/billing-api: change only
  Add a LICENSE
  Only the change was asked for: nothing is delivered.
  files: 1 added — LICENSE
  asked for by ci at 2026-12-17T09:14:02.000Z

--- /dev/null
+++ b/LICENSE
@@ -0,0 +1,3 @@
+…
```

Then ask for the pull request. `--wait` waits until the fix has ended.

```bash
lr server fix your-organization/billing-api license-exists --wait
```

```text
fix 13  license-exists on your-organization/billing-api: open
  Add a LICENSE
  pull request: https://github.com/your-organization/billing-api/pull/41
  files: 1 added — LICENSE
  asked for by ci at 2026-12-17T09:15:40.000Z
```

List fixes and what became of them with `lr server fixes`. Show one with its history and its
change with `lr server fixes --id 13 --diff`. The same is available through
[the API](../../reference/api/).

A fix is carried out by a run of its own kind, `fix`, which waits its turn behind a run in
progress. The change is generated on the head of the default branch as it is at that moment. The
diff is the same one `lr fix` prints for that content and catalog.

### What is checked before anything is sent

| The fix… | Outcome |
| --- | --- |
| throws, or returns no title and body | Rejected. |
| changes nothing | Rejected. |
| names a path outside the repository, or inside `.git` | Rejected. |
| changes more than `remediation.maxFiles` files or writes more than `remediation.maxChangeSetMb` | Rejected. |
| touches a path matched by `remediation.forbiddenPaths` | Rejected, with the path. |
| touches a workflow file where that isn't allowed | Rejected, with the path. |
| leaves the check failing, or breaks a recipe it depends on | Rejected. |
| is no longer needed because the recipe passes on the current head | Ends as *not needed*. |

A rejected fix is recorded with its reason. The server makes no request to the provider for it.

### When a fix can't be asked for

The server answers at once with `409` and one of these codes. The web UI shows the reason in
place of an enabled button.

| Code | Meaning |
| --- | --- |
| `read_only` | The connection can't be written to, with the reason. You can still ask for the change only. |
| `no_fix` | The recipe has no fix. |
| `fix_disabled` | A policy sets `fix.mode: disabled` for the recipe here. |
| `not_failing` | The recipe doesn't fail here, is exempt, or isn't applied. |
| `fix_in_progress` | A fix for this recipe here is under way, or its pull request is open. |
| `declined` | A person closed the last pull request for it. See [What happens afterwards](#what-happens-afterwards). |
| `paused` | [Everything is stopped](#stop-everything). |
| `repository_limit` | The repository already has `remediation.maxOpenPerRepository` open pull requests from Lanterna Rubra. |

## What the pull request looks like

| Part | What it holds |
| --- | --- |
| **Branch** | `lanterna-rubra/<recipe-id>`. For a package's recipe, `lanterna-rubra/<namespace>--<id>`. One branch and at most one open pull request per recipe and repository. |
| **Commit** | One commit holding exactly the change, on top of the exact commit the fix was checked on. It's made as the App, and GitHub shows it as **Verified**. |
| **Title** | The fix's title, behind `remediation.titlePrefix`. |
| **Body** | What is wrong (the check's message), why the standard exists (the recipe's description and link), what the pull request changes, and what to do if the change isn't wanted, including your own words from `remediation.exemptionHelp`. |
| **Footer** | A machine-readable comment: recipe, version and the hash of the change. |
| **Labels** | `lanterna-rubra` and the recipe's category, where the repository already has labels of those names. The server creates none. |

Text that comes from a recipe can't mention people or close issues: it's made inert before it's
posted.

Delivery is a sequence of steps, and each step first looks at what is already there. A server
that stops in the middle continues where it stopped. Nothing is opened twice.

:::note[At Azure DevOps]
A few details differ there: the commit isn't signed, labels are created by being put on, and a
long description is split into the pull request and a comment. See
[Connect Azure DevOps](../../server/azure-devops/).
:::

## What happens afterwards

In every run, the server reads the state of its open pull requests and follows what people did
with them.

| What happened | What the server does |
| --- | --- |
| **Merged** | The fix ends as *merged*. The run evaluates the new head. When the recipe passes, the finding closes as fixed and the record says this pull request fixed it. If the recipe still fails, the finding stays open and you can ask for a new fix. |
| **Closed by a person**, or its branch deleted | The fix ends as *declined*. For `remediation.declineCooldownDays`, nothing is proposed for that finding by itself. |
| **A person pushed to the branch** | From then on the branch is theirs. The server never moves it and never deletes it. If the finding is resolved another way, it says so once in a comment and leaves the pull request open. GitHub's own **Update branch** doesn't count as a person's commit. |
| **No longer needed** | The finding was fixed by hand or exempted, or the recipe was removed, no longer applies or had its fix disabled. The server closes the pull request with a comment that says which, and deletes its branch. This isn't a decline, so nothing cools down. |
| **The recipe changed**, or the pull request can no longer be merged | The fix is generated again on the current head, and the same pull request is updated in place with a comment. A base branch that merely moved is left alone. |
| **The repository** was archived, deleted or left the scope | The fix ends as *abandoned*. Nothing is written. |

### Asking again after a decline

A declined pull request is a person saying *not this, not now*. During the cool-down, a person
can still ask for the fix on purpose with `--override`.

```bash
lr server fix your-organization/billing-api license-exists --override
```

The audit log records that the cool-down was overridden. The web UI has no button for this.

## Stop everything

Two switches each stop every write to every repository at once. Work that is under way stops
before its next request. After the pause it's completed, not begun again.

- **In the control repo.** Set `remediation.paused: true`. A pause declared here can only be
  lifted here.
- **As an operator.** Click **Pause everything** on the Remediation page, or run the command
  below. Both the pause and the resume are in the audit log with who and why.

```bash
lr server remediation pause --reason "Reviewing the license fix"
```

```bash
lr server remediation resume
```

While writing is paused, runs go on. They evaluate and follow pull requests, and write nothing.

## Limits on a single fix

These settings live in the `remediation` section of
[`lanterna-rubra.yml`](../../reference/config-file/).

| Setting | Default | What it limits |
| --- | --- | --- |
| `maxOpenPerRepository` | 3 | Open pull requests from Lanterna Rubra in one repository, whoever asked. |
| `maxFiles` | 100 | The most files one fix may change. |
| `maxChangeSetMb` | 1 | The most content one fix may write. |
| `forbiddenPaths` | none | Globs of paths no fix may touch. |
| `declineCooldownDays` | 30 | After a declined pull request, how long nothing is proposed by itself for that finding. |

A fix that a person asks for isn't counted against the per-run limits that apply to
[auto mode and campaigns](../auto-and-campaigns/#limits).

### Workflow files

A fix may change files under `.github/workflows/` only where the connection says
`allowWorkflows: true` **and** the App was granted **Workflows: Read and write**. Otherwise such
a fix is rejected before anything is sent.

### The pace of writing

Requests that create content are paced per connection, apart from the pace of reading. The
defaults are 60 a minute and 400 an hour, set with `LR_WRITE_REQUESTS_PER_MINUTE` and
`LR_WRITE_REQUESTS_PER_HOUR`. A delivery takes at least four such requests, so a run that opens
fifty pull requests spends a few minutes on delivery alone.

## Who can write

Only the `remediator`. For each delivery it creates a token for that one repository, with
permission to write contents and pull requests and nothing else. It uses the token and drops it.
Tokens are never stored and never logged.

Workers run recipes and fixes, and they are only ever handed tokens that can read, whatever the
App may do. A recipe's code sees no token at all.

If you want the key that can write on one machine and nowhere else, give the remediator a GitHub
App of its own with `LR_GITHUB_WRITE_APP_ID` and `LR_GITHUB_WRITE_PRIVATE_KEY_FILE`. The first
App then needs no write permission. See
[Environment variables](../../reference/environment/).

## What it never does

With write access, whatever the mode and whatever a recipe says, Lanterna Rubra never does any
of these.

- **Merge, approve or turn on auto-merge.** People and the repository's own rules decide what is
  merged.
- **Push to a default branch**, or to any branch it didn't make. Every change is a commit on
  `lanterna-rubra/<recipe-id>`, offered as a pull request.
- **Overwrite a person's commits.** A branch somebody pushed to is theirs from then on.
- **Open a second pull request for the same thing.** One recipe in one repository has at most
  one open pull request and one branch.
- **Create labels or mention people.**
- **Deliver a change it didn't check**, or one made on a different commit from the one its pull
  request starts from.

## Where next

- [Auto mode and campaigns](../auto-and-campaigns/) to open pull requests without anyone asking.
- [Give a recipe a fix](../write-fixes/) to write fixes that reviewers merge.
- [Limits of this version](../../reference/limits/) for what fixes don't do yet.
