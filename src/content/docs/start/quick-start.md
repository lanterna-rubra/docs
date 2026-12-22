---
title: Quick start with Docker Compose
description: Try Lanterna Rubra locally with a read-only GitHub App. Write one changelog check, see it fail, fix it and apply it to more repositories.
sidebar:
  label: Quick start
  order: 2
tableOfContents:
  maxHeadingLevel: 2
---

Which of your projects ship without a changelog? Write that check once, run Lanterna Rubra
on your computer and see the answer in your browser. You'll start with a test repository,
add the missing file yourself and watch the result change from **Failing** to **Passing**.

Allow about 30 minutes. You'll use GitHub's web editor and two published Docker images.
You can leave Git, Bun and the `lr` CLI out of this trial.

:::note[What runs where]
The server, dashboard and PostgreSQL database run on your computer. Docker publishes the
dashboard at `127.0.0.1:8080`. You'll need internet access to pull the images and read real
repositories on GitHub.com. You won't need a public server, a tunnel or a webhook.
The App gets read access only. Lanterna Rubra can't push commits or open pull requests.
:::

## Before you start

- Pick **one GitHub owner**. This can be your personal account or an organization where you
  can create repositories and register and install an App. An organization owner can do all
  three. If you can only request installation, arrange for the owner to approve it.
- Use the owner's GitHub login wherever you see `acme-labs`. For example, if your projects
  live at `https://github.com/river-tools`, use `river-tools`. Keep the two repository
  names in this guide so you can copy the examples.
