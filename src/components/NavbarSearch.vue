<template>
  <div
    class="navbar-search"
    :class="{ 'has-error': invalidQueryMessage, 'is-embedded': isEmbedded, 'has-toggle': toggleFacet }"
    @click.stop
    @keydown.esc="$emit('close')"
  >
    <div class="navbar-search-bar">
      <!-- Same controls as the search page bar: a click switches the search type -->
      <div class="search-type-wrapper">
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
      <div class="navbar-search-field">
        <input
          ref="inputEl"
          v-model="term"
          class="input"
          :class="{ 'input-error': invalidQueryMessage }"
          type="text"
          :placeholder="searchPlaceholder"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="autocomplete.isOpen.value"
          :aria-controls="autocomplete.isOpen.value ? autocompleteId : null"
          :aria-activedescendant="autocomplete.activeIndex.value >= 0 ? `${autocompleteId}-${autocomplete.activeIndex.value}` : null"
          @keydown="onKeydown"
          @click="autocomplete.open()"
          @blur="autocomplete.close()"
        >
        <button
          v-if="term"
          type="button"
          class="search-clear"
          title="Effacer le texte"
          aria-label="Effacer le texte"
          @click="clearTerm"
        >
          <span aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        class="search-submit"
        title="Aller à la recherche"
        aria-label="Aller à la recherche"
        :disabled="!!invalidQueryMessage"
        @click="submit"
      />
      <!-- Same check as the search page bar: in the field on its right,
           under the whole bar from 1024px down -->
      <div
        v-if="invalidQueryMessage"
        class="search-error-message"
        role="alert"
      >
        {{ invalidQueryMessage }}
      </div>
      <SearchAutocomplete
        v-if="autocomplete.isOpen.value"
        :list-id="autocompleteId"
        :items="autocomplete.items.value"
        :active-index="autocomplete.activeIndex.value"
        @choose="choose"
        @toggle="autocomplete.toggle"
      />
    </div>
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
  </div>
</template>

<script>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { getDefaultSearchType, getInvalidQueryMessage, getSearchPlaceholder, getSearchTypeOptions, NARROW_SEARCH_BAR_QUERY, getToggleFacets, getToggleValueId } from '@/composables/search-page'
import useSearchAutocomplete from '@/composables/use-search-autocomplete'
import SearchAutocomplete from './SearchAutocomplete.vue'
import FacetToggle from './FacetToggle.vue'
import useMediaQuery from '@/composables/media-query'

