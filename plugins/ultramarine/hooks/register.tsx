import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { CELLS, COLUMNS, PLAIN, ROWS } from './banner'

// What the user chose in the conversation, null before any choice, and what CLAUDE.md says.
const roleplay = atom({ plugin: 'ultramarine', key: 'roleplay' } as const, null)
const isOffInProject = atom({ plugin: 'ultramarine', key: 'isOffInProject' } as const, false)
// The calls that write the list of a Campaign for the first time.
const newCampaigns = atom({ plugin: 'ultramarine', key: 'newCampaigns' } as const, [])

const NAME = 'U L T R A M A R I N E'
// The row is indented, so a drawing needs a few columns more than its own width.
const INDENT = 4

const OFF = /\b(sem|no) roleplay\b/i
const ON = /\b(com|with) roleplay\b/i
const CAMPAIGN = /docs[\\/]ultramarine[\\/]campaigns[\\/][^\\/]+\.md$/
const MISSION = /docs[\\/]ultramarine[\\/]missions[\\/]/

// The intermission opens a new Mission, unless it gets the file of one, to change its route.
const opensMission = (input: unknown): boolean => {
  const { skill, args } = (input ?? {}) as { skill?: unknown; args?: unknown }
  return skill === 'ultramarine:intermission' && !MISSION.test(String(args ?? ''))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const rules = await $.fs.ancestors({ names: ['CLAUDE.md'] }).catch(() => [])
    const isOff = rules.some(({ content }) => OFF.test(content))
    await update($, isOffInProject, () => isOff).catch(() => undefined)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const choice = OFF.test(e.text) ? 'off' : ON.test(e.text) ? 'on' : null
    if (choice) await update($, roleplay, () => choice, { lasts: 'transcript' }).catch(() => undefined)
    return next(e)
  })

  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    if (CAMPAIGN.test(e.file_path) && !(await $.fs.exists(e.file_path).catch(() => true)))
      await update($, newCampaigns, ids => [...ids, e.tool_use_id]).catch(() => undefined)
    return next(e)
  })

  // Drawn on the screen only: nothing here reaches the model.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface !== 'terminal') return row
    const { tool, input, tool_use_id: id } = e.props
    const opens = tool === 'Skill' ? opensMission(input) : tool === 'Write' && (await read($, newCampaigns)).includes(id)
    if (!opens) return row
    const choice = await read($, roleplay)
    if (choice === 'off' || (choice === null && (await read($, isOffInProject)))) return row

    const { Box, Raster, Text } = $.ui.resolve(e)
    const width = e.viewport?.columns ?? 0
    const plainWidth = Math.max(...PLAIN.map(line => line.length))
    const name = <Text bold>{NAME}</Text>

    if (width >= COLUMNS + INDENT && !(await $.env.get('NO_COLOR'))) {
      return (
        <Box flexDirection="column">
          <Raster key="banner" columns={COLUMNS} rows={ROWS} cells={CELLS} />
          <Box width={COLUMNS} justifyContent="center">{name}</Box>
          {row}
        </Box>
      )
    }
    return (
      <Box flexDirection="column">
        {width >= plainWidth + INDENT ? <Text>{PLAIN.join('\n')}</Text> : null}
        <Box width={Math.min(plainWidth, Math.max(width - INDENT, NAME.length))} justifyContent="center">{name}</Box>
        {row}
      </Box>
    )
  })
}
