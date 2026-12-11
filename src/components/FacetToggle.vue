<template>
  <!-- searchConfig.facetToggle: the two values of a facet side by side, one always selected -->
  <div
    class="facet-toggle"
    role="radiogroup"
    :aria-label="label"
  >
    <button
      v-for="value in values"
      :key="value.id"
      type="button"
      class="facet-toggle-option"
      :class="{ selected: value.selected }"
      role="radio"
      :aria-checked="value.selected"
      @click="!value.selected && $emit('select', value)"
    >
      {{ value.label }}
    </button>
  </div>
</template>

<script>
export default {
  name: 'FacetToggle',

  props: {
    // [{ id, label, selected }]
    values: {
      type: Array,
      required: true
    },
    label: {
      type: String,
      default: ''
    }
  },

  emits: ['select']
}
</script>

<style scoped>
/* A grey pill, the selected value filled with the collection colour */
.facet-toggle {
  display: inline-flex;
  background-color: #ddd;
  border-radius: 18px;
}
.facet-toggle-option {
  padding: 0 15px;
  font-family: Barlow, sans-serif;
  font-size: 14px;
  line-height: 36px;
  color: #828282;
  background: none;
  border: none;
  border-radius: 18px;
  cursor: pointer;
  transition: background-color .2s ease, color .2s ease;

  &.selected {
    color: #fff;
    background-color: var(--fill-color);
    cursor: default;
  }
}
/* Narrow screens: 30px high, 8px on the sides */
@media screen and (max-width: 640px) {
  .facet-toggle {
    border-radius: 15px;
  }
  .facet-toggle-option {
    padding: 0 8px;
    line-height: 30px;
    border-radius: 15px;
  }
}
</style>
