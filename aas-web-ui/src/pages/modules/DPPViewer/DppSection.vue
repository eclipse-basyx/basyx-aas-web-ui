<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-card flat>
    <v-card-title class="d-flex align-center ga-2 text-h6 px-4 pt-3 pb-0">
      <span class="text-wrap">{{ section.title }}</span>

      <v-chip
        v-if="section.version"
        class="ml-auto flex-shrink-0"
        color="primary"
        label
        size="small"
        :text="`v${section.version}`"
      />
    </v-card-title>

    <v-card-subtitle class="px-4 pb-3 text-break">{{ section.id }}</v-card-subtitle>

    <v-card-text class="pt-0 px-4 pb-4">
      <v-alert
        v-if="rows.length === 0"
        icon="mdi-information-outline"
        text="This section holds no data."
        type="info"
        variant="tonal"
      />

      <!-- A two-line list: label over value; groups collapse, guide lines run down from their folder icons -->
      <div v-else class="border rounded-lg overflow-hidden">
        <div
          v-for="(row, index) in rows"
          :key="row.key"
          class="position-relative"
          :class="{ 'border-b': index < rows.length - 1, 'bg-tableEven': row.node.children }"
        >
          <span v-for="(style, line) in lineStyles(row)" :key="line" class="position-absolute" :style="style" />

          <template v-if="row.node.children">
            <div class="d-flex align-center ga-2 py-2 pe-4" :style="{ paddingInlineStart: `${indent(row.depth)}px` }">
              <button
                :aria-expanded="expanded.has(row.key)"
                class="d-inline-flex align-center ga-1 border-0 bg-transparent pa-0 text-body-medium font-weight-medium"
                type="button"
                @click="toggle(row.key)"
              >
                <v-icon :icon="expanded.has(row.key) ? 'mdi-folder-open-outline' : 'mdi-folder-outline'" size="20" />
                {{ row.node.label }}
              </button>

              <span class="ml-auto text-body-small text-medium-emphasis">
                {{ row.node.children.length === 1 ? '1 entry' : `${row.node.children.length} entries` }}
              </span>
            </div>
          </template>

          <div v-else class="py-2 pe-4" :style="{ paddingInlineStart: `${indent(row.depth) + 24}px` }">
            <div class="text-body-small text-medium-emphasis">{{ row.node.label }}</div>

            <div class="text-body-medium text-break">
              <v-img
                v-if="row.node.file && row.node.file.contentType.startsWith('image/')"
                class="my-1"
                contain
                max-height="80"
                max-width="140"
                position="left"
                :src="row.node.file.url"
              />

              <a v-else-if="row.node.file" :href="row.node.file.url" rel="noopener noreferrer" target="_blank">
                <v-icon icon="mdi-file-document-outline" size="small" />
                Open file ({{ row.node.file.contentType }})
              </a>

              <span v-else>{{ row.node.text || '-' }}</span>
            </div>
          </div>
        </div>
      </div>
    </v-card-text>
  </v-card>
</template>

<script lang="ts" setup>
  import { type DppNode, type DppSection, getDppNodes } from '@/pages/modules/DPPViewer/dppSections'

  const props = defineProps<{
    section: DppSection
  }>()

  // Multi-language values show the browser's language where the DPP has it
  const language = navigator.language.split('-', 1)[0] ?? 'en'

  type Row = { key: string, depth: number, node: DppNode, lasts: boolean[] }

  const nodes = computed(() => getDppNodes(props.section.content, language))

  // Keys of the open groups: the top-level groups start open, the nested ones closed
  const expanded = ref(new Set(nodes.value.flatMap((node, index) => (node.children ? [`/${index}`] : []))))

  // The visible entries: the top level and the children of open groups, indented by their depth
  const rows = computed(() => {
    const visible: Row[] = []
    function addVisible (entries: DppNode[], depth: number, parentKey: string, lasts: boolean[]): void {
      for (const [index, node] of entries.entries()) {
        const key = `${parentKey}/${index}`
        // Whether this entry and each of its ancestors below the top level is the last among its siblings
        const rowLasts = depth > 0 ? [...lasts, index === entries.length - 1] : []
        visible.push({ key, depth, node, lasts: rowLasts })
        if (node.children && expanded.value.has(key)) {
          addVisible(node.children, depth + 1, key, rowLasts)
        }
      }
    }
    addVisible(nodes.value, 0, '', [])
    return visible
  })

  // The 20 px folder icon, closed or open, spans 2 to 22 of its 24 units across and 4 to 20 down
  const ICON_BOTTOM = ((20 - 12) / 24) * 20
  const ICON_LEFT = (2 / 24) * 20

  // Left edge of the entries at a depth, where a group's folder icon starts
  function indent (depth: number): number {
    return 16 + depth * 20
  }

  // Tree lines are as thick as the folder icon's strokes (2 of its 24 units) and in its colour
  const LINE = (20 * 2) / 24

  // A vertical guide line, centred under the 20 px folder icon of the group at that depth
  function guideStyle (depth: number, top: string, bottom = '0'): Record<string, string> {
    return { left: `${indent(depth) + 10 - LINE / 2}px`, top, bottom, width: `${LINE}px`, background: 'currentColor' }
  }

  /**
   * The tree lines of a row: the guide lines of its ancestors, a horizontal line from its group's guide line to
   * the row, and the start of its own guide line when it is an open group. A group's guide line ends at its last
   * child, so it does not run on beside that child's descendants.
   */
  function lineStyles (row: Row): Array<Record<string, string>> {
    const styles: Array<Record<string, string>> = []
    for (let level = 0; level < row.depth; level++) {
      const isOwnGroup = level === row.depth - 1
      if (isOwnGroup) {
        styles.push(guideStyle(level, '0', row.lasts[level] ? `calc(50% - ${LINE / 2}px)` : '0'))
      } else if (!row.lasts[level]) {
        styles.push(guideStyle(level, '0'))
      }
    }
    if (row.depth > 0) {
      const start = indent(row.depth - 1) + 10 - LINE / 2
      // Up to 1.5 px before the folder icon or 4 px before the label
      const end = indent(row.depth) + (row.node.children ? ICON_LEFT - 1.5 : 20)
      styles.push({
        left: `${start}px`,
        top: `calc(50% - ${LINE / 2}px)`,
        width: `${end - start}px`,
        height: `${LINE}px`,
        background: 'currentColor',
      })
    }
    if (row.node.children && expanded.value.has(row.key)) {
      styles.push(guideStyle(row.depth, `calc(50% + ${ICON_BOTTOM + 1.5}px)`))
    }
    return styles
  }

  function toggle (key: string): void {
    if (!expanded.value.delete(key)) {
      expanded.value.add(key)
    }
  }
</script>
