<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-card color="rgba(0,0,0,0)" elevation="0">
      <!-- Title bar -->
      <v-card-title
        style="height: 63px"
        :style="
          (selectedAAS && Object.keys(selectedAAS).length > 0) ||
            ['SMViewer', 'SMEditor'].includes(route.name as string)
            ? 'padding: 7px 0px 8px'
            : 'padding: 15px 0px 16px'
        "
      >
        <div class="d-flex align-center">
          <v-tooltip
            v-if="
              ['SMViewer', 'SMEditor'].includes(route.name as string) ||
                (!['SMViewer', 'SMEditor'].includes(route.name as string) &&
                  selectedAAS &&
                  Object.keys(selectedAAS).length > 0)
            "
            :disabled="isMobile"
            location="bottom"
          >
            <template #activator="{ props }">
              <v-btn
                icon="mdi-reload"
                :loading="treeLoading"
                variant="plain"
                v-bind="props"
                @click="initialize()"
              >
                <template #loader>
                  <span class="custom-loader"><v-icon light>mdi-cached</v-icon></span>
                </template>
              </v-btn>
            </template>

            <span>Reload Submodel tree</span>
          </v-tooltip>

          <span
            v-if="
              !['SMViewer', 'SMEditor'].includes(route.name as string) &&
                (!selectedAAS || Object.keys(selectedAAS).length === 0)
            "
            class="pl-4"
          >
            Submodel tree
          </span>

          <template v-else-if="!['SMViewer', 'SMEditor'].includes(route.name as string) && !singleAas">
            <v-icon class="" color="primary" icon="custom:aasIcon" size="small" />

            <span class="text-truncate ma-2">
              {{ nameToDisplay(selectedAAS) }}
            </span>
          </template>

          <template
            v-if="
              ['SMViewer', 'SMEditor'].includes(route.name as string) ||
                (!['SMViewer', 'SMEditor'].includes(route.name as string) &&
                  selectedAAS &&
                  Object.keys(selectedAAS).length > 0)
            "
          >
            <v-col>
              <QuerySearchField
                v-model="smSearchValue"
                :advanced-active="querySearch.activeMode.value === 'advanced'"
                :advanced-dialog-open="advancedQueryDialog"
                :advanced-enabled="!isMobile"
                label="Search SM/SME"
                :loading="querySearch.loading.value"
                min-width="160"
                :server-search="globalQueryAvailable"
                target="submodel-repository"
                @advanced="openSearchDialog"
                @clear="clearQuerySearch"
                @submit="submitSearch"
                @update:model-value="handleSearchInput"
              />
            </v-col>

            <v-tooltip :disabled="isMobile" location="bottom">
              <template #activator="{ props }">
                <v-btn
                  v-bind="props"
                  :disabled="!selectedNode || Object.keys(selectedNode).length === 0"
                  icon="mdi-expand-all"
                  variant="plain"
                  @click="expandTree()"
                />
              </template>

              <span>Expand Submodel tree with selected element</span>
            </v-tooltip>

            <v-tooltip :disabled="isMobile" location="bottom">
              <template #activator="{ props }">
                <v-btn
                  v-bind="props"
                  class="ml-n3"
                  :class="editorMode ? 'mr-n3' : ''"
                  icon="mdi-collapse-all"
                  variant="plain"
                  @click="collapseTree()"
                />
              </template>

              <span>Collapse Submodel trees</span>
            </v-tooltip>

            <v-menu v-if="editorMode">
              <template #activator="{ props }">
                <v-btn v-bind="props" class="mr-0" icon="mdi-dots-vertical" variant="plain" />
              </template>

              <v-sheet border>
                <v-list class="py-0" density="compact">
                  <!-- Open SM dialog -->
                  <v-tooltip location="end">
                    <template #activator="{ props }">
                      <v-list-item slim v-bind="props" @click="openEditDialog(true)">
                        <template #prepend>
                          <v-icon size="small">mdi-plus</v-icon>
                        </template>
                        Create Submodel
                      </v-list-item>
                    </template>

                    <span>Create a new Submodel</span>
                  </v-tooltip>
                  <!-- Open JSON insert dialog -->
                  <v-tooltip location="end">
                    <template #activator="{ props }">
                      <v-list-item slim v-bind="props" @click="openJsonInsertDialog('Submodel')">
                        <template #prepend>
                          <v-icon size="small">mdi-code-json</v-icon>
                        </template>
                        Submodel from JSON
                      </v-list-item>
                    </template>

                    <span>Create a new Submodel from JSON</span>
                  </v-tooltip>

                  <v-divider />
                  <!-- Paste Submodel from internal clipboard -->
                  <v-tooltip location="end">
                    <template #activator="{ props }">
                      <v-list-item
                        :disabled="
                          !clipboardElementContentType ||
                            clipboardElementContentType !== 'Submodel'
                        "
                        slim
                        v-bind="props"
                        @click="pasteElement"
                      >
                        <template #prepend>
                          <v-icon size="small">mdi-file-document-multiple-outline</v-icon>
                        </template>
                        {{
                          `Paste ${!clipboardElementContentType || clipboardElementContentType !== 'Submodel' ? '' : clipboardElementContentType}`
                        }}
                      </v-list-item>
                    </template>

                    <span>
                      {{
                        `Paste ${!clipboardElementContentType || clipboardElementContentType !== 'Submodel' ? '' : 'copied ' + clipboardElementContentType}`
                      }}
                    </span>
                  </v-tooltip>
                </v-list>
              </v-sheet>
            </v-menu>
          </template>
        </div>
      </v-card-title>

      <v-divider />

      <v-progress-linear
        v-if="querySearch.loading.value || querySearch.loadingMore.value"
        color="primary"
        height="2"
        indeterminate
      />

      <v-card-text :style="{ overflowY: 'auto', height: treeContentHeight }">
        <!-- Show Skeleton Loader when the tree is loading -->
        <template v-if="treeLoading">
          <v-list-item
            v-for="i in 6"
            :key="i"
            class="pa-0"
            density="compact"
            nav
          >
            <template #prepend>
              <v-skeleton-loader type="list-item" :width="50" />
            </template>

            <v-list-item-title>
              <v-skeleton-loader type="list-item" :width="240" />
            </v-list-item-title>

            <template #append>
              <v-skeleton-loader type="list-item" :width="90" />
            </template>
          </v-list-item>
        </template>
        <!-- Show the Submodel Tree -->
        <template v-else>
          <template
            v-if="
              (selectedAAS && Object.keys(selectedAAS).length > 0) ||
                ['SMViewer', 'SMEditor'].includes(route.name as string)
            "
          >
            <template
              v-if="
                submodelTree &&
                  Array.isArray(submodelTree) &&
                  submodelTree.length > 0
              "
            >
              <!-- TODO: Evaluate and Replace with Vuetify Treeview Component when it gets fully released in Q1 2025 -->
              <Treeview
                v-for="item in submodelTree"
                :key="item.id"
                class="root"
                :depth="0"
                :item="item"
                @convert-to-instance="openConversionDialog"
                @move-operation-variable="moveOperationVariable"
                @open-add-operation-variable-dialog="openAddOperationVariableDialog"
                @open-add-submodel-element-dialog="openAddSubmodelElementDialog"
                @open-edit-dialog="openEditDialog(false, $event)"
                @open-edit-submodel-element-dialog="openEditSubmodelElementDialogForElement"
                @open-json-insert-dialog="openJsonInsertDialog('SubmodelElement', $event)"
                @open-resource-access-dialog="openResourceAccessDialog"
                @paste-operation-owned-element="pasteOperationOwnedElement"
                @show-delete-dialog="openDeleteDialog"
              />

              <div
                v-if="querySearch.activeMode.value && querySearch.hasMore.value && !querySearch.failed.value"
                v-intersect="loadMoreQueryResults"
                class="d-flex justify-center py-3"
              >
                <v-progress-circular v-if="querySearch.loadingMore.value" indeterminate size="22" width="2" />
              </div>

              <div v-if="querySearch.activeMode.value && querySearch.failed.value" class="d-flex justify-center py-3">
                <v-btn prepend-icon="mdi-reload" size="small" variant="tonal" @click="retryQueryPage">
                  Retry query
                </v-btn>
              </div>
            </template>

            <v-empty-state
              v-else-if="['SMViewer', 'SMEditor'].includes(route.name as string)"
              class="text-divider"
              :text="querySearch.activeMode.value ? 'No Submodels match the active query' : 'The specified Submodel Repository does not contain any Submodels'"
              :title="querySearch.activeMode.value ? 'No matching Submodels' : 'No existing Submodels'"
            />

            <v-empty-state
              v-else
              :action-text="editorMode ? 'Create Submodel' : undefined"
              class="text-divider"
              text="The selected AAS does not contain any Submodels"
              title="No existing Submodels"
              @click:action="openEditDialog(true)"
            />
          </template>

          <v-empty-state
            v-else
            class="text-divider"
            text="Select an AAS to view its Submodels and Submodel Elements"
            title="No selected AAS"
          />
        </template>
      </v-card-text>
    </v-card>
  </v-container>
  <!-- Dialog for creating SubmodelElements -->
  <SubmodelElementForm
    v-model="selectSMETypeToAddDialog"
    :parent-element="elementToAddSME"
    @cancelled="resetPendingAdd"
    @open-create-sme-dialog="openSMEFormDialog"
  />
  <!-- Dialog for creating/editing Properties -->
  <PropertyForm
    v-model="propertyDialog"
    :new-property="newProperty"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
    :property="submodelElementToEdit"
  />
  <!-- Dialog for creating/editing MultiLanguageProperties -->
  <MLPForm
    v-model="mlpDialog"
    :mlp="submodelElementToEdit"
    :new-mlp="newMLP"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
  />
  <!-- Dialog for creating/editing Range SubmodelElements -->
  <RangeForm
    v-model="rangeDialog"
    :new-range="newRange"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
    :range="submodelElementToEdit"
  />
  <!-- Dialog for creating/editing File SubmodelElements -->
  <FileForm
    v-model="fileDialog"
    :file="submodelElementToEdit"
    :new-file="newFile"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
  />
  <!-- Dialog for creating/editing Blob SubmodelElements -->
  <BlobForm
    v-model="blobDialog"
    :blob="submodelElementToEdit"
    :new-blob="newBlob"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
  />
  <!-- Dialog for creating/editing SubmodelElementCollections -->
  <CollectionForm
    v-model="smcDialog"
    :new-smc="newSMC"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
    :smc="submodelElementToEdit"
  />
  <!-- Dialog for creating/editing SubmodelElementLists -->
  <ListForm
    v-model="smlDialog"
    :new-sml="newSML"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
    :sml="submodelElementToEdit"
  />
  <!-- Dialog for creating/editing Entity SubmodelElements -->
  <EntityForm
    v-model="entityDialog"
    :entity="submodelElementToEdit"
    :new-entity="newEntity"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
  />
  <!-- Dialog for creating/editing ReferenceElements -->
  <ReferenceElementForm
    v-model="referenceElementDialog"
    :new-reference-element="newReferenceElement"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
    :reference-element="submodelElementToEdit"
  />
  <!-- Dialog for creating/editing RelationshipElements -->
  <RelationshipElementForm
    v-model="relationshipElementDialog"
    :new-relationship-element="newRelationshipElement"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
    :relationship-element="submodelElementToEdit"
  />
  <!-- Dialog for creating/editing AnnotatedRelationshipElements -->
  <AnnotatedRelationshipElementForm
    v-model="annotatedRelationshipElementDialog"
    :annotated-relationship-element="submodelElementToEdit"
    :new-annotated-relationship-element="newAnnotatedRelationshipElement"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
  />
  <!-- Dialog for creating/editing Submodel -->
  <SubmodelForm v-model="editDialog" :new-sm="newSubmodel" :submodel="submodelToEdit" />
  <!-- Dialog for inserting JSON -->
  <JsonInsert v-model="jsonInsertDialog" :parent-element="elementToAddSME" :type="jsonInsertType" />

  <OperationVariableJsonInsert
    v-if="operationVariableTarget"
    v-model="operationVariableJsonDialog"
    :direction="operationVariableTarget.direction"
    :operation="operationVariableTarget.operation"
  />

  <OperationOwnedJsonInsert
    v-if="operationOwnedJsonParent"
    v-model="operationOwnedJsonDialog"
    :parent-element="operationOwnedJsonParent"
  />

  <SubmodelElementDraftForm
    v-model="draftFormDialog"
    :detached="draftFormDetached"
    :element="submodelElementToEdit"
    :id-short-optional="Boolean(pendingOperationVariable)"
    :is-new="draftFormIsNew"
    :model-type="draftFormType"
    :parent-element="elementToAddSME"
    :path="submodelElementPath"
    @saved="saveDetachedOperationElement"
  />
  <!-- Dialog for deleting SM/SME -->
  <DeleteDialog v-model="deleteDialog" :element="elementToDelete" />
  <!-- Dialog for converting a Submodel template to an instance -->
  <ConvertSubmodelToInstanceDialog
    v-model="conversionDialog"
    :submodel="submodelToConvert"
  />

  <ResourceAccessDialog v-model="accessDialog" :context-aas-id="aasStore.getSelectedAAS?.id" :target="accessTarget" />

  <AdvancedQueryDialog
    v-if="globalQueryAvailable && !isMobile"
    v-model="advancedQueryDialog"
    :endpoint="submodelRepoURL"
    :infrastructure-template="selectedInfrastructureTemplate"
    :loading="querySearch.loading.value"
    :mobile="isMobile"
    :query="advancedQueryDraft"
    target="submodel-repository"
    title="Advanced Submodel query"
    @execute="executeAdvancedQuery"
    @reset="resetAdvancedQueryDraft"
    @update:query="advancedQueryDraft = $event"
  />
