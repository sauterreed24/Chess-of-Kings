/**
 * Hangs the chapter's place behind its story, on its card, and behind the title.
 * Loaded after the first paint: without it every screen is complete, only plainer.
 */
import './places.css'
import { placeSvg } from '../../data/art/places'

const urls = new Map<string, string>()

/** An image of the place, made once: a blob URL keeps the drawing out of the page's styles. */
function placeUrl(id: string): string {
  let url = urls.get(id)
  if (url === undefined) {
    const svg = placeSvg(id)
    url = svg && `url("${URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))}")`
    urls.set(id, url)
  }
  return url
}

function hang(el: HTMLElement | null, id: string | undefined): void {
  if (!el || !id || el.dataset.place === id) return
  const url = placeUrl(id)
  if (!url) return
  el.dataset.place = id
  el.style.setProperty('--place', url)
}

export function hangPlaces(app: HTMLElement): void {
  hang(app.querySelector('.title-hero__plate'), 'title')
  hang(app.querySelector('.lab-overlay'), app.querySelector<HTMLElement>('#screen-play')?.dataset.chapter)
  for (const card of app.querySelectorAll<HTMLElement>('.chapter-row[data-chapter]')) hang(card, card.dataset.chapter)
}
