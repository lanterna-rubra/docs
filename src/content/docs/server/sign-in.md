---
title: Sign-in and sessions
description: Let people sign in to the web UI with their GitHub accounts, decide who may, and understand how sessions work.
sidebar:
  order: 4
---

People reach the web UI by signing in. There are two ways in, and the server keeps no
passwords of its own.

- **GitHub**, through the GitHub App the server already reads with. Nobody is registered
  anywhere: who may sign in follows from the organizations the server is connected to.
- **An API token**, one of `LR_API_TOKENS`, typed into the sign-in page. This always works.
  It is how you enter an installation before GitHub sign-in is set up.

Scripts and CI jobs do not sign in. They send a token with each request. See
[Use the API](../../guides/api/) for making tokens for automation.

## Set up sign-in through GitHub

### On the App

Open the page of your [GitHub App](../github-app/). Under **General**:

1. Set the **Callback URL** to the address people reach the server at, followed by
   `/auth/github/callback`. For example `https://lanterna.example.com/auth/github/callback`.
   The address must match exactly, port included.
2. Under **Client secrets**, click **Generate a new client secret**. GitHub shows it once.
3. Note the **Client ID** at the top of the page. It is not the App ID.

Leave **Request user authorization (OAuth) during installation** unchecked, and add no
permissions. Signing in asks GitHub one question, "who is this?", and that needs none.

:::tip[Try it on your own machine]
An App can have up to ten callback URLs. Add `http://localhost:8080/auth/github/callback`
next to the real one to try sign-in locally.
:::

### On the server

| Setting | Value |
| --- | --- |
| `LR_PUBLIC_URL` | The address people reach the server at, without a path: `https://lanterna.example.com`. |
| `LR_SIGNIN_GITHUB_CLIENT_ID` | The App's Client ID. |
| `LR_SIGNIN_GITHUB_CLIENT_SECRET_FILE` | The path of a file that holds the client secret. `LR_SIGNIN_GITHUB_CLIENT_SECRET` gives it directly. |

These settings belong to the process that serves the API: the `api` role, or `all`. They
cannot read a repository. The App's private key stays with the scheduler.

Restart the server. The sign-in page now offers **Sign in with GitHub**.

## Who may sign in

- **Members of every connected organization**, as the nightly inventory reads them. Someone
  who joins the organization can sign in after the next run. Someone who leaves cannot sign in
  again after it. A member's teams become the groups of their session, as
  `<organization>/<team>`.
- **The owner of a connected personal account.** A personal account has no members.
- **The logins in `LR_SIGNIN_USERS`**, separated by commas. Use this for people outside the
  organizations, and for the first sign-in on a new installation, before its first run has
  read any member.

Set `LR_SIGNIN_ORG_MEMBERS=false` to admit only the logins in `LR_SIGNIN_USERS`.

Anyone else who completes GitHub's page is told that their account may not sign in here. The
attempt is written to the audit log.

The server identifies a person by GitHub's numeric account ID, so a renamed account is still
the same person. Whether someone *may sign in* is decided by login, at the moment they sign in.

What a signed-in person may do is decided by the installation's access policy. Without a
policy of your own, everyone who may sign in can read everything and start runs. See the
permissions in the [REST API reference](../../reference/api/).

## What happens during sign-in

1. The server sends the browser to GitHub with the App's client ID, a random `state` and a
   PKCE challenge. A short-lived cookie remembers the `state` and the PKCE verifier.
2. GitHub sends the browser back with a one-time code. The server accepts it only when the
   `state` matches what that browser was given. It exchanges the code, with the client secret
   and the verifier, for a token of that user.
3. With that token the server asks GitHub who the user is, **revokes the token** and forgets
   it. The token is never stored, never logged and used for nothing else.
4. The server opens a session.

The first time, GitHub asks the person whether to let the App know who they are. The App
gains no access to anything of theirs.

## Sessions

A session is a row in the database and one cookie in the browser.

- Scripts cannot read the cookie (`HttpOnly`). The browser does not send it with requests
  other sites make (`SameSite=Lax`). When `LR_PUBLIC_URL` is an `https` address, the cookie is
  sent only over HTTPS and bound to that exact host (`Secure`, `__Host-`).
- The database holds a hash of the cookie's value. Reading the database, or a backup of it,
  does not let anyone become a signed-in user.
- A session ends at sign-out, after `LR_SESSION_IDLE_MINUTES` without a request (default
  `720`, half a day), and at the latest `LR_SESSION_MAX_HOURS` after it began (default `168`,
  a week).
- A session opened with an API token ends when that token is removed from `LR_API_TOKENS` or
  replaced. For a managed token, it ends when the token is revoked or expires.
- A request that changes something, such as starting a run or signing out, is accepted from a
  session only when the browser says it comes from the server's own pages (`Origin`, or
  `Sec-Fetch-Site: same-origin`). A page on another site cannot make a signed-in browser act.
  Requests that carry a token instead of a session are exempt: a browser never attaches a
  token by itself.

Sign-ins, refused sign-ins and sign-outs go to the audit log. A run that a person starts
carries their login and ID.

### Remove someone's access

Removing someone from the organization or from `LR_SIGNIN_USERS` takes effect at their next
sign-in. To end sessions at once, delete them from the database.

```sql
delete from session where login = 'their-login';
```

`delete from session` without a condition ends every session.

## Behind a proxy

Set `LR_PUBLIC_URL` to the address people use. The server takes its own origin from it, both
for the callback address it gives GitHub and for deciding which requests come from its own
pages. Without it the server goes by the address each request arrived at, which behind a
proxy is not the address in the browser.

## When signing in does not work

The sign-in page says which of these happened.

| The page says | What happened |
| --- | --- |
| The sign-in took too long or was started elsewhere | The answer from GitHub did not match a sign-in this browser began within the last ten minutes. The tab was left open, cookies are blocked, or the link was opened in another browser. Start again. |
| The sign-in was cancelled | The person chose **Cancel** on GitHub's page. |
| GitHub did not complete the sign-in | GitHub refused the exchange or could not be reached. The server's log has the reason. `incorrect_client_credentials` means the client ID or secret is wrong. |
| This account may not sign in here | The account is neither a member of a connected organization nor named in `LR_SIGNIN_USERS`. |

If GitHub itself shows *"The redirect_uri is not associated with this application"*, the
App's callback URL and `LR_PUBLIC_URL` do not agree.

## Limits

- The server signs people in at github.com. Sign-in against GitHub Enterprise Server has not
  been tried. `LR_GITHUB_API_URL` moves sign-in, together with everything else, to another
  address.
- Sign-in through an OpenID Connect provider is not built.

## Where next

- [Use the API](../../guides/api/) to make tokens for scripts and CI jobs.
- [Find answers in the web UI](../../guides/web-ui/) once people are in.
- [Troubleshooting](../troubleshooting/) for problems beyond sign-in.
