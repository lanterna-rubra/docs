---
title: Create the GitHub App
description: Create and install the GitHub App that Lanterna Rubra reads your organization through, and hand its ID and key to the server.
sidebar:
  order: 2
---

Lanterna Rubra reads an organization through a GitHub App that you create and own. The App
exists only in your organization, and its key stays on your server. This page takes you from
nothing to an App ID and a private key, and covers the variations: several organizations,
GitHub Enterprise Server, and write access for fixes.

## Create the App

In the organization, open **Settings → Developer settings → GitHub Apps → New GitHub App**.

| Field | What to enter |
| --- | --- |
| **GitHub App name** | Anything, for example `Lanterna Rubra (your-organization)`. |
| **Homepage URL** | Anything, for example the URL of your control repo. |
| **Webhook** | Clear **Active**. This version does not use webhooks. |
| **Where can this GitHub App be installed?** | **Only on this account.** |

### Set the permissions

Give the App these five permissions, all **Read-only**, and no others.

| Scope | Permission | What Lanterna Rubra reads |
| --- | --- | --- |
| Repository | **Metadata** | The list of repositories and their settings. |
| Repository | **Contents** | The files of each repository's default branch. |
| Repository | **Administration** | Branch protection of the default branch. |
| Organization | **Members** | Members and teams, for recipes that check ownership. |
| Organization | **Custom properties** | Repository attributes, for policies. |

Click **Create GitHub App**.

### Save the App ID and the key

1. On the App's page, note the **App ID**.
2. Under **Private keys**, click **Generate a private key**. Your browser downloads a `.pem`
   file. This is the only copy, so store it like a password.

## Install it

On the App's page, click **Install App** and choose the organization. Select **All
repositories**, or pick repositories if only some are to be evaluated. The control repo must
be among them.

Lanterna Rubra cannot see a repository the App is not installed on.

## Give it to the server

| Setting | Value |
| --- | --- |
| `LR_GITHUB_APP_ID` | The App ID. |
| `LR_GITHUB_PRIVATE_KEY_FILE` | The path of the `.pem` file. With Docker Compose, set `LR_GITHUB_PRIVATE_KEY_PATH` in `.env` instead and Compose mounts the file for you. |
| `LR_GITHUB_INSTALLATION_ID` | Optional. Without it, the server looks up the installation of each organization named in `lanterna-rubra.yml`. |

You can also give the key directly in `LR_GITHUB_PRIVATE_KEY`. Line breaks written as `\n` are
understood.

Then name the organization as a connection in the control repo.

```yaml title="lanterna-rubra.yml"
connections:
  - id: main
    provider: github
    organization: your-organization
```

## Several organizations

One App can serve several organizations, and personal accounts too.

1. Create the App with **Where can this GitHub App be installed?** set to **Any account**.
2. Install it on each organization.
3. Name each one as a connection.

```yaml title="lanterna-rubra.yml"
connections:
  - id: platform
    provider: github
    organization: first-organization
  - id: research
    provider: github
    organization: second-organization
```

The App ID and the private key are the same for all of them.

:::caution[Leave the installation ID unset]
With several organizations, do not set `LR_GITHUB_INSTALLATION_ID`. The server finds each
organization's installation by name. With the setting, it would use one installation for
everything.
:::

A few things follow from this setup.

- GitHub counts its rate limits per installation, and so does the server. Each connection has
  its own hourly budget and its own pace.
- An App that any account can install is public. Anyone can find it and install it on their
  own account. That gives them nothing of yours, and the server reads only the connections
  you name. Once the App is installed elsewhere, GitHub does not let you make it private again
  until those installations are removed.
- A personal account goes under `organization` like any other. It has no teams and no custom
  properties, and its owner is its only member.

## GitHub Enterprise Server

Set `apiUrl` on the connection.

```yaml title="lanterna-rubra.yml"
connections:
  - id: main
    provider: github
    organization: your-organization
    apiUrl: https://github.example.com/api/v3
```

## What the server does with the key

- The **scheduler** holds the key. It lists repositories and reads their settings, the
  members and the teams.
- For each repository it evaluates, the scheduler creates an installation token that can read
  **that repository only** and is valid for an hour. It hands the token to the worker that
  holds the job. Workers never see the key.
- Recipe code never sees a token. The worker downloads the files, and the recipe runs in a
  separate process without credentials.
- Tokens and keys are never written to the database or the logs.

[Roles and deployments](../roles/) shows which part of the server holds which credential.

## Without an App

For a trial, a token works in place of the App. Set `LR_GITHUB_TOKEN` (or
`LR_GITHUB_TOKEN_FILE`) instead of the App's ID and key. Use a fine-grained token with the
same read-only permissions.

The server then uses that one token for everything, and every worker job receives it. A token
can never open pull requests. Move to an App before the installation matters.

## Let it open pull requests

Reading needs nothing beyond the five permissions above. For [fixes](../../guides/fixes/),
change the App's repository permissions.

| Permission | Level | Used for |
| --- | --- | --- |
| **Contents** | Read and write | The branch and the commit of a fix. |
| **Pull requests** | Read and write | Opening, updating, commenting on and closing its pull requests. |
| **Workflows** | Read and write | Only if fixes are to change files under `.github/workflows/`. |

An organization owner approves the change for each organization the App is installed on.
Until then the App keeps what it had. The server learns what was granted within a minute.
`lr server remediation` shows it.

Write permission on the App is not enough by itself. The connection must also say
`mode: read-write`, and a remediator must be running. [Let it open pull requests](../../guides/fixes/)
walks through all three.

Whatever the App may do, the tokens workers receive can only read: the server asks GitHub for
read permissions by name. A token that can write is made by the remediator, for one
repository and one delivery.

### A second App for writing

You can keep the key that can write on one machine and nowhere else. Create a second App
with the write permissions above, install it on the same organizations, and give it to the
remediator only.

| Setting | Value |
| --- | --- |
| `LR_GITHUB_WRITE_APP_ID` | The ID of the second App. |
| `LR_GITHUB_WRITE_PRIVATE_KEY_FILE` | The path of its private key. `LR_GITHUB_WRITE_PRIVATE_KEY` gives the key directly. With Docker Compose, set `LR_GITHUB_WRITE_PRIVATE_KEY_PATH` in `.env`. |
| `LR_GITHUB_WRITE_INSTALLATION_ID` | Optional. Skips looking its installation up. |

The first App then needs no write permission at all.

## Sign people in with it

The same App can sign people in to the web UI. That takes a callback URL and a client secret
on the App, and no extra permission. See [Sign-in and sessions](../sign-in/).

## When a later version needs another permission

GitHub asks an organization owner to approve the new permission. Until someone approves it,
the App keeps working with what it has.

## Where next

- [Install with Docker Compose](../install/) to give the App to a server.
- [Sign-in and sessions](../sign-in/) to let people sign in with their GitHub accounts.
- [Let it open pull requests](../../guides/fixes/) once you trust what it reads.
