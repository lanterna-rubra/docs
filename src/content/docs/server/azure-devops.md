---
title: Connect Azure DevOps
description: Connect a project of Azure DevOps Services with personal access tokens or a service principal, and learn what differs there from GitHub.
sidebar:
  order: 3
---

Lanterna Rubra reads the repositories of a project at Azure DevOps Services
(`dev.azure.com`) and, where you allow it, opens pull requests there. This page sets up the
account, the credentials and the connection, then lists what works differently than on GitHub.

:::note[From version 0.7]
Azure DevOps is a provider from version 0.7. An installation can have connections at Azure
DevOps and at GitHub at once. Recipes, policies, exemptions, scores and fixes work the same
for both. Azure DevOps Server and managed identities are not supported.
:::

## 1. Prepare an account for the engine

A personal access token belongs to an account. Whatever the token does, it does as that
account, and it reaches what that account reaches. Create the tokens for **a service account
that no person works as**, not for your own.

- Pull requests the engine opens are opened by that account, and its commits are that
  account's pushes.
- When **that account** abandons a pull request, the engine takes it for its own doing, not
  for a refusal. If a person works as the account and abandons one, nothing cools down and
  the engine may propose the same fix again.
- The tokens reach what the account is a member of. Add it to the projects the installation
  reads, and to nothing else.

Give the account these permissions in each project.

| To | The account needs | The built-in group that has it |
| --- | --- | --- |
| Read | Read access to the repositories | *Readers* |
| Open pull requests | *Contribute*, *Create branch* and *Contribute to pull requests* on the repositories | *Contributors* |

The server asks the service whether the account has the write permissions. A connection that
lacks one stays read-only and names the missing permission.

## 2. Create the two tokens

Sign in as that account and open **User settings → Personal access tokens → New Token**.
Do this twice. Each time, choose the organization, an expiry date you will remember, and
**Custom defined** scopes.

| Token | Scopes | Goes to |
| --- | --- | --- |
| The one that reads | **Code: Read** and **Project and Team: Read** | The scheduler, as `LR_AZURE_DEVOPS_TOKEN`. Workers receive it for the job they do. |
| The one that writes | **Code: Read & write** and **Project and Team: Read** | The remediator alone, as `LR_AZURE_DEVOPS_WRITE_TOKEN`. |

*Code* covers repositories, branches, files, branch policies and pull requests. With *write*
it also pushes branches and opens pull requests. *Project and Team* covers the project, its
teams and their members, for recipes that ask who is in the organization.

:::caution[These scopes are the documented minimum]
The server has been run against the service with broader tokens than these, not with tokens
this narrow. If the service refuses a request, the run says which one, and the token needs
the scope that request names.
:::

You can give the same token for both purposes. You then lose what the second token is for:
keeping the credential that can write in one process and nowhere else.

## 3. Add the connection

In the control repo, add a connection for the project.

```yaml title="lanterna-rubra.yml"
connections:
  - id: payments
    provider: azure-devops
    organization: contoso            # as in https://dev.azure.com/contoso
    project: Payments Platform       # one project, by the name the service shows
```

A connection is **one organization and one project**. For another project, add another
connection with another `id`. The tokens are the same for all of them, so the account must be
a member of each project. `apiUrl` and `allowWorkflows` belong to GitHub connections and are
refused here.

Here is how repositories are named at this provider.

- A repository's full name is `<project>/<repository>`, for example
  `Payments Platform/billing-api`. Names may contain spaces.
- A policy or an exemption names one as `azure-devops:Payments Platform/billing-api`.
- A selector can pick the provider or a project by attribute.

```yaml
selector:
  attributes:
    provider: azure-devops
    project: Payments Platform
```

A repository that is disabled at the service, or has no commit, is listed and left out of
scope with that reason, like an archived or empty repository on GitHub.

## 4. Give the tokens to the server

| Variable | Roles | What it is |
| --- | --- | --- |
| `LR_AZURE_DEVOPS_TOKEN` | `all`, `scheduler` | The token that reads. You may give it to a `remediator` as well. |
| `LR_AZURE_DEVOPS_WRITE_TOKEN` | `all`, `remediator` | The token that writes. Optional: without it every connection at Azure DevOps is read-only. |

Either can be a file instead: `LR_AZURE_DEVOPS_TOKEN_FILE` and
`LR_AZURE_DEVOPS_WRITE_TOKEN_FILE`. A `worker` or an `api` process that is given either token
refuses to start. So does a `scheduler` that is given the one that writes.

How you set them depends on the deployment.

- **Docker Compose.** Both are lines of `.env`. `compose.roles.yml` hands the first to the
  scheduler and the second to the remediator. The Compose files also ask for a GitHub App. For
  an installation with Azure DevOps alone, remove the `LR_GITHUB_*` lines and the
  `github_private_key` secret from your copy.
