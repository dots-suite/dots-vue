<template>
  <!-- PAGINATION TOP -->
  <Pagination
    v-model="pageNumber"
    :total-pages="totalPages"
    :is-table-loading="isTableLoading"
    :documents-count-text="resultsSummaryText"
    :class="tableVariant"
  />
  <div
    class="list-mode-wrapper"
    :class="[totalPages > 1 ? 'with-bottom-pagination' : 'without-bottom-pagination', tableVariant]"
  >
    <ul
      class="tree list-mode"
      :style="{ '--grid-template-columns': gridTemplateColumns }"
    >
      <!-- HEADER -->
      <li class="list-header">
        <div
          class="li container header"
          :class="{ 'search-header': isElasticSearch }"
        >
          <!-- ============================= -->
          <!-- ELASTIC SEARCH / HIGHLIGHTS   -->
          <!-- ============================= -->
          <template v-if="isElasticSearch">
            <div
              v-for="col in columns"
              :key="col.key"
              class="cell header-cell search"
            >
              <div class="cell header-cell-fields">
                <SortIcon
                  v-if="col.sortable !== false"
                  class="icons"
                  :state="sort.key === col.key ? sort.direction : 'none'"
                  :type="col.type || 'string'"
                  fg-color="white"
                  :size="32"
                  @click="toggleSort(col)"
                />
                <span>{{ col.label }}</span>
              </div>
            </div>
            <!-- Chevron column -->
            <div
              v-if="hasRowDetails"
              class="cell header-cell chevron-header-cell"
            >
              <!-- Open/close all the rows of the page: the rows' caret
                   under a line, flipped to close them all -->
              <button
                v-if="paginated.length"
                type="button"
                class="rows-toggle-all"
                :class="{ opened: allRowsOpened }"
                :aria-expanded="allRowsOpened"
                :aria-label="allRowsOpened ? 'Replier tous les résultats' : 'Déplier tous les résultats'"
                :title="allRowsOpened ? 'Replier tout' : 'Déplier tout'"
                @click="toggleAllRows"
              />
            </div>
          </template>
          <!-- ============================= -->
          <!-- NORMAL                        -->
          <!-- ============================= -->
          <template v-else>
            <div
              v-for="col in columns"
              :key="col.key"
              class="cell header-cell"
            >
              <span>{{ col.label }}</span>

              <div class="cell header-cell-fields">
                <!-- SORT -->
                <SortIcon
                  class="icons"
                  :state="sort.key === col.key ? sort.direction : 'none'"
                  :type="col.type || 'string'"
                  fg-color="white"
                  :size="32"
                  @click="toggleSort(col)"
                />

                <!-- FILTER -->
                <div
                  v-if="!col.type || col.type !== 'range'"
                  class="input-wrapper"
                >
                  <input
                    v-model="filters[col.key]"
                    class="filter"
                    type="text"
                    @click.stop
                  >
                  <svg
                    v-if="filters[col.key]"
                    class="clear-icon"
                    viewBox="0 0 24 24"
                    @click.stop="filters[col.key] = ''"
                  >
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="15" y1="9" x2="9" y2="15"/>
                    <line x1="9" y1="9" x2="15" y2="15"/>
                  </svg>
                </div>

                <!-- RANGE FILTER -->
                <div
                  v-else
                  class="range-filter"
                  @click.stop
                >
                  <div class="input-wrapper">
                    <input
                      v-model="filters[col.key].from"
                      type="number"
                      placeholder="de"
                    >
                    <svg
                      v-if="filters[col.key].from"
                      class="clear-icon"
                      viewBox="0 0 24 24"
                      @click.stop="filters[col.key].from = ''"
                    >
                      <circle cx="12" cy="12" r="10"/>
                      <line x1="15" y1="9" x2="9" y2="15"/>
                      <line x1="9" y1="9" x2="15" y2="15"/>
                    </svg>
                  </div>
                  <div class="input-wrapper">
                    <input
                      v-model="filters[col.key].to"
                      type="number"
                      placeholder="à"
                    >
                    <svg
                      v-if="filters[col.key].to"
                      class="clear-icon"
                      viewBox="0 0 24 24"
                      @click.stop="filters[col.key].to = ''"
                    >
                      <circle cx="12" cy="12" r="10"/>
                      <line x1="15" y1="9" x2="9" y2="15"/>
                      <line x1="9" y1="9" x2="15" y2="15"/>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </li>

      <!-- LOADING -->
      <template v-if="isTableLoading">
        <li v-for="n in 5" :key="n">
          <div class="li container row">
            <div
              v-for="col in columns"
              :key="col.key"
              class="cell"
            >
              <div class="skeleton"/>
            </div>
          </div>
        </li>
      </template>

      <!-- ROWS -->
      <template v-else>

        <!-- 🔍 MODE SEARCH HIGHLIGHTS RESULTS -->
        <template v-if="isHighlights && bucketsCount > 0 && !isGrouped">

          <template v-for="item in paginated" :key="item.identifier">

            <!-- ROW principale -->
            <li>
              <div
                class="li container row"
                :class="{ 'is-selected': isOpen(item.identifier) }"
                @click="toggle(item.identifier)"
              >
                <!-- DONNÉES -->
                <div
                  v-for="col in columns"
                  :key="col.key"
                  class="cell"
                >
                  <a
                    href="#"
                    @click.prevent
                  >
                    {{ getRowValue(item, col.key) }}
                  </a>
                </div>
                <!-- CHEVRON -->
                <div class="cell" :class="isOpen(item.identifier) ? 'chevron-down' : 'chevron-up'">
                  <a
                    href="#"
                    :aria-expanded="isOpen(item.identifier)"
                    aria-label="Afficher les résultats"
                    @click.stop.prevent="toggle(item.identifier)"
                  >
                  </a>
                </div>
              </div>
            </li>

            <!-- ROW détails -->
            <li v-if="isOpen(item.identifier)">
              <div class="li container row-details">
                <div class="cell" :style="{ gridColumn: '1 / -1' }">
                  <div class="hits-container">
                    <!-- Expanded list: folding it back would require scrolling
                         to the bottom, so the icon sticks under the search
                         header, at the top right of the grey container -->
                    <div
                      v-if="areAllHitsShown(item.identifier)"
                      class="hits-fold-row"
                    >
                      <button
                        type="button"
                        class="hits-fold is-active"
                        title="Replier les passages"
                        aria-label="Replier les passages"
                        @click.stop="toggleAllHits(item.identifier, $event)"
                      >
                        <DirectionalChevron direction="up" />
                      </button>
                    </div>
                    <ul class="hits-list">
                      <li
                        v-for="hit in visibleHits(item)"
                        :key="hit.passageId"
                      >
                        <router-link
                          v-if="hitBreadcrumbParts(hit, item).length"
                          :to="hit.passageUrl"
                          class="hit-breadcrumb"
                        >
                          <template
                            v-for="(part, i) in hitBreadcrumbParts(hit, item)"
                            :key="i"
                          >
                            <span
                              v-if="i > 0"
                              class="hit-breadcrumb-sep"
                              aria-hidden="true"
                            >&gt;</span>
                            <span class="hit-breadcrumb-tag">{{ part }}</span>
                          </template>
                        </router-link>
                        <ul v-if="hit.highlight?.content">
                          <li
                            v-for="phrase in hit.highlight.content"
                            :key="phrase"
                          >
                            <span v-html="phrase"></span>
                          </li>
                        </ul>
                      </li>
                    </ul>
                    <div
                      v-if="isPassagesToggleVisible(item) && !areAllHitsShown(item.identifier)"
                      class="hits-toggle-row"
                    >
                      <button
                        type="button"
                        class="hits-toggle"
                        @click.stop="toggleAllHits(item.identifier, $event)"
                      >
                        Voir les {{ item.hits.length }} passages
                        <span class="hits-toggle-box">
                          <DirectionalChevron direction="down" />
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </li>
          </template>
        </template>

        <!-- FRAGMENTS: one row per fragment -->
        <template v-else-if="isFragmentList">
          <template
            v-for="item in paginated"
            :key="item.identifier"
          >
            <!-- Full-text: highlights behind a chevron, as for resources -->
            <template v-if="isHighlights && !isGrouped">
              <li>
                <div
                  class="li container row"
                  :class="{ 'is-selected': isOpen(item.identifier) }"
                  @click="toggle(item.identifier)"
                >
                  <div
                    v-for="col in columns"
                    :key="col.key"
                    class="cell"
                  >
                    <a
                      href="#"
                      @click.prevent
                    >
                      {{ getRowValue(item, col.key) }}
                    </a>
                  </div>
                  <div
                    class="cell"
                    :class="isOpen(item.identifier) ? 'chevron-down' : 'chevron-up'"
                  >
                    <a
                      href="#"
                      :aria-expanded="isOpen(item.identifier)"
                      aria-label="Afficher les résultats"
                      @click.stop.prevent="toggle(item.identifier)"
                    />
                  </div>
                </div>
              </li>
              <li v-if="isOpen(item.identifier)">
                <div class="li container row-details">
                  <div
                    class="cell"
                    :style="{ gridColumn: '1 / -1' }"
                  >
                    <ul class="hits-list">
                      <li>
                        <router-link
                          v-if="item.passageUrl && hitBreadcrumbParts(item, item).length"
                          :to="item.passageUrl"
                          class="hit-breadcrumb"
                        >
                          <template
                            v-for="(part, i) in hitBreadcrumbParts(item, item)"
                            :key="i"
                          >
                            <span
                              v-if="i > 0"
                              class="hit-breadcrumb-sep"
                              aria-hidden="true"
                            >&gt;</span>
                            <span class="hit-breadcrumb-tag">{{ part }}</span>
                          </template>
                        </router-link>
                        <ul v-if="item.highlights?.length">
                          <li
                            v-for="phrase in item.highlights"
                            :key="phrase"
                          >
                            <span v-html="phrase" />
                          </li>
                        </ul>
                      </li>
                    </ul>
                  </div>
                </div>
              </li>
            </template>
            <!-- Notice: the row opens the passage; grouped, its matching
                 children unfold under it, behind a chevron; with previews, the
                 row unfolds the start of its content and the title opens the passage -->
            <template v-else>
              <li>
                <div
                  class="li container row"
                  :class="{ 'is-selected': (isGrouped || hasPreviews) && isOpen(item.identifier) }"
                  @click="onNoticeRowClick(item, $event)"
                >
                  <div
                    v-for="(col, colIndex) in columns"
                    :key="col.key"
                    class="cell"
                  >
                    <!-- With previews, the other form of the title the search found
                         follows the title inside its link -->
                    <a
                      :href="item.passageUrl?.href"
                      :class="{ 'passage-link': hasPreviews && colIndex === 0 }"
                      @click="onNoticeTitleClick(item, colIndex, $event)"
                    ><span class="link-text">{{ getRowValue(item, col.key) }}<span
                        v-if="hasPreviews && colIndex === 0 && item.matchedForm"
                        class="matched-form"
                      > « {{ item.matchedForm }} »</span></span></a>
                    <!-- The passage it is read in, opened by its own link -->
                    <router-link
                      v-if="hasPreviews && colIndex === 0 && item.parentPassage"
                      class="parent-passage"
                      :to="item.parentPassage.url"
                      @click.stop
                    >
                      (&lt; <span class="link-text">{{ item.parentPassage.title }}</span>)
                    </router-link>
                  </div>
                  <div
                    v-if="isGrouped || hasPreviews"
                    class="cell"
                    :class="hasRowDetail(item) ? (isOpen(item.identifier) ? 'chevron-down' : 'chevron-up') : ''"
                  >
                    <a
                      v-if="hasRowDetail(item)"
                      href="#"
                      :aria-expanded="isOpen(item.identifier)"
                      :aria-label="isGrouped ? 'Afficher les résultats' : 'Afficher le début du texte'"
                      @click.stop.prevent="toggle(item.identifier)"
                    />
                  </div>
                </div>
              </li>
              <li v-if="hasPreviews && item.preview && isOpen(item.identifier)">
                <div class="li container row-details">
                  <div
                    class="cell"
                    :style="{ gridColumn: '1 / -1' }"
                  >
                    <p class="row-preview">
                      <span
                        v-clamp-text="{ text: item.preview, patterns: item.previewPatterns }"
                        class="row-preview-text"
                      />
                    </p>
                  </div>
                </div>
              </li>
              <li v-if="isGrouped && item.hits?.length && isOpen(item.identifier)">
                <div class="li container row-details">
                  <div
                    class="cell"
                    :style="{ gridColumn: '1 / -1' }"
                  >
                    <!-- Same design as the passages of a full-text search -->
                    <div class="hits-container">
                      <div
                        v-if="areAllHitsShown(item.identifier)"
                        class="hits-fold-row"
                      >
                        <button
                          type="button"
                          class="hits-fold is-active"
                          title="Replier les passages"
                          aria-label="Replier les passages"
                          @click.stop="toggleAllHits(item.identifier, $event)"
                        >
                          <DirectionalChevron direction="up" />
                        </button>
                      </div>
                      <ul class="hits-list">
                        <li
                          v-for="hit in visibleHits(item)"
                          :key="hit.passageId"
                        >
                          <router-link
                            v-if="hit.passageUrl && hitBreadcrumbParts(hit, item).length"
                            :to="hit.passageUrl"
                            class="hit-breadcrumb"
                          >
                            <template
                              v-for="(part, i) in hitBreadcrumbParts(hit, item)"
                              :key="i"
                            >
                              <span
                                v-if="i > 0"
                                class="hit-breadcrumb-sep"
                                aria-hidden="true"
                              >&gt;</span>
                              <span class="hit-breadcrumb-tag">{{ part }}</span>
                            </template>
                          </router-link>
                          <ul v-if="hit.highlights?.length">
                            <li
                              v-for="phrase in hit.highlights"
                              :key="phrase"
                            >
                              <span v-html="phrase" />
                            </li>
                          </ul>
                        </li>
                      </ul>
                      <div
                        v-if="isPassagesToggleVisible(item) && !areAllHitsShown(item.identifier)"
                        class="hits-toggle-row"
                      >
                        <button
                          type="button"
                          class="hits-toggle"
                          @click.stop="toggleAllHits(item.identifier, $event)"
                        >
                          Voir les {{ item.hits.length }} {{ childrenCountLabel(item.hits.length) }}
                          <span class="hits-toggle-box">
                            <DirectionalChevron direction="down" />
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            </template>
          </template>
        </template>

        <!-- NON SEARCH MODE -->
        <template v-else>
          <li
            v-for="item in paginated"
            :key="item.identifier"
          >
            <div
              class="li container row"
              @click="goToPageTable(item, $event)"
            >
              <div
                v-for="col in columns"
                :key="col.key"
                class="cell"
              >
                <a :href="getTableHref(item)">
                  {{ getRowValue(item, col.key) }}
                </a>
              </div>
            </div>
          </li>
        </template>

        <li v-if="showNotIndexed" class="empty-row empty-row--not-indexed">
          <div class="li container row">
            <div class="cell">
              Cette collection ne semble pas avoir été indexée : la recherche sera
              disponible une fois l'indexation effectuée.
            </div>
          </div>
        </li>

        <li v-else-if="showAwaitingTerm" class="empty-row">
          <div class="li container row">
            <div class="cell">
              Commencer une recherche pour obtenir les résultats.
            </div>
          </div>
        </li>

        <li v-else-if="showConfigWarning" class="empty-row empty-row--not-indexed">
          <div class="li container row">
            <div class="cell">
              Aucun résultat : cette recherche porte sur les fragments de niveau 0 (searchConfig.include.levels),
              qui n'existent pas, car le niveau 0 est la ressource elle-même. Pour chercher dans les documents,
              utilisez "target": "resource" dans la configuration de la collection.
            </div>
          </div>
        </li>

        <li v-else-if="showNoResults" class="empty-row">
          <div class="li container row">
            <div class="cell">
              Aucun résultat pour cette recherche.
            </div>
          </div>
        </li>

      </template>
    </ul>
  </div>
  <!-- PAGINATION BOTTOM -->
  <Pagination
    v-if="totalPages > 1"
    v-model="pageNumber"
    :total-pages="totalPages"
    :is-table-loading="isTableLoading"
    documents-count-text=""
    class="pagination-bottom"
    :class="tableVariant"
  />
