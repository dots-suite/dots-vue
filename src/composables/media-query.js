import { onBeforeUnmount, ref } from 'vue'

// Whether a CSS media query matches, kept up to date
export default function useMediaQuery (query) {
  const list = window.matchMedia(query)
  const matches = ref(list.matches)
  const update = (event) => { matches.value = event.matches }
  list.addEventListener('change', update)
  onBeforeUnmount(() => list.removeEventListener('change', update))
  return matches
}
