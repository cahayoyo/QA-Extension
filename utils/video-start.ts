// Side panels have no sender tab, and Chrome does not grant activeTab from a
// panel click, so tabCapture there fails with "not been invoked". Page overlays
// still try silent tab capture first and fall back to their own picker.
export function needsScreenPicker(
  pick: boolean | undefined,
  senderTabId: number | null | undefined,
): boolean {
  return pick === true || senderTabId == null
}

// Chrome denies tabCapture without a fresh activeTab invocation, and refuses
// browser pages (chrome://) entirely. Both need the screen picker fallback.
export function isTabCaptureUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /not been invoked|activeTab|Chrome pages cannot be captured/i.test(message)
}
