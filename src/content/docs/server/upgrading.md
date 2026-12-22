---
title: Upgrade
description: The steps of every upgrade, and what each version asks you to change in the control repo or the deployment before you move to it.
sidebar:
  order: 12
---

An upgrade is four steps, the same every time. Some versions also ask for a change to the
control repo, and a few change what an installation does by itself. Read the section for each
version between yours and the one you are moving to before you start.

## The steps

1. **Back up the database**, as you would any PostgreSQL database. Migrations only go
   forward. The way back from an upgrade is the backup.
2. **Stop the processes.** A run in progress is left as it is.
3. **Run `lanterna-rubra migrate`** with the new version. It brings the schema up to date and
   then does, once, whatever the new version needs done to the stored data. You can run it
   again at any time. What is done is not done twice.
4. **Start the new version.** A run that was in progress continues from the stage it was in.
   Jobs that were being evaluated are evaluated again.

A process other than `all` and `migrate` refuses to start against a database whose schema is
behind, and says so.

:::note[The first night after an upgrade is a full night]
The version of the engine is part of every recipe's digest, so a change in the engine can
never leave a stale result standing. After any upgrade, the next run evaluates every result
again.
:::

### With Docker Compose

Set the new version in `LR_IMAGE` of your `.env`, then pull and restart. If you left
`LR_IMAGE` empty, the Compose files run the latest release, and pulling is enough.

```dotenv title=".env"
LR_IMAGE=ghcr.io/lanterna-rubra/lanterna-rubra:%LR_VERSION%
```

```bash
docker compose pull
docker compose up -d
```

In `compose.yml`, the one `all` process migrates by itself when it starts, before it serves
or runs anything. In `compose.roles.yml`, a `migrate` service runs first and the others wait
for it to finish.

### With the Helm chart

Name the new version.

```bash
helm upgrade lanterna oci://ghcr.io/lanterna-rubra/charts/lanterna-rubra --version %LR_VERSION% \
  --namespace lanterna-rubra --reuse-values
```

Before any pod is replaced, the upgrade brings the database to the new version's schema. If
that fails, the upgrade fails with it and the running pods are left as they are.

### With the Kubernetes manifests

Name the new version in `kustomization.yaml` and apply it again. Every pod migrates before it
starts, in an init container. Migrations take turns, so you don't have to order anything by
hand. The first new pod brings the schema forward.

### Update the control repo with every upgrade

A package of recipes says which versions of the recipe SDK it works with. One that leaves out
your installation's version fails the build of the catalog, and the catalog in use stays. So
with every upgrade of the server, install the matching `lr`, update the packages of recipes
your control repo names, and check the result.

```bash
bun add --global @lanterna-rubra/cli@%LR_VERSION%
```

Then, in the control repo:

```bash
bun update
lr validate
```

Commit `package.json` and the lockfile. The sections below say when a version needs a
particular version of the community library's packages.

## To 0.7

`migrate` adds one column and changes nothing that is stored. One thing needs doing, and it
is in the control repo.

**The packages of the community library are needed at 0.3**, the first version of them that
works with 0.7. A package at 0.2 says it was written for versions before 0.7, and a catalog
that holds one is refused. The run ends in its first stage with the message `lr validate`
gives, and the results of the previous run stay in place.

Move the library's packages your control repo names to 0.3, and commit `package.json` and the
lockfile.

```bash
bun add @lanterna-rubra/recipes-contents@^0.3.0 @lanterna-rubra/recipes-docs@^0.3.0 @lanterna-rubra/recipes-ownership@^0.3.0 @lanterna-rubra/recipes-settings@^0.3.0
```

No id changes. Version 0.3 of the library works with 0.6 as well, so you can change the
control repo before you upgrade the installation. A package of recipes of your own needs the
same only if the range of `@lanterna-rubra/sdk` it names stops before 0.7.

What else is new:

- **Azure DevOps is a second provider**, beside GitHub. A connection reads one project of an
  organization, with a personal access token or a service principal. An installation without
  such a connection behaves as it did. See [Connect Azure DevOps](../azure-devops/).
- **In the API**, each connection in the answer of `/api/v1/remediation` says which
  `provider` it is at.

## To 0.6

`migrate` changes nothing that is stored. One thing needs doing, and it is in the control
repo: a package's recipes have new ids, and the packages of the community library are needed
at 0.2.