export default {
  name: 'NavbarSearch',

  components: { SearchAutocomplete, FacetToggle },

  props: {
    // Route of the search page, from getSearchRoute()
    searchRoute: {
      type: Object,
      required: true
    },
    collectionName: {
      type: String,
      default: ''
    },
    // searchConfig of the searched collection
    searchConfig: {
      type: Object,
      default: () => ({})
    },
    // Settings of all collections: reading settings of the autocomplete's matches
    collectionsConf: {
      type: Array,
      default: () => []
    },
    isDocProjectIdIncluded: {
      type: Boolean,
      default: false
    },
    // In a page (collection home, listSection.displayMode "search") rather than under the navbar:
    // in the flow, not focused on arrival
    isEmbedded: {
      type: Boolean,
      default: false
    }
  },

  emits: ['close'],

  setup (props, { emit }) {
    const router = useRouter()
    const store = useStore()

    // searchConfig.searchType of the searched collection
    const searchTypeConfig = computed(() => props.searchConfig?.searchType || {})
    const searchTypeOptions = computed(() => getSearchTypeOptions(searchTypeConfig.value))

    // Starts on the search type of the current search, like the search page bar
    const activeSearch = store.state.search.byProject?.[store.state.search.activeProjectId]
    // No search yet: the default search type of the searched collection
    const searchType = ref(activeSearch?.isFulltextSearch == null
      ? getDefaultSearchType(searchTypeConfig.value)
      : (activeSearch.isFulltextSearch ? 'fulltext' : 'notice'))
    const term = ref('')
    const inputEl = ref(null)

    const currentSearchOption = computed(() => searchTypeOptions.value.find(o => o.value === searchType.value))
    const currentSearchLabel = computed(() => currentSearchOption.value?.text)
    const currentSearchShortLabel = computed(() => currentSearchOption.value?.short)

    const otherSearchLabel = computed(() => searchTypeOptions.value.find(o => o.value !== searchType.value)?.text)

    const switchSearchType = () => {
      searchType.value = searchType.value === 'fulltext' ? 'notice' : 'fulltext'
      inputEl.value?.focus()
    }

    // The search page reads q and searchType, runs the search, then drops them
    // Why the query cannot be searched, '' when it can (search-page.js)
    const invalidQueryMessage = computed(() =>
      getInvalidQueryMessage(term.value, searchType.value, searchTypeConfig.value)
    )

    // First matches under the bar, when the search type declares an autocomplete
    const autocompleteId = 'navbar-search-autocomplete'
    const collectionId = computed(() => props.searchRoute?.params?.collId)
    const collectionConfig = computed(() => props.collectionsConf.find(conf => conf.collectionId === collectionId.value))
    // Value of the toggle (searchConfig.facetToggle): the one chosen last in this collection, else the one of its
    // current search, else its first one; sent to the search page with the query
    const isSameCollection = [activeSearch?.collectionId, activeSearch?.activeCollectionId].includes(collectionId.value)
    const toggleValueId = ref(getToggleValueId(props.searchConfig, collectionConfig.value, isSameCollection ? activeSearch?.facets?.selected : {},
      store.state.search.toggleValueIds[collectionId.value]))
    // Its buttons on the search home only: the navbar bar searches in the value chosen there, without them
    const toggleFacet = computed(() => {
      const conf = props.searchConfig?.facetToggle
      if (!props.isEmbedded || toggleValueId.value == null) return null
      const values = conf.values.map(({ id, label }) => ({ id, label, selected: id === toggleValueId.value }))
      return { label: conf.label || conf.key, values }
    })
    const selectToggleValue = (value) => {
      toggleValueId.value = value.id
      store.commit('search/setToggleValueId', { collectionId: collectionId.value, valueId: value.id })
      inputEl.value?.focus()
    }
    const isNarrow = useMediaQuery(NARROW_SEARCH_BAR_QUERY)
    const searchPlaceholder = computed(() => getSearchPlaceholder(props.searchConfig, toggleValueId.value, props.collectionName, isNarrow.value))
    // Matches in the toggle's value
    const toggleFacets = computed(() => getToggleFacets(props.searchConfig, collectionConfig.value, toggleValueId.value))
    const autocomplete = useSearchAutocomplete({
      term,
      searchType,
      searchConfig: computed(() => props.searchConfig),
      collectionId,
      collectionsConf: computed(() => props.collectionsConf),
      isDocProjectIdIncluded: computed(() => props.isDocProjectIdIncluded),
      facets: toggleFacets
    })

    // A match opens the document: the banner closes
    const choose = (item) => {
      autocomplete.choose(item)
      emit('close')
    }

    const clearTerm = () => {
      term.value = ''
      inputEl.value?.focus()
    }

    // The list's keys first (arrows, Enter on a chosen match, Escape), then
    // Enter for the search page
    const onKeydown = (event) => {
      if (autocomplete.onKeydown(event)) {
        if (event.key === 'Enter') emit('close')
        return
      }
      if (event.key === 'Enter' && !event.isComposing) submit()
    }

    const submit = () => {
      if (invalidQueryMessage.value) return
      router.push({
        ...props.searchRoute,
        query: { q: term.value.trim(), searchType: searchType.value, ...(toggleValueId.value != null && { facetToggle: toggleValueId.value }) }
      })
      emit('close')
    }

    onMounted(() => {
      if (!props.isEmbedded) inputEl.value?.focus()
    })

    return {
      searchTypeOptions,
      searchType,
      term,
      inputEl,
      currentSearchLabel,
      currentSearchShortLabel,
      otherSearchLabel,
      switchSearchType,
      invalidQueryMessage,
      clearTerm,
      submit,
      onKeydown,
      autocompleteId,
      autocomplete,
      choose,
      toggleFacet,
      selectToggleValue,
      searchPlaceholder
    }
  }
}
</script>

<style scoped>
/* Right under the navbar it opens from, full width, its content over the
   navbar's content width (padding set by AppNavbar, as the nav's). Over the
   document page's sticky breadcrumb (z-index 22). As high as the document
   page's .navigation-row-top-container (DocumentPage.vue), breakpoint
   included: 20px padding + 48px breadcrumb row + 20px below */
.navbar-search {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  height: 88px;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 20px;
  background-color: #f0f0f0;
  color: #1a1a1a;
  font-family: var(--font-primary), sans-serif;
}

/* One border, the collection colour, around the selector and the input;
   the filled submit button closes it on the right */
.navbar-search-bar {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  border: 1px solid var(--fill-color);
  border-radius: 6px;
  background-color: #FFFFFF;
}

/* ===== Search page bar controls (SearchPage.vue) ===== */

.search-type-wrapper {
  position: relative;
  flex: none;
}

