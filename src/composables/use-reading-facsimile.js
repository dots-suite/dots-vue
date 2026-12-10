import { onBeforeUnmount, onMounted, unref, watch } from 'vue'

// The text's page breaks whose canvas is known (PageBreak)
const PAGE_BREAKS = '#text-view .pb-component[data-canvas-id]'
// The page read is the last one starting above this height of the window
const READING_LINE = 0.4
// The reader moving the text: a canvas chosen in the viewer gives way to the reading
const READER_EVENTS = ['wheel', 'touchmove', 'keydown']

const pageBreaks = () => Array.from(document.querySelectorAll(PAGE_BREAKS))

const facsimileOf = (pageBreak, align) => ({
  manifestId: pageBreak.dataset.manifestId,
  canvasId: pageBreak.dataset.canvasId,
  align
})

// Bottom of the document's sticky navigation bar, under which a page is brought
const navigationBottom = () =>
  Math.round(document.querySelector('nav.navigation-row')?.getBoundingClientRect().bottom || 80)

/**
 * Reading follow of the image column (facsimileViewer "image"): the canvas
 * of the page being read, as the text scrolls. A canvas chosen in the viewer
 * or on a thumbnail holds until the reader moves the text (wheel, touch, keys).
 *
 * @param {object} options
 * - enabled: ref, true while the text is shown (its page breaks give the page read)
 * - manifestId: ref, the main manifest: only its page breaks give the page read (not a witness's)
 * - onRead: called with { manifestId, canvasId, align } of the page read; align 'end'
 *   when the reading went back to it: the text read is at the bottom of its image
 */
export default function useReadingFacsimile ({ enabled, manifestId, onRead }) {
  let isHeld = false
  let isPlanned = false
  // The page break read last, to tell a reading going back
  let lastRead = null

  const update = () => {
    isPlanned = false
    if (!unref(enabled) || isHeld) return
    const main = unref(manifestId)
    const breaks = pageBreaks().filter(element => !main || element.dataset.manifestId === main)
    if (!breaks.length) return
    const line = window.innerHeight * READING_LINE
    let index = 0
    while (index + 1 < breaks.length && breaks[index + 1].getBoundingClientRect().top <= line) index++
    const read = breaks[index]
    if (read === lastRead) return
    const isBack = lastRead !== null && breaks.indexOf(lastRead) > index
    lastRead = read
    onRead(facsimileOf(read, isBack ? 'end' : 'start'))
  }

  const schedule = () => {
    if (isPlanned) return
    isPlanned = true
    requestAnimationFrame(update)
  }

  // A choice released: the next scroll shows the page read again, even the same one
  const release = () => {
    if (!isHeld) return
    isHeld = false
    lastRead = null
  }

  // Holds the canvas chosen in the viewer, and brings the text to its page
  // under the navigation bar, without going past the end of the text;
  // behavior 'instant' when the text has just been shown again
  const choose = (canvasId, behavior = 'smooth') => {
    isHeld = true
    const pageBreak = pageBreaks().find(element => element.dataset.canvasId === canvasId)
    if (!pageBreak) return
    const top = navigationBottom()
    const rect = pageBreak.getBoundingClientRect()
    if (rect.top >= top && rect.top <= top + window.innerHeight * 0.25) return
    const textBottom = document.getElementById('text-view')?.getBoundingClientRect().bottom
    let y = rect.top + window.scrollY - top - 12
    if (textBottom !== undefined) y = Math.min(y, textBottom + window.scrollY - window.innerHeight + 24)
    window.scrollTo({ top: Math.max(0, Math.min(y, rect.top + window.scrollY)), behavior })
  }

  // Holds a canvas without moving the text (a thumbnail of the text)
  const hold = () => { isHeld = true }

  // Enabled again: the page read now, unless a choice holds
  watch(() => unref(enabled), (isEnabled) => { if (isEnabled) schedule() })

  onMounted(() => {
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    READER_EVENTS.forEach(type => window.addEventListener(type, release, { passive: true }))
  })

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    READER_EVENTS.forEach(type => window.removeEventListener(type, release))
  })

  return { choose, hold }
}
