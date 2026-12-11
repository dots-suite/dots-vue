import { facetIdOf } from '@/composables/facet-keys'
import { mergedResourceIds } from '@/composables/merged-resources'

const isDocProjectIdIncluded = `${import.meta.env.VITE_APP_DOCUMENT_ROUTE_INCLUDE_PROJECT_ID}`.toLowerCase() === 'true'

// The settings files as the router and CustomPageLoader read them: a custom
// page only opens when the file named after the collection declares it
const collectionConfigs = Object.fromEntries(
  Object.entries(import.meta.glob('confs/*.conf.json', { eager: true })).map(([path, mod]) => [
    path.split('/').pop().toLowerCase().replace('.conf.json', ''),
    mod.default ?? mod
  ])
)

// A 'search' custom route whose component CustomPageLoader can load
export const isSearchRoute = (r) => r?.path?.toLowerCase() === 'search' && r.compName === 'SearchPage'

/**
 * Route to the search page of the first collection, among `collectionIds`,
 * that declares one, or null. Custom pages only resolve with the project id
 * in routes.
 */
export function getSearchRoute (collectionIds) {
  if (!isDocProjectIdIncluded) return null

  for (const collId of collectionIds) {
    if (!collId) continue
    const route = collectionConfigs[collId.toLowerCase()]?.customRoutes?.find(isSearchRoute)
    if (route) {
      return { name: 'CustomPage', params: { collId, customPage: route.path } }
    }
  }
  return null
}

// Collection home showing the search form instead of its list (homePageSettings.listSection.displayMode
// "search"): the navbar's magnifier is left out there
export const isSearchHomeOf = (collectionConfig) =>
  collectionConfig?.homePageSettings?.listSection?.displayMode === 'search'

// Ids a value of the toggle (searchConfig.facetToggle) filters on: a collection with mergedResources stands for them
const toggleIdsOf = (conf, collectionConfig, id) => {
  const merged = mergedResourceIds(collectionConfig)
  return conf.key === 'resources' && id === collectionConfig?.collectionId && merged.length ? merged : [id]
}

// Id of the toggle's value chosen last (chosenId), else selected among `selected` (facets.selected of a search),
// else of its first value; null without a toggle
export function getToggleValueId (searchConfig, collectionConfig, selected = {}, chosenId = null) {
  const conf = searchConfig?.facetToggle
  if (!conf?.key || conf.values?.length !== 2) return null
  if (conf.values.some(v => v.id === chosenId)) return chosenId
  const selectedIds = (selected[conf.key] || []).map(facetIdOf)
  const value = conf.values.find(v => toggleIdsOf(conf, collectionConfig, v.id).some(id => selectedIds.includes(id)))
  return (value || conf.values[0]).id
}

// Facet filter of a value of the toggle, {} without one
export function getToggleFacets (searchConfig, collectionConfig, valueId) {
  const conf = searchConfig?.facetToggle
  if (!conf?.key || valueId == null) return {}
  return { [conf.key]: toggleIdsOf(conf, collectionConfig, valueId).map(id => `${id}###${id}`) }
}

// Placeholder of a search bar: the one of the toggle's value, its label on a narrow screen, else
// "Rechercher dans <collection>"
export function getSearchPlaceholder (searchConfig, valueId, collectionName, isNarrow = false) {
  const value = searchConfig?.facetToggle?.values?.find(v => v.id === valueId)
  if (value?.placeholder) return isNarrow ? value.label : value.placeholder
  return collectionName ? `Rechercher dans ${collectionName}` : 'Rechercher'
}

// Screens where the search bars shorten their texts
export const NARROW_SEARCH_BAR_QUERY = '(max-width: 480px)'

// Settings of a search type (searchConfig.searchType.options.<type>), with
// the defaults of the settings when a collection has none
const DEFAULT_SEARCH_TYPE_OPTION = { labels: {}, prefix: false, minTermLength: 3 }
export const SEARCH_TYPES = ['notice', 'fulltext']
export function getSearchTypeOption (searchTypeConfig, searchType) {
  const option = searchTypeConfig?.options?.[searchType] || {}
  return { ...DEFAULT_SEARCH_TYPE_OPTION, ...option, labels: { ...option.labels } }
}

// A display setting of searchConfig (countLabel, childrenCountLabel, columns): the search
// type's own (searchType.options.<type>) when it has one, else the searchConfig one
export const getSearchTypeSetting = (searchConfig, searchType, key) =>
  searchConfig?.searchType?.options?.[searchType]?.[key] ?? searchConfig?.[key]

// Search type of a reader who has not chosen one yet
export const getDefaultSearchType = (searchTypeConfig) =>
  SEARCH_TYPES.includes(searchTypeConfig?.default) ? searchTypeConfig.default : 'fulltext'

// Labels of the search type switch, long and short, in the order of SEARCH_TYPES
export const getSearchTypeOptions = (searchTypeConfig) => SEARCH_TYPES.map(value => {
  const { labels } = getSearchTypeOption(searchTypeConfig, value)
  return { value, text: labels.long || value, short: labels.short || labels.long || value }
})

