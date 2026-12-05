import { applyLintFixes, lintRule } from '../helpers/eslintRules'

const ruleId = 'basyx/tooltip-open-delay'
const filePath = 'src/rule-probe.vue'

function wrapTemplate (template: string) {
  return `<template>\n${template}</template>\n`
}

function lintTemplate (template: string) {
  return lintRule(wrapTemplate(template), filePath, ruleId)
}

function fixTemplate (template: string) {
  return applyLintFixes(wrapTemplate(template), filePath)
}

describe('tooltip open delay', () => {
  it('reports a v-tooltip without open-delay', async () => {
    const messages = await lintTemplate('  <v-tooltip location="top" text="Hint" />\n')

    expect(messages).toHaveLength(1)
    expect(messages[0].message).toBe('Set open-delay="600" on <v-tooltip>.')
  })

  it('reports a VTooltip without open-delay', async () => {
    const messages = await lintTemplate('  <VTooltip text="Hint" />\n')

    expect(messages).toHaveLength(1)
  })

  it.each([
    'open-delay="600"',
    ':open-delay="600"',
    'openDelay="600"',
    ':open-delay="tooltipDelay"',
    'v-bind="tooltipProps"',
  ])('allows a v-tooltip with %s', async attribute => {
    const messages = await lintTemplate(`  <v-tooltip ${attribute} text="Hint" />\n`)

    expect(messages).toHaveLength(0)
  })

  it.each([
    'open-delay="400"',
    ':open-delay="400"',
  ])('reports a v-tooltip with %s', async attribute => {
    const messages = await lintTemplate(`  <v-tooltip ${attribute} text="Hint" />\n`)

    expect(messages).toHaveLength(1)
    expect(messages[0].message).toBe('Use open-delay="600" on <v-tooltip> instead of "400".')
  })

  it('ignores other components', async () => {
    const messages = await lintTemplate('  <v-menu location="top" />\n')

    expect(messages).toHaveLength(0)
  })

  it('adds open-delay to a single-line v-tooltip', async () => {
    const output = await fixTemplate('  <v-tooltip location="top" text="Hint" />\n')

    expect(output).toBe(wrapTemplate('  <v-tooltip location="top" open-delay="600" text="Hint" />\n'))
  })

  it('adds open-delay to a v-tooltip without attributes', async () => {
    const output = await fixTemplate('  <v-tooltip>Hint</v-tooltip>\n')

    expect(output).toBe(wrapTemplate('  <v-tooltip open-delay="600">Hint</v-tooltip>\n'))
  })

  it('adds open-delay on its own line to a multi-line v-tooltip', async () => {
    const output = await fixTemplate(`  <v-tooltip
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
    const output = await fixTemplate('  <v-tooltip location="top" :open-delay="400" />\n')

    expect(output).toBe(wrapTemplate('  <v-tooltip location="top" open-delay="600" />\n'))
  })
})
