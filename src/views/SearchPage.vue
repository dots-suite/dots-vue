<template>
  <div class="dots-ui collection-wrapper">
    <!-- No collection banner: the search bar right under the navbar -->
    <div
      ref="stickyHeaderEl"
      class="sticky-search-header app-width-margin"
    >
      <div class = "search-bar-row">
        <div class="tile is-child search-form">
          <!-- The toggle above the bar, as on the search home -->
          <div
            v-if="toggleFacet"
            class="facet-toggle-row"
          >
            <FacetToggle
              :values="toggleFacet.values"
              :label="toggleFacet.label"
              @select="selectToggleValue"
            />
          </div>
          <div class="search-bar-row">
            <div
              class="search-input-wrapper"
              :class="{ 'has-error': isInvalidQuery }"
            >
              <!-- Fulltext or Metadata search selector -->
              <div class="search-type-wrapper">
                <!-- Two search types: a click switches to the other one -->
                <button
                  type="button"
                  class="search-type-trigger"
                  :title="`Passer en recherche ${otherSearchLabel}`"
                  :aria-label="`Recherche ${currentSearchLabel} : passer en recherche ${otherSearchLabel}`"
                  @click="switchSearchType"
                >
                  <span class="search-type-label"><span
                    class="search-type-switch"
                    :class="{ 'is-on': searchType === 'fulltext' }"
                    aria-hidden="true"
                  /><span class="search-type-text"><span class="search-type-long">{{ currentSearchLabel }}</span><span class="search-type-short">{{ currentSearchShortLabel }}</span></span></span>
                </button>
              </div>
              <!-- input -->
              <div class="search-input-field">
                <input
                  class="input is-medium"
                  :class="isInvalidQuery ? 'input-error' : ''"
                  type="text"
                  :placeholder="searchPlaceholder"
                  v-model="inputTerm"
                  @keyup.enter="executeSearches"
                  @blur="searchTypedTerm"
                  @click="$event.preventDefault()"
                />
                <button
                  v-if="inputTerm"
                  type="button"
                  class="search-clear"
                  title="Effacer le texte"
                  aria-label="Effacer le texte"
                  @click.prevent="deleteTerm"
                >
                  <span aria-hidden="true"></span>
                </button>
              </div>
              <!-- MESSAGE ERROR: in the field, on its right, before the cross;
                   under the whole bar from 1024px down -->
              <div v-if="isInvalidQuery" class="search-error-message" role="alert">
                {{ invalidQueryMessage }}
              </div>
            </div>

            <!-- button -->
            <button
              class="search-submit"
              title="Rechercher"
              aria-label="Rechercher"
              :disabled="isInvalidQuery || search.loading.value"
              @click="executeSearches"
            />
            <!-- Back to an empty search: text and filters -->
            <button
              type="button"
              class="search-reset"
              title="Effacer le texte et les filtres"
              @click="resetSearch"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M20 12 a8 8 0 1 1 -2.4 -5.7 M20 4 V9 H15" />
              </svg>
              <span class="search-reset-label">Réinitialiser</span>
            </button>
          </div>
          <div
            v-if="hasFilters"
            class="active-filters-and-sliders"
          >
            <ActiveSearchFilters
              :facets="activeFacetTags"
              :facets-config="tagFacetsConfig"
              :ranges="ranges"
              :temporal-facets="visibleTemporal"
              :sidebar-open="sidebarOpen"
              @toggle-sidebar="toggleSidebar"
              @remove-facet="removeActiveFacet"
              @remove-range="removeActiveRange"
              @clear-all="clearAllFilters"
            />
          </div>
        </div>
      </div>
    </div>
    <div
      class="page-body app-width-margin"
      :class="{ 'sidebar-open': sidebarOpen }"
    >
      <Transition name="backdrop-fade">
        <div
          v-if="sidebarOpen"
          class="sidebar-backdrop"
          @click="toggleSidebar"
        />
      </Transition>
      <Transition name="sidebar-slide">
        <aside
          v-if="sidebarOpen"
          ref="sidebarEl"
          class="facets-sidebar"
        >
          <div class="facets-sidebar-header">
          </div>
          <SearchFacets
            class="search-facets"
            :opened-facets="openedFacets"
            :facets="panelFacets"
            :temporal-facets="visibleTemporal"
            :active-facets="activeFacetTags"
            :ranges="ranges"
            :results-count="resultsDocumentCount"
            @facet-open="openFacet"
            @facet-close="closeFacet"
            @toggleFacet="onToggleFacet"
            @change-range="onTemporalChange"
            @reset-range="resetRange"
            @reset-facet="resetFacet"
            @remove-facet-value="removeActiveFacet"
            @toggle-sidebar="toggleSidebar"
            @clear-all="clearAllFilters"
          />
        </aside>
      </Transition>
      <div class="page-main">
        <p
          v-if="search.searchError.value"
          class="search-config-warning"
          role="alert"
        >
          {{ search.searchError.value }}
        </p>
        <p
          v-if="configWarning === 'level0-mixed'"
          class="search-config-warning"
        >
          La configuration de recherche inclut le niveau 0 (searchConfig.include.levels) : c'est la ressource
          elle-même, qu'aucun fragment ne porte, il est donc ignoré. Pour chercher dans les documents, utilisez
          "target": "resource" dans la configuration de la collection.
        </p>
        <div class="document-list list-mode">
          <ResourcesList
            :data="isAwaitingTerm ? [] : tableData"
            :columns-config="columns"
            :page-size="pageSize"
            :current-page="page"
            :is-doc-project-id-included="isDocProjectIdInc"
            :is-table-loading="!isAwaitingTerm && search.loading.value"
            :counts="isAwaitingTerm ? 0 : search.totalCount.value"
            :is-elastic-search="true"
            :total-buckets="search.bucketCount.value"
            :is-with-highlights="searchedWithHits"
            :is-fragment-list="isFragmentSearch && !isResourceGroupedResult"
            :is-grouped="isGroupedResult"
            :has-previews="isPreviewList"
            :hits-preview-limit="isGroupedResult ? groupedHitsPreviewLimit : undefined"
            :children-count-labels="isGroupedResult ? childrenCountLabels : null"
            :count-labels="fragmentCountLabels"
            :collection-indexed="search.collectionIndexed.value"
            :config-warning="configWarning"
            :is-awaiting-term="isAwaitingTerm"
            @sort-change="updateSort"
            @page-change="changePage"
          /><!--v-if="tableData.length > 0"-->
        </div>
      </div>
    </div>
  </div>
</template>

<script>

import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { useStore } from 'vuex'
import { useRoute, useRouter } from 'vue-router'
import useSimpleSearch from '@/composables/use-simple-search'

import { getDefaultSearchType, getInvalidQueryMessage, getPassageRoute, getSearchPlaceholder, NARROW_SEARCH_BAR_QUERY, getSearchTypeAutocomplete, getSearchTypeOptions, getSearchTypeSetting, isGroupedFragmentSearch } from '@/composables/search-page'
import ResourcesList from '@/components/ResourcesList.vue'
import SearchFacets from '@/components/SearchFacets.vue'
import ActiveSearchFilters from '@/components/ActiveSearchFilters.vue'
import FacetToggle from '@/components/FacetToggle.vue'
import useMediaQuery from '@/composables/media-query'
import { mergedResourceIds, resourceLabelOf } from '@/composables/merged-resources'
import { facetIdOf, facetKeyOf, isFacetValueSelected } from '@/composables/facet-keys'
import { fold } from '@/composables/search-highlight'
import { getProjectFromPath } from '@/composables/utils.js'

// Facets that do not come from the metadata: resources narrows the perimeter like collections
const DEFAULT_FACET_LABELS = { resources: 'Ressources' }
const DEFAULT_FACET_ORDERS = { resources: 1, citeType: 2, level: 3 }
// Rank of the first terms facet the config does not order: the rest follow in
// the backend order, after the ordered ones
const FIRST_TERMS_FACET_ORDER = 1000
// Same for the temporal facets, whose explicit order is usually the lowest
const FIRST_TEMPORAL_FACET_ORDER = 2000

