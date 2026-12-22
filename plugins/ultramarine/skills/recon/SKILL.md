---
name: recon
description: Reconnaissance phase of Ultramarine. Use at the start of a Mission, or when the user wants to map a project. Writes or refreshes docs/ultramarine/recon.md, the short map that later phases read instead of exploring again.
---

# Recon

Learn the terrain from the code, and ask the user only what the code cannot answer, such as which environment is production or which module is being retired.

## No map yet

Read what reveals the project fastest: manifests, workspace files, CI, entry points, README. Then write `docs/ultramarine/recon.md`, in the user's language except for the headings:

```markdown
# Recon
Confirmed by:

## Structure
## Commands
## Main routines
## Existing documentation
## Risks
## Models by role
light: haiku, standard: sonnet, strong: opus
```

- **Structure**: monorepo, workspace or single package, and what each main folder does.
- **Commands**: build, test, lint and run, exactly as the project defines them. Mark the ones you did not run as not verified.
- **Main routines**: what the system does and the file where each routine starts.
- **Existing documentation**: paths, with a warning where a document contradicts the code.
- **Risks**: money, authentication, personal data, code without tests, fragile integrations.
- **Models by role**: `light` for well-specified tasks, `standard` for those that need judgment, `strong` for planning and review. The user may change them.

Keep it under 600 words. It is read in every Mission, so point to files instead of describing them, and leave out what a quick search would find.

## Map exists

Check only the area this Mission touches, and correct only the lines that are wrong there, marking each `(unconfirmed)`. Leave the rest as it is, even without having checked it: mapping everything again is the cost this file avoids. If `Confirmed by:` is empty, nobody has vouched for the map yet, so ask for confirmation again, once. If it is filled and nothing changed, say so and move on.

## Database

Connect only after the user authorizes that specific connection. Then only read: `SELECT` and metadata. An environment nobody identified counts as production. Keep credentials and personal data out of the map.

## Confirmation

In a Mission, open the first message that waits for the user with one line: the current level and the decision, still open, that made the Intermission choose the full flow. If the level is not the one announced at the start, say that it changed and why. That message is the one below or, when nothing here needs an answer, the first of `ultramarine:define`.

In one message, summarize a new map or show the corrected lines, ask the user to correct or confirm, and ask for the name of who confirms. Add at most 2 questions about the terrain, each with a recommendation, and only when the answer would change the map. What the change should do is asked later, in `ultramarine:define`. Then wait.

With a name, fill `Confirmed by: <name>, <YYYY-MM-DD>` and remove the `(unconfirmed)` marks. If the answer brings no name, do not ask again: leave `Confirmed by:` and the marks as they are, say so, and continue. A name found in git or in the system is not a confirmation.