- **Kubernetes manifests.** Add two keys to the Secret: `azure-devops-token` and
  `azure-devops-write-token`. The scheduler reads the first, the remediator the second.
- **The Helm chart.** Add the same two keys and set `azureDevOps.enabled: true`, with
  `azureDevOps.write: true` for the second. With `azureDevOps.enabled`, `github.appId` is no
  longer required.

A remediator needs credentials that can write at one provider at least: a GitHub App, or this
token.

## Let it open pull requests

As on GitHub, nothing is written until three things hold.

1. The remediator holds the token that writes, and its account may contribute, create
   branches and contribute to pull requests in the project.
2. The connection says `mode: read-write`.
3. A remediator is running.

`lr server remediation` and the **Remediation** page of the web UI say for each connection
whether it can be written to. If not, they say why: not declared, no token that writes (with
the variable's name), a scope the token lacks, or a permission the account lacks.
[Let it open pull requests](../../guides/fixes/) covers the rest.

## Use a service principal instead of tokens

Where your Azure DevOps organization is connected to Microsoft Entra ID, the engine can work
as an application of that directory. Nobody signs in as it, and the directory gives it tokens
that last about an hour. The server asks for a new one before the old one runs out.

:::caution[Not yet verified against Microsoft Entra ID]
Service principals are built and tested against a stand-in for the directory and the
service. They have not been run against Microsoft Entra ID itself.
:::

1. **In Microsoft Entra ID**, open **App registrations → New registration**. Give it a name,
   a single tenant and no redirect address. Note the **Directory (tenant) ID** and the
   **Application (client) ID**. Under **Certificates & secrets**, create a **client secret**
   or upload a **certificate**. The application needs no API permission there.
2. **In Azure DevOps**, open **Organization settings → Users → Add users** and find the
   application by its name. Give it access level *Basic*. Add it to the projects the
   installation reads: as *Readers* for the one that reads, as *Contributors* for the one
   that writes.
3. **Give it to the server**, in place of the token it replaces.

| Variable | What it is |
| --- | --- |
| `LR_AZURE_DEVOPS_TENANT_ID` | The directory's ID. |
| `LR_AZURE_DEVOPS_CLIENT_ID` | The application's ID. |
| `LR_AZURE_DEVOPS_CLIENT_SECRET` | Its client secret. Or a file: `LR_AZURE_DEVOPS_CLIENT_SECRET_FILE`. |
| `LR_AZURE_DEVOPS_CERTIFICATE_FILE` | Instead of a secret: a file with the certificate and its private key, both in PEM. The key is an RSA key without a passphrase. |

The same four names after `LR_AZURE_DEVOPS_WRITE_` describe the principal that writes. Only
the remediator gets those. Two applications, one that reads and one that writes, keep the
write credential in one process, as the two tokens do.

The server checks the combination at start-up.

- A token and a principal for the same purpose are refused.
- A principal with both a secret and a certificate, or with neither, is refused.
- A token for reading and a principal for writing, or the other way round, is allowed.

In the Helm chart, set `azureDevOps.principal.tenantId` and `.clientId`, plus
`azureDevOps.principal.certificate: true` for a certificate. The Secret then holds
`azure-devops-client-secret` or `azure-devops-certificate` in place of `azure-devops-token`.
For the principal that writes, use `azureDevOps.writePrincipal` and
`azure-devops-write-client-secret` or `azure-devops-write-certificate`. In Compose, the
variables are lines of `.env`. For a directory in another cloud than the public one, name its
sign-in address in `LR_AZURE_DEVOPS_LOGIN_URL` (`azureDevOps.loginUrl` in the chart).

The secret and the certificate expire on the day you chose when you made them. From then on
the directory gives no token, and runs fail saying so.

## What is different from GitHub

The engine does not pretend Azure DevOps is GitHub. A setting the service has no counterpart
for is **absent**, never `false`. A recipe that has nothing to read there is
`not_applicable`, with that reason.

### What recipes see

| | At Azure DevOps |
| --- | --- |
| Protection of the default branch | Read from **branch policies**. A policy counts when it is enabled, blocks, and applies to the default branch: by name, by a prefix, as "the default branch", or to the whole project. With one, the branch is protected and requires a pull request. |
| Required approvals | The *minimum number of reviewers* policy. |
| Required checks | *Build validation* and *status check* policies. |
| Merge methods | The *merge strategy* policy. Without one, all are allowed. |
| Description, topics, languages, custom properties | None. A repository there has none. |
| Time of the last push | Not reported. |
| Archived repositories | The service has no archive. A disabled repository is left out as an archived one is. |
| Code owners | There is no CODEOWNERS file. Reviewers by path are a branch policy, available in the settings' `raw`. |
| Pull request template | Read from `.azuredevops/`, `.vsts/`, `docs/` and the root, not from `.github/`. |
| Pipelines | Recipes read files. A pipeline defined in the service and not in the repository is not seen. |
| Files in LFS | Read as their pointer. |

[Repository settings](../../reference/repository-settings/) lists each setting field and
which of them Azure DevOps reports. The [community library](https://github.com/lanterna-rubra/recipes)
says in its index which recipes are for which provider.

### How fixes are delivered

| | At Azure DevOps |
| --- | --- |
| The commit | A push by the tokens' account. It is not signed. |
| The text of a pull request | The service accepts 4,000 characters. What the fix is and the engine's footer are always whole. What does not fit is posted as a comment. |
| Labels | `lanterna-rubra` and the recipe's category are added. At Azure DevOps a label exists once it is used. |
| A fix that adds an executable file | Refused, with that reason. A push through the service's API cannot make a file executable. A fix that edits an executable file leaves it executable. |
| Pipeline files | Changed like any other file. There is nothing like `allowWorkflows`. |
| A branch deleted under an open pull request | The service leaves the pull request open. The engine treats the deleted branch as a refusal, says so in the pull request and closes it. |
| Who closed it | Abandoned by another account: declined, and nothing is proposed there for a while. Abandoned by the tokens' account: the engine's own doing. |

### What a credential reaches

On GitHub a worker receives a token made for its job: one repository, read-only, for an hour.
Azure DevOps has no such token. There, **a worker receives the token that reads**, as it is,
and holds it in memory until the job ends.

| In the hands of | GitHub | Azure DevOps, with tokens | Azure DevOps, with service principals |
| --- | --- | --- | --- |
| A worker, during a job | One repository, read, for at most an hour | Every repository the token that reads reaches, for as long as the token lives | Every repository the principal that reads reaches, for at most an hour |
| The remediator | One repository for each delivery | Every repository the token that writes reaches | Every repository the principal that writes reaches, plus its secret or certificate |
| The recipe process | Nothing | Nothing | Nothing |

A recipe runs with no credential at both providers. The difference is what a worker's own
process gives away if it is taken over. Limit that with the narrowest scopes, a short token
life, and an account that is a member of the projects the installation reads and no others. A
service principal also limits it in time: what a worker holds is good for an hour, and the
secret that makes new tokens never leaves the scheduler.

## Keep the control repo at Azure DevOps

`LR_CONTROL_REPO` can be a repository there.

```dotenv title=".env"
LR_CONTROL_REPO=https://dev.azure.com/contoso/Platform/_git/lr-control
```

The server reads it with the token that reads, so that token's account must reach it. A URL
at GitHub is read with the GitHub App. The server picks the credentials from the URL's host.

## Check a repository from your machine

`lr run --repo` and `lr fix --repo` accept the same kind of URL.

```bash
AZURE_DEVOPS_EXT_PAT=… lr run --repo https://dev.azure.com/contoso/Payments%20Platform/_git/billing-api
```

`lr` reads the token from `AZURE_DEVOPS_EXT_PAT`, the variable Azure's own command line
reads, or from `LR_AZURE_DEVOPS_TOKEN`. It never takes a token on the command line.
[Check a repository from your machine](../../guides/run-locally/) has the details.

## Pacing

Azure DevOps counts its rate limit in its own units and shows nothing of it until a caller
comes near. The server paces itself in requests. Fetching a repository takes three, and
`LR_AZURE_DEVOPS_REQUESTS_PER_MINUTE` sets how many a connection may spend per minute. The
default is `600`, which is two hundred repositories a minute.

Whatever you set, the server obeys the service. It waits out a delay the service asks for.
When the service says nothing remains, the connection pauses until it says otherwise, and the
run goes on with the other connections. Lower the number if runs are told to wait. Raise it
if the pace, and never the service, holds runs back.

## When a token expires

A personal access token lasts a year at most. From the day it expires, the service refuses
it. Runs fail at the inventory stage and say the token was not accepted. Nothing stored is
lost.

Create a new token, give it to the server and restart the roles that hold it. Nothing in the
server reminds you, so put the date in a calendar.

## What has been verified

Against the service itself, in a project kept for tests: complete runs through the server,
repository settings under differing branch policies, the content of a commit, and fixes as
pull requests that were opened, updated in place, merged, abandoned, had their branch deleted
and were closed by the engine.

Not verified against the service: a pull request abandoned by an account other than the
engine's, tokens with only the minimum scopes above, the service over its rate limit, and a
project with thousands of repositories.

## Where next

- [Let it open pull requests](../../guides/fixes/) once the connection reads well.
- [Repository settings](../../reference/repository-settings/) for what a recipe can read at
  each provider.
- [Environment variables](../../reference/environment/) for every Azure DevOps setting.