</template>

<script>
import { ref, computed, watch, nextTick } from 'vue'
import { router } from '@/router'
import store from '@/store'
import { useTable } from '@/composables/useTable.js'

import DirectionalChevron from '@/assets/images/DirectionalChevron.vue'
import SortIcon from '@/assets/images/SortIcon.vue'
import { highlightRanges, patternMatcher } from '@/composables/search-highlight'
import Pagination from '@/components/Pagination.vue'

// Neutral wording when neither the configuration nor the caller names the
// listed fragments, so that an over-naive plural ("indexs") is never shown
const DEFAULT_COUNT_LABELS = { singular: 'result', plural: 'results' }


// The text in the element, the spans found by the matchers in <mark>, never read as HTML
const writeMarked = (el, text, matchers) => {
  const ranges = highlightRanges(text, matchers)
  if (!ranges.length) {
    el.textContent = text
    return
  }
  const pieces = []
  let offset = 0
  ranges.forEach(({ start, end }) => {
    if (start > offset) pieces.push(document.createTextNode(text.slice(offset, start)))
    const mark = document.createElement('mark')
    mark.textContent = text.slice(start, end)
    pieces.push(mark)
    offset = end
  })
  if (offset < text.length) pieces.push(document.createTextNode(text.slice(offset)))
  el.replaceChildren(...pieces)
}

