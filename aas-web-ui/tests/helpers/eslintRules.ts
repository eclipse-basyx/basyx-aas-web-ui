import { ESLint, type Linter } from 'eslint'

const eslint = new ESLint({ cwd: process.cwd() })
const eslintWithFixes = new ESLint({ cwd: process.cwd(), fix: true })

export async function lintRule (code: string, filePath: string, ruleId: string): Promise<Linter.LintMessage[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.filter(message => message.ruleId === ruleId)
}

export async function applyLintFixes (code: string, filePath: string) {
  const [result] = await eslintWithFixes.lintText(code, { filePath })
  return result.output ?? code
}
