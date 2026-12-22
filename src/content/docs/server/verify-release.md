---
title: Verify a release
description: Check that the container image, the Helm chart and the release files were built by the project's release workflow, and find the server's bill of materials.
sidebar:
  order: 11
---

Before you run a release, you can check where it came from. From version 0.4, every release
is attested: each check below succeeds only if the image, the chart or the file was built by
the project's release workflow, from the commit of the release.

You'll need [GitHub's command line](https://cli.github.com), `gh`.

## Check the container image

Verify the image by tag or by digest.

```bash
gh attestation verify oci://ghcr.io/lanterna-rubra/lanterna-rubra:%LR_VERSION% --repo lanterna-rubra/lanterna-rubra
```

## Check the Helm chart

```bash
gh attestation verify oci://ghcr.io/lanterna-rubra/charts/lanterna-rubra:%LR_VERSION% --repo lanterna-rubra/lanterna-rubra
```

## Check a downloaded file

This works for any file attached to the
[release](https://github.com/lanterna-rubra/lanterna-rubra/releases/tag/v%LR_VERSION%): the
chart, a package or the bill of materials.

```bash
gh attestation verify lanterna-rubra.cdx.json --repo lanterna-rubra/lanterna-rubra
```

`SHA256SUMS`, attached to every release, covers all of its files.

## Read the bill of materials

What is inside the server is listed in a bill of materials attached to the release, in
CycloneDX format: `lanterna-rubra.cdx.json`.

In the image the server is one compiled file, so give a vulnerability scanner the bill of
materials beside the image. You can check that it is the release workflow's own account of
that image.

```bash
gh attestation verify oci://ghcr.io/lanterna-rubra/lanterna-rubra:%LR_VERSION% --repo lanterna-rubra/lanterna-rubra \
  --predicate-type https://cyclonedx.org/bom
```

## Check the npm packages

The npm packages, `lr` among them, carry the registry's own provenance. npm shows it on the
page of each version, for example on
[`@lanterna-rubra/cli`](https://www.npmjs.com/package/@lanterna-rubra/cli).

## Run the image without access to the registry

To run the image in a network that cannot reach `ghcr.io`, copy it by digest into a registry
of your own. The attestations stay verifiable against that digest.

## Where next

- [Upgrade](../upgrading/) shows how to move to the release you just checked.
- [Deploy on Kubernetes](../kubernetes/) covers the Helm chart, which can name an image by
  tag or by digest.