export default {
name: 'ResourcesList',
  directives: {
    // Writes the text ({ text, patterns }), cut at the last word that fits within the max-height
    // with the ●●● after it, its search patterns (search-highlight.js) marked; cut again on resize
    clampText: {
      mounted (el, { value }) {
        el._clampText = (value?.text || '').trim()
        el._clampPatterns = JSON.stringify(value?.patterns || [])
        el._clampMatchers = (value?.patterns || []).map(patternMatcher).filter(Boolean)
        el._clampFit = () => {
          const words = el._clampText.split(/\s+/)
          el.textContent = el._clampText
          if (el.scrollHeight <= el.clientHeight + 1) return writeMarked(el, el._clampText, el._clampMatchers)
          let lo = 0
          let hi = words.length - 1
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2)
            el.textContent = words.slice(0, mid).join(' ')
            if (el.scrollHeight <= el.clientHeight + 1) lo = mid
            else hi = mid - 1
          }
          writeMarked(el, words.slice(0, lo).join(' '), el._clampMatchers)
        }
        let width = 0
        el._clampObserver = new ResizeObserver(([entry]) => {
          if (entry.contentRect.width === width) return
          width = entry.contentRect.width
          el._clampFit()
        })
        el._clampObserver.observe(el)
      },
      updated (el, { value }) {
        const text = (value?.text || '').trim()
        const patterns = JSON.stringify(value?.patterns || [])
        if (text === el._clampText && patterns === el._clampPatterns) return
        el._clampText = text
        el._clampPatterns = patterns
        el._clampMatchers = (value?.patterns || []).map(patternMatcher).filter(Boolean)
        el._clampFit()
      },
      unmounted (el) {
        el._clampObserver.disconnect()
      }
    }
  },
  components: {
    DirectionalChevron,
    SortIcon,
    Pagination
  },

  props: {
    data: { type: Array, required: true },
    columnsConfig: { type: Array, required: true },
    currentPage: { type: Number, default: 1 },
    pageSize: { type: Number, default: 10 },
    isDocProjectIdIncluded: Boolean,
    counts: { type: Number },
    isElasticSearch: Boolean,
    totalBuckets: { type: Number },
    isTableLoading: Boolean,
    isWithHighlights: Boolean,
    // Fragment search results: one row per fragment, linked to its passage
    isFragmentList: Boolean,
    // Fragment rows are the passages read, each with its matching children (hits)
    isGrouped: Boolean,
    // Fragment rows unfold the start of their content (preview), a sub-passage links its passage
    hasPreviews: Boolean,
    // Hits shown before "Voir les N …", and the name of these hits, singular and plural
    hitsPreviewLimit: { type: Number, default: 5 },
    childrenCountLabels: { type: Object, default: null },
    // Name of the listed fragments in the results count, singular and plural
    // (e.g. "index" / "index"): an over-naive plural ("indexs") is never derived
    countLabels: { type: Object, default: null },
    // true / false after search is executed ; null when irrelevant (outside search mode or search missing scope collection)
    collectionIndexed: { type: Boolean, default: null },
    // Inconsistent search configuration, explained instead of "no results"
    configWarning: { type: String, default: null },
    // No search run yet (searchConfig.displayResultsByDefault false): a message instead of the results
    isAwaitingTerm: Boolean
  },
  emits: [
    'sort-change',
    'page-change'
  ],

  setup(props, { emit }) {
    // STATE
    const pageNumber = ref(props.currentPage)
    const dataSource = computed(() => props.data || [])
    const isTableLoading = computed(() => props.isTableLoading)
    const pageSize = ref(props.pageSize)
    const resultsCounts = computed(() => props.counts)
    const isElasticSearch = computed(() => props.isElasticSearch || false)

    // Array variant: responsive rules differ between search results and collection pages
    const tableVariant = computed(() =>
      isElasticSearch.value ? 'search-results' : 'collection-results'
    )
    const bucketsCount = computed(() => props.totalBuckets)

    // TABLE
    const isHighlights = computed(() => props.isWithHighlights)
    // Rows unfold details: the hits of a document, or the children of a passage
    const hasRowDetails = computed(() => isHighlights.value || props.isGrouped || props.hasPreviews)
    // A notice row unfolds its children (grouped) or its preview
    const hasRowDetail = (item) => props.isGrouped ? !!item.hits?.length : !!item.preview

    const openRows = ref([])

    const toggle = (id) => {
      if (openRows.value.includes(id)) {
        openRows.value = openRows.value.filter(i => i !== id)
      } else {
        openRows.value.push(id)
      }
    }

    const isOpen = (id) => openRows.value.includes(id)

    const expandedHits = ref([])

    // Toggle rather than a one-way expansion: an expanded row can be folded
    // back to the preview, the toggle staying visible in both states
    const toggleAllHits = (id, event) => {
      const collapsing = expandedHits.value.includes(id)
      // Captured before the update: currentTarget is gone after the event
      const foldButton = collapsing ? event?.currentTarget : null
      const container = foldButton?.closest('.hits-container')
      const foldRect = foldButton?.getBoundingClientRect()

      expandedHits.value = collapsing
        ? expandedHits.value.filter(i => i !== id)
        : [...expandedHits.value, id]

      // Folding removes the passages above the "see all" toggle: the page
      // scrolls so that its square takes the place of the fold button (about
      // the middle of the screen), as far as the page can scroll back up
      if (container && foldRect) {
        nextTick(() => {
          const box = container.querySelector('.hits-toggle-box')
          if (!box) return
          const boxRect = box.getBoundingClientRect()
          const shift = (boxRect.top + boxRect.height / 2) - (foldRect.top + foldRect.height / 2)
          window.scrollBy({ top: shift, behavior: 'instant' })
        })
      }
    }
    const areAllHitsShown = id => expandedHits.value.includes(id)
    const childrenCountLabel = count => {
      const labels = props.childrenCountLabels || { singular: 'passage', plural: 'passages' }
      return count > 1 ? labels.plural : labels.singular
    }
    const isPassagesToggleVisible = item => item.hits.length > props.hitsPreviewLimit
    const visibleHits = item =>
      areAllHitsShown(item.identifier)
        ? item.hits
        : item.hits.slice(0, props.hitsPreviewLimit)

    const columns = computed(() => {
      const baseCols = (props.columnsConfig || []).filter(Boolean)

      if (isHighlights.value && bucketsCount?.value > 0) {
        return [
          ...baseCols,
        ]
      }
      return baseCols

    })

    //const table = useTable(dataSource, columns, pageSize, currentPage)
    const remoteTotalResults = computed(() =>
      hasRowDetails.value && bucketsCount.value > 0
        ? bucketsCount.value
        : resultsCounts.value
    )

    const table = useTable(dataSource, columns, {
      pageSize,
      currentPage: pageNumber,
      remote: isElasticSearch,
      totalResults: remoteTotalResults
    })

    // FILTERS INIT
    const filters = computed({
      get: () => table.filters.value,
      set: (val) => (table.filters.value = val)
    })

    // SORT
    const sort = computed(() => table.sort.value)

    // DATA
    const totalPages = computed(() => table.totalPages.value)
    const paginated = computed(() => table.paginated.value)

    // Open/close all the rows of the current page at once
    const allRowsOpened = computed(() =>
      paginated.value.length > 0 &&
      paginated.value.every(item => isOpen(item.identifier))
    )

    const toggleAllRows = () => {
      const ids = paginated.value.map(item => item.identifier)
      openRows.value = allRowsOpened.value
        ? openRows.value.filter(id => !ids.includes(id))
        : [...new Set([...openRows.value, ...ids])]
    }

    // NO RESULTS HANDLING (not -properly- indexed yet, or no results)
    const hasNoRows = computed(
      () => !isTableLoading.value && (paginated.value?.length ?? 0) === 0
    )

    const showNotIndexed = computed(
      () => isElasticSearch.value && hasNoRows.value && props.collectionIndexed === false
    )

    const showAwaitingTerm = computed(
      () => hasNoRows.value && !showNotIndexed.value && props.isAwaitingTerm
    )

    const showConfigWarning = computed(
      () => hasNoRows.value && !showNotIndexed.value && !showAwaitingTerm.value && props.configWarning === 'level0'
    )

    const showNoResults = computed(
      () => hasNoRows.value && !showNotIndexed.value && !showAwaitingTerm.value && !showConfigWarning.value
    )


    const getRowValue = (row, key) => {

      const value = table.getValue(row, key)

      const col = columns.value.find(col => col.key === key)

      if (isElasticSearch.value) {
        // En mode search les colonnes de type date sont
        // soumises à la validation temporelle.
        if (col?.type !== 'date') {
          return value
        }

        // The metadata key resolves on its own, whatever its namespace
        const { start, end } = table.getTemporalRange(row, key)

        // La normalisation n'a pas produit les deux bornes :
        // on n'affiche pas la date, sauf pour un fragment (valeur source signalée)
        if (start == null || end == null) {
          return props.isFragmentList && value ? `${value} (non normalisée)` : ''
        }
      }

      return value
    }

    // Remote pages are fetched by the parent, which owns the search. A page
    // equal to `currentPage` was pushed down by the parent (a sort or a new
    // search resetting to page 1) and must not trigger a second request.
    watch(pageNumber, (page) => {
      if (isElasticSearch.value && page !== props.currentPage) {
        emit('page-change', Math.max(1, page))
      }
    })

    watch(
      () => props.currentPage,
      page => {
        pageNumber.value = page
      }
    )

    watch(() => columns.value, (cols) => {
      if (!cols?.length) return

      const initialFilters = {}
      cols.forEach(col => {
        initialFilters[col.key] = col.type === 'range'
          ? { from: '', to: '' }
          : ''
      })

      table.filters.value = initialFilters

      if (sort.value.key && !cols.some(col => col.key === sort.value.key)) {
        sort.value.key = null
        sort.value.direction = 'none'
      }
    }, { immediate: true })

    // TEXT
    const documentCount = computed(() => {
      return hasRowDetails.value && bucketsCount?.value > 0
        ? (bucketsCount?.value ?? 0)
        : resultsCounts.value
    })

    const passageCount = computed(() => {
      return isHighlights.value && bucketsCount?.value > 0
        ? resultsCounts.value
        : null
    })

    const resultsSummaryText = computed(() => {
      if (props.isAwaitingTerm) return ''
      const docs = documentCount.value
      const passages = passageCount.value

      if (props.isFragmentList) {
        const labels = props.countLabels || DEFAULT_COUNT_LABELS
        const label = docs > 1 ? labels.plural : labels.singular
        return `${docs} ${label}`
      }

      const docLabel = docs > 1 ? 'documents' : 'document'

      // Cas simple : pas de highlights OU aucun passage
      if (!isHighlights.value || passages === null) {
        return `${docs} ${docLabel}`
      }

      const passageLabel = passages > 1 ? 'passages' : 'passage'

      return `${docs} ${docLabel} (${passages} ${passageLabel})`
    })

    const toggleSort = (col) => {
      if (sort.value.key !== col.key) {
        sort.value.key = col.key
        sort.value.direction = 'asc'
      } else {
        switch (sort.value.direction) {
          case 'none':
            sort.value.direction = 'asc'
            break
          case 'asc':
            sort.value.direction = 'desc'
            break
          case 'desc':
            sort.value.direction = 'none'
            sort.value.key = null
            break
        }
      }

      emit('sort-change', {
        key: sort.value.key,
        direction: sort.value.direction,
        column: col
      })
    }

    // DYNAMIC COLUMNS CSS
    const gridTemplateColumns = computed(() => {
      const cols = columns.value || []
      // Small open/close button of the full-text rows (see .chevron-up)
      const chevronWidth = '24px'

      if (!cols.length) {
        return chevronWidth
      }

      // A `fr` width or a bare number is a weight; any other CSS length (px, rem, %) is kept as is
      const isWeight = width => /^\s*(\d+\.?\d*|\.\d+)\s*(fr)?\s*$/.test(String(width ?? ''))

      // Columns without a width get the average weight, so that a single `2fr` column does
      // not leave every other column at `1fr` clamped to a narrow one third
      const declaredWeights = cols
        .filter(col => isWeight(col.width))
        .map(col => parseFloat(col.width))
        .filter(weight => weight > 0)

      const defaultWeight = declaredWeights.length
        ? declaredWeights.reduce((sum, weight) => sum + weight, 0) / declaredWeights.length
        : 1

      const widths = cols.map(col => {
        if (col.width && !isWeight(col.width)) return String(col.width).trim()
        const weight = parseFloat(col.width)
        return `${weight > 0 ? weight : defaultWeight}fr`
      })

      if (hasRowDetails.value) {
        return [...widths, chevronWidth].join(' ')
      } else {
        return [...widths].join(' ')
      }
    })

    // DOCUMENT BREADCRUMB
    const formatCiteType = (str) => str?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

    const getLabel = (item) => {
      if (!item) return null
      return item.title || formatCiteType(item.citeType)
    }

    // Breadcrumb segments for a passage: rendered as tags in the link
    const buildBreadcrumbParts = (hit) => {
      const parts = [
        ...(hit.ancestors || []).map(getLabel),
        getLabel(hit)
      ].filter(Boolean)

      if (!parts || parts.length === 0) {
        return ['Document entier']
      }
      return parts.filter(Boolean)
    }

    // The only passage of a row has no breadcrumb when it would just repeat the title of the row
    const hitBreadcrumbParts = (hit, row) => {
      const parts = buildBreadcrumbParts(hit)
      const isOnlyPassage = (row.hits?.length ?? 1) <= 1
      return isOnlyPassage && parts.length === 1 && parts[0] === getLabel(row) ? [] : parts
    }

    // With previews, a click on the row unfolds the preview
    const onNoticeRowClick = (item, event) => {
      if (props.hasPreviews && hasRowDetail(item)) {
        event.preventDefault()
        toggle(item.identifier)
        return
      }
      goToPassage(item, event)
    }

    // With previews, the title opens the passage, not the preview
    const onNoticeTitleClick = (item, colIndex, event) => {
      if (!props.hasPreviews || colIndex !== 0) return
      event.stopPropagation()
      goToPassage(item, event)
    }

    const goToPassage = async (item, event) => {
      if (
        !item.passageUrl ||
        event?.metaKey ||
        event?.ctrlKey ||
        event?.shiftKey ||
        event?.button === 1
      ) return

      event.preventDefault()
      await router.push(item.passageUrl)
    }

    // NAVIGATION
    const setStateCollection = (collId) => {
      store.commit('setCollectionId', collId)
    }

    const buildDocumentRoute = (item) => {
      if (props.isDocProjectIdIncluded) {
        return {
          name: 'Document',
          params: {
            collId: item.projectIdentifier,
            id: item.identifier
          }
        }
      }
      return {
        name: 'Document',
        params: { id: item.identifier }
      }
    }

    const getTableHref = (item) => {
      const to = buildDocumentRoute(item)
      return router.resolve(to).href
    }

    const goToPageTable = async (item, event) => {
      if (
        event?.metaKey ||
        event?.ctrlKey ||
        event?.shiftKey ||
        event?.button === 1
      ) return

      event.preventDefault()
      setStateCollection(item.parent)
      await router.push(buildDocumentRoute(item))
    }

    return {
      pageNumber,
      bucketsCount,
      showNotIndexed,
      showAwaitingTerm,
      showConfigWarning,
      showNoResults,
      isHighlights,
      hasRowDetails,
      hasRowDetail,
      toggle,
      isOpen,
      allRowsOpened,
      toggleAllRows,
      toggleAllHits,
      areAllHitsShown,
      childrenCountLabel,
      isPassagesToggleVisible,
      visibleHits,
      columns,
      table,
      filters,
      sort,
      totalPages,
      getRowValue,
      paginated,
      resultsSummaryText,
      toggleSort,
      hitBreadcrumbParts,
      getTableHref,
      goToPageTable,
      goToPassage,
      onNoticeRowClick,
      onNoticeTitleClick,
      tableVariant,
      gridTemplateColumns
    }
  }
}
</script>
<style scoped>

