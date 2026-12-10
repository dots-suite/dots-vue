import { computed, onBeforeUnmount, ref, unref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getPassageChildrenFromApi } from '@/api/document'
import {
  addSearchTypePrefix,
  getInvalidQueryMessage,
  getPassageRoute,
  getSearchTypeAutocomplete,
  isGroupedFragmentSearch,
  isTitlePrefixSearch
} from '@/composables/search-page'

const _baseApiURL = import.meta.env.VITE_APP_ELASTICSEARCH_URL

// Wait after the last keystroke before asking the API
const DEBOUNCE_MS = 200

// Children of the passages already asked for, shared by the search bars: resource::passage -> promise
const childrenCache = new Map()

const getPassageChildren = (resourceId, passageId) => {
  const key = `${resourceId}::${passageId}`
  if (!childrenCache.has(key)) {
    const promise = getPassageChildrenFromApi(resourceId, passageId)
    // A failure is asked again on the next display
    promise.catch(() => childrenCache.delete(key))
    childrenCache.set(key, promise)
  }
  return childrenCache.get(key)
}

/**
 * Autocomplete of a search bar: the first matches of the term being typed,
 * in a list under the bar, when the search type declares it in its settings
 * (searchConfig.searchType.options.<type>.autocomplete). Choosing one opens
 * the document on it.
 *
 * Same request as the search page (prefix of the search type, collection,
 * passage scope of searchConfig.target and include), its first page (size
 * setting), without highlight. A title prefix search (search-page.js) lists
 * the passages read (editByCiteType) whose title or a child's starts with the
 * term, in corpus order, each with its matching children unfolded.
 *
 * With the children setting, the passages of the list are asked for their
 * children in the DTS navigation: those that have some get a caret that
 * unfolds them under the match, the first ones then a link to the match.
 *
 * @param {object} options refs or values
 * - term: the bar's text
 * - searchType: 'notice' or 'fulltext'
 * - searchConfig: searchConfig of the searched collection
 * - collectionId: the searched collection
 * - collectionsConf: settings of all collections (reading settings of the hits)
 * - isDocProjectIdIncluded: document routes carry the project id
 * - facets: facet filter of the matches, { facetType: [keys] } (the toggle's)
 * - onChoose: called with the chosen item, before the document opens (the
 *   search page records the term as a search, for the way back)
 */
