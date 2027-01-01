// Tactile motion for the HTML Viewer glass bento:
// pointer spotlight (--mx/--my), 3D tilt on small tiles, press pulse and
// deal-in entrance. Hover sheen is pure CSS; effects skip touch and reduced motion.

export type ViewerMotionOptions = {
  root: HTMLElement
  /** Elements that receive the pointer spotlight (--mx / --my). */
  cardSelector: string
  /** Subset of cards that also tilt; defaults to cardSelector. */
  tiltSelector?: string
  /** Clickable controls that get the scale/brightness pulse. */
  pulseSelector?: string
  dealMs?: number
}

export type ViewerMotionController = {
  playDealIn: () => void
  cancel: () => void
}

export function wireViewerMotion(options: ViewerMotionOptions): ViewerMotionController {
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
    if (activeCard && activeCard !== card) resetTilt(activeCard)
    activeCard = card
    const rect = card.getBoundingClientRect()
    const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left))
    const y = Math.min(rect.height, Math.max(0, event.clientY - rect.top))
    card.style.setProperty('--mx', `${x.toFixed(1)}px`)
    card.style.setProperty('--my', `${y.toFixed(1)}px`)
    const overField = target?.closest('input, textarea, select, option') != null
    if (!finePointer.matches || reduceMotion.matches || overField || !card.matches(tiltSelector)) {
      resetTilt(card)
      return
    }
    const px = Math.max(-0.5, Math.min(0.5, x / rect.width - 0.5))
    const py = Math.max(-0.5, Math.min(0.5, y / rect.height - 0.5))
    card.style.setProperty('--ry', `${(px * 6).toFixed(2)}deg`)
    card.style.setProperty('--rx', `${(-py * 5.2).toFixed(2)}deg`)
    card.classList.add('is-tilting')
  }

  const onPointerLeave = (): void => {
    resetTilt(activeCard)
    activeCard = null
  }

  // The pointer moving into the sandboxed iframe fires pointerout with no
  // relatedTarget on the parent document; clear the spotlight there.
  const onPointerOut = (event: PointerEvent): void => {
    if (event.relatedTarget === null) onPointerLeave()
  }

  const onClick = (event: MouseEvent): void => {
    if (!pulseSelector || reduceMotion.matches) return
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(pulseSelector) : null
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
    if (!event.target.matches('input, textarea, select')) return
    const card = event.target.closest<HTMLElement>(cardSelector)
    if (card && card === activeCard) resetTilt(card)
  }

  root.addEventListener('pointermove', onPointerMove)
  root.addEventListener('pointerleave', onPointerLeave)
  root.addEventListener('pointercancel', onPointerLeave)
  root.addEventListener('pointerout', onPointerOut)
  root.addEventListener('click', onClick)
  root.addEventListener('focusin', onFocusIn)
  window.addEventListener('blur', onPointerLeave)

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
    }, options.dealMs ?? 1400)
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