export default {
  name: 'SearchPage',
  components: {
    SearchFacets,
    ActiveSearchFilters,
    ResourcesList,
    FacetToggle
  },
  props: {
    isDocProjectIdIncluded: {
      type: Boolean,
      required: true
    },
    dtsRootCollectionIdentifier: {
      type: String,
      required: true
    },
    rootCollectionIdentifier: {
      type: String,
      required: true
    },
    collectionIdentifier: {
      type: String,
      required: true
    },
    applicationConfig: {
      type: Object,
      required: true
    },
    collectionConfig: {
      type: Object,
      required: true
    },
    currentCollection: {
      type: Object,
      required: true
    }
  },
  setup(props) {
    const store = useStore()
    const router = useRouter()
    const route = useRoute()

    const isDocProjectIdInc = computed(() => props.isDocProjectIdIncluded)
    const rootCollectionId = computed(() => props.rootCollectionIdentifier)
    const collectionId = computed(() => props.collectionIdentifier)
    const appConfig = computed(() => props.applicationConfig)
    const collConfig = computed(() => props.collectionConfig)
    const currCollection = computed(() => props.currentCollection)

    // The merged resources of the collection (mergedResources) as one value of the resources facet,
    // the collection's title; selected, it selects all of them ("id###label" keys of the API)
    const mergedWork = computed(() => {
      const ids = mergedResourceIds(collConfig.value)
      if (!ids.length) return null
      const id = collConfig.value.collectionId
      const title = currCollection.value?.identifier === id ? currCollection.value.title : id
      return { id, title, key: `${id}###${title}`, ids, keys: ids.map(r => `${r}###${resourceLabelOf(collConfig.value, r, r)}`) }
    })

    // The selected keys a facet key stands for: the merged resources for the merged work's
    const facetKeysOf = (facetType, facetKey) =>
      facetType === 'resources' && facetKey === mergedWork.value?.key ? mergedWork.value.keys : [facetKey]

    // Values of the resources facet: the merged resources summed in one value, the others by their label
    const resourceFacetValues = (values) => {
      const work = mergedWork.value
      const own = values.filter(value => !work?.ids.includes(value.id))
        .map(value => ({ ...value, label: resourceLabelOf(collConfig.value, value.id, value.label) }))
      const merged = values.filter(value => work?.ids.includes(value.id))
      if (!merged.length) return own
      const count = merged.reduce((sum, value) => sum + (value.count || 0), 0)
      return [{ id: work.id, label: work.title, count, facet_key: work.key }, ...own]
    }
    // Short name, as the navbar and its search banner give it
    const searchCollectionName = computed(() =>
      collConfig.value?.homePageSettings?.appNavBar?.collectionShortTitle || currCollection.value?.title || collectionId.value
    )

    const sidebarOpen = ref(false)

    function toggleSidebar() {
      sidebarOpen.value = !sidebarOpen.value
    }

    const search = useSimpleSearch()

    const pageSize = search.pageSize
    const page = search.pageNum

    const openedFacets = search.openedFacets

    // Search of the collection, as resolved by the settings cascade
    const searchConfig = computed(() => collConfig.value?.searchConfig || {})
    const isFragmentSearch = search.isFragmentSearch
    // searchConfig.displayResultsByDefault false: no results until a term is searched
    const isAwaitingTerm = ref(false)

    const facetsConfig = computed(() => searchConfig.value.facets || [])
    const temporalFacetsConfig = computed(() => searchConfig.value.temporalFacets || [])

    // Count of a fragment search: countLabel names the listed fragments
    // Level 0 is the resource itself: no fragment carries it
    const configWarning = computed(() => {
      const levels = searchConfig.value.target === 'fragment' ? searchConfig.value.include?.levels || [] : []
      if (!levels.includes(0)) return null
      return levels.length === 1 ? 'level0' : 'level0-mixed'
    })

    watch(configWarning, warning => {
      if (warning) console.warn(`SearchPage: ${collectionId.value} searches fragments of level 0, the resource itself; use "target": "resource"`)
    }, { immediate: true })

    const fragmentCountLabels = computed(() => {
      const labels = getSearchTypeSetting(searchConfig.value, searchType.value, 'countLabel') || {}
      return {
        singular: labels.singular || 'result',
        plural: labels.plural || labels.singular || 'results'
      }
    })

    // Documents found, as the table counts them: in full text with a term,
    // the documents holding hits (buckets), not the hits
    const resultsDocumentCount = computed(() => {
      const buckets = search.bucketCount.value
      return (searchedWithHits.value || isGroupedResult.value) && buckets > 0 ? buckets : search.totalCount.value
    })

    // A filter changed: new results, and the page back up to their top if
    // it was further down (the sidebar keeps its own scroll)
    function applyFilters(){
      executeSearches()
      scrollToResults()
    }

    function scrollToResults(){
      const main = document.querySelector('.collection-wrapper .page-main')
      if (!main) return
      // Right under the stuck search header; never 0, where the sidebar
      // would go back to its top too (see onViewportChange)
      const headerHeight = stickyHeaderEl.value?.offsetHeight || 0
      const target = Math.max(Math.round(main.getBoundingClientRect().top + window.scrollY - headerHeight), 1)
      if (window.scrollY > target) {
        window.scrollTo({ top: target, behavior: 'smooth' })
      }
    }

    function onTemporalChange({key, range}){
      // `ranges` is keyed by the canonical key; the Elasticsearch paths
      // travel inside `range` as startField / endField.
      search.setRange(
        key,
        range
      )
      applyFilters()
    }

    // Facets and configuration entries are both designated by `key`, the
    // canonical metadata key an editor writes (`dublinCore.created`).
    // Ids of the temporal facets that are explicitly disabled: declaring an
    // entry customises it (label, order) or excludes it. Same declarative
    // rule as disabledFacetIds below; a facet missing from the config is
    // still displayed, labelled by the backend.
    const disabledTemporalFacetIds = computed(() => {
      const config = temporalFacetsConfig.value

      return config
        .filter(c => c.enabled === false)
        .map(c => c.key)
        .filter(Boolean)
    })

    // Ids of the metadata facets that are explicitly disabled.
    // We send the DISABLED ones rather than the enabled ones, to match the
    // rendering rule of visibleFacets below (`config?.enabled === false`):
    // a facet missing from the config is still displayed. A partial config
    // such as cid.conf.json (`[{ id: 'collections', enabled: false }]`) is
    // therefore translated faithfully.
    const disabledFacetIds = computed(() => {
      return facetsConfig.value
        .filter(c => c.enabled === false)
        .map(c => c.key)
        .filter(Boolean)
    })

    const visibleTemporal = computed(() => {
      const config = temporalFacetsConfig.value
      const configMap = new Map(
        config.map(c => [c.key, c])
      )

      const availableMap = new Map(
        (Array.isArray(search.temporal.value) ? search.temporal.value : Object.values(search.temporal.value || {}))
          .map(f => [f.key, f])
      )

      return search.initialTemporal.value
        .map((facet, index) => {
          const c = configMap.get(facet.key)
          const available = availableMap.get(facet.key)

          return {
            ...facet,
            label: c?.label || facet.label,
            // explicit order otherwise backend order
            order: c?.order ?? null,
            // where the facet sits among the temporal facets of the backend
            // when neither side sets an order: same index as in the panel
            backendOrder: index + FIRST_TEMPORAL_FACET_ORDER,
            // available range with current search criteria
            // fallback on corpus min/max if missing (no results, etc.)
            available_min: available?.min ?? facet.min,
            available_max: available?.max ?? facet.max,
            // range intersection of all resources
            intersection: available?.intersection ?? facet.intersection ?? null
          }
        })
        // explicit exclusion only
        .filter(facet => {
          const c = configMap.get(facet.key)
          return c?.enabled !== false
        })
    })

    const visibleFacets = computed(() => {
      const result = []
      const available = search.facets.value?.available || {}
      const configFacets = facetsConfig.value
      const collectionsConfig = configFacets.find(f => f.key === 'collections')

      if (available.collections  && collectionsConfig?.enabled !== false) {

        // The backend already self-excludes this facet and only returns the
        // collections carried by the current perimeter: list them as-is.
        const collections = available.collections
          .filter(f => f.id !== collectionId.value)

        result.push({
          key: 'collections',
          label: collectionsConfig?.label || 'Collections',
          values: collections,
          sort: collectionsConfig?.sort,
          order: 0
        })
      }

      Object.entries(available)
        .filter(([id]) => id !== 'collections')
        .forEach(([id,values]) => {

          const config =
            configFacets.find(
              f => f.key === id
            )

          if(config?.enabled === false)
            return

          result.push({
            key: id,
            label: config?.label || DEFAULT_FACET_LABELS[id] || id,
            values: id === 'resources' ? resourceFacetValues(values) : values,
            sort: config?.sort,
            order:
              config?.order ?? DEFAULT_FACET_ORDERS[id] ?? FIRST_TERMS_FACET_ORDER + result.length
          })
        })
      return result.sort(
        (a,b)=>a.order-b.order
      )
    })

    // Toggle under the search bar (searchConfig.facetToggle) between the two values it declares, whatever the
    // panel shows of the facet: shown and selected before any search
    const toggleFacet = computed(() => {
      const conf = searchConfig.value.facetToggle
      if (!conf?.key || conf.values?.length !== 2) return null
      const selectedKeys = activeFacetTags.value.filter(tag => tag.facetType === conf.key).map(tag => tag.raw)
      const values = conf.values.map(({ id, label }) => {
        // The merged work stands for its merged resources
        const work = conf.key === 'resources' && mergedWork.value?.id === id ? mergedWork.value : null
        const value = { id, label, facet_key: work ? work.key : `${id}###${label}` }
        return { ...value, selected: isFacetValueSelected(value, selectedKeys) }
      })
      return { key: conf.key, label: conf.label || DEFAULT_FACET_LABELS[conf.key] || conf.key, values }
    })

    // Labels of the filter tags: the toggle's facet named before any search too
    const tagFacetsConfig = computed(() =>
      toggleFacet.value && !visibleFacets.value.some(facet => facet.key === toggleFacet.value.key)
        ? [...visibleFacets.value, { key: toggleFacet.value.key, label: toggleFacet.value.label }]
        : visibleFacets.value
    )

    // The toggle always filters: with none of its values selected, the one of valueId is, else its first one.
    // True when selected here
    function selectToggleDefault(valueId = null) {
      const toggle = toggleFacet.value
      if (!toggle || toggle.values.some(value => value.selected)) return false
      const value = toggle.values.find(v => v.id === valueId) ?? toggle.values[0]
      facetKeysOf(toggle.key, facetKeyOf(value)).forEach(key => search.setFacet({ facetType: toggle.key, value: key }))
      return true
    }

    // Selects a value of the toggle, then searches unless isSearched is false
    function selectToggleValue(value, isSearched = true) {
      if (value.selected) return
      const facetType = toggleFacet.value.key
      toggleFacet.value.values.filter(v => v.selected)
        .forEach(v => facetKeysOf(facetType, facetKeyOf(v)).forEach(facetKey => search.removeFacet({ facetType, facetKey })))
      facetKeysOf(facetType, facetKeyOf(value)).forEach(key => search.setFacet({ facetType, value: key }))
      if (isSearched) executeSearches()
    }

    const isNarrow = useMediaQuery(NARROW_SEARCH_BAR_QUERY)
    const searchPlaceholder = computed(() => getSearchPlaceholder(
      searchConfig.value, toggleFacet.value?.values.find(value => value.selected)?.id, searchCollectionName.value, isNarrow.value
    ))

    // One rank for both kinds: a temporal facet ordered after the terms ones
    // by the backend is listed after them too. The backend may list the same
    // key in both blocks (an index field used as a date range): the temporal
    // one wins, it is the one the panel renders with a slider.
    // No search run (displayResultsByDefault false): no facet of a former search
    const panelFacets = computed(() => {
      if (isAwaitingTerm.value) return []
      const byKey = new Map()

      ;[
        ...visibleFacets.value,
        ...visibleTemporal.value.map(facet => ({
          ...facet,
          order: facet.order ?? facet.backendOrder
        }))
      ].forEach(facet => byKey.set(facet.key, facet))

      return [...byKey.values()].sort((a, b) => a.order - b.order)
    })

    // Route of a passage hit, with the reading settings of its own collection
    const buildPassageUrl = (resId, hit, tocSettings, collId, resCollId, isDocProjectIdIncluded) => getPassageRoute({
      resourceId: resId,
      hit,
      tocSettings: appConfig.value?.collectionsConf?.find(c => c.collectionId === resCollId)?.tableOfContentsSettings ?? tocSettings,
      collId,
      isDocProjectIdIncluded
    })

    const tocSettings = collConfig.value?.tableOfContentsSettings

    // Folded as the title prefix search compares (title_prefix.py): no case, accents, ligatures
    // nor leading numbering
    const foldedStart = (text) => fold(text).replace(/^[^\p{L}]+/u, '').replace(/\s+/g, ' ').trim()

    // Start of the content as a preview, after the title when the content does not start with it
    // (the indexing removes a title followed by a word: "et Fortho, …" for Fertho)
    const previewOf = (fragment) => {
      const content = fragment.highlight?.content?.[0] || ''
      const title = fragment.title?.trim()
      return title && !foldedStart(content).startsWith(foldedStart(title)) ? `${title} ${content}` : content
    }

    // Notice search: the title the term starts, else its other form that it starts (matchedForm),
    // without leading numbering ("3. FORTIA" -> FORTIA)
    const foundNamesOf = (fragment, matchedForm) => {
      const term = foldedStart(searchedTerm ?? search.term.value)
      if (!term || isFulltextSearch.value) return []
      const name = foldedStart(fragment.title).startsWith(term) ? fragment.title : matchedForm
      return name ? [name.replace(/^[^\p{L}]+/u, '')] : []
    }

    // Notice search: the other form of the title (dublinCore alternative) that the term starts,
    // when the title itself does not ("Forestus" for FORESTA)
    const matchedFormOf = (fragment) => {
      const term = foldedStart(searchedTerm ?? search.term.value)
      if (!term || isFulltextSearch.value || foldedStart(fragment.title).startsWith(term)) return null
      const alternatives = [fragment.metadata?.dublincore?.alternative ?? []].flat()
      return alternatives.find(form => foldedStart(form).startsWith(term)) ?? null
    }

    // A fragment as a row, its own metadata at the top so that column keys
    // (`dublinCore.date`) resolve as for a resource
    const fragmentRow = (fragment, withSnippets = false) => {
      const pathIds = fragment.path_ids || []
      // Collection labels, read from their "id###label" facet keys
      const collectionLabels = Object.fromEntries((fragment.collection_facets || []).map(key => key.split('###')))
      // path_ids: [root, sub-collections…, resource]
      const parentIndex = pathIds.length - 2
      const subCollection = parentIndex > 0
        ? { id: pathIds[parentIndex], label: collectionLabels[pathIds[parentIndex]] || pathIds[parentIndex] }
        : null
      const resourceLabel = resourceLabelOf(collConfig.value, fragment.resource_id, fragment.resource_title || fragment.resource_id)

      const route = buildPassageUrl(
        fragment.resource_id,
        {
          passageId: fragment.passage_id,
          citeType: fragment.citeType,
          level: fragment.level,
          ancestors: fragment.ancestors || []
        },
        tocSettings,
        collectionId.value,
        subCollection?.id ?? pathIds[0],
        props.isDocProjectIdIncluded
      )

      // A fragment read inside a passage (Ducange: a sub-entry): that passage, which the row also opens
      const parentTitle = route?.hash && (fragment.ancestors || []).find(a => a.id === route.query.refId)?.title
      const parentPassage = parentTitle
        ? { title: parentTitle, url: router.resolve({ ...route, hash: '' }) }
        : null

      const matchedForm = matchedFormOf(fragment)
      return {
        ...fragment,
        matchedForm,
        identifier: `${fragment.resource_id}::${fragment.passage_id}`,
        projectIdentifier: getProjectFromPath(pathIds, fragment.parent_id),
        dublincore: { title: fragment.title, ...(fragment.metadata?.dublincore || {}) },
        extensions: fragment.metadata?.extensions || {},
        tei: fragment.metadata?.tei || {},
        resource: resourceLabel,
        subCollection: subCollection?.label || '',
        highlights: withSnippets ? fragment.highlight?.content || [] : [],
        // Without snippets, the start of the content (the API's no_match_size)
        preview: withSnippets ? '' : previewOf(fragment),
        // The title or form the notice search found, marked in the preview
        previewPatterns: withSnippets ? [] : foundNamesOf(fragment, matchedForm).map(value => ({ type: 'phrase', value })),
        parentPassage,
        passageUrl: route ? router.resolve(route) : null
      }
    }

    // Search including both passages read and types read inside them (search-page.js, Ducange)
    const isPassageGroupSearch = computed(() =>
      isFragmentSearch.value && isGroupedFragmentSearch(searchConfig.value.include?.citeTypes, tocSettings?.editByCiteType))
    // Full-text search of such a collection: the passages read (buckets), each with its matching
    // children; other fragment searches get resources (buckets) with their matching fragments
    const isGroupedResult = computed(() => isPassageGroupSearch.value && Array.isArray(search.result.value?.buckets))
    const isResourceGroupedResult = computed(() =>
      isFragmentSearch.value && !isPassageGroupSearch.value && Array.isArray(search.result.value?.buckets))

    // Children shown under a passage before "Voir les N …": as many as the autocomplete lists
    const groupedHitsPreviewLimit = computed(() =>
      getSearchTypeAutocomplete(searchConfig.value.searchType, 'notice')?.size || 5
    )
    // Name of the children listed under a passage read (e.g. "sous-vedette" / "sous-vedettes")
    const childrenCountLabels = computed(() => {
      const labels = getSearchTypeSetting(searchConfig.value, searchType.value, 'childrenCountLabel') || {}
      return {
        singular: labels.singular || 'passage',
        plural: labels.plural || labels.singular || 'passages'
      }
    })

    const tableData = computed(() => {
      const result = search.result.value
      if (!result) return []

      if (isGroupedResult.value) {
        // Full text: the passage read is listed first among its found fragments, with its own snippets
        const withSnippets = !!(isFulltextSearch.value && inputTerm.value.trim())
        const hitOf = fragment => {
          const row = fragmentRow(fragment, withSnippets)
          return {
            passageId: row.passage_id,
            title: row.title,
            citeType: row.citeType,
            level: row.level,
            ancestors: row.ancestors || [],
            passageUrl: row.passageUrl,
            highlights: row.highlights
          }
        }
        return result.buckets.map(bucket => ({
          ...fragmentRow(bucket),
          hits: [
            ...(withSnippets && bucket.matched ? [hitOf(bucket)] : []),
            ...(bucket.hits || []).map(hitOf)
          ]
        }))
      }

      // Grouped case (buckets)
      if (Array.isArray(result.buckets)) {
        return result.buckets.map(bucket => ({
          ...bucket,
          identifier: bucket.resource_id || bucket.identifier || '—',
          // The row link needs the project, which the route carries when
          // VITE_APP_DOCUMENT_ROUTE_INCLUDE_PROJECT_ID is set (as in HomePage).
          projectIdentifier: getProjectFromPath(bucket.path_ids, bucket.parent_id),

          hits: (bucket.hits || []).map(hit => {
            const normalizedHit = {
              passageId: hit.passage_id,
              title: hit.title || null,
              citeType: hit.citeType || null,
              level: hit.level,
              ancestors: hit.ancestors || [],
              highlight: hit.highlight || {}
            }

            const route = buildPassageUrl(
              bucket.resource_id,
              normalizedHit,
              tocSettings,
              collectionId.value,
              bucket.collection_ids?.[0],
              props.isDocProjectIdIncluded
            )

            return {
              ...normalizedHit,
              passageUrl: route ? router.resolve(route) : {}
            }
          })
        }))
      }

      // Fragment case: one row per fragment
      if (isFragmentSearch.value && Array.isArray(result)) {
        const withSnippets = !!(isFulltextSearch.value && inputTerm.value.trim())
        return result.map(fragment => fragmentRow(fragment, withSnippets))
      }

      // Straight table case
      if (Array.isArray(result)) {
        return result.map(item => ({
          ...item,
          ...item.fields,
          identifier: item.resource_id || item.identifier || '—',
          projectIdentifier: getProjectFromPath(item.path_ids, item.parent_id),
          details: []
        }))
      }

      return []
    })

    const toColumns = configCols => configCols
      .filter(col => col && col.key)
      .map(col => ({
        key: col.key,
        label: col.label || col.key,
        type: col.type || 'string',
        width: col.width,
        sortable: col.sortable,
        sortKey: col.sortKey
      }))

    // columns (of the search type, else of searchConfig): an array, or "listSection" for the columns of
    // the home page list; the rows of a fragment search grouped by resource are listed with the latter
    const columns = computed(() => {
      const searchTypeCols = getSearchTypeSetting(searchConfig.value, searchType.value, 'columns')
      const configCols = searchTypeCols === 'listSection' || isResourceGroupedResult.value
        ? props.collectionConfig?.homePageSettings?.listSection?.columns
        : searchTypeCols

      if (Array.isArray(configCols) && configCols.length > 0) {
        return toColumns(configCols)
      }

      return [{ key: 'dublinCore.title', label: 'Title', type: 'text' }]
    })

    const layout = inject('variable-layout')

    const activeFacetTags = computed(() => {
      const selected = search.facets.value?.selected || {}

      return Object.entries(selected).flatMap(([facetType, values]) => {
        const work = mergedWork.value
        const isWorkSelected = facetType === 'resources' && work && work.keys.every(key => isFacetValueSelected({ facet_key: key }, values))
        const workIds = isWorkSelected ? work.ids : []
        const workTag = isWorkSelected ? [{ facetType, id: work.id, label: work.title, raw: work.key }] : []
        return workTag.concat(values.filter(v => !workIds.includes(facetIdOf(v))).map(v => {
          const [id, label] = v.split('###')

          return {
            facetType,
            id,
            label: facetType === 'resources' ? resourceLabelOf(collConfig.value, id, label || id) : label || id,
            raw: v
          }
        }))
      })
    })

    // "Filtres" button, active filters and their reset: with a facet in the panel, or a filter it would not show
    // (a former search's); the toggle's selection alone shows in the toggle
    const hasFilters = computed(() =>
      panelFacets.value.length > 0 ||
      Object.keys(search.ranges.value || {}).length > 0 ||
      activeFacetTags.value.some(tag => tag.facetType !== toggleFacet.value?.key)
    )
    watch(hasFilters, shown => {
      if (!shown) sidebarOpen.value = false
    })

    function removeActiveFacet(tag) {
      facetKeysOf(tag.facetType, tag.raw).forEach(facetKey => search.removeFacet({
        facetType: tag.facetType,
        facetKey
      }))
      selectToggleDefault()
      applyFilters()
    }

    function removeActiveRange(field){
      search.setRange(field, null)
      applyFilters()
    }

    function clearFilters(){
      search.clearFacets()
      Object.keys(search.ranges.value)
        .forEach(field => {
          search.setRange(field, null)
        })
      selectToggleDefault()
    }

    function clearAllFilters(){
      clearFilters()
      applyFilters()
    }

    // "Réinitialiser": empty text and no filter, one search
    function resetSearch(){
      inputTerm.value = ''
      clearFilters()
      executeSearches()
    }

    function onToggleFacet({ facetType, facetKey }) {
      const selected = search.facets.value.selected?.[facetType] || []
      const keys = facetKeysOf(facetType, facetKey)
      if (keys.every(key => isFacetValueSelected({ facet_key: key }, selected))) {
        keys.forEach(key => search.removeFacet({ facetType, facetKey: key }))
      } else {
        keys.forEach(value => search.setFacet({ facetType, value }))
      }
      applyFilters()
    }

    function openFacet(id){
      search.setFacetOpened(id)
    }

    function closeFacet(id){
      search.setFacetClosed(id)
    }

    function resetRange(rangeKey) {
      search.removeRange(rangeKey)
      applyFilters()
    }

    function resetFacet(facetType) {
      search.removeFacetType(facetType)
      applyFilters()
    }

    // FILTERS
    // SORT

    // The API resolves metadata keys to their indexed sort fields:
    // `dublinCore.title` → `resource_metadata.dublincore.title.sort`

    // Temporal properties bounds are normalized in the indexes:
    // `dublinCore.created` → `temporal.dublincore.created_start` / `_end`
    //
    // The .sort sub-field orders accented letters with their base letter
    // Temporal property sorts on their normalised numeric bound rather, not the raw value
    // Unparseable dates, excluded from results (`getRowValue`), should not affect sorting either

    // A column may sort on another criterion than its key (`resource` → `path`)
    const updateSort = ({ key, direction, column }) => {
      if (!key || direction === 'none') {
        inputSort.value = null
        return
      }
      const sortKey = column?.sortKey || key
      inputSort.value = direction === 'desc' ? `-${sortKey}` : sortKey
    }

    // PAGINATION
    // Only the pages the user asks for: a page reset (sort, new search) goes
    // through executeSearches(), which already fetches page 1.
    const changePage = (pageNum) => {
      search.setPageNum(pageNum)
      search.execute()
    }

    // Term of the results shown, to tell a term still to search
    let searchedTerm = null
    let typingPause = null
    const TYPING_PAUSE_MS = 400

    // Search type with an autocomplete (Ducange notice search): a pause in the typing or leaving
    // the field searches the term typed, once; the other types search on the button or Enter
    const isSearchedWhileTyping = computed(() => !!getSearchTypeAutocomplete(searchTypeConfig.value, searchType.value))

    function searchTypedTerm () {
      clearTimeout(typingPause)
      if (!isSearchedWhileTyping.value) return
      if ((inputTerm.value || '').trim() === searchedTerm) return
      executeSearches()
    }

    async function executeSearches() {
      clearTimeout(typingPause)
      // Do not send invalid query via @keyup.enter calling this directly (even if submit button is disabled)
      if (isInvalidQuery.value) return

      layout.rawSearchedTerm.value = inputTerm.value
      const t = inputTerm.value?.trim()
      // console.log('SearchPage executeSearches:', {
      //   isFulltextSearch: isFulltextSearch.value,
      //   term: t,
      //   collectionId: collectionId.value,
      //   activeCollectionId: activeCollectionId.value
      // })

      if (t && t.length > 0) {
        // --- FULLTEXT ---
        search.setTerm(t)
        search.setCollectionId(collectionId.value)
      } else {
        // --- RESOURCE ---
        search.setTerm('')
        search.setCollectionId(collectionId.value)
      }
      search.setPageNum(1)
      searchedTerm = t || ''

      isAwaitingTerm.value = !t && searchConfig.value.displayResultsByDefault === false
      if (isAwaitingTerm.value) {
        searchedWithHits.value = false
        return
      }

      await search.execute()
      searchedWithHits.value = isFulltextSearch.value && !!t
    }

    // searchConfig.searchType: default, labels, prefix and minTermLength of each search type
    const searchTypeConfig = computed(() => searchConfig.value.searchType || {})
    // A reader who has not chosen a search type yet starts on the default one
    if (store.state.search.byProject?.[store.state.search.activeProjectId]?.isFulltextSearch == null) {
      search.setIsFulltextSearch(getDefaultSearchType(searchTypeConfig.value) === 'fulltext')
    }
    watch(searchTypeConfig, config => search.setSearchTypeConfig(config), { immediate: true })

    const initialState = {
      term: layout.rawSearchedTerm.value || '',
      isFulltextSearch: search.isFulltextSearch.value,
      isResultTableMode: search.isResultTableMode.value,
      temporalRanges: search.ranges.value,
      sort: search.sorts?.value,
      activeCollectionId: search.activeCollectionId
    }

    const inputTerm = ref(initialState.term)
    const inputSort = ref(initialState.sort)

    const isFulltextSearch = computed({
      get: () => search.isFulltextSearch.value,
      set: (v) => search.setIsFulltextSearch(v)
    })

    // Whether the results shown come from a full-text search with a term
    // (hits column, documents count): set when a search runs, not as the
    // field or the search type change, nor while the query is invalid
    const searchedWithHits = ref(isFulltextSearch.value && !!search.term.value)
    // Passages read listed with the fragments read inside them (search-page.js, Ducange: entries and
    // sub-entries), but grouped in full text: one row per fragment, its preview behind a chevron
    const isPreviewList = computed(() =>
      isPassageGroupSearch.value && !isGroupedResult.value && !searchedWithHits.value)

    const searchTypeOptions = computed(() => getSearchTypeOptions(searchTypeConfig.value))

    const searchType = computed({
      get: () => (isFulltextSearch.value ? 'fulltext' : 'notice'),
      set: (val) => {
        search.setIsFulltextSearch(val === 'fulltext')
      }
    })

    // Why the query cannot be searched, '' when it can (search-page.js)
    const invalidQueryMessage = computed(() =>
      getInvalidQueryMessage(inputTerm.value, searchType.value, searchTypeConfig.value)
    )
    const isInvalidQuery = computed(() => invalidQueryMessage.value !== '')

    const currentSearchOption = computed(() => searchTypeOptions.value.find(o => o.value === searchType.value))
    const currentSearchLabel = computed(() => currentSearchOption.value?.text)
    const currentSearchShortLabel = computed(() => currentSearchOption.value?.short)

    const otherSearchLabel = computed(() => {
      return searchTypeOptions.value.find(o => o.value !== searchType.value)?.text
    })

    function switchSearchType() {
      searchType.value = searchType.value === 'fulltext' ? 'notice' : 'fulltext'
      executeSearches()
    }

    const isResultTableMode = computed({
      get: () => search.isResultTableMode.value,
      set: (v) => {
        const pid = store.state.search.activeProjectId
        if (pid) store.state.search.byProject[pid].isResultTableMode = v
      }
    })

    const deleteTerm = () => {
      inputTerm.value = ''
      executeSearches()
    }

    search.setNoHighlight(
      !isFulltextSearch.value ||
      !inputTerm.value ||
      inputTerm.value.length === 0
    )

    search.setTerm(inputTerm.value)
    search.setSorts(inputSort.value)
    search.setIsFulltextSearch(isFulltextSearch.value)

    watch(inputTerm, () => {
      search.setTerm(inputTerm.value)
      search.setNoHighlight(
        !isFulltextSearch.value ||
        !inputTerm.value ||
        inputTerm.value.length === 0
      )
      // A pause in the typing runs the search (isSearchedWhileTyping)
      clearTimeout(typingPause)
      if (isSearchedWhileTyping.value) typingPause = setTimeout(searchTypedTerm, TYPING_PAUSE_MS)
    })

    onBeforeUnmount(() => clearTimeout(typingPause))

    watch(isFulltextSearch, (v) => {
      search.setNoHighlight(
        !v ||
        !inputTerm.value ||
        inputTerm.value.length === 0
      )
      /* searchUI */
      if (v) {
        isResultTableMode.value = false
      }
      /* recherche immédiate à la selection (debounced)
      executeSearches()
       */
    })

    // setSorts resets the pagination, and executeSearches() fetches page 1
    watch(inputSort, () => {
      search.setSorts(inputSort.value)
      executeSearches()
    })

    watch(
      collectionId,
      (newVal) => {
        if (newVal) {
          search.setSearchCollectionId(newVal)
          search.setCollectionId(newVal)
        }
      },
      { immediate: true }
    )

    // Sort of a search without term, until the reader chooses a column
    watch(
      () => searchConfig.value.defaultSort,
      sort => search.setDefaultSort(sort),
      { immediate: true }
    )

    // Fragment search restrictions, in the store before the first search
    watch(
      () => searchConfig.value.target === 'fragment'
        ? {
            citeTypes: searchConfig.value.include?.citeTypes || [],
            levels: searchConfig.value.include?.levels || [],
            // A full-text search groups the fragments under the passage they are read in
            editByCiteType: tocSettings?.editByCiteType || []
          }
        : null,
      scope => search.setFragmentScope(scope),
      { immediate: true }
    )

    // immediate: true => the list lands in the store before the initial
    // executeSearches() below, hence from the very first request onwards.
    watch(
      disabledTemporalFacetIds,
      (ids) => {
        search.setExcludedTemporalFacets(ids)
      },
      { immediate: true }
    )

    watch(
      disabledFacetIds,
      (ids) => {
        search.setExcludedFacets(ids)
      },
      { immediate: true }
    )

    const _pid = store.state.search.activeProjectId
    const _existingState = _pid ? store.state.search.byProject[_pid] : null
    const _hasResults = (_existingState?.totalCount ?? 0) > 0

    // A search sent from the navbar banner (AppNavbar > NavbarSearch):
    // ?q=<term>&searchType=notice|fulltext&facetToggle=<value id>. Applied, run, then dropped from the URL
    // so the bar stays the only source of the query.
    const applyRouteQuery = () => {
      const { q, searchType: routeSearchType, facetToggle: routeToggleId, ...otherQuery } = route.query
      if (q === undefined && routeSearchType === undefined) return false

      if (routeSearchType === 'fulltext' || routeSearchType === 'notice') {
        search.setIsFulltextSearch(routeSearchType === 'fulltext')
      }
      const routeToggleValue = toggleFacet.value?.values.find(value => value.id === routeToggleId)
      if (routeToggleValue) selectToggleValue(routeToggleValue, false)
      inputTerm.value = typeof q === 'string' ? q : ''
      router.replace({ query: otherQuery, hash: route.hash })
      executeSearches()
      return true
    }

    const isToggleDefaulted = selectToggleDefault(store.state.search.toggleValueIds[collectionId.value])
    if (!applyRouteQuery() && (!_hasResults || isToggleDefaulted)) {
      executeSearches()
    }

    // The value selected, kept for the other bars of the collection (navbar, search home)
    watch(() => toggleFacet.value?.values.find(value => value.selected)?.id, (valueId) => {
      if (valueId != null && collectionId.value) store.commit('search/setToggleValueId', { collectionId: collectionId.value, valueId })
    }, { immediate: true })

    // Banner search while this page is already open
    watch(() => [route.query.q, route.query.searchType, route.query.facetToggle], applyRouteQuery)

    // The sidebar sticks below the search header, whose height changes with
    // the number of active filter tags: a fixed value would be wrong from
    // the first filter, so measure it.
    const stickyHeaderEl = ref(null)

    let headerObserver = null

    onMounted(() => {
      if (!stickyHeaderEl.value) return

      headerObserver = new ResizeObserver(([entry]) => {
        document.documentElement.style.setProperty(
          '--search-header-height',
          `${Math.round(entry.contentRect.height)}px`
        )
        fitSidebar()
      })
      headerObserver.observe(stickyHeaderEl.value)
      window.addEventListener('scroll', onViewportChange, { passive: true })
      window.addEventListener('resize', onViewportChange)
      window.addEventListener('wheel', onPageWheel, { passive: true })
    })

    // The filters sidebar always fits between where it starts (under the
    // banner at first, under the stuck header once the page scrolled) and
    // the viewport bottom - or the page body's bottom near the footer, or
    // the sticky sidebar would be pushed up and lose its top: all of it is
    // reached by its own scroll, never by scrolling the page
    const sidebarEl = ref(null)
    const fitSidebar = () => {
      const el = sidebarEl.value
      if (!el) return
      const body = el.parentElement.getBoundingClientRect()
      const stickyTop = parseFloat(getComputedStyle(el).top) || 0
      const top = Math.max(body.top, stickyTop)
      // A blank 24px under it, as at the end of its own scroll, above the
      // viewport bottom as above the page body's end
      const bottom = Math.min(window.innerHeight, body.bottom) - 24
      el.style.setProperty('--sidebar-max-height', `${Math.max(Math.round(bottom - top), 0)}px`)
    }
    let fitFrame = null
    const onViewportChange = () => {
      if (fitFrame) return
      fitFrame = requestAnimationFrame(() => {
        fitFrame = null
        fitSidebar()
        // Back at the top of the page (the "back to top" button too): the
        // sidebar back to its top as well
        if (window.scrollY <= 0 && sidebarEl.value?.scrollTop > 0) {
          sidebarEl.value.scrollTo({ top: 0, behavior: 'smooth' })
        }
      })
    }
    watch(sidebarOpen, (opened) => {
      if (opened) nextTick(fitSidebar)
    })

    // Wheel outside the sidebar once the page cannot go further (bottom of
    // the table going down, top of the page going up): the sidebar takes
    // the rest. Not where the sidebar overlays the page (narrow screens).
    const onPageWheel = (event) => {
      const el = sidebarEl.value
      if (!el || el.contains(event.target) || getComputedStyle(el).position === 'fixed') return
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      const root = document.documentElement
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 1
      const atTop = window.scrollY <= 0
      if ((delta > 0 && atBottom) || (delta < 0 && atTop)) {
        el.scrollTop += delta
      }
    }

    onBeforeUnmount(() => {
      headerObserver?.disconnect()
      window.removeEventListener('scroll', onViewportChange)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('wheel', onPageWheel)
      if (fitFrame) cancelAnimationFrame(fitFrame)
      document.documentElement.style.removeProperty('--search-header-height')
    })

    onMounted(() => {
    })

    return {
      isDocProjectIdInc,
      collConfig,
      appConfig,
      rootCollectionId,
      collectionId,
      currCollection,
      columns,
      page,
      pageSize,
      search,
      tableData,
      executeSearches,
      searchTypedTerm,
      isGroupedResult,
      isResourceGroupedResult,
      groupedHitsPreviewLimit,
      childrenCountLabels,
      activeFacetTags,
      toggleFacet,
      tagFacetsConfig,
      hasFilters,
      selectToggleValue,
      searchPlaceholder,
      removeActiveFacet,
      removeActiveRange,
      clearAllFilters,
      searchedWithHits,
      isPreviewList,
      isFulltextSearch,
      switchSearchType,
      currentSearchLabel,
      currentSearchShortLabel,
      otherSearchLabel,
      searchTypeOptions,
      searchType,
      inputTerm,
      isInvalidQuery,
      invalidQueryMessage,
      deleteTerm,
      resetSearch,
      resultsDocumentCount,
      updateSort,
      changePage,
      openedFacets,
      onTemporalChange,
      visibleTemporal,
      visibleFacets,
      panelFacets,
      ranges: search.ranges,
      onToggleFacet,
      openFacet,
      closeFacet,
      resetRange,
      resetFacet,
      stickyHeaderEl,
      searchCollectionName,
      sidebarOpen,
      sidebarEl,
      toggleSidebar,
      isFragmentSearch,
      configWarning,
      fragmentCountLabels,
      isAwaitingTerm,
    }
  }
}
</script>
<style scoped>
.search-config-warning {
  margin: 20px 0 0;
  padding: 0.75rem 1rem;
  border-left: 3px solid #8a5a00;
  background: #fbf6ec;
  color: #8a5a00;
}