.pagination {
  padding-bottom: 20px;
  margin-bottom: 0;
}

.pagination-bottom {
  padding-top: 20px;
}

.list-mode .pagination-bottom {
  border-bottom: none;
}

/* GLOBAL */
.list-mode {
  width: 100%;
  display: block;
  --row-gap: 0px;
  --column-gap: 60px;
}
.list-mode-wrapper {
  width: 100%;
  border-bottom: 4px solid var(--fill-color);
}

.list-mode-wrapper.without-bottom-pagination {
  margin-bottom: 98px;
}

.list-mode .tree {
  padding-bottom: 36px;
}

.list-mode li::before {
  display: none !important;
}

/* HEADER + ROWS */
.list-mode .container {
  max-width: none !important;
}

/* Grid is calculated from number of columns, however a state display (no results, error) has a full-width unique cell */
.empty-row .li.container {
  grid-template-columns: 1fr !important;
  cursor: default;
}

.empty-row .cell {
  padding: 1.5rem 0;
  font-style: italic;
  color: #555;
}

.empty-row--not-indexed .cell {
  font-style: normal;
  color: #8a5a00;
}

.list-mode .li.container {
  display: grid;
  grid-template-columns: var(--grid-template-columns);
  align-items: center;
  width: 100%;
  gap: var(--row-gap) var(--column-gap);

  font-family: var(--font-primary), sans-serif;
  font-size: var(--font-default-size);
  font-weight: 500;
  line-height: 1.5;
  color: #000000;
}

