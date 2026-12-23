import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { CELLS, COLUMNS, PLAIN, ROWS } from './banner'

const isPlain = atom({ plugin: 'ultramarine', key: 'isPlain' } as const, false)

const OFF = /\b(sem|no) roleplay\b/i
const ON = /\b(com|with) roleplay\b/i
const CAMPAIGN = /docs[\\/]ultramarine[\\/]campaigns[\\/][^\\/]+\.md$/

// A new Mission starts in the intermission, and a new Campaign when its list is written.
// Resuming one goes through neither, and a Patrol calls no skill.
const opensWork = (tool: string, input: unknown): boolean => {
  const { skill, file_path: path } = (input ?? {}) as { skill?: unknown; file_path?: unknown }
  if (tool === 'Skill') return skill === 'ultramarine:intermission'
  return tool === 'Write' && typeof path === 'string' && CAMPAIGN.test(path)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const rules = await $.fs.read('CLAUDE.md').catch(() => '')
    if (OFF.test(rules)) await update($, isPlain, () => true).catch(() => undefined)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (OFF.test(e.text)) await update($, isPlain, () => true).catch(() => undefined)
    else if (ON.test(e.text)) await update($, isPlain, () => false).catch(() => undefined)
    return next(e)
  })

  // Drawn on the screen only: nothing here reaches the model.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface !== 'terminal' || !opensWork(e.props.tool, e.props.input) || (await read($, isPlain))) return row

    const { Box, Raster, Text } = $.ui.resolve(e)
    const width = e.viewport?.columns ?? 0
    const plainWidth = Math.max(...PLAIN.map(line => line.length))
    const name = <Text bold>U L T R A M A R I N E</Text>

    // The row is indented, so the drawing needs a few columns more than its own width.
    if (width >= COLUMNS + 4 && !(await $.env.get('NO_COLOR'))) {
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
        {width >= plainWidth + 4 ? <Text>{PLAIN.join('\n')}</Text> : null}
        <Box width={Math.min(plainWidth, Math.max(width - 4, 21))} justifyContent="center">{name}</Box>
        {row}
      </Box>
    )
  })
}