.document-list {
  display: flex;
  justify-content: center;
  flex-direction: column;
  width: 100%;
  margin-top: 20px;
  padding-top: 0;
  padding-bottom: 25px;
  box-sizing: border-box;
}

a {
  border-bottom: none;
}
.collection-wrapper {
  width: 100%;
}

abbr {
  text-decoration: none !important;
}
thead tr {
  display: table-row;
}
th {
  white-space: nowrap;
}
th > div {
  display: flex;
  height: 100%;
  flex-direction: column;
  justify-content: flex-end;
  border: none !important;
  text-decoration: none !important;
}
th > div > span {
  display: inline-block;
}
th > div.sortable {
  cursor: pointer;
}
th > div::before {
  content: "";
  display: inline-block;
  width: 32px;
  height: 32px;
  margin-bottom: 5px;
}
th > div.sortable::before {
  background: url(../assets/images/b_tri.svg) center / cover no-repeat;
}
th > div.sort-alpha-down::before {
  background-image: url(../assets/images/b_tri_AZ.svg);
}
th > div.sort-alpha-up::before {
  background-image: url(../assets/images/b_tri_ZA.svg);
}
th > div.sort-numeric-down::before {
  background-image: url(../assets/images/b_tri_19.svg);
}
th > div.sort-numeric-up::before {
  background-image: url(../assets/images/b_tri_91.svg);
}
tr td.oeil a,
tr td.chevron-down a,
tr td.chevron-up a {
  display: block;
  width: 35px;
  text-decoration: none !important;
  border-bottom: none !important;
}
tr td.oeil a:hover,
tr td.chevron-down a:hover,
tr td.chevron-up a:hover {
  background-color: transparent !important;
  text-decoration: none !important;
}
tr td.oeil a {
  width: 27px;
  height: 20px;
  background: url(../assets/images/b_oeil.svg) center / contain no-repeat;
}
.table tr.row-infos.is-selected td.oeil a {
  background-image: url(../assets/images/b_oeil_blc.svg);
}
tr td.chevron-up a::before,
tr td.chevron-down a::before {
  content: "";
  display: inline-block;
  width: 27px;
  height: 20px;
  transform-origin: 50%;
}
tr td.chevron-down a::before {
  background: url(../assets/images/croix_blc.svg) center / contain no-repeat;
}
tr td.chevron-up a::before {
  background: url(../assets/images/chevron_rouge.svg) center / contain no-repeat;
}

