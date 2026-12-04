<template>
  <!-- Under the search bar, as wide as it: the first matches of the term
       being typed (use-search-autocomplete.js) -->
  <ul
    :id="listId"
    class="search-autocomplete"
    role="listbox"
    aria-label="Suggestions"
  >
    <li
      v-for="(item, index) in items"
      :id="`${listId}-${index}`"
      :key="item.id"
      role="option"
      :aria-selected="index === activeIndex"
      :aria-expanded="item.expandable ? item.expanded : null"
      :class="`is-${item.kind || 'match'}`"
    >
      <!-- A real link (new tab with Ctrl or the middle button); the mousedown
           does not take the focus from the input, which would close the list -->
      <a
        :href="hrefOf(item)"
        class="search-autocomplete-item"
        :class="{ 'is-active': index === activeIndex }"
        @mousedown.prevent
        @click="onClick($event, item)"
      >{{ item.label }}</a>
      <!-- Unfolds the match's children, as the caret of the results -->
      <button
        v-if="item.expandable"
        type="button"
        class="search-autocomplete-caret"
        :class="{ 'is-expanded': item.expanded }"
        tabindex="-1"
        :aria-expanded="item.expanded"
        :aria-label="item.expanded ? `Replier ${item.label}` : `Déplier ${item.label}`"
        :title="item.expanded ? 'Replier' : 'Déplier'"
        @mousedown.prevent
        @click="$emit('toggle', item)"
      />
    </li>
  </ul>
</template>

<script>
import { useRouter } from 'vue-router'

export default {
  name: 'SearchAutocomplete',

  props: {
    // [{ id, label, route, kind, expandable, expanded }] from useSearchAutocomplete
    items: {
      type: Array,
      required: true
    },
    activeIndex: {
      type: Number,
      default: -1
    },
    // Referenced by the input's aria-controls and aria-activedescendant
    listId: {
      type: String,
      required: true
    }
  },

  emits: ['choose', 'toggle'],

  setup (props, { emit }) {
    const router = useRouter()

    const hrefOf = (item) => router.resolve(item.route).href

    // A plain click goes through the router; Ctrl, Shift, Cmd or the middle
    // button keep the browser's behaviour
    const onClick = (event, item) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      emit('choose', item)
    }

    return { hrefOf, onClick }
  }
}
</script>

<style scoped>
/* Hangs from the bar's bottom edge, over what follows */
.search-autocomplete {
  position: absolute;
  top: calc(100% + 4px);
  left: -1px;
  right: -1px;
  z-index: 30;
  max-height: min(60vh, 420px);
  margin: 0;
  padding: 4px 0;
  overflow-y: auto;
  list-style: none;
  border: 1px solid var(--fill-color);
  border-radius: 6px;
  background-color: #ffffff;
  box-shadow: 0 6px 16px rgba(0, 0, 0, .12);
  font-family: var(--font-primary), sans-serif;
  text-align: left;
}

.search-autocomplete li {
  position: relative;
}

.search-autocomplete-item {
  display: block;
  padding: 7px 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #1a1a1a;
  font-size: 16px;
  text-decoration: none;

  &:hover,
  &.is-active {
    background-color: color-mix(in srgb, var(--fill-color) 10%, #ffffff);
    color: var(--fill-color);
    text-decoration: none;
  }
}

/* Room on the right for the caret */
li.is-match:has(> .search-autocomplete-caret) > .search-autocomplete-item {
  padding-right: 40px;
}

/* Children of a match: indented, in italics */
li.is-child > .search-autocomplete-item,
li.is-more > .search-autocomplete-item {
  padding: 5px 14px 5px 32px;
  font-size: 15px;
  font-style: italic;
}

li.is-more > .search-autocomplete-item {
  color: #6b6b6b;
}

/* A "v", "^" once unfolded; drawn as the results' caret */
.search-autocomplete-caret {
  position: absolute;
  top: 50%;
  right: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  transform: translateY(-50%);

  &::before {
    content: "";
    width: 9px;
    height: 9px;
    border-right: 2.5px solid var(--fill-color);
    border-bottom: 2.5px solid var(--fill-color);
    transform: translateY(-2px) rotate(45deg);
  }

  &.is-expanded::before {
    transform: translateY(2px) rotate(-135deg);
  }
}
</style>
