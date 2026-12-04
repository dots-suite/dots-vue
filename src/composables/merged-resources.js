// Resources of a collection read as one work (mergedResources of the collection settings),
// e.g. the letters of Du Cange's glossary: { "label": "Lettre", "resources": ["ducange_A", …] }

// Passages of the resource beside shown in the left TOC near an end of a merged resource:
// as many as the TOC renders on either side of the current entry (TOC.vue's WINDOW_STEP)
export const MERGED_CONTEXT_SIZE = 100

/** Ids of the merged resources, in reading order */
export const mergedResourceIds = (config) => config?.mergedResources?.resources ?? []

export const isMergedResource = (config, resourceId) => mergedResourceIds(config).includes(resourceId)

/** The merged resource before (step -1) or after (step 1) this one, null at the ends */
export const adjacentMergedResource = (config, resourceId, step) => {
  const ids = mergedResourceIds(config)
  const index = ids.indexOf(resourceId)
  return index === -1 ? null : ids[index + step] ?? null
}

// Length of the start shared by all the ids ("ducange_")
const commonPrefixLength = (ids) => {
  if (!ids.length) return 0
  let length = 0
  while (ids.every(id => id[length] !== undefined && id[length] === ids[0][length])) length++
  return length
}

/**
 * Short label of a merged resource, its label then what tells its id from the others
 * ("Lettre F" for ducange_F); null for another resource
 */
export const mergedResourceLabel = (config, resourceId) => {
  const ids = mergedResourceIds(config)
  if (!ids.includes(resourceId)) return null
  const own = ids.length > 1 ? resourceId.slice(commonPrefixLength(ids)) : resourceId
  return [config.mergedResources.label, own].filter(Boolean).join(' ')
}

/** Label of a resource: its short label when merged, else the given title */
export const resourceLabelOf = (config, resourceId, title) => mergedResourceLabel(config, resourceId) ?? title

/**
 * The passages read of a resource's navigation (DTS members), in document order:
 * the members of the editByCiteType types, else of the editByLevel level
 */
export const editedPassagesOf = (members, tocSettings) => {
  const citeTypes = (tocSettings?.editByCiteType ?? []).filter(Boolean)
  const byCiteType = citeTypes.length ? members.filter(member => citeTypes.includes(member.citeType)) : []
  if (byCiteType.length) return byCiteType
  const level = Number.isFinite(tocSettings?.editByLevel) && tocSettings.editByLevel > 0 ? tocSettings.editByLevel : 1
  return members.filter(member => member.level === level)
}

/** The collection settings, among these, that merge this resource, else null */
export const mergedConfigOf = (configs, resourceId) =>
  (configs ?? []).find(config => isMergedResource(config, resourceId)) ?? null

/** Short label of a resource merged in one of these collection settings, else null */
export const mergedResourceLabelIn = (configs, resourceId) =>
  mergedResourceLabel(mergedConfigOf(configs, resourceId), resourceId)

/**
 * Entries of a left TOC for these passages read of a resource (in document order), each followed
 * by its descendants among the navigation's members, hidden until it is expanded, as DocumentPage
 * builds those of the resource read: [{ ...member, children, show, router_params, router_refid… }]
 */
export const readingEntriesOf = (members, passages, resourceId) => {
  const passageIds = new Set(passages.map(passage => passage.identifier))
  const byId = new Map()
  const entries = []
  let passage = null
  for (const member of members) {
    let entry
    if (passageIds.has(member.identifier)) {
      passage = member
      entry = { ...member, children: [], show: true, expanded: false, editorialLevelIndicator: 'toEdit', router_params: resourceId, router_refid: member.identifier }
    } else if (passage && member.level > passage.level) {
      const hash = `#${member.identifier}`
      entry = {
        ...member,
        children: [],
        show: false,
        expanded: false,
        editorialLevelIndicator: 'hash',
        ancestor_editorialLevel: passage.identifier,
        router_params: resourceId,
        router_refid: passage.identifier,
        router_hash: hash,
        hash
      }
      byId.get(member.parent)?.children.push(entry)
    } else {
      passage = null
      continue
    }
    byId.set(entry.identifier, entry)
    entries.push(entry)
  }
  return entries
}