.description {
  text-align: center;
}

.tiles-section {
  background-color: #ffffff;
  padding-bottom: 100px;
}
.toggle-list-and-pagination {
  justify-content: space-between;
  align-items: center;
}
.toggle-list-and-pagination > div:first-child .is-inline-block {
  margin-bottom: 0 !important;
}
.toggle-list-and-pagination .sort-options select,
.toggle-list-and-pagination .sort-options > span {
  font-family: "Barlow", sans-serif;
  font-size: 16px;
  font-weight: 500;
  color: #adadad;
}
.toggle-list-and-pagination .sort-options > span {
  text-transform: uppercase;
  margin: 0 10px 0 30px;
}
.toggle-list-and-pagination .sort-options select {
  background: transparent;
  inset: unset;
  border: #d9d8d3 solid 1px;
  padding: 3px 5px 5px 10px;
  margin-right: 10px;
}

.enc-logo {
  height: 64px;
  border-radius: 3px;
}

/*
  search form
*/
.search {
  border: 1px solid #e4e5df;
  border-radius: 3px;
}
.search-form {
  background-color: #f0f0f0 !important;
  border-bottom-left-radius: 6px;
  border-bottom-right-radius: 6px;
}
.search-form > *:first-child {
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
  padding: 32px 0 34px 0;
  margin-bottom: 0;
}