/* HEADER */
.list-mode .header {
  font-weight: 500;
  padding: 20px 0;
}

/* HEADER CELL */
.list-mode .header-cell {
  display: flex;
  flex-direction: column;
  font-weight: 500 !important;
}
.list-mode .header-cell > span {
  display: block;
  border-bottom: 3px solid #DCDCDC;
  margin-bottom: 15px;
}

.list-mode .header-cell-fields {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;

  cursor: pointer;

  font-weight: 500 !important;
}

/* Search results: no grey line under each header, the wide collection
   line under the whole header row instead of above it (on the pagination) */
.list-mode .header-cell.search {
  padding-bottom: 0;
  margin-bottom: 0;
}
.list-mode-wrapper.search-results .header.search-header {
  /* the line close under the headers */
  padding-bottom: 8px;
  border-bottom: 4px solid var(--fill-color);
}
/* Same side padding as the rows (.row): same grid, so each column's text
   starts under its header's sort icon. Below 1024px the rows no longer
   follow the headers' grid. */
@media screen and (min-width: 1025px) {
  .list-mode-wrapper.search-results .header.search-header {
    padding-left: 15px;
    padding-right: 15px;
  }
}
.list-mode .pagination.search-results {
  border-bottom: none;
}

/* ROW */
.list-mode .row {
  width: 100%;
  padding: 15px;
  border-bottom: 1px solid #eee;
  cursor: pointer;
}

