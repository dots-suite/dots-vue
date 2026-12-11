import { facetIdOf } from '@/composables/facet-keys'

const MAX_PAGE_SIZE = 200
const PAGE_SIZE = Math.min(
  Math.max(Number(import.meta.env.VITE_APP_SEARCH_RESULT_PER_PAGE) || 25, 1),
  MAX_PAGE_SIZE
)

function createEmptySearchState() {

  return {
    loading: false,

    term: '',
    filters: {},
    ranges: {},
    sorts: '',
    pageNum: 1,
    pageSize: PAGE_SIZE,

    result: [],
    bucketCount: null,
    // below true / false after search is executed, null when unknown or when search not scoped by a collection (irrelevant)
    collectionIndexed: null,
    afterKey: null,
    afterKeys: [
      null // page 1
    ],
    highlightPatterns: [],

    // FACETS
    openedFacets: [],
    facets: {
      available: {},
      selected: {}
    },
    // Bounds of the temporal facets over the whole perimeter (collection,
    // level), whatever the term, facets and dates: the rail of the sliders
    initialTemporal: [],
    // URL of the unfiltered search those bounds come from
    temporalBaselineUrl: null,
    temporal: [],

    // Ids of the temporal facets that are explicitly disabled
    // (searchConfig.temporalFacets, entries with "enabled": false). Sent to
    // the API so it skips their aggregations. Empty => no restriction.
    // Exclusion semantics, aligned with visibleTemporal: a facet missing
    // from the config is still displayed, using the default label provided
    // by the backend.
    excludedTemporalFacets: [],

    // Ids of the metadata facets that are explicitly disabled
    // (searchConfig.facets, entries with "enabled": false). Sent to the API
    // so it skips their aggregations. Empty => no restriction.
    // Exclusion semantics, aligned with visibleFacets: a facet missing from
    // the config is still displayed.
    excludedFacets: [],

    noHighlight: false,

    // Fragment search restrictions ({ citeTypes, levels }), null for a resource search
    fragmentScope: null,
    // Sort of a search without term while the reader has not chosen one (searchConfig.defaultSort)
    defaultSort: '',
    // Page of the results on display, and the message of a search that failed
    loadedPage: 1,
    error: null,

    // Search type, null until set from searchConfig.searchType.default
    isFulltextSearch: null,
    // searchConfig.searchType of the searched collection: prefix of each search type
    searchTypeConfig: null,
    isResultTableMode: true,

    collectionId: null,

    lastUpdated: 0
  }
}

function ensureProject(state, projectId) {
  if (!projectId) return null

  if (!state.byProject[projectId]) {
    state.byProject = {
      ...state.byProject,
      [projectId]: createEmptySearchState()
    }
  }

  return state.byProject[projectId]
}

function getProject(state) {
  if (!state.activeProjectId) return null
  return ensureProject(state, state.activeProjectId)
}

function invalidatePagination(s) {
  if (!s) return

  s.pageNum = 1
  s.afterKey = null
  s.afterKeys = [
    null // page 1
  ]
}

// Memorised temporal bounds widened to those of a new answer: each facet keeps
// the lowest min and the highest max seen in the session, with their ISO date.
// A facet seen for the first time is added as it comes.
export function widenTemporalBounds(memorised, temporal) {
  const widened = (Array.isArray(memorised) ? memorised : []).map(facet => ({ ...facet }))
  const byKey = new Map(widened.map(facet => [facet.key, facet]))

  // The API answers {} instead of [] when there is no temporal facet
  for (const facet of Array.isArray(temporal) ? temporal : []) {
    const known = byKey.get(facet.key)

    if (!known) {
      const copy = JSON.parse(JSON.stringify(facet))
      widened.push(copy)
      byKey.set(copy.key, copy)
      continue
    }

    if (Number.isFinite(facet.min) && (!Number.isFinite(known.min) || facet.min < known.min)) {
      known.min = facet.min
      known.min_iso = facet.min_iso
    }
    if (Number.isFinite(facet.max) && (!Number.isFinite(known.max) || facet.max > known.max)) {
      known.max = facet.max
      known.max_iso = facet.max_iso
    }
  }

  return widened
}

