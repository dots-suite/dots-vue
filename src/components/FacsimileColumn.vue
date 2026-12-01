<template>
  <!-- The facsimile beside the text, at its own width (facsimileViewer: "image"),
       in place of Mirador: a bar to browse, size and enlarge it, the image
       scrolling under it -->
  <div
    v-if="canvas"
    class="facsimile-column"
    :style="{ '--facsimile-width': `${displayWidth}px` }"
  >
    <div class="facsimile-column-bar">
      <button
        type="button"
        aria-label="Image précédente"
        title="Image précédente"
        :disabled="index <= 0"
        @click="go(-1)"
      >
        <svg
          class="facsimile-column-arrow"
          viewBox="0 0 10 10"
          aria-hidden="true"
        >
          <path d="M8 1 L2 5 L8 9 Z" />
        </svg>
      </button>
      <span class="facsimile-column-position">{{ index + 1 }} / {{ canvases.length }}</span>
      <button
        type="button"
        aria-label="Image suivante"
        title="Image suivante"
        :disabled="index >= canvases.length - 1"
        @click="go(1)"
      >
        <svg
          class="facsimile-column-arrow"
          viewBox="0 0 10 10"
          aria-hidden="true"
        >
          <path d="M2 1 L8 5 L2 9 Z" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Réduire l'image"
        title="Réduire l'image"
        :disabled="!smallerWidth"
        @click="resize(smallerWidth)"
      >
        <svg
          class="facsimile-column-sign"
          viewBox="0 0 10 10"
          aria-hidden="true"
        >
          <path d="M1.5 5 H8.5" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Agrandir l'image"
        title="Agrandir l'image"
        :disabled="!largerWidth"
        @click="resize(largerWidth)"
      >
        <svg
          class="facsimile-column-sign"
          viewBox="0 0 10 10"
          aria-hidden="true"
        >
          <path d="M1.5 5 H8.5 M5 1.5 V8.5" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Plein écran"
        title="Plein écran"
        @click="enlarge"
      >
        <svg
          class="facsimile-column-fullscreen"
          viewBox="0 0 10 10"
          aria-hidden="true"
        >
          <path d="M1 3.5 V1 H3.5 M6.5 1 H9 V3.5 M9 6.5 V9 H6.5 M3.5 9 H1 V6.5" />
        </svg>
      </button>
    </div>
    <div
      ref="scroller"
      class="facsimile-column-image"
    >
      <img
        :key="canvas.id"
        :src="imageUrl"
        :width="canvas.width || null"
        :height="canvas.height || null"
        :alt="canvas.label || 'Fac-similé'"
        @click="enlarge"
        @load="hasError = false"
        @error="hasError = true"
      >
      <!-- Same message as Mirador when the IIIF image server fails -->
      <p
        v-if="hasError"
        class="facsimile-column-error"
        role="status"
      >
        Image IIIF temporairement indisponible. Réessayer ultérieurement.
      </p>
    </div>
    <div
      v-if="canvas.label"
      class="facsimile-column-label"
    >
      {{ canvas.label }}
    </div>
    <ImageLightbox ref="lightbox" />
  </div>
</template>

<script>
import { computed, nextTick, ref, watch } from 'vue'
import { getCanvasImageUrl, getCanvases, getManifestId } from '@/composables/iiif-manifest'
import ImageLightbox from '@/components/ImageLightbox.vue'

// Widths offered by − and +, around the image's own width
const WIDTHS = [200, 260, 360, 480, 640]

// At most the half of the window, as Mirador; the whole of it at 768px and below
// (use-layout.js), where the column is shown alone, without the text
const maxShownWidth = () => window.innerWidth <= 768 ? window.innerWidth : window.innerWidth / 2