.search-form > *:not(:first-child) {
  margin-bottom: 0;
}
.search-form > *.search-form-footer {
  padding: 24px !important;
}
.search-control {
  margin-right: 0 !important;
}

/* Space above the search bar: no header button overhangs it any more (no
   about button on the search page), so the original 12px */
.collection-wrapper {
  --search-bar-offset: 12px;
  /* How far the stuck header goes above the viewport top */
  --search-bar-stuck-shift: calc(12px - var(--search-bar-offset));
}

/* Once stuck, the header sits above the viewport top by the extra space,
   so the bar keeps its original 12px: changing the margin instead would
   make the list below jump as the header sticks */
.sticky-search-header {
  position: sticky;
  top: var(--search-bar-stuck-shift);
  z-index: 22;
  background-color: #ffffff;
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.sticky-search-header .search-bar-row {
  display: flex;
  align-items: center;
  width: 100%;
  margin: 0;
  padding: 0 0 0 0;
}

.search-form > .search-bar-row {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: flex-start !important;
  gap: 0;
  margin-top: var(--search-bar-offset);
  padding-left: 12px;
}
.hide-filters-button {
  background-color: transparent !important;
  box-shadow: none;
}

/* Sidebar des facettes */
/* clip, not hidden: with overflow-x: hidden, overflow-y: visible computes
   to auto, .page-body becomes a scroll container and the sidebar's sticky
   no longer sticks to the viewport. */
.page-body {
  display: flex;
  align-items: stretch;
  width: 100%;
  overflow-x: clip;
  overflow-y: visible;
}

.facets-sidebar {
  /* Its third of the row, minus 12px kept on its right: its scrollbar stays
     clear of the table, which does not move */
  flex: 0 0 calc(33.333% - 12px);
  max-width: calc(33.333% - 12px);
  margin-right: 12px;
  box-sizing: border-box;
  padding: 0 0 0 0 !important;
  background: #fff;

  /* align-self cancels .page-body's stretch, or the sidebar takes the
     table's height and has nothing to stick within. */
  position: sticky;
  /* Bottom of the stuck search header, which sticks above the viewport top
     by the space it hides (see .sticky-search-header) */
  top: calc(var(--search-header-height, 0px) + var(--search-bar-stuck-shift));
  align-self: flex-start;
  /* Scrolls on its own, down to the viewport bottom (height set from its
     position, see fitSidebar): the wheel over the filters scrolls them,
     not the page and its table, even at their end */
  max-height: var(--sidebar-max-height, calc(100vh - (var(--search-header-height, 0px) + var(--search-bar-stuck-shift))));
  overflow-y: auto;
  overscroll-behavior: contain;
}
/* Discreet scrollbar: thin, in the browser's colours */
.facets-sidebar {
  scrollbar-width: thin;
}

.sidebar-backdrop {
  display: none;
}

.facets-sidebar-header {
  display: flex;
  position: sticky !important;
  justify-content: flex-start;
  margin-bottom: 1px;
}

.close-sidebar-btn {
  background: none;
  border: none;
  color: #b9192f;
  font-size: 20px;
  cursor: pointer;
  padding: 0;
  line-height: 1;
}

.page-main {
  flex: 1 1 0;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

.search-bar-row {
  width: 100%;
  gap: 0;
}
.active-filters-and-sliders{
  /*width: flex;*/
  position: sticky
}

/* SELECT */
.search-type-wrapper {
  flex: 0 0 auto;
}

/* INPUT */
/* One border, the collection colour, around the selector and the input;
   the filled submit button closes it on the right */
.search-input-wrapper {
  position: relative;
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  border: 1px solid var(--fill-color);
  border-right: none;
  border-radius: 6px 0 0 6px;
  background-color: #ffffff;
}

.search-input-field {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
}

.search-form .input {
  width: 100%;
  /* Room for the clear cross */
  padding-right: 48px;
  border: none;
  border-radius: 0;
  /* Inside the bar's 1px border: the bar stays as high as the button */
  height: calc(var(--button-size) - 2px);
  box-shadow: none;
  padding-bottom: 6px;
  padding-top: 6px;
}
.search-form .input:focus {
  outline: none !important;
  box-shadow: none !important;
}
/* Invalid query: red text, a red outline inside the bar's border (an
   inset ring: nothing spills over the selector or the button) */
.search-form .input.input-error,
.search-form .input.input-error:focus {
  padding-right: 50%;
  color: #d33 !important;
  border: none !important;
  box-shadow: inset 0 0 0 1px #d33 !important;
}
/* In the field, right-aligned before the clear cross (10px + 22px) */
.search-error-message {
  position: absolute;
  top: 50%;
  right: 40px;
  max-width: calc(50% - 48px);
  transform: translateY(-50%);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: #d33;
  pointer-events: none;
}
/* From 1024px down the field is too narrow for it: under the field, out
   of the bar's border; the bar keeps its place, the filters row below
   moves down to make room */
@media screen and (max-width: 1024px) {
  .search-form .input.input-error,
  .search-form .input.input-error:focus {
    padding-right: 40px;
  }
  /* across the whole bar: from the bar's left border to past the
     wrapper, under the submit button */
  .search-error-message {
    top: calc(100% + 5px);
    left: -1px;
    right: calc(-1 * var(--button-size));
    max-width: none;
    transform: none;
    text-align: center;
    white-space: normal;
  }
  /* room for the error under the bar: one line here... */
  .search-input-wrapper.has-error {
    margin-bottom: 30px;
  }
}
@media screen and (max-width: 768px) {
  /* ...on phones, 12px under its line, as between the bar and the filters */
  .search-input-wrapper.has-error {
    margin-bottom: 23px;
  }
}
@media screen and (max-width: 359px) {
  /* ...two lines on the narrowest */
  .search-input-wrapper.has-error {
    margin-bottom: 42px;
  }
}

/* CLEAR SEARCH ICON: a cross in a grey circle */
.search-clear {
  position: absolute;
  top: 50%;
  right: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  transform: translateY(-50%);
  border: none;
  background: transparent;
  cursor: pointer;

  & span {
    position: relative;
    width: 18px;
    height: 18px;
    border: 1.5px solid #b8b8b8;
    border-radius: 50%;
  }

  & span::before,
  & span::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: 10px;
    height: 1.5px;
    background-color: #b8b8b8;
  }

  & span::before {
    transform: translate(-50%, -50%) rotate(45deg);
  }

  & span::after {
    transform: translate(-50%, -50%) rotate(-45deg);
  }

  &:hover span {
    border-color: #666;
  }

  &:hover span::before,
  &:hover span::after {
    background-color: #666;
  }
}

/* CLEAR INPUTS */
.clear-input {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  cursor: pointer;
  color: var(--fill-color);
}

.hide-filters-button .filter-icon {
  width: 20px;
  height: 20px;
  display: block;
}

/* SEARCH BUTTON */
.search-submit {
  width: var(--button-size);
  height: var(--button-size) !important;
  padding: 0;
  border: none;
  border-radius: 0 6px 6px 0;
  color: var(--fill-color);
  /* bouton_loupe.svg carries its own red background: the collection colour
     here, with the magnifier drawn over it in white (as NavbarSearch.vue) */
  background-color: var(--fill-color);
  cursor: pointer;

  &::after {
    content: '';
    display: block;
    width: 70%;
    height: 70%;
    margin: auto;
    background-color: #FFFFFF;
    -webkit-mask: url(../assets/images/icone-loupe.svg) center / contain no-repeat;
    mask: url(../assets/images/icone-loupe.svg) center / contain no-repeat;
  }
}
/* RESET BUTTON: outlined, the collection colour */
.search-reset {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  height: var(--button-size);
  margin: 0 12px 0 16px;
  padding: 0 16px;
  border: 1px solid var(--fill-color);
  border-radius: 6px;
  background-color: #ffffff;
  color: var(--fill-color);
  font: 500 15px var(--font-primary), sans-serif;
  cursor: pointer;

  & svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &:hover {
    background-color: color-mix(in srgb, var(--fill-color) 8%, #ffffff);
  }
}
.search-submit:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  filter: grayscale(1);
}

/* optionnel: fusion visuelle */
/* The search bar follows the app's buttons: --button-size, 40px, 30px
   under 768px. */
.search-type-trigger {
  height: calc(var(--button-size) - 2px);
  border-radius: 6px 0 0 6px;
}

.search-form button.expand-form-button.button {
  background: #868686 url(../assets/images/chevron_blanc_recherche.svg) left 15px top 20px /
    15px auto no-repeat;
  border-radius: 4px !important;
}

.search-form-footer {
  font-family: "Barlow", sans-serif;
  background-color: #f0f0f0 !important;
  border-bottom-left-radius: 6px;
  border-bottom-right-radius: 6px;
  justify-content: space-between;
  align-items: center;
}
.search-form-footer .control label {
  margin-right: 10px;
  font-size: 14px;
  line-height: 35px;
  font-weight: 500;
  color: #979797;
  text-transform: uppercase;
}
.search-form-footer .results-count {
  display: flex;
  flex-direction: column;
}
.search-form-footer .results-count > span {
  text-align: center;
}
.search-form-footer .results-count > span:first-child {
  font-size: 50px;
  line-height: 50px;
  font-weight: 700;
  color: #7e7e7e;
}
.search-form-footer .results-count.dot-flash > span:first-child {
  background: linear-gradient(
      90deg,
      #eee 25%,
      #ddd 50%,
      #eee 75%
  );
  background-size: 200% 100%; /* width doubled for animation */
  animation: shimmer 1.4s ease infinite;
}
.search-form-footer .results-count > span:last-child {
  font-size: 12px;
  font-weight: 500;
  color: #4a4a4a;
  text-transform: uppercase;
}
/* toggle */
.search-type-wrapper {
  position: relative;
  display: inline-block;
}

.search-type-trigger {
  display: flex;
  align-items: center;
  gap: 6px;

  background: #fff;
  border: none;
  color: var(--fill-color);

  padding: 10px 14px;
  border-radius: 6px 0 0 6px;

  cursor: pointer;
  /* a <button>: it does not inherit the font */
  font-family: var(--font-primary), sans-serif;
  font-size: var(--font-default-size);
  text-transform: lowercase;
}

/* Search type switch: a vertical switch, its knob down (notices) or up (full
   text) */
.search-type-switch {
  position: relative;
  flex: none;
  width: 14px;
  height: 24px;
  border-radius: 7px;
  background-color: color-mix(in srgb, var(--fill-color) 25%, #ffffff);
  transition: background-color .15s ease;

  &::after {
    content: '';
    position: absolute;
    bottom: 2px;
    left: 2px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background-color: var(--fill-color);
    transition: transform .15s ease, background-color .15s ease;
  }

  &.is-on {
    background-color: var(--fill-color);
  }
  &.is-on::after {
    transform: translateY(-10px);
    background-color: #ffffff;
  }
}

/* sliders */
.sliders {
  font-family: "Barlow", sans-serif;
  font-weight: 500;
  text-transform: uppercase;
}
.sliders label {
  font-size: 16px;
  color: #4a4a4a;
  margin-bottom: 10px;
}
.sliders span {
  font-size: 14px;
  color: #979797;
}
.sliders input[type="number"].year {
  inset: unset;
  border: none;
  text-shadow: none;
  -moz-appearance: textfield;
  background-color: #fff;

  max-width: 70px;
  padding: 2px 0;
  margin: 0 15px;

  font-family: "Barlow", sans-serif;
  font-weight: 500;
  font-size: 14px;
  color: #979797;
  text-transform: uppercase;
  text-align: center;
}
.sliders input[type="number"].year:focus {
  outline: solid 2px #b9192f;
}
input[type="number"]::-webkit-outer-spin-button,
input[type="number"]::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.sliders span.year {
  background-color: #fff;
  padding: 2px 20px;
  margin: 0 15px;
}
.slider-control {
  flex: 50% 0 0;
  padding: 24px;
}
.slider-control label {
  display: block;
}

.search-facets {
  /* padding top: the "Filtres" header centred on the documents count and
     the pagination buttons beside it
     padding bottom : prevent last facet touches the footer
     note : padding under an opened overlay remains 24px. */
  padding: 22px 24px 24px 1rem;
}

/* Above the bar: the bar's space above it, 12px between them and under the bar */
.search-form > .facet-toggle-row {
  margin-top: var(--search-bar-offset);
  padding: 0 0 12px;
}
.search-form > .facet-toggle-row + .search-bar-row {
  margin-top: 0;
  padding-bottom: 12px;
}

.active-filters-and-sliders {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

/* search table */
.table-container {
  font-family: "Barlow Semi Condensed", sans-serif;
  margin-top: 24px;
  min-height: 600px;
}
.table {
  min-width: 100%;
}
.table thead {
  background-color: #f0f0f0;
}
.table thead th {
  padding: 15px 0 12px 20px;
  background: none;
  text-transform: uppercase;
}
.table tr.row-infos.is-selected {
  background-color: #a3a3a3 !important;
}
tr.row-infos > td {
  padding: 14px 0 14px 20px;
  font-size: 16px;
  font-weight: 500;
  line-height: 22px;
  color: #666666;
  border: none;
  border-top: #b9192f 1px dashed;
}
tr.row-infos > td a {
  color: #666666;
}
tr.row-infos.is-selected > td > a,
tr.row-infos.is-selected > td {
  color: #ffffff !important;
}
tr.row-infos:last-child > td {
  border-bottom: #b9192f 3px solid;
}
tr.row-infos > td:nth-child(1) {
  text-transform: uppercase;
}
tr.row-infos > td:nth-child(2) {
  /* font-weight: 600; */
}

tr.row-infos > td:nth-child(3) {
  color: #000000;
}
tr.row-infos > td:nth-child(4) > a {
  font-size: 18px;
  font-weight: 400 !important;
  line-height: 24px;
  color: #4a4a4a;
  text-decoration: none;
  border: none;
}
tr.row-infos:hover {
  cursor: pointer;
}
tr.row-details {
  background-color: #f6f6f6;
}
.position-highlight span,
tr.row-details li {
  display: inline;
}
.position-highlight span:not(:last-child)::after,
tr.row-details li:not(:last-child)::after {
  content: " ••• ";
}
tr.row-details :deep(td) {
  border: inherit;
}
tr.row-details :deep(ul) {
  padding: 25px 25px 40px;
}
tr.row-details :deep(li) {
  font-family: "Libre Baskerville", serif;
  font-size: 16px;
  font-weight: 400;
  line-height: 28px;
  color: #5f5f5f;
}
/* search text results */
.text-results .table {
  margin-top: 24px;
}
.text-results .table > a {
  display: block;
  padding-top: 15px;
  border-top: #b9192f 1px dashed;
  font-family: "Barlow Semi Condensed", sans-serif;
}
.text-results .table > a:last-child {
  border-bottom: #b9192f 3px solid;
}
.text-results .table > a .columns.mb-6 {
  margin-bottom: 10px !important;
}
.text-results .table > a .position-title {
  width: 65%;
  font-size: 22px;
  font-weight: 600;
  line-height: 26px;
  color: #000000;
  margin-bottom: 10px;
}
.text-results .table > a .position-author {
  font-size: 16px;
  font-weight: 600;
  line-height: 22px;
  text-transform: uppercase;
  color: #666666;
}
.text-results .table > a .position-infos {
  font-size: 16px;
  font-weight: 600;
  color: #828282;
}
.text-results .table > a .position-infos span.year {
  margin-right: 8px;
}
.text-results .table > a .position-infos span.period {
  margin-left: 8px;
}
.text-results .table > a .position-highlight {
  font-family: "Libre Baskerville", serif;
  font-size: 16px;
  font-weight: 400;
  line-height: 28px;
  color: #5f5f5f;
  margin-top: 15px;
}
tr.row-details :deep(em),
.text-results .table > a :deep(em) {
  background-color: #ffec00;
  border-radius: 3px;
  font-style: normal;
  padding: 4px 5px;
}

@media screen and (max-width: 1040px) {
  .sliders {
    flex-direction: column;
    padding-bottom: 10px;
  }
  .slider-control {
    padding: 18px 24px;
    margin-bottom: 0;
  }
  .toggle-list-and-pagination {
    flex-direction: column;
    justify-content: flex-start;
  }
  .toggle-list-and-pagination > div:first-child {
    width: 100%;
    align-self: flex-start;
    display: flex !important;
    justify-content: space-between;
    margin-bottom: 20px;
  }
  .toggle-list-and-pagination > div:last-child {
    align-self: center;
  }
  .text-results .table > a {
    padding-top: 0;
  }
  .text-results .table > a .columns.mb-6 {
    margin: 10px 0;
  }
  .text-results .table > a > .columns > .column:first-child {
    display: none;
  }
  .text-results .table > a > .columns > .column:last-child,
  .text-results .table > a .position-title {
    width: 100%;
  }
}

@media screen and (max-width: 900px) {
  .title-tile {
    flex-direction: column !important;
    justify-content: flex-start;
    align-items: flex-start;
    gap: 20px;
  }
  .search-form-footer .control {
    flex-direction: column;
  }
  .search-form-footer .control label {
    margin-bottom: 5px;
  }
  .text-results .table > a .columns.mb-6 {
    flex-direction: column;
  }
}
@media screen and (max-width: 800px) {
  .tiles-section {
    padding-bottom: 40px;
  }
  .toggle-list-and-pagination > div {
    flex-direction: column;
    align-items: flex-start;
    gap: 30px;
  }
  .toggle-list-and-pagination > div:first-child > .is-inline-block {
    align-self: center;
    margin-bottom: 20px !important;
  }
  .toggle-list-and-pagination .sort-options > span {
    margin-left: 0;
  }
  .table,
  .table tr {
    width: 100%;
  }
  .table-container thead tr,
  .table-container tr.row-infos {
    display: flex;
    flex-wrap: wrap;
  }
  .table-container thead tr {
    justify-content: flex-start;
  }
  .table-container thead tr > th {
    flex: 25% 0 0;
  }
  .table-container thead tr > th:nth-child(2),
  .table-container thead tr > th:nth-child(4),
  .table-container thead tr > th:nth-child(7),
  .table-container thead tr > th:nth-child(8) {
    display: none;
  }
  .table-container thead tr > th:nth-child(5),
  .table-container thead tr > th:nth-child(6) {
    padding: 15px 20px 12px 0;
  }
  .table-container thead tr > th:nth-child(5) div.sortable,
  .table-container thead tr > th:nth-child(6) div.sortable {
    align-items: flex-end;
    justify-content: flex-start;
  }
  .table-container thead tr > th:nth-child(5) div.sortable abbr {
    padding-right: 12px;
  }
  .table-container tr.row-infos {
    border-top: #b9192f 1px dashed;
    padding: 10px 20px;
    position: relative;
  }
  .table-container tr.row-infos:last-child {
    padding-bottom: 20px;
    border-bottom: #ba0f29 solid 3px;
  }
  .table-container tr.row-details td {
    padding: 0;
  }
  .table-container tr.row-details ul {
    padding: 15px;
  }
  .text-results .table > a .position-highlight,
  tr.row-details li {
    font-size: 14px;
    line-height: 24px;
  }
  tr.row-infos > td {
    border: none !important;
    padding: 0;
  }
  tr.row-infos.is-selected > td::before {
    color: #fff !important;
  }
  tr.row-infos > td:nth-child(1) {
    /* Nom */
    order: 1;
    font-size: 18px;
    margin-right: 10px;
  }
  tr.row-infos > td:nth-child(2) {
    order: 2;
    font-size: 16px;
  }
  tr.row-infos > td:nth-child(3) {
    /* Promotion */
    order: 4;
    flex: 100% 0 0;
    padding-top: 10px;
    font-weight: 500;
    color: #000000;
  }
  tr.row-infos > td:nth-child(3)::before {
    content: "Promotion : ";
    color: #666666;
  }
  tr.row-infos > td:nth-child(4) {
    /* Titre */
    order: 3;
    flex: 100% 0 0;
    padding: 4px 50px 0 0;
  }
  tr.row-infos > td:nth-child(4) > a {
    font-weight: 600 !important;
    line-height: 22px;
  }
  tr.row-infos > td:nth-child(5) {
    order: 5;
    color: #000000;
  }
  tr.row-infos > td:nth-child(5)::before {
    content: "Période du sujet : de";
    margin: 0 5px 0 0;
    color: #666666;
  }
  tr.row-infos > td:nth-child(6) {
    order: 6;
    color: #000000;
  }
  tr.row-infos > td:nth-child(6)::before {
    content: "à";
    margin: 0 5px;
    color: #666666;
  }
  tr.row-infos > td:nth-child(7) {
    order: 7;
    position: absolute;
    top: 15px;
    right: 20px;
  }
  tr.row-infos > td:nth-child(8) {
    order: 8;
    position: absolute;
    bottom: 10px;
    right: 12px;
  }
}
@media screen and (max-width: 768px) {
  /* Reset: icon only */
  .search-reset {
    justify-content: center;
    width: var(--button-size);
    margin-left: 8px;
    padding: 0;
  }
  .search-reset-label {
    display: none;
  }
  /* The search type selector is cramped: drop its side padding */
  .search-type-trigger {
    padding: 0 8px 0 13px;
    gap: 4px;
  }

  /* ===================================================================
     Filter SIDEBAR
     =================================================================== */
  .facets-sidebar {
    position: fixed;
    top: 0;
    left: 0;
    flex: none;
    width: 85vw;
    max-width: 440px;
    height: 100dvh;
    max-height: 100dvh;
    z-index: 40;
    box-shadow: 2px 0 16px rgba(0, 0, 0, .25);
    overflow-y: auto;
  }

  .sticky-search-header{
    margin : 0;
    padding-left: 1px !important;
    padding-right: 1px !important;
  }

  .sidebar-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, .45);
    z-index: 39;
  }

  .sidebar-slide-enter-active,
  .sidebar-slide-leave-active {
    transition: transform .25s ease;
  }
  .sidebar-slide-enter-from,
  .sidebar-slide-leave-to {
    transform: translateX(-100%);
  }

  .backdrop-fade-enter-active,
  .backdrop-fade-leave-active {
    transition: opacity .2s ease;
  }
  .backdrop-fade-enter-from,
  .backdrop-fade-leave-to {
    opacity: 0;
  }
  /* No top padding: the panel's 10px on top are its sticky header's, so
     they stay while the panel scrolls (see SearchFacets) */
  .search-facets {
    padding: 0 24px 24px 24px;
  }
  /* The panel's scrollbar off its edge, so it can be seen: a transparent
     border around the thumb (the standard scrollbar-width would override
     these rules, hence auto) */
  .facets-sidebar {
    scrollbar-width: auto;
  }
  .facets-sidebar::-webkit-scrollbar {
    width: 14px;
  }
  .facets-sidebar::-webkit-scrollbar-track {
    background: transparent;
  }
  .facets-sidebar::-webkit-scrollbar-thumb {
    border: 4px solid transparent;
    border-radius: 7px;
    background: #a8a8a8 padding-box;
  }
}
@media screen and (max-width: 640px) {
  /* The header sticks below .top-tint rather than under it. Offset its
     `top`, not its padding: a padding would show before it sticks too, as
     white under the search bar. Same guard as the strip: elsewhere it does
     not exist and the offset would leave a transparent gap. */
  @supports (-webkit-text-size-adjust: none) and (font: -apple-system-body) and (-webkit-touch-callout: none) {
    .sticky-search-header {
      top: calc(6px + var(--search-bar-stuck-shift));
    }
  }

  .table thead th {
    padding-left: 10px;
  }
  .table-container thead tr > th:nth-child(6) {
    padding-right: 10px;
  }
  .table-container tr.row-infos {
    padding: 10px 40px 10px 10px;
  }
  tr.row-infos > td:nth-child(7) {
    right: 10px;
  }
  tr.row-infos > td:nth-child(8) {
    right: 0;
  }
}


/* Safari iOS zooms in when focusing a field whose font drops below 16px,
   and never zooms back out. Raise it, on iOS only. */
@supports (-webkit-text-size-adjust: none) and (font: -apple-system-body) and (-webkit-touch-callout: none) {
  .sliders input[type="number"].year {
    font-size: 16px;
  }
}


/* No collection banner on the search page: the band right under the
   navbar, laid out like the navbar search banner (full-width grey
   background, content over the navbar's content width) */
.collection-wrapper {
  --search-bar-offset: 22px;
}
.sticky-search-header.app-width-margin {
  width: 100%;
  max-width: none;
  margin: 0;
  padding-left: calc((100% - var(--default-content-width)) / 2) !important;
  padding-right: calc((100% - var(--default-content-width)) / 2) !important;
  background-color: #f0f0f0;
}
.sticky-search-header .search-form {
  border-radius: 0;
}
.sticky-search-header .search-form > .search-bar-row {
  padding-left: 0;
}
.sticky-search-header .search-submit,
.sticky-search-header .search-reset {
  margin-right: 0;
}
.sticky-search-header :deep(.active-filters) {
  padding-left: 0;
  padding-right: 0;
}
@media screen and (max-width: 1320px) {
  .sticky-search-header.app-width-margin {
    padding-left: 20px !important;
    padding-right: 20px !important;
  }
}
/* On tablets and phones the stuck band keeps its space above the bar: it
   sticks at the viewport top, not above it */
@media screen and (max-width: 1024px) {
  .collection-wrapper {
    --search-bar-stuck-shift: 0px;
  }
}
@media screen and (max-width: 768px) {
  .collection-wrapper {
    --search-bar-offset: 12px;
  }
  .sticky-search-header.app-width-margin {
    padding-left: 12px !important;
    padding-right: 12px !important;
  }
}
/* The switch in the label, before the text, its centre over the "Filtres"
   button's icon under the bar (13px in) */
.search-type-label {
  display: flex;
  align-items: center;
  /* the text from the "Filtres" word's left edge */
  gap: 9px;
}
/* A capital at the start (the names stay lowercase in the titles) */
.search-type-text {
  display: inline-block;

  &::first-letter {
    text-transform: uppercase;
  }
}
/* From 769px, the search type switch as wide as the "Filtres" button with its
   counter right under the bar, the switch over the button's icon, the text
   over its word. Below, the layout changes. */
@media screen and (min-width: 769px) {
  /* the placeholder (and the query) from the separator of the active
     filters under the bar: the "Filtres" button's right edge + 13px, the
     6px caret, 13px */
  .search-form .input {
    padding-left: 32px;
  }
  .search-type-trigger {
    justify-content: flex-start;
    box-sizing: border-box;
    /* the "Filtres" button with a one-digit counter, minus the bar's border */
    width: 124px;
    padding-left: 13px;
    padding-right: 0;
  }
}
/* Very narrow screens: "texte" for "plein texte", and less room around
   the clear cross */
.search-type-short {
  display: none;
}
@media screen and (max-width: 480px) {
  .search-type-long {
    display: none;
  }
  .search-type-short {
    display: inline;
  }
  .search-clear {
    right: 4px;
  }
  .search-form .input,
  .search-form .input.input-error,
  .search-form .input.input-error:focus {
    padding-right: 30px;
  }
}
/* The bar's text at 16px on every screen */
.search-form .input,
.search-type-trigger {
  font-size: 16px;
}
/* Narrow screens: 8px on the sides of the search type and of the query, the clear cross 8px from the right */
@media screen and (max-width: 640px) {
  .search-type-trigger {
    padding-left: 8px;
  }
  .search-type-label {
    gap: 8px;
  }
  .search-clear {
    right: 8px;
  }
  .search-form .input,
  .search-form .input.input-error,
  .search-form .input.input-error:focus {
    padding-left: 8px;
    padding-right: 38px;
  }
}
</style>