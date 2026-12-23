# Git flow

## Use when

The Mission starts a repository, or decides how it branches, versions or releases: a new strategy, a second version to maintain, a fix for an old version, a freeze.

## Do not use when

The Mission only needs its own branch, commits and PR. That is already settled by the pipeline and by what the repository does.

## Rules

**First, what exists**

- Look at the branches, the tags, the recent merges, CI and the contribution guide. The pattern in use wins, even if you would choose another; what is written loses to what is practiced, but tell the user that they differ.
- Changing the pattern affects everyone. Propose it as a decision of its own, with the cost of the transition, never inside another Mission.

**A new repository**

- Always Git, even for one person and a proof of concept.
- Write `.gitignore` before the first commit. A secret that was committed stays in the history: deleting the file is not enough, the secret must be replaced.

**Which strategy**

| Situation | Strategy |
|---|---|
| One version in production, a small team | Trunk: branches that live one or two days, merged by PR with the tests passing |
| Several versions supported at the same time (installed at customers, a public library, an app in stores) | Trunk plus one `release/x.y` branch for each supported version |
| Development, staging and production | Not a reason for branches: promote the same build, changing the configuration |

- Full git-flow, with `develop`, is for software with explicit versions. For something deployed continuously, it adds merges and no safety.
- Unfinished work goes to the trunk switched off, by a flag with an owner and a date for its removal. A long branch only delays the conflict.

**Fixing an old version**

- Fix it on the trunk first, with the test, and take the commit to each supported version with `cherry-pick -x`. Done the other way, the bug returns in the next version when someone forgets the way back.
- If the trunk no longer has that code, fix it on the release branch and write that in the commit.
- Do not merge the trunk into a release branch: it brings everything else along.

**Release**

- A tag points to exactly the commit that was built, and never moves. A wrong release gets a new number.
- With a migration, the previous version must still run on the new database, or going back is impossible: first add, then use, and remove only in a later release.
- Do not rewrite a branch that others use.
- Merge, deploy and publication, tags included, remain decisions of a person.

## How to prove it

- Show the evidence of the pattern found: the command and what it printed.
- For a fix in several versions, run its test on each branch. `git cherry -v release/x.y main` marks with `-` the commits already taken there, but one that had a conflict appears with `+`, so the test is what counts.
- For a new repository, clone it into an empty folder and follow the README until the tests pass.