</template>

<script lang="ts" setup>
  import type { OperationNodeLocator, OperationVariableDirection } from '@/types/OperationTree'
  import type { QueryLanguageQuery } from '@/types/QueryLanguage'
  import type { ResourceAccessTarget } from '@/types/ResourceAccess'
  import type { JsonValue } from '@aas-core-works/aas-core3.1-typescript/jsonization'
  import type { Ref } from 'vue'
  import { jsonization } from '@aas-core-works/aas-core3.1-typescript'
  import { useRoute, useRouter } from 'vue-router'
  import { useAASHandling } from '@/composables/AAS/AASHandling'
  import { useOperationTreeMutation } from '@/composables/AAS/OperationTreeMutation'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { useSMHandling } from '@/composables/AAS/SMHandling'
  import { useQueryLanguageClient } from '@/composables/Client/QueryLanguageClient'
  import { useClipboardUtil } from '@/composables/ClipboardUtil'
  import { useLoadGeneration } from '@/composables/LoadGeneration'
  import { verifyForEditor } from '@/composables/MetamodelVerification'
  import { useQuerySearch } from '@/composables/QueryLanguage/QuerySearch'
  import { useQuerySearchRoute } from '@/composables/QueryLanguage/QuerySearchRoute'
  import { validateQueryLanguageSchema } from '@/pages/modules/queryLanguage/queryLanguageSchemaValidation'
  import { useAASStore } from '@/store/AASDataStore'
  import { useClipboardStore } from '@/store/ClipboardStore'
  import { useEnvStore } from '@/store/EnvironmentStore'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { useNavigationStore } from '@/store/NavigationStore'
  import {
    canonicalTreeElementJson,
    createOperationPersistenceBoundary,
    getOperationChildCollectionKey,
    isOperationOwnedNode,
    resolveOperationLocator,
    serializeOperationLocator,
    stripTreeMetadata,
    synchronizeOperationOwnedTreeNode,
    verificationPathToOperationLocator,
  } from '@/utils/AAS/OperationTreeUtils'
  import { isChildTypeAllowed } from '@/utils/AAS/SubmodelElementRegistry'
  import {
    buildStructuredSearchQuery,
    createQueryExample,
    parseQuerySearchExpression,
    supportsQueryProfile,
    validateQueryForTarget,
  } from '@/utils/QueryLanguageUtils'
  import { targetFromSubmodelEndpoint } from '@/utils/ResourceAccessTargets'
  import { isEmptyString } from '@/utils/StringUtils'

  // Vue Router
  const route = useRoute()
  const router = useRouter()

  // Composables
  const { fetchAasSmListById } = useAASHandling()
  const { fetchSmList, enrichSmListItems } = useSMHandling()
  const { queryPage } = useQueryLanguageClient()
  const { nameToDisplay, descriptionToDisplay } = useReferableUtils()
  const { pasteElement } = useClipboardUtil()
  const { mutateOperation } = useOperationTreeMutation()
  const smSearchRoute = useQuerySearchRoute('smSearch', 'smQuery')

  // Stores
  const navigationStore = useNavigationStore()
  const aasStore = useAASStore()
  const envStore = useEnvStore()
  const clipboardStore = useClipboardStore()
  const infrastructureStore = useInfrastructureStore()

  // Data
  const submodelTree = ref([] as Array<any>) as Ref<Array<any>> // Submodel Treeview Data
  const submodelTreeUnfiltered = ref([] as Array<any>) as Ref<Array<any>> // Variable to store the unfiltere Submodel Treeview Data before filtering
  const smSearchValue = ref('')
  const advancedQueryDialog = ref(false)
  const advancedQueryDraft = ref('')
  let ignoreNextSearchRouteUpdate = false
  let routeSearchGeneration = 0
  const treeLoad = useLoadGeneration()
  const treeLoading = treeLoad.loading // Variable to store if the Submodel Tree is loading
  const selectSMETypeToAddDialog = ref(false) // Variable to store if the Add SubmodelElement Dialog should be shown
  const propertyDialog = ref(false) // Variable to store if the PropertyForm Dialog should be shown
  const mlpDialog = ref(false) // Variable to store if the MultiLanguagePropertyForm Dialog should be shown
  const rangeDialog = ref(false) // Variable to store if the RangeForm Dialog should be shown
  const fileDialog = ref(false) // Variable to store if the FileForm Dialog should be shown
  const blobDialog = ref(false) // Variable to store if the BlobForm Dialog should be shown
  const entityDialog = ref(false) // Variable to store if the EntityForm Dialog should be shown
  const referenceElementDialog = ref(false) // Variable to store if the ReferenceElementForm Dialog should be shown
  const relationshipElementDialog = ref(false) // Variable to store if the RelationshipElementForm Dialog should be shown
  const annotatedRelationshipElementDialog = ref(false) // Variable to store if the AnnotatedRelationshipElementForm Dialog should be shown
  const smcDialog = ref(false) // Variable to store if the PropertyForm Dialog should be shown
  const smlDialog = ref(false) // Variable to store if the SubmodelElementListForm Dialog should be shown
  const editDialog = ref(false) // Variable to store if the Edit Dialog should be shown
  const newProperty = ref(false) // Variable to store if a new Property should be created
  const newMLP = ref(false) // Variable to store if a new MultiLanguageProperty should be created
  const newRange = ref(false) // Variable to store if a new Range should be created
  const newFile = ref(false) // Variable to store if a new File should be created
  const newBlob = ref(false) // Variable to store if a new Blob should be created
  const newSMC = ref(false) // Variable to store if a new SubmodelElementCollection should be created
  const newSML = ref(false) // Variable to store if a new SubmodelElementList should be created
  const newEntity = ref(false) // Variable to store if a new Entity should be created
  const newReferenceElement = ref(false) // Variable to store if a new ReferenceElement should be created
  const newRelationshipElement = ref(false) // Variable to store if a new RelationshipElement should be created
  const newAnnotatedRelationshipElement = ref(false) // Variable to store if a new AnnotatedRelationshipElement should be created
  const newSubmodel = ref(false) // Variable to store if a new Submodel should be created
  const submodelToEdit = ref<any | undefined>(undefined) // Variable to store the Submodel to be edited
  const deleteDialog = ref(false) // Variable to store if the Delete Dialog should be shown
  const elementToDelete = ref<any | undefined>(undefined) // Variable to store the Element to be deleted
  const conversionDialog = ref(false)
  const submodelToConvert = ref<any | undefined>(undefined)
  const elementToAddSME = ref<any | undefined>(undefined) // Variable to store the Element where the new SME is added inside
  const submodelElementPath = ref<string | undefined>(undefined) // Variable to store the Element where the new SME is added inside
  const submodelElementToEdit = ref<any | undefined>(undefined) // Variable to store the Element where the new SME is added inside
  const jsonInsertDialog = ref(false) // Variable to store if the JSON Insert Dialog should be shown
  const jsonInsertType = ref<'Submodel' | 'SubmodelElement'>('Submodel') // Variable to store the ModelType of the JSON to be inserted
  const operationVariableJsonDialog = ref(false)
  const operationOwnedJsonDialog = ref(false)
  const operationOwnedJsonParent = ref<any | null>(null)
  const operationVariableTarget = ref<{
    operation: any
    direction: OperationVariableDirection
  } | null>(null)
  const pendingOperationVariable = ref<{
    operation: any
    direction: OperationVariableDirection
  } | null>(null)
  const pendingOperationChild = ref<any | null>(null)
  const draftFormDialog = ref(false)
  const draftFormType = ref('')
  const draftFormDetached = ref(false)
  const draftFormIsNew = ref(false)
  const accessDialog = ref(false)
  const accessTarget = ref<ResourceAccessTarget>()

  // Computed Properties
  const isMobile = computed(() => navigationStore.getIsMobile) // Check if the current Device is a Mobile Device
  const selectedAAS = computed(() => aasStore.getSelectedAAS) // get selected AAS from Store
  const aasRegistryURL = computed(() => infrastructureStore.getAASRegistryURL) // get AAS Registry URL from Store
  const submodelRegistryURL = computed(() => infrastructureStore.getSubmodelRegistryURL) // get Submodel Registry URL from Store
  const submodelRepoURL = computed(() => infrastructureStore.getSubmodelRepoURL)
  const selectedInfrastructureTemplate = computed(() => infrastructureStore.getSelectedInfrastructure?.template ?? 'full')
  const selectedNode = computed(() => aasStore.getSelectedNode) // get the updated Treeview Node from Store
  const singleAas = computed(() => envStore.getSingleAas) // Get the single AAS state from the Store
  const editorMode = computed(() => ['AASEditor', 'SMEditor'].includes(route.name as string))
  const triggerTreeviewReload = computed(() => navigationStore.getTriggerTreeviewReload) // Reload the Treeview
  const clearTreeview = computed(() => navigationStore.getClearTreeview) // Clear the Treeview
  const clipboardElementContentType = computed(() => clipboardStore.getClipboardElementModelType()) // Get the Clipboard Element Content Type
  const isAuthenticating = computed(() => infrastructureStore.getIsAuthenticating) // Check if authentication is in progress
  const isGlobalSmRoute = computed(() => ['SMViewer', 'SMEditor'].includes(route.name as string))
  const globalQueryAvailable = computed(() =>
    isGlobalSmRoute.value
    && supportsQueryProfile(
      unref(infrastructureStore.getBasyxComponents.SubmodelRepo.description),
      'submodel-repository',
    ),
  )
  const globalQueryCapabilityLoading = computed(() =>
    isGlobalSmRoute.value
    && unref(infrastructureStore.getBasyxComponents.SubmodelRepo.loading),
  )
  const activeTreePath = computed(() => {
    if (
      selectedNode.value
      && Object.keys(selectedNode.value).length > 0
      && !isEmptyString(selectedNode.value.path)
    ) {
      return selectedNode.value.path as string
    }

    if (typeof route.query.path === 'string' && !isEmptyString(route.query.path)) {
      return route.query.path
    }

    return ''
  })

  const querySearch = useQuerySearch<any>({
    debounceMs: 300,
    pageLimit: 100,
    getKey: item => item?.id ?? JSON.stringify(item),
    fetchPage: async (query, options) => {
      const page = await queryPage<any>(submodelRepoURL.value, 'submodel-repository', query, options)
      return {
        ...page,
        items: page.success ? enrichSmListItems(page.items) : [],
      }
    },
  })
  const treeContentHeight = computed(() => 'calc(100svh - 170px)')
  const parsedSearch = computed(() => parseQuerySearchExpression('submodel-repository', smSearchValue.value))

  // Watchers
  watch(
    () => aasRegistryURL.value,
    () => {
      treeLoad.invalidate()
      if (!['SMViewer', 'SMEditor'].includes(route.name as string)) {
        submodelTree.value = []
        submodelTreeUnfiltered.value = []
      }
    },
  )

  watch(
    () => submodelRegistryURL.value,
    () => {
      treeLoad.invalidate()
      submodelTree.value = []
      submodelTreeUnfiltered.value = []
    },
  )

  watch(
    () => submodelRepoURL.value,
    () => {
      querySearch.invalidate()
      smSearchValue.value = smSearchRoute.state.value.mode === 'search'
        ? smSearchRoute.state.value.expression
        : ''
      advancedQueryDraft.value = ''
      if (isGlobalSmRoute.value) {
        treeLoad.invalidate()
        submodelTree.value = []
        submodelTreeUnfiltered.value = []
        if (!isAuthenticating.value) void initialize()
      }
    },
  )

  watch(
    () => selectedAAS.value,
    () => {
      treeLoad.invalidate()
      if (!['SMViewer', 'SMEditor'].includes(route.name as string)) {
        submodelTree.value = []
        submodelTreeUnfiltered.value = []
        if (!isAuthenticating.value) {
          initialize()
        }
      }
    },
  )

  watch([globalQueryAvailable, globalQueryCapabilityLoading], ([, loading]) => {
    if (!loading && smSearchRoute.state.value.mode !== 'none' && !querySearch.activeMode.value) {
      void applySearchFromRoute(false)
    }
  })

  watch(
    [() => route.query.smSearch, () => route.query.smQuery],
    () => {
      if (!isGlobalSmRoute.value) return
      if (ignoreNextSearchRouteUpdate) {
        ignoreNextSearchRouteUpdate = false
        return
      }
      void applySearchFromRoute(true)
    },
  )

  watch(
    () => triggerTreeviewReload.value,
    triggerVal => {
      if (triggerVal > 0 && !isAuthenticating.value) {
        initialize()
      }
    },
  )

  watch(
    () => selectedNode.value,
    updatedNode => {
      if (!isOperationOwnedNode(updatedNode)) {
        return
      }

      synchronizeOperationOwnedTreeNode(submodelTreeUnfiltered.value, updatedNode)
      if (submodelTree.value !== submodelTreeUnfiltered.value) {
        synchronizeOperationOwnedTreeNode(submodelTree.value, updatedNode)
      }
    },
  )

  watch(
    () => clearTreeview.value,
    () => {
      treeLoad.invalidate()
      querySearch.invalidate()
      smSearchValue.value = ''
      submodelTree.value = []
      submodelTreeUnfiltered.value = []
    },
  )

  watch(draftFormDialog, value => {
    if (!value) {
      pendingOperationVariable.value = null
      pendingOperationChild.value = null
    }
  })

  watch([() => selectedNode.value?.path, () => route.query.path, () => submodelTree.value.length], () => {
    if (!activeTreePath.value || isEmptyString(activeTreePath.value) || submodelTree.value.length === 0) {
      return
    }

    revealSelectedBranch()
  })

  onMounted(() => {
    if (!isAuthenticating.value) {
      initialize()
    }
  })

  onBeforeUnmount(() => {
    treeLoad.invalidate()
    querySearch.invalidate()
  })

  async function initialize (): Promise<void> {
    if (
      !['SMEditor', 'SMViewer'].includes(route.name as string)
      && (!selectedAAS.value || Object.keys(selectedAAS.value).length === 0)
    ) {
      treeLoad.invalidate()
      submodelTree.value = []
      submodelTreeUnfiltered.value = []
      return
    }

    if (
      isGlobalSmRoute.value
      && globalQueryAvailable.value
      && smSearchRoute.state.value.mode !== 'none'
    ) {
      const queryEstablished = await applySearchFromRoute(false)
      if (queryEstablished) return
    }

    const generation = treeLoad.start()

    try {
      let submodels: Array<any> = []

      submodels = await (['SMEditor', 'SMViewer'].includes(route.name as string) ? fetchSmList() : fetchAasSmListById(selectedAAS.value.id))

      if (!treeLoad.isCurrent(generation)) {
        return
      }

      const processedList = processSubmodels(submodels)

      submodelTree.value = processedList
      submodelTreeUnfiltered.value = processedList

      if (isGlobalSmRoute.value && smSearchRoute.state.value.mode === 'search') {
        smSearchValue.value = smSearchRoute.state.value.expression
        filterSubmodelTree(smSearchValue.value)
      }

      if (activeTreePath.value && !isEmptyString(activeTreePath.value)) {
        expandTree()
      }
    } finally {
      treeLoad.finish(generation)
    }
  }

  function processSubmodels (submodels: Array<any>): Array<any> {
    const validSubmodels: Array<any> = []
    const emptySubmodels: Array<any> = []

    for (const submodel of submodels) {
      const isEmpty = !submodel || Object.keys(submodel).length === 0 || (!submodel.id && !submodel.idShort)
      if (isEmpty) {
        emptySubmodels.push({
          ...submodel,
          idShort: 'Submodel not available!',
          id: 'sm-not-available-' + Math.random().toString(36).slice(2, 15),
        })
      } else {
        validSubmodels.push(submodel)
      }
    }

    const sortedSubmodels = [
      ...validSubmodels.toSorted((a, b) => {
        const aId = a?.id || a?.idShort || ''
        const bId = b?.id || b?.idShort || ''
        return aId.localeCompare(bId)
      }),
      ...emptySubmodels,
    ]

    const processedList = sortedSubmodels.map((submodel: any) => {
      if (
        submodel.submodelElements
        && Array.isArray(submodel.submodelElements)
        && submodel.submodelElements.length > 0
      ) {
        submodel.children = prepareForTree(submodel.submodelElements, submodel)
        submodel.showChildren = shouldExpandNode(submodel.path)
      }
      return submodel
    })

    return deepMap(processedList, (item: any) => ({
      ...item,
      idLower: item?.id?.toLowerCase() || '',
      idShortLower: item?.idShort?.toLowerCase() || '',
      nameLower: nameToDisplay(item).toLowerCase(),
      descLower: descriptionToDisplay(item).toLowerCase(),
      searchValuesLower: getSubmodelSearchValues(item),
    }))
  }

  function getSubmodelSearchValues (item: any): string[] {
    const values: string[] = []
    if (['string', 'number', 'boolean'].includes(typeof item?.value)) {
      values.push(String(item.value))
    }
    if (item?.modelType === 'MultiLanguageProperty' && Array.isArray(item.value)) {
      values.push(...item.value
        .map((entry: any) => entry?.text)
        .filter((value: unknown): value is string => typeof value === 'string'))
    }

    values.push(...getReferenceValues(item?.semanticId))
    if (Array.isArray(item?.supplementalSemanticIds)) {
      values.push(...item.supplementalSemanticIds.flatMap((reference: any) => getReferenceValues(reference)))
    }

    return values.map(value => value.toLowerCase())
  }

  function getReferenceValues (reference: any): string[] {
    if (!Array.isArray(reference?.keys)) return []
    return reference.keys
      .map((key: any) => key?.value)
      .filter((value: unknown): value is string => typeof value === 'string')
  }

  function deepMap (array: Array<any>, fn: (arg0: any) => any): Array<any> {
    return array.map((item: any) => {
      // Handle null/undefined items explicitly
      if (item == null) {
        return item
      }

      const newItem = { ...item } // Create a copy of the item
      if (
        newItem.modelType === 'Submodel'
        && newItem.submodelElements
        && Array.isArray(newItem.submodelElements)
        && newItem.submodelElements.length > 0
      ) {
        newItem.submodelElements = deepMap(newItem.submodelElements, fn) // Recursively map SM Elements
        newItem.children = newItem.submodelElements
      } else if (
        ['SubmodelElementCollection', 'SubmodelElementList'].includes(newItem.modelType)
        && newItem.value
        && Array.isArray(newItem.value)
        && newItem.value.length > 0
      ) {
        newItem.value = deepMap(newItem.value, fn) // Recursively map SMC/SML elements
        newItem.children = newItem.value
      } else if (
        newItem.modelType === 'AnnotatedRelationshipElement'
        && newItem.annotations
        && Array.isArray(newItem.annotations)
        && newItem.annotations.length > 0
      ) {
        newItem.annotations = deepMap(newItem.annotations, fn) // Recursively map annotated relationship annotations
        newItem.children = newItem.annotations
      } else if (
        newItem.modelType == 'Entity'
        && newItem.statements
        && Array.isArray(newItem.statements)
        && newItem.statements.length > 0
      ) {
        newItem.statements = deepMap(newItem.statements, fn) // Recursively map entity statements
        newItem.children = newItem.statements
      } else if (
        newItem.modelType === 'Operation'
        && newItem.children
        && Array.isArray(newItem.children)
      ) {
        newItem.children = deepMap(newItem.children, fn)
      }
      return fn(newItem)
    })
  }

  // Prepare tree structure recursively
  function prepareForTree (submodelElements: Array<any>, parent: any): Array<any> {
    if (!submodelElements || !Array.isArray(submodelElements) || submodelElements.length === 0) {
      return []
    }

    return submodelElements.map((sme: any, index: number) => {
      sme.parent = parent
      sme.path = computePath(sme, parent, index)
      // Store index for children of SubmodelElementList
      if (parent?.modelType === 'SubmodelElementList') {
        sme.listIndex = index
      }
      const expand = shouldExpandNode(sme.path)

      if (
        sme.modelType === 'Submodel'
        && sme.submodelElements
        && Array.isArray(sme.submodelElements)
        && sme.submodelElements.length > 0
      ) {
        sme.children = prepareForTree(sme.submodelElements, sme)
        sme.showChildren = expand
      } else if (
        ['SubmodelElementCollection', 'SubmodelElementList'].includes(sme.modelType)
        && sme.value
        && Array.isArray(sme.value)
        && sme.value.length > 0
      ) {
        sme.children = prepareForTree(sme.value, sme)
        sme.showChildren = expand
      } else if (
        sme.modelType === 'AnnotatedRelationshipElement'
        && sme.annotations
        && Array.isArray(sme.annotations)
        && sme.annotations.length > 0
      ) {
        sme.children = prepareForTree(sme.annotations, sme)
        sme.showChildren = expand
      } else if (
        sme.modelType === 'Entity'
        && sme.statements
        && Array.isArray(sme.statements)
        && sme.statements.length > 0
      ) {
        sme.children = prepareForTree(sme.statements, sme)
        sme.showChildren = expand
      } else if (sme.modelType === 'Operation') {
        sme.children = prepareOperationVariableChildren(sme, sme.path, [])
        if (sme.children.length === 0) delete sme.children
        sme.showChildren = expand || hasInvalidDescendant(sme.children)
      }
      return sme
    })
  }

  function prepareOperationVariableChildren (
    operation: any,
    operationPath: string,
    operationLocator: OperationNodeLocator,
    validationErrors: Map<string, string[]> = collectOperationValidationErrors(operation),
  ): Array<any> {
    const children: Array<any> = []
    const directions: Array<OperationVariableDirection> = [
      'inputVariables',
      'inoutputVariables',
      'outputVariables',
    ]
    const idShortCounts = new Map<string, number>()
    for (const direction of directions) {
      const variables = Array.isArray(operation[direction]) ? operation[direction] : []
      for (const variable of variables) {
        const idShort = variable?.value?.idShort
        if (typeof idShort === 'string' && idShort !== '') {
          idShortCounts.set(idShort, (idShortCounts.get(idShort) || 0) + 1)
        }
      }
    }

    const operationJson = operation?.persistence?.kind === 'operation'
      ? operation.persistence.operationJson
      : canonicalTreeElementJson(operation)

    for (const direction of directions) {
      const variables = Array.isArray(operation[direction]) ? operation[direction] : []
      for (const [index, variable] of variables.entries()) {
        if (!variable?.value || typeof variable.value !== 'object') continue
        const locator: OperationNodeLocator = [...operationLocator, direction, index, 'value']
        const child = prepareOperationOwnedElement(variable.value, operation, operationPath, locator, {
          direction,
          index,
        }, validationErrors, operationJson)
        if (variable.value.idShort && (idShortCounts.get(variable.value.idShort) || 0) > 1) {
          const duplicateMessage = `Duplicate Operation variable idShort: ${variable.value.idShort}`
          child.validationError = child.validationError
            ? `${child.validationError}\n${duplicateMessage}`
            : duplicateMessage
        }
        children.push(child)
      }
    }

    return children
  }

  function prepareOperationOwnedElement (
    element: any,
    parent: any,
    operationPath: string,
    locator: OperationNodeLocator,
    directVariable?: { direction: OperationVariableDirection, index: number },
    validationErrors: Map<string, string[]> = new Map(),
    operationJson?: string,
  ): any {
    const fragment = serializeOperationLocator(locator)
    element.parent = parent
    element.path = `${operationPath}#${fragment}`
    element.selectionKey = element.path
    element.persistence = createOperationPersistenceBoundary(
      operationPath,
      locator,
      element,
      operationJson ?? (parent?.persistence?.kind === 'operation' ? parent.persistence.operationJson : canonicalTreeElementJson(parent)),
    )

    if (directVariable) {
      element.operationVariableDirection = directVariable.direction
      element.operationVariableIndex = directVariable.index
      element.isDirectOperationVariable = true
    }

    let children: Array<any> = []
    if (['SubmodelElementCollection', 'SubmodelElementList'].includes(element.modelType)) {
      children = prepareOperationOwnedCollection(element.value, element, operationPath, [...locator, 'value'], validationErrors)
    } else switch (element.modelType) {
      case 'Entity': {
        children = prepareOperationOwnedCollection(
          element.statements,
          element,
          operationPath,
          [...locator, 'statements'],
          validationErrors,
        )

        break
      }
      case 'AnnotatedRelationshipElement': {
        children = prepareOperationOwnedCollection(
          element.annotations,
          element,
          operationPath,
          [...locator, 'annotations'],
          validationErrors,
        )

        break
      }
      case 'Operation': {
        children = prepareOperationVariableChildren(element, operationPath, locator, validationErrors)

        break
      }
      // No default
    }

    if (children.length > 0) {
      element.children = children
      const containsInvalidDescendant = [...validationErrors.keys()]
        .some(errorFragment => errorFragment.startsWith(`${fragment}/`))
      element.showChildren = shouldExpandNode(element.path) || containsInvalidDescendant
    } else {
      delete element.children
    }

    const nodeErrors = validationErrors.get(fragment)
    if (nodeErrors?.length) element.validationError = nodeErrors.join('\n')

    return element
  }

  function prepareOperationOwnedCollection (
    values: unknown,
    parent: any,
    operationPath: string,
    collectionLocator: OperationNodeLocator,
    validationErrors: Map<string, string[]>,
  ): Array<any> {
    if (!Array.isArray(values)) return []
    return values.map((value, index) => {
      const child = prepareOperationOwnedElement(
        value,
        parent,
        operationPath,
        [...collectionLocator, index],
        undefined,
        validationErrors,
      )
      if (parent.modelType === 'SubmodelElementList') child.listIndex = index
      return child
    })
  }

  function collectOperationValidationErrors (operation: any): Map<string, string[]> {
    const errors = new Map<string, string[]>()
    const operationJson = stripTreeMetadata(operation)
    const parsed = jsonization.operationFromJsonable(operationJson)
    if (parsed.error !== null) {
      errors.set('', [parsed.error.message || String(parsed.error)])
      return errors
    }

    const result = verifyForEditor(parsed.mustValue(), { maxErrors: 50 })
    for (const issue of result.issues) {
      const locator = verificationPathToOperationLocator(operationJson, issue.path)
      const fragment = serializeOperationLocator(locator)
      const messages = errors.get(fragment) ?? []
      messages.push(issue.message)
      errors.set(fragment, messages)
    }
    return errors
  }

  function hasInvalidDescendant (children: any[] | undefined): boolean {
    return Boolean(children?.some(child => child.validationError || hasInvalidDescendant(child.children)))
  }

  // Collapse the entire tree recursively
  function collapseTree (submodelElements: Array<any> = submodelTree.value): void {
    for (const sme of submodelElements) {
      sme.showChildren = false

      if (sme.children && Array.isArray(sme.children) && sme.children.length > 0) {
        collapseTree(sme.children)
      }
    }
  }

  // Expand the tree recursively
  function expandTree (submodelElements: Array<any> = submodelTree.value): void {
    for (const sme of submodelElements) {
      sme.showChildren = shouldExpandNode(sme.path)

      if (sme.children && Array.isArray(sme.children) && sme.children.length > 0) {
        expandTree(sme.children)
      }
    }
  }

  // Reveal the selected node without resetting expansion state elsewhere in the tree.
  function revealSelectedBranch (submodelElements: Array<any> = submodelTree.value): void {
    for (const sme of submodelElements) {
      if (shouldExpandNode(sme.path)) {
        sme.showChildren = true
      }

      if (sme.children && Array.isArray(sme.children) && sme.children.length > 0) {
        revealSelectedBranch(sme.children)
      }
    }
  }

  function openEditDialog (createNew: boolean, submodel?: any): void {
    editDialog.value = true
    newSubmodel.value = createNew
    if (!createNew && submodel) {
      submodelToEdit.value = submodel
    }
  }

  function openJsonInsertDialog (type: 'Submodel' | 'SubmodelElement', element?: any): void {
    if (type === 'SubmodelElement' && isOperationOwnedNode(element)) {
      operationOwnedJsonParent.value = element
      operationOwnedJsonDialog.value = true
      return
    }
    jsonInsertDialog.value = true
    jsonInsertType.value = type
    if (type === 'SubmodelElement' && element) {
      elementToAddSME.value = element
    }
  }

  function openDeleteDialog (element: any): void {
    deleteDialog.value = true
    elementToDelete.value = element
  }

  function openResourceAccessDialog (element: any): void {
    const label = `${element?.modelType ?? 'Submodel Element'}: ${element?.idShort ?? element?.id ?? ''}`
    const target = targetFromSubmodelEndpoint(String(element?.path ?? ''), label)
    if (!target || !infrastructureStore.supportsResourceAccessEndpoint(target.endpoint)) return
    accessTarget.value = target
    accessDialog.value = true
  }

  function openConversionDialog (submodel: any): void {
    submodelToConvert.value = submodel
    conversionDialog.value = true
  }

  function computePath (sme: any, parent: any, index: number): string {
    if (parent.modelType === 'Submodel') {
      return `${parent.path}/submodel-elements/${sme.idShort}`
    } else if (parent.modelType === 'SubmodelElementList') {
      return `${parent.path}${encodeURIComponent('[')}${index}${encodeURIComponent(']')}`
    }
    return `${parent.path}.${sme.idShort}`
  }

  function shouldExpandNode (nodePath: string): boolean {
    const normalizePath = (path: string): string => {
      if (!path || isEmptyString(path)) return ''

      try {
        return decodeURIComponent(path.trim())
      } catch {
        return path.trim()
      }
    }

    const selectedPathNormalized = normalizePath(activeTreePath.value)
    const nodePathNormalized = normalizePath(nodePath)

    if (nodePathNormalized.includes('#')) {
      return selectedPathNormalized === nodePathNormalized
        || selectedPathNormalized.startsWith(`${nodePathNormalized}/`)
    }

    return (
      selectedPathNormalized !== ''
      && nodePathNormalized !== ''
      && selectedPathNormalized.startsWith(nodePathNormalized)
    )
  }

  function openAddSubmodelElementDialog (element: any): void {
    resetPendingAdd()
    if (isOperationOwnedNode(element)) pendingOperationChild.value = element
    elementToAddSME.value = element
    selectSMETypeToAddDialog.value = true
  }

  function openAddOperationVariableDialog (payload: {
    operation: any
    direction: OperationVariableDirection
    fromJson: boolean
  }): void {
    resetPendingAdd()
    if (payload.fromJson) {
      operationVariableTarget.value = { operation: payload.operation, direction: payload.direction }
      operationVariableJsonDialog.value = true
      return
    }

    pendingOperationVariable.value = { operation: payload.operation, direction: payload.direction }
    elementToAddSME.value = payload.operation
    selectSMETypeToAddDialog.value = true
  }

  function openEditSubmodelElementDialogForElement (element: any): void {
    if (isOperationOwnedNode(element)) {
      draftFormType.value = element.modelType || 'Property'
      draftFormDetached.value = true
      draftFormIsNew.value = false
      elementToAddSME.value = element.parent
      submodelElementToEdit.value = element
      submodelElementPath.value = undefined
      draftFormDialog.value = true
      return
    }

    switch (element.modelType) {
      case 'Property': {
        propertyDialog.value = true
        newProperty.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'MultiLanguageProperty': {
        mlpDialog.value = true
        newMLP.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'Range': {
        rangeDialog.value = true
        newRange.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'File': {
        fileDialog.value = true
        newFile.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'Blob': {
        blobDialog.value = true
        newBlob.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'SubmodelElementCollection': {
        smcDialog.value = true
        newSMC.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'SubmodelElementList': {
        smlDialog.value = true
        newSML.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'Entity': {
        entityDialog.value = true
        newEntity.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'ReferenceElement': {
        referenceElementDialog.value = true
        newReferenceElement.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'RelationshipElement': {
        relationshipElementDialog.value = true
        newRelationshipElement.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'AnnotatedRelationshipElement': {
        annotatedRelationshipElementDialog.value = true
        newAnnotatedRelationshipElement.value = false
        submodelElementPath.value = element.path
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element

        break
      }
      case 'Operation':
      case 'BasicEventElement':
      case 'Capability': {
        draftFormType.value = element.modelType
        draftFormDetached.value = false
        draftFormIsNew.value = false
        elementToAddSME.value = element.parent
        submodelElementToEdit.value = element
        submodelElementPath.value = element.path
        draftFormDialog.value = true
        break
      }
      default: {
        console.error(`Specified invalid SubmodelElement Type "${element.modelType}"`)
      }
    }
  }

  function openSMEFormDialog (smeType: string): void {
    if (pendingOperationVariable.value || pendingOperationChild.value) {
      draftFormType.value = smeType
      draftFormDetached.value = true
      draftFormIsNew.value = true
      submodelElementToEdit.value = undefined
      draftFormDialog.value = true
      return
    }

    switch (smeType) {
      case 'Property': {
        newProperty.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        propertyDialog.value = true
        break
      }
      case 'MultiLanguageProperty': {
        newMLP.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        mlpDialog.value = true
        break
      }
      case 'Range': {
        newRange.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        rangeDialog.value = true
        break
      }
      case 'File': {
        newFile.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        fileDialog.value = true
        break
      }
      case 'Blob': {
        newBlob.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        blobDialog.value = true
        break
      }
      case 'SubmodelElementCollection': {
        newSMC.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        smcDialog.value = true
        break
      }
      case 'SubmodelElementList': {
        newSML.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        smlDialog.value = true
        break
      }
      case 'Entity': {
        newEntity.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        entityDialog.value = true
        break
      }
      case 'ReferenceElement': {
        newReferenceElement.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        referenceElementDialog.value = true
        break
      }
      case 'RelationshipElement': {
        newRelationshipElement.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        relationshipElementDialog.value = true
        break
      }
      case 'AnnotatedRelationshipElement': {
        newAnnotatedRelationshipElement.value = true
        submodelElementPath.value = undefined
        submodelElementToEdit.value = undefined
        annotatedRelationshipElementDialog.value = true
        break
      }
      case 'Operation':
      case 'BasicEventElement':
      case 'Capability': {
        draftFormType.value = smeType
        draftFormDetached.value = false
        draftFormIsNew.value = true
        submodelElementToEdit.value = undefined
        submodelElementPath.value = undefined
        draftFormDialog.value = true
        break
      }
      default: {
        console.error(`Specified invalid SubmodelElement Type "${smeType}"`)
        break
      }
    }
  }

  function resetPendingAdd (): void {
    pendingOperationVariable.value = null
    pendingOperationChild.value = null
  }

  function mutationFailureMessages (result: { issues?: Array<{ path: string, message: string }> }): string[] {
    return result.issues?.map(issue => issue.path ? `${issue.path}: ${issue.message}` : issue.message)
      ?? ['The owning Operation could not be updated.']
  }

  async function saveDetachedOperationElement (
    element: JsonValue,
    complete: (success: boolean, messages?: string[]) => void = () => undefined,
  ): Promise<void> {
    if (isOperationOwnedNode(submodelElementToEdit.value)) {
      const editedNode = submodelElementToEdit.value
      const result = await mutateOperation(editedNode.persistence, ({ target }) => {
        for (const key of Object.keys(target)) delete target[key]
        Object.assign(target, structuredClone(stripTreeMetadata(element)))
      })
      if (!result.success) {
        complete(false, mutationFailureMessages(result))
        return
      }
      complete(true)
      navigationStore.dispatchTriggerTreeviewReload()
      router.push({
        query: {
          ...route.query,
          path: editedNode.persistence.operationPath,
          fragment: editedNode.persistence.fragment,
        },
      })
      return
    }

    if (isOperationOwnedNode(pendingOperationChild.value)) {
      const parent = pendingOperationChild.value
      const childKey = getOperationChildCollectionKey(parent)
      if (!childKey) {
        complete(false, ['This element cannot contain SubmodelElements.'])
        return
      }
      let addedLocator: OperationNodeLocator | null = null
      const result = await mutateOperation(parent.persistence, ({ target }) => {
        const children = Array.isArray(target[childKey]) ? target[childKey] : []
        const index = children.length
        children.push(structuredClone(stripTreeMetadata(element)))
        target[childKey] = children
        addedLocator = [...parent.persistence.locator, childKey, index]
      })
      if (!result.success || !addedLocator) {
        complete(false, mutationFailureMessages(result))
        return
      }
      pendingOperationChild.value = null
      complete(true)
      navigationStore.dispatchTriggerTreeviewReload()
      router.push({
        query: {
          ...route.query,
          path: parent.persistence.operationPath,
          fragment: serializeOperationLocator(addedLocator),
        },
      })
      return
    }

    if (!pendingOperationVariable.value) {
      complete(false, ['The Operation variable target is no longer available.'])
      return
    }
    const { operation, direction } = pendingOperationVariable.value
    const boundary = isOperationOwnedNode(operation)
      ? operation.persistence
      : createOperationPersistenceBoundary(operation.path, [], operation)
    let addedLocator: OperationNodeLocator | null = null
    const result = await mutateOperation(boundary, ({ target }) => {
      const variables = Array.isArray(target[direction]) ? target[direction] : []
      const index = variables.length
      variables.push({ value: structuredClone(stripTreeMetadata(element)) })
      target[direction] = variables
      addedLocator = [...boundary.locator, direction, index, 'value']
    }, { checkExpectedTarget: isOperationOwnedNode(operation) })

    if (!result.success || !addedLocator) {
      complete(false, mutationFailureMessages(result))
      return
    }
    pendingOperationVariable.value = null
    complete(true)
    navigationStore.dispatchTriggerTreeviewReload()
    const query = { ...route.query, path: boundary.operationPath, fragment: serializeOperationLocator(addedLocator) }
    router.push({ query })
  }

  async function moveOperationVariable (payload: {
    item: any
    direction?: OperationVariableDirection
    offset?: number
  }): Promise<void> {
    const { item } = payload
    if (!isOperationOwnedNode(item) || !item.isDirectOperationVariable) return

    const locator = item.persistence.locator
    if (locator.length < 3) return
    const sourceDirection = locator.at(-3)
    const sourceIndex = locator.at(-2)
    if (typeof sourceDirection !== 'string' || typeof sourceIndex !== 'number') return

    const operationLocator = locator.slice(0, -3)
    let destinationLocator: OperationNodeLocator | null = null
    const result = await mutateOperation(item.persistence, ({ operation }) => {
      const owningOperation = resolveOperationLocator(operation, operationLocator)
      if (!owningOperation || owningOperation.modelType !== 'Operation') return false

      const sourceVariables = owningOperation[sourceDirection]
      if (!Array.isArray(sourceVariables) || sourceIndex >= sourceVariables.length) return false

      if (payload.direction && payload.direction !== sourceDirection) {
        const destinationVariables = Array.isArray(owningOperation[payload.direction])
          ? owningOperation[payload.direction]
          : []
        const [variable] = sourceVariables.splice(sourceIndex, 1)
        const destinationIndex = destinationVariables.length
        destinationVariables.push(variable)
        owningOperation[payload.direction] = destinationVariables
        destinationLocator = [...operationLocator, payload.direction, destinationIndex, 'value']
        return
      }

      const destinationIndex = sourceIndex + (payload.offset || 0)
      if (destinationIndex < 0 || destinationIndex >= sourceVariables.length) return false
      const [variable] = sourceVariables.splice(sourceIndex, 1)
      sourceVariables.splice(destinationIndex, 0, variable)
      destinationLocator = [...operationLocator, sourceDirection as OperationVariableDirection, destinationIndex, 'value']
    })

    if (!result.success || !destinationLocator) return
    navigationStore.dispatchTriggerTreeviewReload()
    await router.push({
      query: {
        ...route.query,
        path: item.persistence.operationPath,
        fragment: serializeOperationLocator(destinationLocator),
      },
    })
  }

  async function pasteOperationOwnedElement (parent: any): Promise<void> {
    if (!isOperationOwnedNode(parent)) return
    const childKey = getOperationChildCollectionKey(parent)
    if (!childKey) return

    const clipboardValue = stripTreeMetadata(clipboardStore.getClipboardContent())
    if (!clipboardValue || typeof clipboardValue !== 'object' || Array.isArray(clipboardValue)) return
    const parsed = jsonization.submodelElementFromJsonable(clipboardValue)
    if (parsed.error !== null) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 5000,
        color: 'error',
        btnColor: 'buttonText',
        text: `The copied value is not a valid SubmodelElement: ${parsed.error.message}`,
      })
      return
    }

    const copiedModelType = (clipboardValue as { modelType?: string }).modelType || ''
    if (!isChildTypeAllowed(parent, copiedModelType)) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 5000,
        color: 'error',
        btnColor: 'buttonText',
        text: `${copiedModelType} is not compatible with this parent element.`,
      })
      return
    }

    const copied = jsonization.toJsonable(parsed.mustValue())
    if (copied && typeof copied === 'object' && !Array.isArray(copied) && copied.idShort) {
      copied.idShort += '_copy'
    }

    let addedLocator: OperationNodeLocator | null = null
    const result = await mutateOperation(parent.persistence, ({ target }) => {
      const children = Array.isArray(target[childKey]) ? target[childKey] : []
      const index = children.length
      children.push(structuredClone(copied))
      target[childKey] = children
      addedLocator = [...parent.persistence.locator, childKey, index]
    })
    if (!result.success || !addedLocator) return

    navigationStore.dispatchTriggerTreeviewReload()
    await router.push({
      query: {
        ...route.query,
        path: parent.persistence.operationPath,
        fragment: serializeOperationLocator(addedLocator),
      },
    })
  }

  function filterSubmodelTree (value: string): void {
    if (!value || value.trim() === '') {
      submodelTree.value = submodelTreeUnfiltered.value
    } else {
      const search = value.toLowerCase()
      const filteredItems = deepFilter(
        submodelTreeUnfiltered.value,
        (item: any) =>
          item.idLower.includes(search)
          || item.idShortLower.includes(search)
          || item.nameLower.includes(search)
          || item.descLower.includes(search)
          || item.searchValuesLower.some((value: string) => value.includes(search)),
      )
      submodelTree.value = withPinnedSelectedSubmodel(filteredItems, submodelTreeUnfiltered.value)
    }
  }

  function withPinnedSelectedSubmodel (items: Array<any>, selectionSource: Array<any>): Array<any> {
    const selectedSubmodel = findSelectedSubmodel(selectionSource)
    if (!selectedSubmodel) return items

    const filteredSelectedSubmodel = items.find(item => isSameSubmodel(item, selectedSubmodel))
    const pinnedSelectedSubmodel = filteredSelectedSubmodel ?? selectedSubmodel

    return [
      pinnedSelectedSubmodel,
      ...items.filter(item => !isSameSubmodel(item, pinnedSelectedSubmodel)),
    ]
  }

  function findSelectedSubmodel (items: Array<any>): any | undefined {
    if (!selectedNode.value || Object.keys(selectedNode.value).length === 0) return undefined

    let selectedRoot = selectedNode.value
    const visitedNodes = new Set<any>()
    while (
      selectedRoot
      && selectedRoot.modelType !== 'Submodel'
      && selectedRoot.parent
      && !visitedNodes.has(selectedRoot)
    ) {
      visitedNodes.add(selectedRoot)
      selectedRoot = selectedRoot.parent
    }

    if (selectedRoot?.modelType === 'Submodel') {
      const matchingRoot = items.find(item => isSameSubmodel(item, selectedRoot))
      if (matchingRoot) return matchingRoot
    }

    const selectedPath = selectedNode.value.selectionKey || selectedNode.value.path
    if (typeof selectedPath !== 'string') return undefined

    return items.find(item => {
      const itemPath = item?.selectionKey || item?.path
      return typeof itemPath === 'string'
        && (selectedPath === itemPath || selectedPath.startsWith(`${itemPath}/`))
    })
  }

  function isSameSubmodel (left: any, right: any): boolean {
    if (left?.id && right?.id) return left.id === right.id

    const leftPath = left?.selectionKey || left?.path
    const rightPath = right?.selectionKey || right?.path
    return Boolean(leftPath && rightPath && leftPath === rightPath)
  }

  function handleSearchInput (value: string | null): void {
    smSearchValue.value = value ?? ''
  }

  async function submitSearch (): Promise<void> {
    routeSearchGeneration += 1
    const submittedExpression = smSearchValue.value
    const submittedSearch = parseQuerySearchExpression('submodel-repository', submittedExpression)
    if (isGlobalSmRoute.value && submittedSearch.incompleteField) return
    if (submittedExpression.trim() === '') {
      await clearQuerySearch()
      return
    }

    const success = await executeSearchExpression(submittedExpression)
    if (!success) {
      restoreSearchValueFromRoute()
      return
    }
    if (!isGlobalSmRoute.value) return

    ignoreNextSearchRouteUpdate = true
    const changed = await smSearchRoute.commitSearch(submittedExpression)
    if (!changed) ignoreNextSearchRouteUpdate = false
  }

  async function executeSearchExpression (expression = smSearchValue.value): Promise<boolean> {
    const search = parseQuerySearchExpression('submodel-repository', expression)
    if (!globalQueryAvailable.value) {
      filterSubmodelTree(expression)
      return true
    }

    if (search.incompleteField) {
      return false
    }

    const query = buildStructuredSearchQuery(
      'submodel-repository',
      search.text,
      search.filters,
      'all',
    )
    if (!query) {
      return false
    }

    const success = await querySearch.execute(query, search.filters.length > 0 ? 'filters' : 'quick')
    if (!success) return false

    treeLoad.invalidate()
    applyQueryItems()
    return true
  }

  function openSearchDialog (): void {
    if (isMobile.value) return
    if (advancedQueryDraft.value.trim() === '') {
      const structuredQuery = buildStructuredSearchQuery(
        'submodel-repository',
        parsedSearch.value.text,
        parsedSearch.value.filters,
        'all',
      )
      advancedQueryDraft.value = structuredQuery
        ? JSON.stringify(structuredQuery, null, 2)
        : createQueryExample('submodel-repository')
    }
    advancedQueryDialog.value = true
  }

  function resetAdvancedQueryDraft (): void {
    advancedQueryDraft.value = createQueryExample('submodel-repository')
  }

  async function executeAdvancedQuery (query: QueryLanguageQuery): Promise<void> {
    routeSearchGeneration += 1
    const success = await runAdvancedQuery(query)
    if (!success) return

    ignoreNextSearchRouteUpdate = true
    const changed = await smSearchRoute.commitAdvancedQuery(query)
    if (!changed) ignoreNextSearchRouteUpdate = false
    advancedQueryDialog.value = false
  }

  async function runAdvancedQuery (query: QueryLanguageQuery): Promise<boolean> {
    const success = await querySearch.execute(query, 'advanced')
    if (!success) return false

    smSearchValue.value = ''
    treeLoad.invalidate()
    applyQueryItems()
    return true
  }

  async function clearQuerySearch (): Promise<void> {
    routeSearchGeneration += 1
    if (isGlobalSmRoute.value) {
      ignoreNextSearchRouteUpdate = true
      const changed = await smSearchRoute.clear()
      if (!changed) ignoreNextSearchRouteUpdate = false
    }
    querySearch.clear()
    smSearchValue.value = ''
    await initialize()
  }

  async function applySearchFromRoute (reloadWhenEmpty: boolean): Promise<boolean> {
    if (!isGlobalSmRoute.value) return false

    const generation = ++routeSearchGeneration
    const state = smSearchRoute.state.value
    const stateKey = JSON.stringify(state)
    if (state.mode === 'search') {
      smSearchValue.value = state.expression
      if (parsedSearch.value.incompleteField) {
        if (isCurrentRouteSearch(generation, stateKey)) {
          await clearInvalidRouteSearch('The shared Submodel search is incomplete.')
          if (reloadWhenEmpty) await initialize()
        }
        return false
      }

      const success = await executeSearchExpression()
      if (!isCurrentRouteSearch(generation, stateKey)) return false
      if (success) return true

      await clearInvalidRouteSearch('The shared Submodel search could not be applied.')
      if (reloadWhenEmpty) await initialize()
      return false
    }
    if (state.mode === 'advanced') {
      if (globalQueryCapabilityLoading.value) return false
      if (!globalQueryAvailable.value) {
        await clearInvalidRouteSearch('Advanced Submodel search is not available for this infrastructure.')
        if (reloadWhenEmpty) await initialize()
        return false
      }
      const schemaValidation = await validateQueryLanguageSchema(state.queryText)
      if (!isCurrentRouteSearch(generation, stateKey)) return false
      if (!schemaValidation.isValid) {
        await clearInvalidRouteSearch(schemaValidation.message)
        if (reloadWhenEmpty) await initialize()
        return false
      }
      const validation = validateQueryForTarget(
        state.queryText,
        'submodel-repository',
        selectedInfrastructureTemplate.value,
      )
      if (!validation.isValid || !validation.query) {
        await clearInvalidRouteSearch(validation.message || 'The shared Submodel query is invalid.')
        if (reloadWhenEmpty) await initialize()
        return false
      }
      advancedQueryDraft.value = JSON.stringify(validation.query, null, 2)
      const success = await runAdvancedQuery(validation.query)
      if (!isCurrentRouteSearch(generation, stateKey)) return false
      if (success) return true

      await clearInvalidRouteSearch('The shared Submodel query could not be applied.')
      if (reloadWhenEmpty) await initialize()
      return false
    }

    smSearchValue.value = ''
    if (reloadWhenEmpty) {
      querySearch.clear()
      await initialize()
    }
    return false
  }

  function isCurrentRouteSearch (generation: number, stateKey: string): boolean {
    return generation === routeSearchGeneration && JSON.stringify(smSearchRoute.state.value) === stateKey
  }

  function restoreSearchValueFromRoute (): void {
    const state = smSearchRoute.state.value
    smSearchValue.value = state.mode === 'search' ? state.expression : ''
  }

  async function clearInvalidRouteSearch (message: string): Promise<void> {
    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 5000,
      color: 'error',
      btnColor: 'buttonText',
      text: `${message} Loading the complete Submodel list instead.`,
    })
    ignoreNextSearchRouteUpdate = true
    const changed = await smSearchRoute.clear()
    if (!changed) ignoreNextSearchRouteUpdate = false
    querySearch.clear()
    smSearchValue.value = ''
    advancedQueryDraft.value = ''
  }

  function applyQueryItems (): void {
    const currentItems = submodelTree.value
    const processedList = processSubmodels(querySearch.items.value)
    submodelTreeUnfiltered.value = processedList
    submodelTree.value = withPinnedSelectedSubmodel(processedList, currentItems)
  }

  function loadMoreQueryResults (isIntersecting: boolean): void {
    if (!isIntersecting || querySearch.failed.value) return
    void querySearch.loadMore().then(success => {
      if (success) applyQueryItems()
    })
  }

  function retryQueryPage (): void {
    querySearch.failed.value = false
    void querySearch.loadMore().then(success => {
      if (success) applyQueryItems()
    })
  }

  function deepFilter (array: Array<any>, predicate: (item: any) => any): Array<any> {
    return array
      .map((item: any) => {
        let childrenKey = ''
        if (
          item.modelType === 'Submodel'
          && item.submodelElements
          && Array.isArray(item.submodelElements)
          && item.submodelElements.length > 0
        ) {
          childrenKey = 'submodelElements'
        } else if (
          ['SubmodelElementCollection', 'SubmodelElementList'].includes(item.modelType)
          && item.value
          && Array.isArray(item.value)
          && item.value.length > 0
        ) {
          childrenKey = 'value'
        } else if (
          item.modelType === 'AnnotatedRelationshipElement'
          && item.annotations
          && Array.isArray(item.annotations)
          && item.annotations.length > 0
        ) {
          childrenKey = 'annotations'
        } else if (
          item.modelType == 'Entity'
          && item.statements
          && Array.isArray(item.statements)
          && item.statements.length > 0
        ) {
          childrenKey = 'statements'
        } else if (
          item.modelType === 'Operation'
          && item.children
          && Array.isArray(item.children)
          && item.children.length > 0
        ) {
          childrenKey = 'children'
        }

        if (childrenKey !== '' && Object.hasOwn(item, childrenKey)) {
          const filteredChildren = deepFilter(item[childrenKey], predicate)
          // Return item with filtered children if any children match
          if (filteredChildren.length > 0) {
            return {
              ...item,
              [childrenKey]: filteredChildren,
              ['children']: filteredChildren,
            }
          }
        }

        // If item matches predicate, return it (without children if none matched)
        if (predicate(item)) {
          if (childrenKey !== '') {
            // Create a shallow copy without the childrenKey and synthetic 'children' properties
            return Object.fromEntries(
              Object.entries(item).filter(([key]) => key !== childrenKey && key !== 'children'),
            )
          }
          return item
        }

        // Otherwise, discard
        return null
      })
      .filter(Boolean)
  }
</script>

<style>
    .skeleton-loader-background {
        background-color: rgba(241, 0, 0, 0.12);
    }
</style>
