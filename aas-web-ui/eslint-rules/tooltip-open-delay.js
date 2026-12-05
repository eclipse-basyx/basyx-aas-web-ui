import { normalizeTemplateName } from './template-names.js'

const OPEN_DELAY = '600'

function findOpenDelayAttribute (startTag) {
  return startTag.attributes.find(attribute => {
    if (!attribute.directive) {
      return normalizeTemplateName(attribute.key.rawName) === 'opendelay'
    }

    return attribute.key.name.name === 'bind'
      && attribute.key.argument?.type === 'VIdentifier'
      && normalizeTemplateName(attribute.key.argument.rawName) === 'opendelay'
  })
}

function hasObjectBinding (startTag) {
  return startTag.attributes.some(attribute => attribute.directive
    && attribute.key.name.name === 'bind'
    && !attribute.key.argument)
}

// Only a literal value can be checked: a bound variable or expression is left alone
function getLiteralValue (attribute) {
  if (!attribute.directive) {
    return attribute.value?.value ?? ''
  }

  const expression = attribute.value?.expression
  return expression?.type === 'Literal' ? String(expression.value) : null
}

function insertOpenDelay (fixer, sourceCode, node) {
  const startTag = node.startTag
  const [firstAttribute] = startTag.attributes
  const nameEnd = startTag.range[0] + 1 + node.rawName.length

  // A multi-line start tag gets the attribute on a line of its own; vue/attributes-order sorts it afterwards
  if (firstAttribute && firstAttribute.loc.start.line !== startTag.loc.start.line) {
    const indent = ' '.repeat(firstAttribute.loc.start.column)
    return fixer.insertTextBefore(firstAttribute, `open-delay="${OPEN_DELAY}"\n${indent}`)
  }

  return fixer.insertTextAfterRange([nameEnd, nameEnd], ` open-delay="${OPEN_DELAY}"`)
}

const tooltipOpenDelay = {
  meta: {
    type: 'suggestion',
    docs: {
      description: `Require open-delay="${OPEN_DELAY}" on every v-tooltip, as AGENTS.md asks.`,
    },
    fixable: 'code',
    schema: [],
    messages: {
      missingOpenDelay: `Set open-delay="${OPEN_DELAY}" on <{{name}}>.`,
      wrongOpenDelay: `Use open-delay="${OPEN_DELAY}" on <{{name}}> instead of {{value}}.`,
    },
  },
  create (context) {
    const sourceCode = context.sourceCode

    return sourceCode.parserServices.defineTemplateBodyVisitor({
      VElement (node) {
        if (normalizeTemplateName(node.rawName) !== 'vtooltip') {
          return
        }

        const attribute = findOpenDelayAttribute(node.startTag)

        if (!attribute) {
          // Props spread with v-bind="…" may already carry the delay
          if (hasObjectBinding(node.startTag)) {
            return
          }

          context.report({
            node: node.startTag,
            messageId: 'missingOpenDelay',
            data: { name: node.rawName },
            fix: fixer => insertOpenDelay(fixer, sourceCode, node),
          })
          return
        }

        const value = getLiteralValue(attribute)
        if (value === null || value === OPEN_DELAY) {
          return
        }

        context.report({
          node: attribute,
          messageId: 'wrongOpenDelay',
          data: { name: node.rawName, value: JSON.stringify(value) },
          fix: fixer => fixer.replaceText(attribute, `open-delay="${OPEN_DELAY}"`),
        })
      },
    })
  },
}

export { tooltipOpenDelay }