// Search type with a prefix setting: a wildcard after the last word when it
// is bare (no quotes, operator or wildcard of the reader), "abba" -> "abba*"
export function addSearchTypePrefix (term, searchTypeConfig, searchType) {
  const raw = (term || '').trim()
  if (!raw || !getSearchTypeOption(searchTypeConfig, searchType).prefix) return raw
  if ((raw.match(/"/g) || []).length % 2) return raw
  const last = raw.split(/\s+/).pop()
  if (/^(AND|OR|NOT)$/.test(last) || !/[\p{L}\p{N}]$/u.test(last)) return raw
  return `${raw}*`
}

// Notice search of fragments with a prefix setting: the API reads the term as
// the start of the fragments' title, taken literally (its prefix parameter),
// rather than as a query completed with "*"
export const isTitlePrefixSearch = (searchTypeConfig, searchType, isFragmentScope) =>
  !!isFragmentScope && searchType === 'notice' && !!getSearchTypeOption(searchTypeConfig, searchType).prefix

// A fragment search including both passages read (editByCiteType) and types read inside them
// (Ducange: entry and sous-vedette) lists the passages read, each with its found children
export const isGroupedFragmentSearch = (citeTypes, editByCiteType) =>
  !!citeTypes?.some(citeType => editByCiteType?.includes(citeType)) &&
  !!citeTypes?.some(citeType => !editByCiteType?.includes(citeType))

// Why a query cannot be searched, or '' when it can. Shared by the search
// page bar and the navbar's search banner.
// - "field:" syntax is not supported in full text
// - blocked when every unit is shorter than the minTermLength of the search
//   type (3 by default), or when nothing is left but operators: such queries
//   match almost everything and cost a lot. A quoted phrase is one unit.
export function getInvalidQueryMessage (term, searchType, searchTypeConfig) {
  const raw = (term || '').trim()
  if (!raw) return ''

  if (searchType === 'fulltext' && /[a-zA-Z0-9_.-]+:/.test(raw)) {
    return 'Recherches "field: " non supportées en plein texte'
  }

  const units = []
  const bare = raw.replace(/"([^"]*)"/g, (match, phrase) => {
    units.push(phrase.trim())
    return ' '
  })
  units.push(
    ...bare
      .replace(/[*?~^()+\-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
  )
  const minTermLength = Math.max(1, Number(getSearchTypeOption(searchTypeConfig, searchType).minTermLength) || 1)
  // No unit left means operators only ("*", "**"): nothing to search on.
  if (units.length === 0 || units.every(u => u.length < minTermLength)) {
    return minTermLength > 1 ? `Saisissez au moins ${minTermLength} caractères` : 'Saisissez au moins 1 caractère'
  }
  return ''
}

/**
 * Route of a search hit at passage level, with the reading settings
 * (tableOfContentsSettings) of the passage's own collection: the document,
 * opened on the edited unit holding the passage (refId), the passage itself
 * as hash when it is not that unit.
 * Shared by the search page results and the autocomplete of the search bars.
 */
export function getPassageRoute ({ resourceId, hit, tocSettings, collId, isDocProjectIdIncluded }) {
  if (!hit) return null

  const { ancestors = [], passageId } = hit
  let refId = null

  // Priority: editByCiteType
  if (tocSettings?.editByCiteType?.length) {
    // Passage is itself a match
    if (hit.citeType && tocSettings.editByCiteType.includes(hit.citeType.toLowerCase())) {
      refId = passageId
    } else {
      // else check ancestors
      const match = ancestors.find(a =>
        a.citeType && tocSettings.editByCiteType.includes(a.citeType.toLowerCase())
      )
      if (match) refId = match.id
    }
  }

  // Fallback: editByLevel
  if (!refId && tocSettings?.editByLevel) {
    const match = ancestors.find(a => a.level === tocSettings.editByLevel)
    if (match) {
      refId = match.id
    } else if (ancestors.length === 0 && tocSettings.editByLevel === 1) {
      refId = passageId
    }
  }

  // Params WITH collId if necessary
  const params = isDocProjectIdIncluded ? { collId, id: resourceId } : { id: resourceId }

  if (passageId === '__DOCUMENT__') {
    return { name: 'Document', params, query: {}, hash: '' }
  }

  return {
    name: 'Document',
    params,
    query: refId ? { refId } : {},
    hash: passageId && passageId !== refId ? `#${passageId}` : ''
  }
}

// searchConfig.searchType.options.<type>.autocomplete: a list of the first
// matches under the search bar while typing, or null when the search type
// has none. Defaults: from 3 characters, 10 matches shown, no children.
// children: a match with child passages unfolds them; true shows the first
// 20, a number sets how many. The included citeTypes read inside a page (not
// in editByCiteType) are then listed under their page.
const DEFAULT_AUTOCOMPLETE = { minTermLength: 3, size: 10, children: 0 }
const DEFAULT_AUTOCOMPLETE_CHILDREN = 20
export function getSearchTypeAutocomplete (searchTypeConfig, searchType) {
  const autocomplete = searchTypeConfig?.options?.[searchType]?.autocomplete
  if (!autocomplete) return null
  const settings = { ...DEFAULT_AUTOCOMPLETE, ...(typeof autocomplete === 'object' ? autocomplete : {}) }
  const { children } = settings
  settings.children = children === true
    ? DEFAULT_AUTOCOMPLETE_CHILDREN
    : (Number.isInteger(children) && children > 0 ? children : 0)
  return settings
}