export default {
  name: 'FacsimileColumn',

  components: { ImageLightbox },

  props: {
    // Every manifest of the displayed item, [{ url, data }]
    manifests: {
      type: Array,
      default: () => []
    },
    // The canvas shown: { manifestId, canvasId, align }; align 'end' shows the bottom
    // of the image (the reading went back to it), else its top
    facsimile: {
      type: Object,
      default: () => ({})
    },
    // The canvases of the text shown, in its order, [{ manifestId, canvasId }]: the column
    // browses them only (an article's columns), the rest of the manifest is reached by
    // the fragments before and after; without them, every canvas of the manifest
    textCanvases: {
      type: Array,
      default: () => []
    }
  },

  emits: ['update:facsimile'],

  setup (props, { emit }) {
    const scroller = ref(null)
    const lightbox = ref(null)
    const hasError = ref(false)
    // Chosen with − and +, kept from one image to the next; null for the image's own width
    const chosenWidth = ref(null)

    const manifest = computed(() =>
      props.manifests.find(({ data }) => getManifestId(data) === props.facsimile?.manifestId)?.data ??
      props.manifests[0]?.data
    )
    // Each canvas with the id of its manifest, [{ ...canvas, manifestId }]
    const manifestCanvases = computed(() => {
      const manifestId = getManifestId(manifest.value)
      return getCanvases(manifest.value).map(canvas => ({ ...canvas, manifestId }))
    })
    const textCanvasList = computed(() => {
      const byId = new Map(props.manifests.flatMap(({ data }) => {
        const manifestId = getManifestId(data)
        return getCanvases(data).map(canvas => [`${manifestId} ${canvas.id}`, { ...canvas, manifestId }])
      }))
      return props.textCanvases.map(({ manifestId, canvasId }) => byId.get(`${manifestId} ${canvasId}`)).filter(Boolean)
    })
    // The text's canvases while the one shown is among them (the reading, the text's thumbnails),
    // else the manifest's
    const canvases = computed(() =>
      textCanvasList.value.some(({ id }) => id === props.facsimile?.canvasId) ? textCanvasList.value : manifestCanvases.value
    )
    const index = computed(() => Math.max(0, canvases.value.findIndex(({ id }) => id === props.facsimile?.canvasId)))
    const canvas = computed(() => canvases.value[index.value] ?? null)

    const displayWidth = computed(() => chosenWidth.value ?? canvas.value?.width ?? WIDTHS[1])
    const smallerWidth = computed(() => [...WIDTHS].reverse().find(width => width < displayWidth.value) ?? null)
    const largerWidth = computed(() => WIDTHS.find(width => width > displayWidth.value && width <= maxShownWidth()) ?? null)
    const resize = (width) => { if (width) chosenWidth.value = width }

    // Never wider than the image, in device pixels
    const imageUrl = computed(() => {
      const width = canvas.value?.width
      if (!width) return getCanvasImageUrl(canvas.value)
      const shown = Math.min(displayWidth.value, maxShownWidth())
      return getCanvasImageUrl(canvas.value, Math.min(width, Math.ceil(shown * (window.devicePixelRatio || 1))))
    })

    const go = (step) => {
      const target = canvases.value[index.value + step]
      if (target) emit('update:facsimile', { manifestId: target.manifestId, canvasId: target.id })
    }

    // The lightbox browses the manifest's images from this one
    const enlarge = () => {
      const images = canvases.value.map(item => ({
        src: getCanvasImageUrl(item, item.width),
        alt: item.label || 'Fac-similé'
      }))
      lightbox.value?.open(images, index.value, '')
    }

    // A new image starts at its top, or its bottom when the reading goes back to it
    watch(() => canvas.value?.id, () => {
      hasError.value = false
      nextTick(() => {
        if (scroller.value) scroller.value.scrollTop = props.facsimile?.align === 'end' ? scroller.value.scrollHeight : 0
      })
    })

    return {
      scroller,
      lightbox,
      hasError,
      canvases,
      index,
      canvas,
      displayWidth,
      smallerWidth,
      largerWidth,
      resize,
      imageUrl,
      go,
      enlarge
    }
  }
}
</script>

<style scoped>
/* A framed panel: the bar on top, the image scrolling under it, its label at the bottom */
.facsimile-column {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  /* Placed by DocumentPage in the visible part of its view; moved without changing the layout */
  height: var(--facsimile-height, calc(100dvh - 96px));
  transform: translateY(var(--facsimile-top, 8px));
  border: 1px solid #d9d2d6;
  border-radius: 4px;
  background: #ffffff;
  box-shadow: 0 2px 10px rgba(0, 0, 0, .12);
  text-align: center;
}

.facsimile-column-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: .25rem;
  padding: .35rem;
  border-bottom: 1px solid #eeeeee;
  font: 13px/1.2 var(--font-primary, Roboto), Arial, sans-serif;

  & button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    /* Square, the icon in its centre */
    width: 1.9rem;
    height: 1.9rem;
    padding: 0;
    border: 1px solid #c9bfc6;
    border-radius: 3px;
    background: #ffffff;
    color: var(--fill-color);
    cursor: pointer;

    &:hover:not(:disabled) {
      border-color: var(--fill-color);
      background: color-mix(in srgb, var(--fill-color) 8%, #ffffff);
    }

    &:disabled {
      opacity: .35;
      cursor: default;
    }
  }
}

/* Icons drawn, not glyphs: a glyph sits on the font's baseline, off the button's centre */
.facsimile-column-arrow {
  width: .7em;
  height: .7em;
  fill: currentColor;
}

.facsimile-column-sign {
  width: .8em;
  height: .8em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
}

.facsimile-column-fullscreen {
  width: .85em;
  height: .85em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.facsimile-column-position {
  align-self: center;
  min-width: 3.2rem;
  color: #666666;
}

/* A taller image scrolls here, the panel staying beside the text */
.facsimile-column-image {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  padding: .4rem;
  overflow-y: auto;
  /* At the end of the image, the wheel does not go on to the page and its text */
  overscroll-behavior: contain;

  & img {
    display: block;
    width: var(--facsimile-width);
    max-width: 100%;
    height: auto;
    margin: 0 auto;
    border-radius: 2px;
    cursor: zoom-in;
  }
}

.facsimile-column-label {
  padding: .3rem .4rem;
  border-top: 1px solid #eeeeee;
  color: #555555;
  font: 12px/1.3 var(--font-primary, Roboto), Arial, sans-serif;
}

.facsimile-column-error {
  position: absolute;
  top: 50%;
  left: 50%;
  max-width: calc(100% - 20px);
  padding: 12px;
  transform: translate(-50%, -50%);
  background-color: rgba(255, 255, 255, 0.95);
  color: var(--fill-color);
  font-size: 0.95rem;
  text-align: center;
  pointer-events: none;
}
</style>
