// Lets kebab-case, camelCase and PascalCase spellings of a tag or attribute name compare equal
function normalizeTemplateName (name) {
  return name.replaceAll('-', '').toLowerCase()
}

export { normalizeTemplateName }
