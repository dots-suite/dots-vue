export const facetKeyOf = value => value.facet_key ?? value.value ?? value.id

// Id of a facet key "id###label" (the key itself otherwise): the API filters on it
export const facetIdOf = key => String(key).split('###')[0]

// Whether a value is among the selected keys, by its id
export const isFacetValueSelected = (value, selectedKeys) =>
    selectedKeys.some(key => facetIdOf(key) === facetIdOf(facetKeyOf(value)))