/* HOVER */
.list-mode .row:hover {
  background: #fafafa;
}

/* HIGHLIGHTS OPENED */
.list-mode .row.is-selected {
  background-color: #e3e3e3;
}

/* CELLS */
.list-mode .cell {
  /*
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0; /* important for ellipsis */
}

.list-mode .cell a {
  font-size: var(--font-default-size);
  font-weight: 400;
  color: #000000;

  &:hover {
    text-decoration: var(--text-decoration-hover);
  }
}

.list-mode .cell a:empty {
  display: none;
}

.list-mode .cell:nth-child(2n) a {
  color: #5a5a5a;
}

.list-mode .cell:nth-child(2n + 1) a {
  color: #000000;
}

/* The other form of the title found by the search, after the title, in the
   weight of the row rather than that of the link */
.list-mode .cell .matched-form {
  font-style: italic;
  font-weight: 500;
}

/* The passage a sub-passage is read in, after its title: "(< FELTRUM)".
   The space before it is a margin of what precedes, outside its clickable area */
.list-mode .cell a.parent-passage {
  color: #5a5a5a;
}
.list-mode .cell a.passage-link:has(+ a.parent-passage) {
  margin-right: .4em;
}

/* With previews, the row unfolds the preview: the text of its links is underlined */
.list-mode .cell a.passage-link .link-text,
.list-mode .cell a.parent-passage .link-text {
  text-decoration: var(--text-decoration-hover);
}
.list-mode .cell a.parent-passage:hover {
  text-decoration: none;
}

/* Start of the content of a notice row, two lines, on the grey of the passages */
.list-mode .cell .row-preview {
  margin: 0;
  position: relative;
  padding: 1rem 1rem 1rem 2.5rem;
  background-color: #f1f1f1;
  white-space: normal;
  /* same text as the full-text fragments */
  font-family: inherit;
  color: #5a5a5a;
  font-size: 15px;
  line-height: 1.4;
}
/* Quotation mark before the preview, upside down, in the collection colour */
.list-mode .cell .row-preview::before {
  content: "“";
  position: absolute;
  left: 1rem;
  top: 0;
  font-size: 2.1rem;
  line-height: 1;
  color: var(--fill-color);
  font-family: Georgia, serif;
  font-weight: 700;
  transform: scaleY(-1);
}

.list-mode .cell .row-preview-text {
  display: block;
  max-height: 2.8em; /* two lines */
  overflow: hidden;
}
/* The term searched, as in the full-text fragments */
.list-mode .cell .row-preview-text :deep(mark) {
  background-color: #ffe066;
  color: inherit;
}
/* ●●● as between the full-text fragments, right after the text */
.list-mode .cell .row-preview-text::after {
  content: " ●●●";
  font-size: .7em;
  /* bottom of the ● on the baseline of the text */
  position: relative;
  top: .1em;
  white-space: pre-wrap;
  padding-left: 1px;
  color: var(--fill-color);
}

/* Grey container: the passages and their toggle, the toggle is inside it */
.list-mode .cell .hits-container {
  padding: 1rem;
  background-color: #f1f1f1;
}

.list-mode .cell .hits-list {
  list-style-type: none;
  margin: 0;
  padding: 0;
}

.list-mode .cell .hits-list > li {
  margin-bottom: 1rem;
}
.list-mode .cell .hits-list > li:last-child {
  margin-bottom: 0; /* no margin on last child */
}

.list-mode .cell .hits-list > li > a.hit-breadcrumb {
  /* a single tag for the entire breadcrumb: the segments are text
   inside it, they wrap and can break across lines */
  display: inline-block;
  padding: .2rem .5rem;
  border: 1px solid #4a4a4a;
  border-radius: 12px;
  background: #ffffff;
  text-decoration: none;
  cursor: pointer;
}

/* segments: plain text inside the wrapper tag */
.list-mode .cell .hits-list .hit-breadcrumb-tag {
  color: #4a4a4a;
  font-family: var(--font-primary), sans-serif;
  /* hierarchy: document line (16px) > passage breadcrumb (15px) */
  font-size: 15px;
  font-weight: 500;
  line-height: 1.4;
  word-break: break-word;
}

.list-mode .cell .hits-list .hit-breadcrumb-sep {
  margin: 0 .3rem;
  color: var(--fill-color);
  font-size: 15px;
}

.list-mode .cell .hits-list > li > a.hit-breadcrumb:hover {
  background: var(--fill-color);
  border-color: var(--fill-color);
}

.list-mode .cell .hits-list > li > a.hit-breadcrumb:hover .hit-breadcrumb-tag,
.list-mode .cell .hits-list > li > a.hit-breadcrumb:hover .hit-breadcrumb-sep {
  color: #ffffff;
}

.list-mode .cell .hits-list > li > ul {
  margin-top: 1rem;
  padding-left: 1rem;
  list-style-type: none;
}
/* Without breadcrumb: the text alone, centred in the grey container */
.list-mode .cell .hits-list > li > ul:first-child {
  margin-top: 0;
}

.list-mode .cell .hits-list > li > ul > li {
  /* inline: the fragments follow each other in the flow, separated by ●●● */
  display: inline;
  color: #5a5a5a;
  font-size: 15px;
  line-height: 1.4;
}

/* Separator between fragments (the API no longer returns "...": see
   commented-out add_ellipsis in dots_es/api/search.py) */
.list-mode .cell .hits-list > li > ul > li:not(:last-child)::after {
  content: " ●●● ";
  white-space: pre-wrap;
  padding-left: 5px;
  padding-right: 5px;
  color: var(--fill-color);
}

.list-mode .cell .hits-list > li > ul > li > span {
  display: inline;
  word-break: break-word;
  &:deep(mark) {
    border-left: none;
    background-color: #ffe066;
  }
}

.list-mode .cell .hits-list > li > ul > li:last-child {
  margin-bottom: 0; /* pas de margin sur le dernier */
}

.list-mode .cell .hits-list em {
  background-color: #ffe066 !important;
  font-weight: bold;
}

/* Fold icon: sticks in the middle of the viewport height while scrolling the
   expanded passages, on the right of the grey container. The 14px shift is
   half the 28px button, so the button is centred; z-index below the stuck
   header (22); the header height and shift are set by SearchPage */