export default function useSearchAutocomplete ({
  term,
  searchType,
  searchConfig,
  collectionId,
  collectionsConf,
  isDocProjectIdIncluded,
  facets,
  onChoose
}) {
  const router = useRouter()

  // The matches, each with its children once known
  const matches = ref([])
  // Ids of the unfolded matches
  const expanded = ref(new Set())
  // Index of the item chosen with the arrow keys, -1 for none
  const activeIndex = ref(-1)
  // The reader closed the list (Escape, a choice): it opens again on the next keystroke
  const dismissed = ref(false)

  const searchTypeConfig = computed(() => unref(searchConfig)?.searchType || {})
  const settings = computed(() => getSearchTypeAutocomplete(searchTypeConfig.value, unref(searchType)))

  // The term, when it is long enough and valid for the search type
  const query = computed(() => {
    const raw = (unref(term) || '').trim()
    if (!settings.value || raw.length < settings.value.minTermLength) return ''
    if (getInvalidQueryMessage(raw, unref(searchType), searchTypeConfig.value)) return ''
    return raw
  })

  /**
   * Rows of the list, in display order: the matches, each followed by its
   * unfolded children and, when they are cut, a row for the others. A match
   * listed for its matching children only shows these.
   * { id, label, route, kind: 'match' | 'child' | 'more', matchId, expandable, expanded }
   */
  const items = computed(() => {
    const limit = settings.value?.children || 0
    return matches.value.flatMap(match => {
      const children = match.children || []
      const isExpanded = expanded.value.has(match.id)
      const shown = (match.matchingChildren || children).slice(0, limit)
      const row = { ...match, kind: 'match', matchId: match.id, expandable: shown.length > 0, expanded: isExpanded }
      if (!isExpanded) return [row]
      const others = Math.max(children.length, match.matchingChildren?.length || 0) - shown.length
      const label = match.matchingChildren ? `… tout voir dans ${match.label}` : `… et ${others} autres`
      const more = others > 0
        ? [{ id: `${match.id}::more`, label, route: match.route, kind: 'more', matchId: match.id }]
        : []
      return [row, ...shown.map(child => ({ ...child, kind: 'child', matchId: match.id })), ...more]
    })
  })

  const isOpen = computed(() => !dismissed.value && !!query.value && items.value.length > 0)

  // Reading settings of the searched collection: the passages read, under which a title prefix search groups
  const editByCiteType = computed(() =>
    (unref(collectionsConf) || []).find(c => c.collectionId === unref(collectionId))?.tableOfContentsSettings?.editByCiteType || []
  )
  const isTitlePrefix = computed(() =>
    isTitlePrefixSearch(searchTypeConfig.value, unref(searchType), unref(searchConfig)?.target === 'fragment')
  )

  const buildUrl = (raw) => {
    const conf = unref(searchConfig) || {}
    const termValue = isTitlePrefix.value ? raw : addSearchTypePrefix(raw, searchTypeConfig.value, unref(searchType))
    const scope = conf.target === 'fragment'
      ? '&scope=fragment' +
        (conf.include?.citeTypes?.length ? `&citeType=${conf.include.citeTypes.map(encodeURIComponent).join(',')}` : '') +
        (conf.include?.levels?.length ? `&level=${conf.include.levels.join(',')}` : '')
      : ''
    const isGrouped = conf.target === 'fragment' && isGroupedFragmentSearch(conf.include?.citeTypes, editByCiteType.value)
    const prefix = (isTitlePrefix.value ? '&prefix' : '') +
      (isGrouped ? `&editByCiteType=${editByCiteType.value.map(encodeURIComponent).join(',')}` : '')
    const sort = conf.defaultSort ? `&sort=${encodeURIComponent(conf.defaultSort)}` : ''
    const collection = unref(collectionId) ? `&collectionId=${encodeURIComponent(unref(collectionId))}` : ''
    const facetFilter = Object.keys(unref(facets) || {}).length ? `&facets=${encodeURIComponent(JSON.stringify(unref(facets)))}` : ''
    return `${_baseApiURL}/search?query=${encodeURIComponent(termValue)}&page[number]=1&page[size]=${settings.value.size}&no-highlight${sort}${collection}${facetFilter}${scope}${prefix}`
  }

  // Route of a hit: a passage (fragment search) or a whole document
  const routeOf = (hit) => {
    const pathIds = hit.path_ids || []
    // path_ids: [root, sub-collections…, resource]
    const resCollId = pathIds.length > 2 ? pathIds[pathIds.length - 2] : pathIds[0]
    const confs = unref(collectionsConf) || []
    const tocSettings = confs.find(c => c.collectionId === resCollId)?.tableOfContentsSettings ??
      confs.find(c => c.collectionId === unref(collectionId))?.tableOfContentsSettings
    const resourceId = hit.resource_id || hit.identifier
    if (!resourceId) return null
    return getPassageRoute({
      resourceId,
      hit: {
        passageId: hit.passage_id || '__DOCUMENT__',
        citeType: hit.citeType,
        level: hit.level,
        ancestors: hit.ancestors || []
      },
      tocSettings,
      collId: unref(collectionId),
      isDocProjectIdIncluded: unref(isDocProjectIdIncluded)
    })
  }

  let timer = null
  let controller = null
  // Request of the items shown
  let fetchedUrl = ''

  const cancel = () => {
    clearTimeout(timer)
    controller?.abort()
    controller = null
  }

  const matchOf = (hit) => ({
    id: `${hit.resource_id || hit.identifier}::${hit.passage_id || ''}`,
    label: hit.title || hit.resource_title || hit.resource_id,
    route: routeOf(hit),
    hit,
    children: null,
    matchingChildren: null
  })

  // A passage read and its matching children (a bucket of a title prefix search)
  const groupOf = (bucket) => {
    const match = matchOf(bucket)
    const matchingChildren = (bucket.hits || [])
      .map(child => ({ id: `${match.id}>${child.passage_id}`, label: child.title || child.passage_id, route: routeOf(child) }))
      .filter(child => child.route)
    return { ...match, matchingChildren: matchingChildren.length ? matchingChildren : null }
  }

  // Request of the term: a new one with another search type or facet filter too
  const requestUrl = computed(() => query.value ? buildUrl(query.value) : '')

  const fetchItems = async (url) => {
    controller = new AbortController()
    const { signal } = controller
    try {
      const response = await fetch(url, { mode: 'cors', signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      // A later keystroke asked again: its answer wins
      if (signal.aborted) return
      fetchedUrl = url
      matches.value = (Array.isArray(data.buckets) ? data.buckets.map(groupOf) : (data.data || []).map(matchOf))
        .filter(match => match.route)
      expanded.value = new Set(matches.value.filter(match => match.matchingChildren).map(match => match.id))
      activeIndex.value = -1
      fetchChildren(matches.value)
    } catch (error) {
      if (error.name !== 'AbortError') {
        fetchedUrl = ''
        matches.value = []
      }
    }
  }

  // A child: its match and the match's ancestors are its own ancestors
  const childOf = (match, member) => {
    const { hit } = match
    const childHit = {
      resource_id: hit.resource_id,
      path_ids: hit.path_ids,
      passage_id: member.identifier,
      citeType: member.citeType,
      level: member.level,
      ancestors: [
        ...(hit.ancestors || []),
        { id: hit.passage_id, level: hit.level, citeType: hit.citeType, title: hit.title }
      ]
    }
    return {
      // Under its match: a child also listed as a match keeps a distinct key
      id: `${match.id}>${member.identifier}`,
      label: member.dublinCore?.title || member.extensions?.name || member.identifier,
      route: routeOf(childHit)
    }
  }

  // Children of the passages of the list, asked together; a match without any keeps no caret
  const fetchChildren = (list) => {
    if (!settings.value?.children) return
    list
      .filter(match => match.hit.resource_id && match.hit.passage_id && match.hit.passage_id !== '__DOCUMENT__')
      .forEach(async (match) => {
        let members = []
        try {
          members = await getPassageChildren(match.hit.resource_id, match.hit.passage_id)
        } catch {
          return
        }
        // The list may have changed meanwhile: only its own matches take children
        if (!matches.value.includes(match)) return
        match.children = members.map(member => childOf(match, member)).filter(child => child.route)
      })
  }

  // The chosen row stays chosen across a fold, or moves to its match when it disappears
  const keepActive = (change) => {
    const active = items.value[activeIndex.value]
    change()
    if (!active) return
    const index = items.value.findIndex(row => row.id === active.id)
    activeIndex.value = index >= 0 ? index : items.value.findIndex(row => row.id === active.matchId)
  }

  // Unfolds or folds the children of a row's match
  const toggle = (item) => {
    if (!item) return
    const isExpanded = expanded.value.has(item.matchId)
    if (!isExpanded && !item.expandable) return
    keepActive(() => {
      const next = new Set(expanded.value)
      isExpanded ? next.delete(item.matchId) : next.add(item.matchId)
      expanded.value = next
    })
  }

  watch(requestUrl, (url) => {
    cancel()
    dismissed.value = false
    if (!url) {
      fetchedUrl = ''
      matches.value = []
      activeIndex.value = -1
      return
    }
    timer = setTimeout(() => fetchItems(url), DEBOUNCE_MS)
  })

  onBeforeUnmount(cancel)

  const close = () => {
    dismissed.value = true
    activeIndex.value = -1
  }

  // A click in the bar opens the list again for a term long enough: the
  // items already there, or asked for when the term has none yet (a term
  // found in the bar on the way back to the search page)
  const open = () => {
    dismissed.value = false
    if (!requestUrl.value || fetchedUrl === requestUrl.value) return
    cancel()
    fetchItems(requestUrl.value)
  }

  const choose = (item) => {
    if (!item?.route) return
    close()
    onChoose?.(item)
    router.push(item.route)
  }

  /**
   * Keyboard of the bar's input, before its own Enter: arrows move in the
   * list, right and left unfold and fold the chosen match's children, Enter
   * opens the chosen item, Escape closes the list.
   * Returns true when the key was for the list.
   */
  const onKeydown = (event) => {
    if (!isOpen.value || event.isComposing) return false
    const count = items.value.length
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        activeIndex.value = (activeIndex.value + 1) % count
        return true
      case 'ArrowUp':
        event.preventDefault()
        activeIndex.value = activeIndex.value <= 0 ? count - 1 : activeIndex.value - 1
        return true
      case 'ArrowRight':
      case 'ArrowLeft': {
        // Without a chosen row, the arrows move in the input
        const item = items.value[activeIndex.value]
        if (!item) return false
        const unfold = event.key === 'ArrowRight'
        if (unfold === expanded.value.has(item.matchId)) return false
        if (unfold && !item.expandable) return false
        event.preventDefault()
        toggle(item)
        return true
      }
      case 'Enter':
        if (activeIndex.value < 0) return false
        event.preventDefault()
        choose(items.value[activeIndex.value])
        return true
      case 'Escape':
        event.preventDefault()
        event.stopPropagation()
        close()
        return true
      default:
        return false
    }
  }

  return {
    items,
    activeIndex,
    isOpen,
    open,
    close,
    choose,
    toggle,
    onKeydown
  }
}
