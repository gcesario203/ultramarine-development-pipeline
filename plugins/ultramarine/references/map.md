# The map

How `ultramarine:intermission` writes or refreshes `docs/ultramarine/recon.md`, the short map later phases read; `ultramarine:define` and `ultramarine:start` follow it too.

Learn the terrain from the code, and ask only what the code cannot answer, such as which environment is production. Write in the user's language except for the headings.

**No map yet**: read manifests, workspace files, CI, entry points and the README, then write `docs/ultramarine/recon.md`:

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
- **Models by role**: `light` for well-specified tasks, `standard` for those that need judgment, `strong` for a costly mistake; the general reviewer runs on sonnet. The user may change them.

Keep it under 600 words: point to files, leave out what a quick search would find.

**Map exists**: refresh only the area this Mission touches, correcting the wrong lines and marking each `(unconfirmed)`. Leave the rest as it is, even unchecked: mapping everything again is the cost this file avoids. If the code it describes changed since the map was written, treat those lines as wrong. If `Confirmed by:` is empty, ask for confirmation once more; if filled and nothing changed, say so and move on.

**Database**: connect only after the user authorizes that specific connection, and then only read: `SELECT` and metadata. An environment nobody identified counts as production. Keep credentials and personal data out of the map.

**Confirmation**: in a Mission, the message that waits for the user opens with one line, the level and the open decision; if the level is not the one announced, say that it changed and why. `ultramarine:define` sends the new map, or the corrected lines, with its questions and asks for the name of who confirms; add at most 2 questions about the terrain, only if the answer would change the map, asked as *How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says. In a Mission, do not wait for the map: `ultramarine:define` sends it with its questions, unless the answer about the terrain would change those questions, and then send the map alone and wait. Outside a Mission, send it alone. Sent alone, it is not a round of questions. When the answer brings a name, fill `Confirmed by: <name>, <YYYY-MM-DD>` and remove the `(unconfirmed)` marks. If it brings none, even with a "yes" to everything, do not ask again: leave both as they are, say so, and continue. A name found in git or in the system is not a confirmation.
