// Tactile motion for the Visual Compare glass bento: white cursor spotlight
// (--mx / --my), 3D tilt (max 3deg), press pulse and deal-in entrance.
// Hover sheen is pure CSS; effects are skipped for touch, fields and reduced motion.

export type GlassMotionOptions = {
  root: HTMLElement
  /** Elements that receive the pointer spotlight (--mx / --my). */
  cardSelector: string
  /** Subset of cards that also tilt; defaults to cardSelector. Pass a non-matching selector for spotlight only. */
  tiltSelector?: string
  /** Clickable controls that get the scale/brightness pulse. */
  pulseSelector?: string
  dealMs?: number
}

export type GlassMotionController = {
  playDealIn: () => void
  cancel: () => void
}

const FIELD_SELECTOR = 'input, textarea, select, option, [contenteditable="true"]'

export function wireGlassMotion(options: GlassMotionOptions): GlassMotionController {
  const { root, cardSelector } = options
  const tiltSelector = options.tiltSelector ?? cardSelector
  const pulseSelector = options.pulseSelector
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const pulseTimers = new WeakMap<HTMLElement, number>()
  let activeCard: HTMLElement | null = null
  let dealTimer = 0

  const resetTilt = (card: HTMLElement | null): void => {
    if (!card) return
    card.classList.remove('is-tilting')
    card.style.setProperty('--rx', '0deg')
    card.style.setProperty('--ry', '0deg')
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return
    const target = event.target instanceof Element ? event.target : null
    const card = target?.closest<HTMLElement>(cardSelector) ?? null
    if (!card || !root.contains(card)) {
      resetTilt(activeCard)
      activeCard = null
      return
    }
    if (reduceMotion.matches) {
      resetTilt(activeCard)
      activeCard = null
      return
    }
    if (activeCard && activeCard !== card) resetTilt(activeCard)
    activeCard = card
    const rect = card.getBoundingClientRect()
    const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left))
    const y = Math.min(rect.height, Math.max(0, event.clientY - rect.top))
    card.style.setProperty('--mx', `${x.toFixed(1)}px`)
    card.style.setProperty('--my', `${y.toFixed(1)}px`)
    const overField = target?.closest(FIELD_SELECTOR) != null
    if (!finePointer.matches || overField || !card.matches(tiltSelector)) {
      resetTilt(card)
      return
    }
    const px = Math.max(-0.5, Math.min(0.5, x / Math.max(1, rect.width) - 0.5))
    const py = Math.max(-0.5, Math.min(0.5, y / Math.max(1, rect.height) - 0.5))
    card.style.setProperty('--ry', `${(px * 6).toFixed(2)}deg`)
    card.style.setProperty('--rx', `${(-py * 6).toFixed(2)}deg`)
    card.classList.add('is-tilting')
  }

  const onPointerLeave = (): void => {
    resetTilt(activeCard)
    activeCard = null
  }

  const onClick = (event: MouseEvent): void => {
    if (!pulseSelector || reduceMotion.matches) return
    const target =
      event.target instanceof Element ? event.target.closest<HTMLElement>(pulseSelector) : null
    if (!target || !root.contains(target)) return
    if (target instanceof HTMLButtonElement && target.disabled) return
    target.classList.remove('is-launched')
    void target.offsetWidth
    target.classList.add('is-launched')
    const previous = pulseTimers.get(target)
    if (previous) window.clearTimeout(previous)
    pulseTimers.set(
      target,
      window.setTimeout(() => target.classList.remove('is-launched'), 720),
    )
  }

  const onFocusIn = (event: FocusEvent): void => {
    if (!(event.target instanceof Element)) return
    if (!event.target.matches(FIELD_SELECTOR)) return
    const card = event.target.closest<HTMLElement>(cardSelector)
    if (card && card === activeCard) resetTilt(card)
  }

  root.addEventListener('pointermove', onPointerMove)
  root.addEventListener('pointerleave', onPointerLeave)
  root.addEventListener('pointercancel', onPointerLeave)
  root.addEventListener('click', onClick)
  root.addEventListener('focusin', onFocusIn)

  const cancelDealIn = (): void => {
    if (dealTimer) {
      window.clearTimeout(dealTimer)
      dealTimer = 0
    }
    root.classList.remove('is-dealing')
  }

  const playDealIn = (): void => {
    cancelDealIn()
    if (reduceMotion.matches) return
    void root.offsetWidth
    root.classList.add('is-dealing')
    dealTimer = window.setTimeout(() => {
      root.classList.remove('is-dealing')
      dealTimer = 0
    }, options.dealMs ?? 1500)
  }

  const onMotionChange = (): void => {
    if (!reduceMotion.matches) return
    cancelDealIn()
    resetTilt(activeCard)
    activeCard = null
  }
  if (typeof reduceMotion.addEventListener === 'function') {
    reduceMotion.addEventListener('change', onMotionChange)
  }

  return {
    playDealIn,
    cancel() {
      cancelDealIn()
      onPointerLeave()
    },
  }
}
