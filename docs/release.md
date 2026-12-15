# Creating a New Release

This document describes the manual steps required to trigger the automated release pipeline for CSGDB.

## Prerequisites

1.  **Code is Ready:** Ensure all changes are committed and pushed to the `main` branch (or your feature branch if you are testing).
2.  **ML Engine:** Ensure the `python-ml-engine/` code is stable. The pipeline will automatically build the standalone binaries.

## Step-by-Step Release Process

### 1. Update the Application Version
Update the `version` field in the root `package.json` file.
- Example: If the current version is `2.0.1`, change it to `2.0.2`.

### 2. Prepare Release Notes
Create a new Markdown file in the `release_notes/` directory. The filename must match the version exactly (with a leading `v`).
- Example: `release_notes/v2.0.2.md`
- Content: Describe the new features, bug fixes, and changes in this version.

### 3. Commit the Changes
Commit the updated `package.json` and the new release notes file.
```bash
git add package.json release_notes/v2.0.2.md
git commit -m "chore: bump version to 2.0.2"
git push origin <your-branch>
```

### 4. Create and Push a Git Tag
Create a new tag that matches the version number and push it to GitHub. This is the trigger for the automated release pipeline.
```bash
git tag v2.0.2
git push origin v2.0.2
```

## What Happens Next? (Automated Workflow)

The tag triggers **Release and Publish** (`release_tag.yml`), which:

1. Checks that the release notes exist and creates the GitHub Release.
2. Builds the Windows ML engine and publishes the Windows installer (`Setup.exe`, `.nupkg`, `RELEASES`).

Tags with a hyphen (e.g. `v3.1.0-beta.1`) are ignored by this workflow.

## Publishing a Beta (Pre-release)

Use a beta to let a doctor try a version before the stable release. Push a `vX.Y.Z-beta.N` tag; no version bump or release notes file is needed:

```bash
git tag v3.1.0-beta.1
git push origin v3.1.0-beta.1
```

**Publish Pre-release** (`prerelease.yml`) runs the tests, builds the installer, smoke-checks the packaged app and only then creates a GitHub pre-release. The latest stable release stays marked as "Latest".

- The beta is named `csgdb-beta`, so it installs next to the stable version with its own database, shortcut and ML models.
- To try it with existing data, back up the database in the stable version and restore the backup in the beta.
- Installing a newer beta starts with an empty database again. Back up the beta database first if you want to keep it.
- Pre-releases are visible to anyone who can see the repository.

## Troubleshooting

### Release Fails Due to Missing Release Notes
If the pipeline fails with `❌ Release notes not found`, ensure that the filename in `release_notes/` matches the tag name exactly (e.g., tag `v2.0.2` requires `release_notes/v2.0.2.md`).

### Deleting a Failed Release
If you accidentally tag the wrong version or the build fails and you want to start over:
1.  **On GitHub:** Go to the "Releases" page, delete the release, and then delete the associated tag in the "Tags" tab.
2.  **Locally:**
    ```bash
    git tag -d v2.0.2
    git push --delete origin v2.0.2
    ```