:::caution[From 0.4, go to 0.6.1 or later]
Don't upgrade from 0.4 to 0.5.0 or 0.6.0. Those two do not read the configuration that 0.4
stored with every catalog version. Their scheduler fails at every round with
`Unrecognized key: "standard"`, no run starts, and the API pages that resolve policies answer
with an error. Nothing is lost. An installation in that state is put right by upgrading it to
0.6.1. Nothing else needs doing.
:::

### A package's recipes go by a namespace

In a catalog, the id of a package's recipe is now the package's **namespace**, a dot, and the
id the package wrote. The namespace is the last part of the package's name, without its scope
and a leading `recipes-`. The recipe `base-image-pinned` of `@acme/recipes-docker` is
`docker.base-image-pinned`.

This holds for every recipe of every package, the library's or anybody's. The recipes of the
control repo itself keep their ids. `lr validate --format json` lists each recipe under the
id the catalog has for it.

The packages of the community library are needed at 0.2, the first version of them that works
with 0.6. There an id no longer begins with what its package is about, since the namespace
says it. Together the two changes come to one: in the id of a recipe of the library, the
first dash becomes a dot.

| Package | Until 0.5, with 0.1 of the package | Now, with 0.2 |
| --- | --- | --- |
| `@lanterna-rubra/recipes-contents` | `contents-gitignore-exists` | `contents.gitignore-exists` |
| `@lanterna-rubra/recipes-docs` | `docs-readme-exists` | `docs.readme-exists` |
| `@lanterna-rubra/recipes-monorepo` | `monorepo-detected` | `monorepo.detected` |
| `@lanterna-rubra/recipes-ownership` | `ownership-codeowners-exists` | `ownership.codeowners-exists` |
| `@lanterna-rubra/recipes-settings` | `settings-has-description` | `settings.has-description` |

### What to change in the control repo

1. Move the library's packages it names to 0.2, and commit `package.json` and the lockfile.

   ```bash
   bun add @lanterna-rubra/recipes-contents@^0.2.0 @lanterna-rubra/recipes-docs@^0.2.0 @lanterna-rubra/recipes-ownership@^0.2.0 @lanterna-rubra/recipes-settings@^0.2.0
   ```

2. Give a package's recipe its new id wherever one is written. For the library's recipes,
   follow the table. For any other package, put the namespace before the id it had. Look in
   these places:

   - policies and exemptions
   - the `dependsOn` of your own recipes that depend on a package's recipe, what they pass
     to `ctx.dep`, and the `deps` of their tests
   - whatever calls the API or `lr run --recipe` with such an id

3. Run `lr validate` with the new version of `lr`. A policy that still has an old id is an
   error, because it names a recipe that is not in the catalog. An exemption that has one is
   a warning.

:::caution[The change and the upgrade go together]
0.5 does not read an id with a dot in it, and 0.6 does not know a package's recipe without
one. No control repo works with both. Prepare the change on a branch, check it with the new
`lr`, and merge it when you upgrade the installation. In between, the build of the catalog
fails, the run ends in its first stage with the message `lr validate` gives, and the results
of the previous run stay in place.
:::

### What to expect

- **The new ids are new recipes.** Their results start with the first run after the change.
  The results and history of the old ids stay stored and are no longer added to. Those
  recipes show as no longer active. A repository's score is computed from the new ids from
  then on. An exemption written for an old id does not carry over. Write it for the new one.
- **Pull requests of the old ids are closed**, with a comment that says the recipe is no
  longer applied. A fix of the same recipe under its new id is proposed anew, on a branch
  named for it: `lanterna-rubra/<namespace>--<id>`.
- **A recipe of your own no longer replaces a package's.** Until 0.5, a recipe of the control
  repo with the id of a package's recipe took its place. They are now two recipes with two
  ids. To keep yours in place of the package's, leave the package's out with `exclude` in
  its entry under `catalog.packages`, and name yours in your policies. See
  [Use and publish packages of recipes](../../guides/recipe-packages/).
- **Two packages whose names give one namespace** fail the build until you give one of them
  another: `{ name: "recipes-node", as: plain-node }`. So does a package whose name gives
  none.
- **In the API**, a recipe id in a path, a query or a body may hold one dot.
  `lr validate --format json` has a new key, `namespace`, and the `package` of a recipe
  there says which namespace it has.

If you publish a package of recipes, nothing has to change. Inside a package, recipes keep
the ids they were written with, in `dependsOn`, in `ctx.dep` and in tests. `lr validate` in
the package says which namespace its name gives.

## To 0.5