.list-mode .cell .hits-fold-row {
  position: sticky;
  top: calc(
    var(--search-header-height, 0px)
    + var(--search-bar-stuck-shift, 0px)
    + (100dvh - var(--search-header-height, 0px) - var(--search-bar-stuck-shift, 0px)) / 2
    - 14px
  );
  z-index: 21;
  display: flex;
  justify-content: flex-end;
  /* As tall as the button and without negative margin (sticking keeps the
     margin box inside the grey container's padding): it stops with the whole
     button inside. The passages give that height back by rising under it:
     like the "back to top" button, the icon floats over them */
  height: 28px;
}
.list-mode .cell .hits-fold-row + .hits-list {
  margin-top: calc(-28px - .5rem);
}

@media screen and (max-width: 768px) {
  .list-mode .cell .hits-fold-row {
    height: 24px;
  }
  .list-mode .cell .hits-fold-row + .hits-list {
    margin-top: calc(-24px - .5rem);
  }
}

/* Fold and "see all" squares: centred on the resource rows' open/close
   caret (24px, see .chevron-up). The margin is the caret's centre from the
   right edge, minus half the square (28px; 24px under 768px) and the grey
   container's padding (1rem; 14px under 768px). The caret's centre: the
   row's 15px padding + 12px; then, below 1024px, its right: 20px + 12px;
   under 640px, --mobile-margin + 12px */
.list-mode .cell .hits-fold-row,
.list-mode .cell .hits-toggle-row {
  margin-right: calc(15px + 12px - 28px / 2 - 1rem);
}
@media screen and (max-width: 1024px) {
  .list-mode .cell .hits-fold-row,
  .list-mode .cell .hits-toggle-row {
    margin-right: calc(20px + 12px - 28px / 2 - 1rem);
  }
}
@media screen and (max-width: 768px) {
  .list-mode .cell .hits-fold-row,
  .list-mode .cell .hits-toggle-row {
    margin-right: calc(20px + 12px - 24px / 2 - 14px);
  }
}
@media screen and (max-width: 640px) {
  .list-mode .cell .hits-fold-row,
  .list-mode .cell .hits-toggle-row {
    margin-right: calc(var(--mobile-margin) + 12px - 24px / 2 - 14px);
  }
}

/* Same look as the "back to top" arrow, smaller and square: a chevron in the
   collection colour on white, with its own background so the passages do not
   show through while it sticks */
.list-mode .cell .hits-fold,
.list-mode .cell .hits-toggle-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 2px solid var(--fill-color);
  border-radius: var(--button-border-radius);
  background: #ffffff;
  color: var(--fill-color);
}

.list-mode .cell .hits-fold {
  cursor: pointer;
}

/* Expanded: the fold button is the active state, in plain collection colour */
.list-mode .cell .hits-fold.is-active {
  background: var(--fill-color);
  color: #ffffff;
}

.list-mode .cell .hits-fold :deep(.icon-wrapper),
.list-mode .cell .hits-toggle-box :deep(.icon-wrapper) {
  width: 12px;
  height: 12px;
}

/* The fold caret 1.5px thick on screen (the "see all" one keeps the
   icon's 2 units, about 0.9px): the 12px icon draws
   a 26-unit viewBox, so 1.5 * 26 / 12 units, written as a literal length (a
   unitless calc() is ignored by some browsers here); not clipped at the
   viewBox edges */
.list-mode .cell .hits-fold.is-active :deep(svg) {
  overflow: visible;
}
.list-mode .cell .hits-fold.is-active :deep(path) {
  stroke-width: 3.25px;
}

.list-mode .cell .hits-fold.is-active:hover {
  background: color-mix(in srgb, var(--fill-color) 85%, #000000);
}

@media screen and (max-width: 768px) {
  .list-mode .cell .hits-fold,
  .list-mode .cell .hits-toggle-box {
    width: 24px;
    height: 24px;
  }
}

/* Passages toggle: bottom of the grey container, aligned to the right */
.list-mode .cell .hits-toggle-row {
  display: flex;
  justify-content: flex-end;
  margin-top: .5rem;
}

.list-mode .cell .hits-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--fill-color);
  font-family: var(--font-primary), sans-serif;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
}

.list-mode .cell .hits-toggle:hover {
  text-decoration: var(--text-decoration-hover);
}

/* Chevron box of the collapsed toggle: square like the sticky fold button,
   next to the label rather than around it */
.list-mode .cell .hits-toggle-box {
  flex: none;
}

/* Open/close the hits of a full-text row: small, in the collection colour,
   24px with its hit area */
.list-mode .cell.chevron-down a,
.list-mode .cell.chevron-up a {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  /* Hit area grown to the height of the row, without moving the drawing nor the layout:
     the padding is given back by the negative margin; even sides keep the cross centred */
  box-sizing: content-box;
  padding: 16px 12px;
  margin: -16px -12px;
  text-decoration: none !important;
  border-bottom: none !important;
}

.list-mode .cell.chevron-down a:hover,
.list-mode .cell.chevron-up a:hover {
  background-color: transparent !important;
  text-decoration: none !important;
}

/* Drawn with 2.5px strokes: the SVGs' thin lines vanish at this size */
.list-mode .cell.chevron-up a,
.list-mode .cell.chevron-down a {
  position: relative;
}

/* Closed: a "v" */
.list-mode .cell.chevron-up a::before {
  content: "";
  width: 9px;
  height: 9px;
  border-right: 2.5px solid var(--fill-color);
  border-bottom: 2.5px solid var(--fill-color);
  transform: translateY(-2px) rotate(45deg);
}

/* Opened: a cross */
.list-mode .row.is-selected .cell.chevron-down a::before,
.list-mode .row.is-selected .cell.chevron-down a::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 15px;
  height: 2.5px;
  border-radius: 1px;
  background: var(--fill-color);
}
.list-mode .row.is-selected .cell.chevron-down a::before {
  transform: translate(-50%, -50%) rotate(45deg);
}
.list-mode .row.is-selected .cell.chevron-down a::after {
  transform: translate(-50%, -50%) rotate(-45deg);
}

/* Open/close all the rows: the closed rows' "v" topped with a line,
   flipped (line under a "^") once they are all opened */
.list-mode .chevron-header-cell {
  justify-content: flex-end;
}
.list-mode .rows-toggle-all {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  transition: transform .2s ease;

  &::before {
    content: "";
    width: 13px;
    height: 2.5px;
    border-radius: 1px;
    background: var(--fill-color);
  }
  &::after {
    content: "";
    width: 9px;
    height: 9px;
    border-right: 2.5px solid var(--fill-color);
    border-bottom: 2.5px solid var(--fill-color);
    transform: translateY(-3px) rotate(45deg);
  }
  &.opened {
    transform: rotate(180deg);
  }
}

/* FILTER */
.list-mode .filter {
  width: 100%;
}

.list-mode .input-wrapper {
  position: relative;
  display: block;
  width: 100%;
}

.list-mode .filter,
.list-mode .range-filter input {
  height: auto;
  padding: 7px 28px 7px 6px; /* space for icon */
  font-family: var(--font-primary), sans-serif;
  font-weight: 400;
  font-size: 18px;
  line-height: 1;
  border: 1px solid #cecece;
  border-radius: 4px;
  outline: none;
  width: 100%;

  &:focus {
    border-color: var(--fill-color);
  }
}

.list-mode .clear-icon {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  cursor: pointer;
  stroke: white;
  stroke-width: 2;
  fill: var(--fill-color);
}

/* RANGE */
.list-mode .range-filter {
  display: flex;
  gap: 10px;
}