.search-type-trigger {
  display: flex;
  align-items: center;
  gap: 6px;
  /* Inside the bar's 1px border */
  height: calc(var(--button-size) - 2px);
  padding: 10px 14px;
  border: none;
  border-radius: 6px 0 0 6px;
  background: #FFFFFF;
  color: var(--fill-color);
  /* a <button>: it does not inherit the font, as the search page's */
  font-family: var(--font-primary), sans-serif;
  font-size: var(--font-default-size);
  text-transform: lowercase;
  cursor: pointer;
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

.navbar-search-field {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
}

.input {
  flex: 1;
  min-width: 0;
  height: calc(var(--button-size) - 2px);
  /* room on the right for the clear cross */
  padding: 6px 40px 6px 12px;
  border: none;
  border-radius: 0;
  box-shadow: none;
  font-size: 16px;

  /* No focus ring, like the search page bar */
  &:focus {
    outline: none !important;
    box-shadow: none !important;
  }
}

/* Clear cross: a cross in a grey circle */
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

/* Invalid query: red text and an inset red outline (as the search page
   bar), the reason in the field on its right */
.input.input-error,
.input.input-error:focus {
  padding-right: 50%;
  color: #d33;
  box-shadow: inset 0 0 0 1px #d33 !important;
}
.search-error-message {
  position: absolute;
  top: 50%;
  /* in the field, before the clear cross (10px + 22px) and the button */
  right: calc(var(--button-size) + 40px);
  max-width: calc(50% - 48px);
  transform: translateY(-50%);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: #d33;
  pointer-events: none;
}

/* Disabled while the query is invalid, as the search page's button */
.search-submit:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  filter: grayscale(1);
}

.search-submit {
  flex: none;
  width: var(--button-size);
  height: calc(var(--button-size) - 2px);
  padding: 0;
  border: none;
  border-radius: 0 5px 5px 0;
  background-color: var(--fill-color);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;

  /* A white ">": it opens the search page, unlike the magnifier that
     opened this banner */
  &::after {
    content: '';
    display: block;
    width: 11px;
    height: 11px;
    border-top: 3px solid #FFFFFF;
    border-right: 3px solid #FFFFFF;
    transform: translateX(-2px) rotate(45deg);
  }
}

@media screen and (max-width: 768px) {
  /* 8px padding top and bottom + 40px breadcrumb row */
  .navbar-search {
    height: 56px;
    gap: 12px;
  }
  /* The search type selector is cramped: drop its side padding (as SearchPage) */
  .search-type-trigger {
    padding: 0 8px 0 13px;
    gap: 4px;
  }
}

/* From 1024px down the field is too narrow for the query error: under the
   field, out of the bar's border. The band grows downwards: its content
   from the top, a fixed space above the bar, more below with the error */
@media screen and (max-width: 1024px) {
  .navbar-search {
    align-items: flex-start;
    height: auto;
    min-height: 88px;
    padding-top: 22px;
    padding-bottom: 22px;
  }
  .navbar-search.has-error {
    padding-bottom: 48px;
  }
  .input.input-error,
  .input.input-error:focus {
    padding-right: 40px;
  }
  /* across the whole bar, under its border */
  .search-error-message {
    top: calc(100% + 5px);
    left: -1px;
    right: -1px;
    max-width: none;
    transform: none;
    text-align: center;
    white-space: normal;
  }
}
@media screen and (max-width: 768px) {
  /* 56px band: the bar 11px from its top */
  .navbar-search {
    min-height: 56px;
    padding-top: 11px;
    padding-bottom: 11px;
  }
  /* 12px under the error's line */
  .navbar-search.has-error {
    padding-bottom: 35px;
  }
}

/* The bar from the band's top, 22px (12px on phones) under the navbar: the
   search page bar's place */
.navbar-search {
  align-items: flex-start;
  padding-top: 22px;
}
@media screen and (max-width: 768px) {
  .navbar-search {
    padding-top: 12px;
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
  .input {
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
  .input,
  .input.input-error,
  .input.input-error:focus {
    padding-right: 30px;
  }
}
/* The toggle under the bar, the band growing to hold it */
.navbar-search.has-toggle {
  flex-wrap: wrap;
  row-gap: 0;
  height: auto;
  padding-bottom: 12px;
}
.facet-toggle-row {
  flex-basis: 100%;
  padding-top: 12px;
}
/* From 1024px down the query error under the bar: the toggle under it */
@media screen and (max-width: 1024px) {
  .navbar-search.has-error .facet-toggle-row {
    padding-top: 38px;
  }
}
/* In a page: the bar alone, in the flow, over the width it is given */
.navbar-search.is-embedded,
.navbar-search.is-embedded.has-error {
  position: static;
  height: auto;
  min-height: 0;
  padding: 0;
  background-color: transparent;
}
@media screen and (max-width: 1024px) {
  .navbar-search.is-embedded.has-error {
    padding-bottom: 26px;
  }
}
/* In a page, the toggle above the bar: within reach with the suggestions open */
.navbar-search.is-embedded .facet-toggle-row,
.navbar-search.is-embedded.has-error .facet-toggle-row {
  order: -1;
  padding-top: 0;
  padding-bottom: 12px;
}
/* In a page, the search type at 16px on every screen, as the search page's */
.navbar-search.is-embedded .search-type-trigger {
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
  .input,
  .input.input-error,
  .input.input-error:focus {
    padding-left: 8px;
    padding-right: 38px;
  }
}
</style>
