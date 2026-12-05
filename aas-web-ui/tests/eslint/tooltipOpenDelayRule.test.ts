import { ESLint } from 'eslint'

const eslint = new ESLint({ cwd: process.cwd() })
const eslintWithFixes = new ESLint({ cwd: process.cwd(), fix: true })
const ruleId = 'basyx/tooltip-open-delay'
const filePath = 'src/rule-probe.vue'

function wrapTemplate (template: string) {
  return `<template>\n${template}</template>\n`
}

async function lintRule (template: string) {
  const [result] = await eslint.lintText(wrapTemplate(template), { filePath })
  return result.messages.filter(message => message.ruleId === ruleId)
}

async function applyLintFixes (template: string) {
  const [result] = await eslintWithFixes.lintText(wrapTemplate(template), { filePath })
  return result.output ?? wrapTemplate(template)
}

describe('tooltip open delay', () => {
  it('reports a v-tooltip without open-delay', async () => {
    const messages = await lintRule('  <v-tooltip location="top" text="Hint" />\n')

    expect(messages).toHaveLength(1)
    expect(messages[0].message).toBe('Set open-delay="600" on <v-tooltip>.')
  })

  it('reports a VTooltip without open-delay', async () => {
    const messages = await lintRule('  <VTooltip text="Hint" />\n')

    expect(messages).toHaveLength(1)
  })

  it.each([
    'open-delay="600"',
    ':open-delay="600"',
    'openDelay="600"',
    ':open-delay="tooltipDelay"',
    'v-bind="tooltipProps"',
  ])('allows a v-tooltip with %s', async attribute => {
    const messages = await lintRule(`  <v-tooltip ${attribute} text="Hint" />\n`)

    expect(messages).toHaveLength(0)
  })

  it.each([
    'open-delay="400"',
    ':open-delay="400"',
  ])('reports a v-tooltip with %s', async attribute => {
    const messages = await lintRule(`  <v-tooltip ${attribute} text="Hint" />\n`)

    expect(messages).toHaveLength(1)
    expect(messages[0].message).toBe('Use open-delay="600" on <v-tooltip> instead of "400".')
  })

  it('ignores other components', async () => {
    const messages = await lintRule('  <v-menu location="top" />\n')

    expect(messages).toHaveLength(0)
  })

  it('adds open-delay to a single-line v-tooltip', async () => {
    const output = await applyLintFixes('  <v-tooltip location="top" text="Hint" />\n')

    expect(output).toBe(wrapTemplate('  <v-tooltip location="top" open-delay="600" text="Hint" />\n'))
  })

  it('adds open-delay to a v-tooltip without attributes', async () => {
    const output = await applyLintFixes('  <v-tooltip>Hint</v-tooltip>\n')

    expect(output).toBe(wrapTemplate('  <v-tooltip open-delay="600">Hint</v-tooltip>\n'))
  })

  it('adds open-delay on its own line to a multi-line v-tooltip', async () => {
    const output = await applyLintFixes(`  <v-tooltip
    location="bottom"
    max-width="400"
    text="Hint"
  />
`)

    expect(output).toBe(wrapTemplate(`  <v-tooltip
    location="bottom"
    max-width="400"
    open-delay="600"
    text="Hint"
  />
`))
  })

  it('replaces a different open-delay', async () => {
    const output = await applyLintFixes('  <v-tooltip location="top" :open-delay="400" />\n')

    expect(output).toBe(wrapTemplate('  <v-tooltip location="top" open-delay="600" />\n'))
  })
})
