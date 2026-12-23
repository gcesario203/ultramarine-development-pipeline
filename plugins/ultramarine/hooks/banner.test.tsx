import { expect, test } from 'claude-code/testing'

const row = (tool: string, input: unknown, columns = 140) => ({
  plugin: 'ultramarine',
  component: 'ToolUse',
  requestId: 'call-1',
  surface: 'terminal',
  viewport: { columns, rows: 50 },
  props: { tool_use_id: 'call-1', tool, input, isRunning: false, isErrored: false, isInterrupted: false },
}) as const

const MISSION = ['Skill', { skill: 'ultramarine:intermission' }] as const

const LIST = 'D:\\app\\docs\\ultramarine\\campaigns\\2026-01-01-crm.md'

const engine = (on: any, { env, exists = false }: { env?: string; exists?: boolean } = {}) => {
  on('env.get', () => ({ value: env }))
  on('fs.exists', () => ({ value: exists }))
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })
}

const draw = async ($: any, site: any) => {
  const ui = await $.ui.mount(site)
  const seen = {
    color: Boolean(await ui.find({ type: 'Raster' })),
    name: Boolean(await ui.find({ type: 'Text', text: /U L T R A M A R I N E/ })),
    plain: Boolean(await ui.find({ type: 'Text', text: /\/#\\_\|_\/#\\/ })),
    row: Boolean(await ui.find({ type: 'Text', text: /engine row/ })),
  }
  await ui.unmount()
  return seen
}

test('a new Mission and a new Campaign open with the drawing, and keep the row', async ($, on) => {
  engine(on)
  const all = { color: true, name: true, plain: false, row: true }
  expect(await draw($, row(...MISSION))).toEqual(all)
  await $.tool.call({ tool: 'Write', tool_use_id: 'call-1', file_path: LIST, content: '' })
  expect(await draw($, row('Write', { file_path: LIST }))).toEqual(all)
})

test('nothing else shows it', async ($, on) => {
  engine(on)
  const none = { color: false, name: false, plain: false, row: true }
  expect(await draw($, row('Skill', { skill: 'ultramarine:execute' }))).toEqual(none)
  expect(await draw($, row('Write', { file_path: 'docs/ultramarine/missions/2026-01-01-a.md' }))).toEqual(none)
  expect(await draw($, row('Edit', { file_path: 'docs/ultramarine/campaigns/2026-01-01-crm.md' }))).toEqual(none)
  expect(await draw($, row('Bash', undefined))).toEqual(none)
})

test('a Mission that changes its route and a list written again do not show it', async ($, on) => {
  engine(on, { exists: true })
  const route = { skill: 'ultramarine:intermission', args: 'docs/ultramarine/missions/2026-01-01-a.md' }
  expect((await draw($, row('Skill', route))).name).toBe(false)
  await $.tool.call({ tool: 'Write', tool_use_id: 'call-1', file_path: LIST, content: '' })
  expect((await draw($, row('Write', { file_path: LIST }))).name).toBe(false)
})

test('a narrow terminal gets the plain drawing, and a tiny one only the name', async ($, on) => {
  engine(on)
  expect(await draw($, row(...MISSION, 100))).toEqual({ color: false, name: true, plain: true, row: true })
  expect(await draw($, row(...MISSION, 40))).toEqual({ color: false, name: true, plain: false, row: true })
})

test('no colour gets the plain drawing', async ($, on) => {
  engine(on, { env: '1' })
  expect(await draw($, row(...MISSION))).toEqual({ color: false, name: true, plain: true, row: true })
})

test('"sem roleplay" turns it off and "com roleplay" brings it back', async ($, on) => {
  engine(on)
  await $.prompt.submit({ text: 'Exporte as vendas, sem roleplay' } as any)
  expect((await draw($, row(...MISSION))).name).toBe(false)
  await $.prompt.submit({ text: 'pode voltar com roleplay' } as any)
  expect((await draw($, row(...MISSION))).name).toBe(true)
})

test("a CLAUDE.md of the project turns it off, and the user can turn it on", async ($, on) => {
  engine(on)
  on('fs.ancestors', () => ({ value: [{ dir: '/', name: 'CLAUDE.md', content: 'Ultramarine sem roleplay', parts: [] }] }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect((await draw($, row(...MISSION))).name).toBe(false)
  await $.prompt.submit({ text: 'com roleplay' } as any)
  expect((await draw($, row(...MISSION))).name).toBe(true)
})