export default {
  namespaced: true,

  state: {
    activeProjectId: null,
    activeCollectionId: null,
    byProject: {},
    snapshots: {},
    snapshotIndex: {},
    // Value of the toggle (searchConfig.facetToggle) chosen last in each collection, a search run or not
    toggleValueIds: {}
  },


  mutations: {
    setSearchProject(state, projectId) {
      state.activeProjectId = projectId
      ensureProject(state, projectId)
    },

    setToggleValueId(state, { collectionId, valueId }) {
      state.toggleValueIds = { ...state.toggleValueIds, [collectionId]: valueId }
    },

    setSearchActiveCollection(state, id) {
      const s = getProject(state)

      if (s) {
        s.activeCollectionId = id
        invalidatePagination(s)
      }
    },

    setSearchCollectionId(state, v) {
      const s = getProject(state)

      if (!s || s.collectionId === v) return

      s.collectionId = v
      invalidatePagination(s)
    },

    // The results on display stay: the pagination goes back to their page
    setSearchError(state, message) {
      const s = getProject(state)
      if (!s) return
      s.error = message
      s.pageNum = s.loadedPage || 1
    },

    setSearchLoading(state, v) {
      const s = getProject(state)
      if (s) s.loading = v
    },

    setNoHighlight(state, v) {
      const s = getProject(state)

      if (!s || s.noHighlight === v) return

      s.noHighlight = v
      invalidatePagination(s)
    },

    setSearchTerm(state, v) {
      const s = getProject(state)

      if (!s || s.term === v) return

      s.term = v
      invalidatePagination(s)
    },

    setFacetOpened(state, facetId) {
      const s = getProject(state)
      if (!s) return

      if (!s.openedFacets.includes(facetId)) {
        s.openedFacets.push(facetId)
      }
    },

    setFacetClosed(state, facetId) {
      const s = getProject(state)
      if (!s) return

      s.openedFacets =
        s.openedFacets.filter(id => id !== facetId)
    },

    // Facet keys "id###label" are one value per id: the API filters on the id
    setFacet(state, { facetType, value }) {
      const s = getProject(state)
      if (!s) return

      if (!s.facets.selected[facetType]) {
        s.facets.selected[facetType] = []
      }

      if (!s.facets.selected[facetType].some(v => facetIdOf(v) === facetIdOf(value))) {
        s.facets.selected[facetType].push(value)
        invalidatePagination(s)
      }
    },

    removeFacet(state, { facetType, facetKey }) {
      const s = getProject(state)
      if (!s || !s.facets.selected[facetType]) return

      const oldLength = s.facets.selected[facetType].length

      s.facets.selected[facetType] =
        s.facets.selected[facetType].filter(v => facetIdOf(v) !== facetIdOf(facetKey))

      if (s.facets.selected[facetType].length === 0) {
        delete s.facets.selected[facetType]
      }

      if (s.facets.selected[facetType]?.length !== oldLength) {
        invalidatePagination(s)
      }
    },

    removeFacetType(state, facetType) {
      const s = getProject(state)
      if (!s || !s.facets.selected[facetType]) return

      delete s.facets.selected[facetType]

      invalidatePagination(s)
    },

    clearFacets(state) {
      const s = getProject(state)
      if (!s) return

      s.facets.selected = {}
      invalidatePagination(s)
    },

    setCollectionFacet(state, v) {
      const s = getProject(state)

      if (!s) return

      s.facets = v
      invalidatePagination(s)
    },

    setSearchFilter(state, { key, value }) {
      const s = getProject(state)
      if (!s) return

      if (!s.filters) s.filters = {}

      if (!value || value === '') {
        delete s.filters[key]
      } else {
        s.filters[key] = value
      }
      invalidatePagination(s)
    },

    setSearchRange(state, { key, value }) {
      const s = getProject(state)

      if (!s)
        return

      if (
        value == null ||
        (typeof value === 'object' && Object.keys(value).length === 0)
      ) {
        delete s.ranges[key]
        invalidatePagination(s)
        return
      }

      s.ranges[key] = value
      invalidatePagination(s)
    },

    removeSearchRange(state, key) {
      const s = getProject(state)
      if (!s) return

      delete s.ranges[key]

      invalidatePagination(s)
    },

    setSearchExcludedTemporalFacets(state, v) {
      const s = getProject(state)
      if (!s) return

      const next = Array.isArray(v) ? v : []

      const current = s.excludedTemporalFacets || []

      // Order-insensitive comparison: only the composition matters
      const isSame =
        current.length === next.length &&
        [...current].sort().join(',') === [...next].sort().join(',')

      if (isSame) return

      s.excludedTemporalFacets = next

      // The set of facets returned by the API changes: the memorised
      // initial bounds describe the previous set, so invalidate them.
      s.initialTemporal = []
      s.temporalBaselineUrl = null
      s.temporal = []
    },

    setSearchExcludedFacets(state, v) {
      const s = getProject(state)
      if (!s) return

      const next = Array.isArray(v) ? v : []

      const current = s.excludedFacets || []

      const isSame =
        current.length === next.length &&
        [...current].sort().join(',') === [...next].sort().join(',')

      if (isSame) return

      s.excludedFacets = next

      // The set of facets returned by the API changes: drop the cached
      // values describing the previous set.
      s.facets.available = {}

      // A facet that is now excluded must no longer filter the search:
      // otherwise its selection would stay active but invisible.
      next.forEach(id => {
        delete s.facets.selected[id]
      })

      invalidatePagination(s)
    },

    setSearchTypeConfig(state, v) {
      const s = getProject(state)
      const next = v || null

      if (!s || JSON.stringify(s.searchTypeConfig) === JSON.stringify(next)) return

      s.searchTypeConfig = next
      invalidatePagination(s)
    },

    // Facets, dates and sorts differ between resources and fragments: only
    // the perimeter (collections, resources) survives a change of level
    setSearchFragmentScope(state, v) {
      const s = getProject(state)
      const next = v || null

      if (!s || JSON.stringify(s.fragmentScope) === JSON.stringify(next)) return

      s.fragmentScope = next

      s.facets.selected = Object.fromEntries(
        Object.entries(s.facets.selected)
          .filter(([facetType]) => facetType === 'collections' || facetType === 'resources')
      )
      s.facets.available = {}
      s.ranges = {}
      s.temporal = []
      s.initialTemporal = []
      s.temporalBaselineUrl = null
      s.sorts = ''
      s.result = []

      invalidatePagination(s)
    },

    setSearchDefaultSort(state, v) {
      const s = getProject(state)

      if (!s || s.defaultSort === (v || '')) return

      s.defaultSort = v || ''
      invalidatePagination(s)
    },

    setSearchSorts(state, v) {
      const s = getProject(state)

      if (!s || s.sorts === v) return

      s.sorts = v
      invalidatePagination(s)
    },

    setSearchPage(state, v) {
      const s = getProject(state)
      if (!s) return
      s.pageNum = Math.max(1, Number(v) || 1)
    },

    setSearchIsFulltextSearch(state, v) {
      const s = getProject(state)

      if (!s || s.isFulltextSearch === v) return

      s.isFulltextSearch = v
      invalidatePagination(s)
    },

    setSearchResult(state, payload) {
      const s = getProject(state)
      if (!s) return

      s.result = payload.data || []
      s.loadedPage = s.pageNum
      s.error = null
      s.totalCount = payload.total_count || 0
      s.bucketCount = payload.bucket_count || null
      // below `?? null` instead of `|| null`: false has a meaning in this case
      s.collectionIndexed = payload.collection_indexed ?? null
      s.afterKey = payload.after_key || null

      if (payload.after_key) {
        s.afterKeys[s.pageNum] = payload.after_key
      }

      s.highlightPatterns = payload.highlight_patterns || []
      s.temporal = payload.temporal || []

      // The bounds come from the unfiltered search of the perimeter
      // (setSearchTemporalBaseline); until it answers, or if it fails, they
      // are those of the answers seen so far, only ever widened
      if (Array.isArray(payload.temporal)) {
        s.initialTemporal = widenTemporalBounds(s.initialTemporal, payload.temporal)
      }

      const available = payload.facets || {}

      // Initialiser les sélections des nouvelles facettes
      Object.keys(available).forEach(facetType => {
        if (!s.facets.selected[facetType]) {
          s.facets.selected[facetType] = []
        }
      })

      s.facets.available = available

      s.lastUpdated = Date.now()
    },

    // Bounds of the unfiltered search of the perimeter: they replace the
    // memorised ones, still widened to the current results in case the
    // index changed between the two answers
    setSearchTemporalBaseline(state, { url, temporal }) {
      const s = getProject(state)
      if (!s) return

      s.temporalBaselineUrl = url
      s.initialTemporal = widenTemporalBounds(
        widenTemporalBounds([], Array.isArray(temporal) ? temporal : []),
        s.temporal
      )
    },

    resetSearch(state, projectId) {
      state.byProject[projectId] = createEmptySearchState()
    },

    saveSearchSnapshot(state) {
      const pid = state.activeProjectId
      if (!pid) return

      const current = state.byProject[pid]

      if (!state.snapshots[pid]) {
        state.snapshots[pid] = []
        state.snapshotIndex[pid] = -1
      }

      state.snapshots[pid] =
        state.snapshots[pid].slice(0, state.snapshotIndex[pid] + 1)

      state.snapshots[pid].push(JSON.parse(JSON.stringify(current)))
      state.snapshotIndex[pid]++
    },

    restoreSearchSnapshot(state, dir) {
      const pid = state.activeProjectId
      if (!pid) return

      const history = state.snapshots[pid]
      if (!history) return

      let idx = state.snapshotIndex[pid]

      if (dir === 'back') idx--
      if (dir === 'forward') idx++

      if (idx < 0 || idx >= history.length) return

      state.snapshotIndex[pid] = idx
      state.byProject[pid] = JSON.parse(JSON.stringify(history[idx]))
    }
  }
}