- Start [Docker Desktop or Docker Engine with Compose](https://docs.docker.com/compose/install/)
  on your computer. Use Linux containers and a local Docker context. The terminal examples
  use Bash or Zsh on macOS, Linux or Windows with WSL. On WSL, work in your Linux home folder.
- You'll use port `8080` (or [choose another port](#compose-or-sign-in-fails)).
  Run these commands in a terminal. Docker should print both
  a client and a server version, and the other commands should each print a version.

```bash
docker version
docker compose version
curl --version
openssl version
```

## 1. Register a GitHub App

Click your profile picture in the top right of GitHub. Follow the row for the owner you chose.

| Owner | Where to click |
| --- | --- |
| Personal account | **Settings → Developer settings → GitHub Apps** |
| Organization | **Your organizations → Settings** beside the organization, then **Developer settings → GitHub Apps** |

Click **New GitHub App**. On the [registration form](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app),
fill in these fields.

| Field | What to enter or select |
| --- | --- |
| **GitHub App name** | Try `acme-labs-lr-trial` with your own login. The name must be unique across GitHub. |
| **Homepage URL** | The GitHub page for your account or organization, e.g. `https://github.com/acme-labs`. |
| **Callback URL** and **Setup URL** | Leave both empty. You'll sign in to the dashboard with a local token. |
| **Request user authorization (OAuth) during installation** and **Enable Device Flow** | Leave both unchecked. |
| **Webhook** | Clear **Active**. Leave the webhook URL and secret empty. |

### Set the permissions

Under **Permissions**, expand **Repository permissions**. Use the dropdown beside each
permission to select **Read-only**. GitHub may already have selected **Metadata** for you.
For an organization, expand **Organization permissions** as well.

| Section | Permission | What Lanterna Rubra reads |
| --- | --- | --- |
| Repository | **Metadata** | Repository names and settings |
| Repository | **Contents** | The control files and each project's default branch |
| Repository | **Administration** | Protection rules on the default branch |
| Organization | **Members** | Members and teams for ownership checks |
| Organization | **Custom properties** | Repository attributes for policies |

Skip the two organization rows for a personal account. Organization permissions apply to
the organization even when you select individual repositories later. Leave all other
permissions at **No access**, including **Pull requests**. Leave event subscriptions empty.

Under **Where can this GitHub App be installed?**, select **Only on this account**.
Click **Create GitHub App** and confirm your identity if prompted.

### Save the App ID and download the key

1. On the App's settings page, copy the number beside **App ID**, for example `1234567`.
   You'll use it in `.env`. The **Client ID** and the installation number are different values.
2. Open **Credentials → Key pairs → New key**. If you see **Private keys** on the
   settings page instead, click **Generate a private key** there.
3. Your browser downloads a file ending in `.pem`. Locate it in Downloads and keep it intact.
   You'll move it into a private folder in step 4. You can skip **Generate a new client secret**.

:::caution[Keep the key off GitHub]
Anyone with the key can act as your App. Never commit it, even to a private repository.
GitHub keeps only the public part. If you lose the file, return to **Developer settings →
GitHub Apps → Edit** beside the App, [generate a replacement key](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/managing-private-keys-for-github-apps)
and delete the old key.
:::

Keep the App settings open in one tab. **Registering the App** gives it an identity.
You'll **install it** after both repositories exist so you can choose them by name.

## 2. Create the two repositories

In another tab, open GitHub's **+ → New repository** menu. Use the links below to prefill
each name. For each repository, set **Owner** to the account from step 1, choose **Private**,
turn on **Add README** and click **Create repository**.

| Repository | What goes in it |
| --- | --- |
| [Create `lanterna-control`](https://github.com/new?name=lanterna-control&visibility=private) | Your shared standards. You'll add three YAML files here. |
| [Create `lr-sandbox`](https://github.com/new?name=lr-sandbox&visibility=private) | A project to check. Leave just the README for now so the changelog check will fail. |

The README gives each repository a default branch. By default, Lanterna Rubra skips
empty, archived and disabled repositories and forks.

### Add the files in GitHub

Open **lanterna-control → Code**. For **each** of the three examples below, start at the
repository root on the default branch.

1. Click **Add file → Create new file** (or the **+** beside the file list).
2. In **Name your file…**, type the full path shown above the example. Each `/` creates
   a folder. Paste only the YAML into the editor, keeping the indentation.
3. Click **Commit changes…**, enter a message such as `Add changelog check`, choose the
   default branch if allowed and click **Commit changes**. If the branch requires a pull
   request, choose a new branch, click **Propose changes**, open the pull request and merge
   it after review.
4. Click **Code** to return to the root before creating the next file.

### Connect the owner

Replace `acme-labs` with the login from step 1. The field is called `organization` even
for a personal account. `main` is a connection name you choose independently of branch names.

```yaml title="lanterna-rubra.yml"
apiVersion: lanterna-rubra/v1
kind: Config
connections:
  - id: main
    provider: github
    organization: acme-labs
    mode: read-only
```

Lanterna Rubra has no recipes of its own. This file names no
[packages of recipes](../../guides/recipe-packages/) either, so the recipe you write next is
the only one in this trial and you can see exactly what it does.

### Write the recipe

This check looks for a file named exactly `CHANGELOG.md` at the root of the default branch.
It checks for the file's presence without judging what you wrote in it.

```yaml title="recipes/changelog-exists/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: changelog-exists
  version: 0.1.0
  title: Repository has a changelog
  severity: low
  category: documentation
spec:
  check:
    fileExists: CHANGELOG.md
  failureMessage: No CHANGELOG.md found at the repository root.
```

### Decide where it runs

The policy applies the recipe to every project in scope except `lanterna-control`.
The `*` matches the owner. The recipe ID must match the one you just committed.

```yaml title="policies/baseline.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: baseline
spec:
  selector:
    exclude:
      - repo: "github:*/lanterna-control"
  recipes:
    - id: changelog-exists
      enforcement: advisory
```

**Advisory** lets you collect findings without affecting scores. With only this recipe,
**Not scored** is the expected result.

Check the default branch against this layout. A YAML-only control repo needs no
`package.json` or lockfile. Keep its write access limited to people you trust to change
your standards.

```text
lanterna-control/
├── README.md
├── lanterna-rubra.yml
├── policies/
│   └── baseline.yml
└── recipes/
    └── changelog-exists/
        └── recipe.yml
```

## 3. Install the App on both repositories

1. Return to the App settings tab. If you closed it, go back to **Developer settings →
   GitHub Apps** under the owner and click **Edit** beside your App.
2. Click **Install App** in the sidebar, then **Install** beside the owner.
3. Choose **Only select repositories**. Open **Select repositories** and select both
   `lanterna-control` and `lr-sandbox`. The server needs the first to load the rules and
   the second to test them.
4. Review the read permissions and click **Install**. If GitHub offers **Request**,
   wait for the organization owner to approve the [installation](https://docs.github.com/en/apps/using-github-apps/installing-your-own-github-app)
   before starting the server.

You now have everything you need from GitHub. Lanterna Rubra looks up the installation
using the owner name. Leave `LR_GITHUB_INSTALLATION_ID` unset.

## 4. Prepare Docker Compose locally

### Download the Compose file

Create a new folder outside any Git checkout. Run the remaining commands from that folder.
If `lr-trial` already exists, use a fresh directory and a different Compose project name
to keep an earlier database separate.

```bash
mkdir -m 700 "$HOME/lr-trial" && cd "$HOME/lr-trial"
```

Download the [single-server Compose file of version %LR_VERSION%](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/deploy/compose/compose.yml).
It defines PostgreSQL 18 and the Lanterna Rubra server, which includes the web UI.

```bash
curl -fL -o compose.yml \
  https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/v%LR_VERSION%/deploy/compose/compose.yml
```

### Move the private key

Find the download from step 1. Replace the first path below with its actual path, including
the filename. On WSL a Windows download may be under `/mnt/c/Users/your-name/Downloads/`.

```bash
mv "$HOME/Downloads/acme-labs-lr-trial.private-key.pem" ./github-app.pem
chmod 600 ./github-app.pem
```

Compose mounts this file inside the server as `/run/secrets/github_private_key`.
The process runs as user `10001`. On a standard Linux Docker Engine without user remapping,
give that user read access to just the key with `setfacl -m u:10001:r ./github-app.pem`
(from the `acl` package). On Docker Desktop, check access below first.

### Create the local settings

Open a new plain text file in your editor and save it as `.env` next to `compose.yml`.
Use this short version of the [example settings](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/deploy/compose/.env.example).

```dotenv title=".env"
COMPOSE_PROJECT_NAME=lr-trial
LR_IMAGE=ghcr.io/lanterna-rubra/lanterna-rubra:%LR_VERSION%
LR_CONTROL_REPO=https://github.com/acme-labs/lanterna-control
LR_GITHUB_APP_ID=1234567
LR_GITHUB_PRIVATE_KEY_PATH=./github-app.pem
POSTGRES_PASSWORD=
LR_API_TOKENS=me:
```

1. In `LR_CONTROL_REPO` replace `acme-labs` with the same login as in `lanterna-rubra.yml`.
   Use the repository URL without a branch or file path.
2. Replace `1234567` with the **App ID** you saved. Keep the key path as shown if you
   renamed the download to `github-app.pem`.
3. Run these two commands in your terminal. Each prints a different 48-character value.
   Keep both private.

   ```bash
   openssl rand -hex 24
   openssl rand -hex 24
   ```

4. Paste the first value immediately after `POSTGRES_PASSWORD=`. Use only letters and
   digits because Compose puts this password in a database URL.
5. Paste the second value immediately after `LR_API_TOKENS=me:`, keeping `me:` on
   the same line. The name `me` identifies you in the audit log. Save the part **after
   the colon** in your password manager for dashboard sign-in. This token gives full
   access to your local Lanterna Rubra instance.
6. Save `.env`. You can leave all the optional GitHub sign-in settings out.

### Check the files and pull the images

```bash
chmod 600 .env
ls -la
docker compose config --quiet
docker compose pull
```

Look for `.env`, `compose.yml` and `github-app.pem` in the listing.
[`config --quiet`](https://docs.docker.com/reference/cli/docker/compose/config/) should
exit silently. It checks the Compose configuration without printing your secrets.
It can't verify the App ID or the key. After the images download, check that the
server user can read the mounted file without displaying its contents.

```bash
docker compose run --rm --no-deps --entrypoint sh server \
  -c 'test -s /run/secrets/github_private_key && test -r /run/secrets/github_private_key && echo "Key is readable"'
```

Continue when you see `Key is readable`. If you don't, [check the mount and permissions](#troubleshooting).

## 5. Start the server

```bash
docker compose up -d --no-build
docker compose ps
docker compose logs -f server
```

[`--no-build`](https://docs.docker.com/reference/cli/docker/compose/up/) uses the image
you pulled, so you don't need a checkout of Lanterna Rubra. PostgreSQL starts first.
Once it's healthy, the server prepares the database and starts a **full run** automatically
on a new installation.

Watch for `server started`, `run started` and a series of `stage finished` messages.
During `catalog` the server reads your YAML. During `inventory` it discovers repositories.
During `evaluate` it checks their files. Wait for `run completed`. Press **Ctrl+C** to
stop following the logs. Both containers keep running.

## 6. See the check fail, then pass

### Find the missing changelog

1. Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/) on this computer. Under
   **Sign in with an API token**, paste only the 48 characters **after** `me:` from
   `.env` into **API token**. Click **Sign in**.
2. Open **Runs**. Click the first **Full** run and look for **Completed**. If you see
   **Failed**, read the error at the top and use [Troubleshooting](#troubleshooting).
3. Open **Repositories**, type `lr-sandbox` into **Name contains**, click **Search**
   and open `acme-labs/lr-sandbox` under your own login.
4. Under **Recipes applied here**, look for this row.

| Recipe | Status | Enforcement | What it found |
| --- | --- | --- | --- |
| `changelog-exists` | **Failing** | Advisory | No CHANGELOG.md found at the repository root. |

**Completed** means the run finished. **Failing** means the recipe found the missing
file, exactly as intended. The control repository may also appear in **Repositories**.
The policy excludes it from this check.

### Make the change yourself

1. In GitHub, open **lr-sandbox → Code → Add file → Create new file**.
   At the repository root, name the file `CHANGELOG.md` and paste the example below.

   ```md title="CHANGELOG.md"
   # Changelog

   ## Unreleased

   - Added a changelog for this project.
   ```

2. Click **Commit changes…** and commit to the default branch, or merge the pull request
   if required. Check that `CHANGELOG.md` now appears next to `README.md`.
3. Return to the `lr-sandbox` page in Lanterna Rubra and click **Rescan**.
   Follow the run link in the confirmation. Once the run completes, return to the
   repository. The same `changelog-exists` row should now say **Passing**.

## 7. Check the rest of your projects

Keep the same control repo and App. To [change repository access](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps),
open the installation settings on GitHub.

- **Personal account** — profile picture → **Settings → Applications → Installed GitHub Apps**.
- **Organization** — profile picture → **Your organizations → Settings** beside the
  organization → **GitHub Apps** under **Third-party Access**.

Click **Configure** beside your App. Under **Repository access**, add projects with
**Select repositories** or choose **All repositories** to include current and future
projects under that owner, including private ones. Keep `lanterna-control` selected.
Click **Save**.

Back in the dashboard, choose **Runs → Start an incremental run**. When it completes,
open **Recipes → Repository has a changelog → Repositories where it fails**. You now
have a list of projects to follow up on.

To make the standard count toward scores, open `policies/baseline.yml` in GitHub, click
the pencil icon and change `enforcement: advisory` to `enforcement: enforced`. Commit
the change to the default branch and start another incremental run. GitHub access stays
read-only. You can use [policies](../../guides/policies/) and [exemptions](../../guides/exemptions/)
to introduce a standard gradually.

While your computer and containers are running, the default schedule starts a run
at **01:00 UTC**. It checks what changed and runs a full check when the last full run
is at least seven days old.

If you maintain projects under several owners, **Only on this account** limits this App
to the owner you picked. See [connecting several organizations](../../server/github-app/#several-organizations)
before changing the App's visibility.

## Stop or remove the trial

From the same folder, stop the containers and keep the database for next time.

```bash
docker compose down
```

To resume, run `docker compose up -d --no-build` from that folder. Use **Runs → Start
an incremental run** to catch up immediately.

To retire the trial, open the App's **Configure** page from step 7 and click **Uninstall**
to revoke the installation's access. Stopping Docker leaves the GitHub installation in place.
Remove the local key and `.env` when you no longer need them. The two repositories
remain on GitHub.

:::caution[Deleting local history]
Only if you want to erase this trial's PostgreSQL data, run
[`docker compose down --volumes`](https://docs.docker.com/reference/cli/docker/compose/down/)
while the Compose file and `.env` are still in place. This deletes the trial's database
volume, including findings and run history.
:::

## Troubleshooting

### The key is unreadable

Check `ls -l ./github-app.pem`. You need a nonempty file at the path in
`LR_GITHUB_PRIVATE_KEY_PATH`. A directory there usually means the file was missing
when Docker tried to mount it. Move the downloaded PEM to a new filename, update the path
and repeat the read check in step 4.

If Docker Desktop reports **Mounts denied**, open **Settings → Resources → File sharing**
and [share the trial directory](https://docs.docker.com/desktop/settings-and-maintenance/settings/#file-sharing).

If the server logs say `EACCES`, user `10001` cannot read the key. On a standard Linux
Docker Engine, use the `setfacl` command in step 4. If Docker Desktop also denies read
access after mounting the file, check the group number Docker sees.

```bash
docker compose run --rm --no-deps --entrypoint stat server \
  -c '%g' /run/secrets/github_private_key
```

If this prints a nonzero group number, you can give the server access through that
group. Keep the trial directory private (`chmod 700 .` inside `lr-trial`), then run
`chmod 640 ./github-app.pem`. In `compose.yml`, add a [`group_add`](https://docs.docker.com/reference/compose-file/container-spec/#group_add)
line directly below `server:`, indented to match `image:`. For example, if the number
was `20`, the line is `group_add: ["20"]`. Use the number you saw. Repeat the key check
in step 4 before starting the server.

### Compose or sign-in fails

| Symptom | What to check |
| --- | --- |
| Compose asks for a variable | Run `pwd` and `ls -la`. Check that `.env` is beside `compose.yml` and didn't end up as `.env.txt`. |
| Port 8080 is in use | In `compose.yml` change `127.0.0.1:8080:8080` to `127.0.0.1:8081:8080`. Start again and open `http://127.0.0.1:8081/`. |
| The server keeps restarting | Read `docker compose logs --tail 80 server`. Check the key path and that the token after `me:` has at least 16 characters. |
| The dashboard rejects the token | Copy only the token after `me:`. If you edited `.env`, apply it with `docker compose up -d --no-build`. Keep the original database password for an existing volume. |

### A run fails or a project is missing

Open **Runs** and click the run number to see its stages and any recorded error.

- **Catalog** — Check `LR_CONTROL_REPO`, the App's access to `lanterna-control` and
  the three file paths on the default branch. Check YAML indentation and the matching
  recipe IDs. If you added a `package.json`, the server also requires a lockfile.
- **401, 403 or installation not found** — Match the App ID to the downloaded key,
  verify the owner in both configuration files, and check that the installation and
  permissions were approved. Review [the permissions Lanterna Rubra uses](../../server/github-app/).
- **Missing repository** — Check the App's repository selection in step 7. Confirm
  the repository belongs to this owner, has a commit, is active and isn't a fork.
- **Still Failing** — Check the spelling and case of `CHANGELOG.md` on the default
  branch of `lr-sandbox`. A file on an unmerged branch won't count.

After fixing a GitHub setting or committing a correction, use **Runs → Start a full run**
to retry. If you changed the local settings, run `docker compose up -d --no-build` first.

For anything not listed here, see [Troubleshooting](../../server/troubleshooting/).

## Where next

- [Your first recipe](../first-recipe/): install the `lr` command line, then write, test and
  run recipes on your own machine, with fixes.
- [Decide where a standard applies](../../guides/policies/) and
  [roll it out](../../guides/roll-out/) without turning every score red on the first night.
- [Let it open pull requests](../../guides/fixes/): the trial is read-only, and stays so
  until you say otherwise.
- [Install with Docker Compose](../../server/install/) when the trial becomes an installation
  other people use.