.list-mode .range-filter .input-wrapper {
  width: 50%;
}

/* ICON */
.list-mode .icons {
  display: flex;
  flex-direction: column;
  width: 38px;
  height: 38px;
  min-width: 38px;
  min-height: 38px;
  font-size: 10px;
  color: white;
}

/* CLEAN TREE STUFF */
.list-mode .toc-toggle {
  display: none;
}

.list-mode .is-tree-opened {
  display: none;
}

.list-mode li {
  margin-left: 0 !important;
  list-style: none;
  padding: 1px 0 !important;
}

.list-mode li .container .cell:first-child {
  /* padding-left: 5px; */
}

.list-mode .menu {
  padding: 0 !important;
  background-color: transparent;
}

.list-mode .collection-toc-area,
.list-mode .collection-toc-area-header {
  display: none;
}

.skeleton {
  height: 14px;
  width: 100%;
  border-radius: 4px;
  background: linear-gradient(
    90deg,
    #eee 25%,
    #ddd 37%,
    #eee 63%
  );
  background-size: 400% 100%;
  animation: shimmer 1.4s ease infinite;
}

@keyframes shimmer {
  0% {
    background-position: 100% 0;
  }
  100% {
    background-position: -100% 0;
  }
}

/* Chrome, Safari, Edge, Opera */
input::-webkit-outer-spin-button,
input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

/* Firefox */
input[type=number] {
  -moz-appearance: textfield;
}


@media screen and (max-width: 1320px) {
  .list-mode {
    --column-gap : 20px;
  }
}

@media screen and (max-width: 1024px) {

  .list-mode.tree,
  .list-mode .pagination {
    width: auto;
    margin-left: -10px;
    margin-right: -10px;
  }

  .list-mode.tree > .list-header,
  .list-mode.tree > li > .li.container.row,
  .list-mode .pagination {
    padding-left: 20px;
    padding-right: 20px;
  }

  /* Pagination bottom margin: collection pages only; on search results it
     added 20px above the header */
  .pagination.collection-results {
    margin-bottom: 20px;
  }

  /* Border under the header: from 1024px on collection pages; for
     search results, at every width (.header.search-header) */
  .collection-results .list-header {
    border-bottom: 2px solid var(--fill-color);
  }

  /* Table header */

  .list-header {
    margin-bottom: 0;

    & > .header {
      border-bottom: none;

      /* If on search field in header */
      & > .header-cell:only-child {
        & > span {
          flex: auto 0 0;
          max-width: unset;
        }
        & > .header-cell-fields {
          flex: 1;
        }
      }
    }
  }

  /* Table header: no bottom padding below 1024px; left/right padding matches
     the pagination and rows, to align the first th with the result count.
     NB: .list-header padding (li, above) does not apply, overridden by
     .list-mode li { padding: 1px 0 !important }. */
  .list-mode .header {
    padding-bottom: 0;
    padding-left: 20px;
    padding-right: 20px;
  }

  /* Label truncated to 60px next to the fields: not for the search results
  header (.search-header), which remains in columns (see 768px) */
  .list-mode .li.container:not(.search-header) > .header-cell {
    flex-direction: row;
    align-items: center;
    gap: 10px;
    margin-bottom: 15px;

    & > span {
      flex: 60px 0 0;
      border-bottom: none;
      margin-bottom: 0;

      max-width: 60px;
      text-overflow: ellipsis;
      overflow: hidden;
    }

    & > .header-cell-fields {
      flex: calc(100% - 70px) 0 0;
    }
  }

  .list-mode .range-filter {
    width: 100%;
  }

  /* Stacked rows (cards); the search results header keeps its grid */
  .list-mode .li.container:not(.search-header) {
    display: block !important;

    &.header {
      padding: 5px 12px 10px;
    }
  }

/* Full-text results chevron: in card mode */
  .list-mode .li.container.row {
    position: relative;
  }

  .list-mode .cell.chevron-up,
  .list-mode .cell.chevron-down {
    position: absolute;
    top: 0;
    bottom: 0;
    right: 20px;
    width: auto;
    display: flex;
    align-items: center;
  }

  /* Prevent collision with chevron (24px + gap) */
  .list-mode .li.container.row > .cell:not(.chevron-up):not(.chevron-down) {
    padding-right: 32px;
  }

  /* Table rows */

  .list-mode > li > .li.container > .cell:first-child a:not(.parent-passage) {
    color: #000000;
  }

  /* Same size as the title: 16px, 14px under 768px (--font-default-size) */
  .list-mode .cell:not(:nth-child(1)) a,
  .list-mode .cell:nth-child(2n) a {
    font-size: var(--font-default-size);
    color: #333333;
  }

  .list-mode > li:nth-child(2) .li.container {
    padding-top: 20px;
  }
}


@media screen and (max-width: 768px) {

  /* Search results: the wide line under the header row is already there
     at every width (.header.search-header) */

  .list-mode-wrapper {
    width: auto;
    padding-left: var(--mobile-margin);
    padding-right: var(--mobile-margin);
    margin-left: calc(-1 * var(--mobile-margin));
    margin-right: calc(-1 * var(--mobile-margin));
  }

  .list-mode .li.container.search-header {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    /* the open/close all button out of the columns, above the rows' chevron */
    position: relative;
    padding-right: 52px;

    & > .chevron-header-cell {
      position: absolute;
      top: 20px;
      right: 20px;
      height: var(--button-size);
      justify-content: center;
    }
  }

  /* Sort icon above its label, left-aligned; no border or padding below the
     cell; sort icons sized like the pagination navigation buttons
     (--button-size, reduced at the same breakpoint) */
  .list-mode .header-cell.search {
    min-width: 0;
    border-bottom: none;
    padding-bottom: 0;

    & > .header-cell-fields {
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    & span {
      overflow-wrap: anywhere;
    }

    & .icons {
      width: var(--button-size);
      height: var(--button-size);
      min-width: var(--button-size);
      min-height: var(--button-size);
    }
  }

}

@media screen and (max-width: 640px) {

  .list-mode.tree,
  .list-mode .pagination {
    margin-left: calc(-1 * var(--mobile-margin));
    margin-right: calc(-1 * var(--mobile-margin));
  }

  .list-mode.tree > li {
    padding: 0;
  }

  .list-mode.tree > .list-header,
  .list-mode.tree > li > .li.container.row,
  .list-mode .pagination {
    padding-left: var(--mobile-margin);
    padding-right: var(--mobile-margin);
  }

  /* Same padding as rows at this screen size */
  .list-mode .cell.chevron-up,
  .list-mode .cell.chevron-down {
    right: var(--mobile-margin);
  }

  /* Table header: same left-right padding as pagination and text */
  .list-mode .header {
    padding-left: var(--mobile-margin);
    padding-right: var(--mobile-margin);
  }

  /* Search results table header: centered columns (as number of results) */
  .list-mode .li.container.search-header {
    column-gap: var(--mobile-margin);
    padding-right: calc(var(--mobile-margin) + 32px);

    /* above the rows' chevron, moved in the same way */
    & > .chevron-header-cell {
      right: var(--mobile-margin);
    }
  }

  .list-mode .header-cell.search {
    & > .header-cell-fields {
      align-items: center;
      text-align: center;
    }
  }

}


</style>