`migrate` adds one column to the table of runs, where a run's trace is kept, and changes
nothing that is stored. One thing needs doing in the control repo, and one thing is worth a
look in your recipes.

### The standard catalog is gone

`lr` and the server no longer carry recipes of their own. The fourteen that came with the
product live on in the [community library](https://github.com/lanterna-rubra/recipes), as
recipes of four packages, under new ids. A control repo that relied on them names those
packages and uses the new ids. Nothing converts this for you.

**Change the control repo first, while the installation is still on 0.4.** What follows is
valid on both versions, because 0.4 reads packages of recipes too. The upgrade itself then
changes nothing more. To compare before you switch, a policy on 0.4 can name the new ids as
`advisory` beside the old ones for a night.

1. Add the packages at 0.1, and commit `package.json` and the lockfile. The ids below are
   those of 0.1, which works with 0.4 and 0.5. Version 0.2 of these packages names its
   recipes differently. See [To 0.6](#to-06).

   ```bash
   bun add @lanterna-rubra/recipes-contents@^0.1.0 @lanterna-rubra/recipes-docs@^0.1.0 @lanterna-rubra/recipes-ownership@^0.1.0 @lanterna-rubra/recipes-settings@^0.1.0
   ```

2. Name them in `lanterna-rubra.yml`, and remove `catalog.standard` if it is there. The new
   version refuses a file that still has it, with a message that says so.

   ```yaml title="lanterna-rubra.yml"
   catalog:
     packages:
       - "@lanterna-rubra/recipes-contents"
       - "@lanterna-rubra/recipes-docs"
       - "@lanterna-rubra/recipes-ownership"
       - "@lanterna-rubra/recipes-settings"
   ```

3. Replace the ids wherever they are written: in policies, in exemptions, in the `dependsOn`
   of your own recipes and in the `deps` of their tests.

   | Until 0.4 | Now | Package |
   | --- | --- | --- |
   | `ci-workflow-exists` | `contents-ci-pipeline-exists` | `@lanterna-rubra/recipes-contents` |
   | `gitignore-exists` | `contents-gitignore-exists` | `@lanterna-rubra/recipes-contents` |
   | `no-large-binaries` | `contents-no-large-files` | `@lanterna-rubra/recipes-contents` |
   | `license-exists` | `docs-license-exists` | `@lanterna-rubra/recipes-docs` |
   | `readme-exists` | `docs-readme-exists` | `@lanterna-rubra/recipes-docs` |
   | `security-policy-exists` | `docs-security-policy-exists` | `@lanterna-rubra/recipes-docs` |
   | `codeowners-exists` | `ownership-codeowners-exists` | `@lanterna-rubra/recipes-ownership` |
   | `codeowners-members-valid` | `ownership-codeowners-owners-exist` | `@lanterna-rubra/recipes-ownership` |
   | `codeowners-syntax-valid` | `ownership-codeowners-syntax-valid` | `@lanterna-rubra/recipes-ownership` |
   | `default-branch-name` | `settings-default-branch-name` | `@lanterna-rubra/recipes-settings` |
   | `default-branch-protected` | `settings-default-branch-protected` | `@lanterna-rubra/recipes-settings` |
   | `default-branch-requires-review` | `settings-default-branch-requires-review` | `@lanterna-rubra/recipes-settings` |
   | `repo-has-description` | `settings-has-description` | `@lanterna-rubra/recipes-settings` |
   | `recently-active` | `settings-recently-active` | `@lanterna-rubra/recipes-settings` |

4. **If the control repo has no policies, write one.** Without policies, every recipe of the
   control repo's own is enforced everywhere, and until 0.4 so was the standard catalog. A
   package's recipe is evaluated only where a policy names it. So a control repo without
   policies would evaluate none of the fourteen. `lr policy new <name> --recipe <id>` writes
   a policy. Mind that with the first policy file, a recipe of your own that no policy
   mentions is no longer evaluated either. See
   [Decide where a standard applies](../../guides/policies/).

5. Run `bun install` and, with the new version of `lr`, `lr validate`. It names what is left.
   A policy that still has an old id is an error. An exemption that has one is a warning.

What to expect:

- **The server needs the registry.** It installs the packages from the registry the lockfile
  points to, with `NPM_CONFIG_REGISTRY` and the proxy variables of its environment. An
  installation without a way out needs a registry of its own that has them.
- **The new ids are new recipes.** Their results start with the first run after the change.
  The results and history of the old ids stay stored and are no longer added to. An exemption
  written for an old id does not carry over.
- **The counterparts are not copies.** Each checks what its predecessor checked, and some
  check more. A README or a license is found in more places and under more names, for
  instance, so a repository may pass where it failed. Their parameters and defaults are in
  each package's README.
- **An installation that is upgraded before its control repo is changed** stops evaluating
  until it is. A policy that names an old id, or a `catalog.standard` in the configuration,
  fails the build of the catalog. The run ends in its first stage with the message
  `lr validate` gives, and the results of the previous run stay in place. A control repo
  without policies builds, and evaluates only the recipes of its own.
- **In the API**, no active recipe has the `origin` or the `kind` `standard` any more. Both
  values remain for recipes of catalog versions built before the upgrade.
- **`lr`**: `--no-standard` is gone. `lr run` outside a control repo and a package of recipes
  is an error where it used to evaluate the standard catalog. A control repo made by
  `lr init` now starts with the four packages.
- **`@lanterna-rubra/standard-catalog`** is no longer published.

### Recipes have no network of their own on Linux

On Linux a recipe process now gives up the network before it is handed a recipe, at the
`process` isolation level as it always did at `sandbox`. It can create no socket. You set
nothing, and a worker says at start that it holds. See
[Recipe isolation and secrets](../isolation/).

- **A recipe that uses `ctx.http` is not affected.** The worker makes its requests, to the
  hosts the recipe declares under `network`.
- **A recipe that opens a connection itself**, with the global `fetch`, a client library or
  a database driver, fails with `EACCES` where it worked before, and its result is an error.
  Search your recipes for `fetch(` that is not `ctx.http.fetch(`, and for imports of client
  libraries. Change them to `ctx.http` and declare the host.
- **`lr run` and `lr test` do not show it.** `lr` runs a recipe without these measures, so a
  recipe that opens a connection still works there. The first run on the server is where it
  shows.

### Also new in 0.5

All of these are off until you switch them on.

- **[Metrics](../observability/)** for Prometheus, on a port of its own (`LR_METRICS_PORT`),
  and **traces** of runs sent to an OpenTelemetry collector (`OTEL_EXPORTER_OTLP_ENDPOINT`).
  With traces on, log lines gain `trace` and `span`. In the chart: `metrics.*` and
  `tracing.*`.
- **The number of workers can follow the work there is**, with KEDA and a Prometheus of your
  cluster: `worker.autoscaling.*` in the chart, a kustomize component beside the manifests.
  See [Deploy on Kubernetes](../kubernetes/).

One behavior changes without a switch. A worker that is asked to stop no longer waits for
what it holds for as long as that takes. After `LR_WORKER_STOP_SECONDS`, 90 by default, it
gives back what has not ended, with its attempt, and another worker takes it. The default
fits the 120 seconds the manifests and the chart give a worker's pod. If your deployment
gives a worker another time to stop in, set the variable to some thirty seconds less. The
chart does that for you.

## To 0.4

`migrate` adds to each catalog version where its recipes came from, and changes nothing that
is stored. Nothing needs doing in the control repo. Read the list below for what changes in
behavior.

- **A release no longer carries executables.** Until 0.3, a release had `lanterna-rubra` for
  Linux and `lr` for Linux, macOS and Windows attached. From 0.4 the server comes as its
  container image and `lr` as its npm package: `bun add --global @lanterna-rubra/cli`, or
  `bunx`. If you run the downloaded server executable, move to the image with
  [Docker Compose](../install/) or [Kubernetes](../kubernetes/) on the same database, or
  build the executable from source with `bun run build:server`.
- **Bun 1.5.** The server is built on Bun 1.5 and `lr` is tested on it. On the machines where
  you write recipes, run `bun upgrade`. The image is some 60 MB larger than it was.
- **On Linux a recipe process can open no file and start no program**, at the `process` level
  as at `sandbox`. A recipe that reads through `ctx` is not affected. One that went around
  it, with `readFileSync` or `Bun.spawn`, worked at `process` until now and ends in an error
  from this version on. Look at the workers' log once after the upgrade. A line at start says
  what recipe processes can reach on that node.
- **The memory limit of recipes is enforced in the container image.** Until this version,
  `execution.memoryLimitMb` stopped nothing in a container. A repository whose recipes
  together use more than the limit, 1024 MB unless the control repo says otherwise, now ends
  in errors that name the limit. Raise the limit, or look at what the recipe holds.
- **A package of recipes is held to the SDK versions it names.** One whose peer dependency on
  `@lanterna-rubra/sdk` leaves out the installation's version fails the build of the catalog,
  and the catalog in use stays.
- **`schedule.cron` is checked by the parser that runs it.** A value out of range, such as
  `61 * * * *` or `0 24 * * *`, used to pass `lr validate` and stop the scheduler. It is now
  refused when the configuration is read. Names (`MON`, `JAN`) and nicknames (`@daily`) are
  accepted.
- **Single-line hunks in diffs are headed the way git heads them**: `@@ -0,0 +1 @@` where it
  was `@@ -0,0 +1,1 @@`, in `lr fix` and in the diff of a fix asked of the API. Both forms
  are a unified diff. Diffs stored before the upgrade stay as they were written.
- **The product says _standards_ where it said _hygiene_.** The score badge is labelled
  `standards`. A README that already carries the badge keeps working as it is. The two
  standard recipes of the category `hygiene`, `gitignore-exists` and `no-large-binaries`,
  are now of the category `contents`, in the API and in the label of their pull requests.

New, for whoever wants it:

- **Packages of recipes.** A control repo can name
  [packages of recipes](../../guides/recipe-packages/), and their recipes join its catalog.
  In the API, a recipe's `origin` can be `package`, and a recipe has a `package`. `lr` works
  in a package's own repository, and `lr init --package` starts one. The JSON of
  `lr validate` gains `kind` and, for each recipe, `package`.
- **Secrets for recipes.** A recipe declares `secrets: ["QUALITY_TOKEN"]` and asks for the
  value with `ctx.secrets.get`. You give it to the workers as `LR_SECRET_QUALITY_TOKEN`. See
  [Recipe isolation and secrets](../isolation/). In the JSON of `lr run`, a skipped recipe
  may have the reason `secret_unavailable`, with `missingSecrets`.
- **A Helm chart.** It reads the same Secret as the manifests, which stay as they are. An
  installation made from the manifests is not taken over by the chart, because its
  Deployments and Services have other names. Install the chart beside it on the same
  database, then remove the old ones.
- **Release attestations.** See [Verify a release](../verify-release/).

## To 0.3

`migrate` adds the tables of campaigns and previews and changes nothing that is stored. Read
these four points before you start the new version. The first two change what an
installation does without anyone having asked.

- **Recipes run at the `process` isolation level unless told otherwise.** Until 0.3, a worker
  without `LR_ISOLATION` used the operating system's sandbox and refused to start where it
  could not. From 0.3 it uses a separate process without credentials, and the sandbox is
  something you ask for. The Compose files always set `process`, so a Compose deployment
  that never touched `LR_ISOLATION` runs as before. **If you relied on the default to get
  the sandbox**, set `LR_ISOLATION=sandbox` on your workers. To be told instead of having to
  remember, put `execution.isolation: sandbox` in `lanterna-rubra.yml`. A worker at
  `process` then refuses its jobs, and the results say why.
- **`fix.mode: auto` and campaigns open pull requests.** 0.2 recorded `auto` and opened
  nothing by itself. From 0.3, on a connection that can be written to, every nightly run
  opens pull requests for the recipes a policy sets to `auto`, within the limits, from the
  first night after the upgrade. Before you upgrade an installation that has a `read-write`
  connection, run `lr server remediation`. It says how many pull requests would be opened.
  Set those entries to `manual` first if that is not what you want, or upgrade with
  `remediation.dryRun: true`. An installation whose connections are read-only opens nothing,
  as before. See [Auto mode and campaigns](../../guides/auto-and-campaigns/).
- **API tokens** made before the upgrade cannot manage campaigns or start a preview.
  `campaigns:manage` and `preview:run` are permissions of their own. Make a new token for
  whoever needs them.
- **Two kinds of run are new**, `campaign` and `preview`, and a run's `health.remediation`
  says more. Anything that reads runs through the API and switches on their kind should know
  them.

Also new in 0.3:

- A worker waits for its scheduler. A scheduler that is restarted or replaced in the middle
  of a run no longer costs a repository one of its attempts.
- Kubernetes manifests for the deployment by roles. See
  [Deploy on Kubernetes](../kubernetes/).
- `lr preview` asks the server what a change to the control repo would do, before it is
  merged. See [Roll out a standard](../../guides/roll-out/).

## To a version with fixes

`migrate` adds what fixes need and changes nothing that is stored. Nothing is derived, so it
takes no time to speak of.

**Nothing is written to any repository after the upgrade.** A connection is read-only until
`lanterna-rubra.yml` says `mode: read-write`, the GitHub App was granted the permissions, and
a `remediator` is running. Until then a run's `remediate` stage does nothing and says so. See
[Let it open pull requests](../../guides/fixes/).

- **The `all` role now includes the remediator.** In a deployment by roles it is a process
  of its own, and only it needs credentials that can write. Add it to your deployment.
  [`compose.roles.yml`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/deploy/compose/compose.roles.yml)
  has it. Without one, nothing is written.
- **`fix.mode: auto` in a policy is acted on** from the first night on which the connection
  can be written to, and not before. A policy may have said `auto` for a long time without
  consequence. Before you declare a connection `read-write`, run `lr server remediation`.
  It says how many pull requests would be opened by themselves.
- **API tokens** made before the upgrade keep the permissions they were made with. Reading
  fixes, asking for one, pausing, managing campaigns and starting a preview are permissions
  of their own: `fixes:read`, `fix:propose`, `remediation:control`, `campaigns:manage` and
  `preview:run`. An older token can do none of it until you make a new one.
- **A run has seven stages** instead of six, and `health.remediation` is new.

## From a version without policies and scores

This is the move from 0.1 to any later version.

### What stays as it was

- **Every result and its history.** The migration evaluates nothing and removes nothing.
- **A control repo without a `policies/` folder is evaluated exactly as before**: every
  recipe on every repository in scope. What is new is that each result now also counts.
  Every recipe is treated as enforced, weighted by its severity, so the installation has
  scores from the first moment without anyone writing a policy. The first policy file
  changes that: from then on only what policies apply is evaluated. See
  [Decide where a standard applies](../../guides/policies/).
- **The tokens of `LR_API_TOKENS`** and everything that uses them.

### The history is derived

The earlier version recorded every change of every result. From that record, `migrate`
derives what the new version would have stored had it been running all along:

- a finding for every stretch of time a recipe failed on a repository
- a score for every repository on every day since the installation's first result
- the daily figures of every group and every recipe for the same days

So the trends in the web UI start at the installation's first run, not at the upgrade, and a
failure that is three months old is shown as three months old.

The record says what each result was and when. It doesn't say what else was true at the
time, so the derivation uses what is true today:

- A repository's **attributes**, such as its team or tier, are today's. A repository that
  moved from one team to another is counted under its present team on every past day.
- A recipe's **severity** and the **scoring rules** are today's. A past day's score is what
  that day's results would score now.
- A repository that **left the scope without being deleted** is counted, with its last
  results, until the day of the upgrade. One that was deleted is counted until the day it
  was deleted.
- Evaluations that ended in `error` or `blocked` neither open nor close a finding. The
  failure before them is taken to have continued.

Days after the upgrade are not derived. The runs write them, with what is true on each day.

### How long it takes

The time follows the number of repositories multiplied by the number of days of history.
`migrate` logs its progress as `history back-fill`, at most every five seconds, and ends with
a line that says how many repositories, findings and days it derived.

Measured on a laptop, for an installation of 10,000 repositories and 200 recipes with 34 days
of history: 18 seconds, for 553,000 findings and 330,000 daily scores. By that rate a year of
history at that size takes three to four minutes, which is an extrapolation and not a
measurement. An installation of a few hundred repositories is done in a second or two.

You can stop `migrate` at any moment. The work is stored piece by piece, and the next
`migrate` continues from the last piece that was stored. An installation that was started
with the new version before `migrate` had finished deriving is not harmed either. Whatever
the runs wrote themselves is left alone, and the derivation fills in only the days before
them.

### What else is new

- **Sign-in.** The server's address now shows a web UI, behind a sign-in page. An API token
  gets in from the first moment. Set up sign-in through GitHub when you want it. See
  [Sign-in and sessions](../sign-in/).
- **What a full run stores.** A full run no longer writes an evaluation record for a result
  it finds as it was stored. The database stops growing by the size of the whole estate with
  every full run. See [Rate limits, sizing and storage](../sizing/).
- **Settings.** Nothing that was set has to change. New and optional: `LR_PUBLIC_URL` and the
  `LR_SIGNIN_…` settings for sign-in, `LR_SESSION_…` for how long a session lasts, and
  `LR_BADGES` for score badges. See [Environment variables](../../reference/environment/).

## Where next

- [Verify a release](../verify-release/) before you run it.
- [Troubleshooting](../troubleshooting/) if the first run after the upgrade fails.
