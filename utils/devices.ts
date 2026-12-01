export type DevicePreset = {
  id: string
  name: string
  width: number
  height: number
  notch?: boolean
  custom?: boolean
  personal?: boolean
}

// Ranked by usage in Indonesia, November 2026 (StatCounter screen resolution
// plus Counterpoint model sales); see docs/[6] Most Used Phones 2026.md.
export const DEVICE_PRESETS: DevicePreset[] = [
  { id: 'galaxy-a07', name: 'Galaxy A07 4G', width: 360, height: 800 },
  { id: 'iphone-11', name: 'iPhone 11', width: 414, height: 896 },
  { id: 'galaxy-a17', name: 'Galaxy A17 5G', width: 384, height: 832 },
  { id: 'redmi-note-14', name: 'Redmi Note 14', width: 393, height: 873 },
  { id: 'iphone-13', name: 'iPhone 13', width: 390, height: 844 },
  { id: 'oppo-a54', name: 'OPPO A54', width: 385, height: 854 },
  { id: 'iphone-17', name: 'iPhone 17', width: 402, height: 874, notch: true },
  { id: 'iphone-17-pro-max', name: 'iPhone 17 Pro Max', width: 440, height: 956, notch: true },
  { id: 'iphone-16', name: 'iPhone 16', width: 393, height: 852, notch: true },
  { id: 'galaxy-a56', name: 'Galaxy A56', width: 412, height: 892 },
  { id: 'iphone-xr', name: 'iPhone XR', width: 414, height: 896, personal: true },
  { id: 'redmi-15', name: 'Redmi 15', width: 393, height: 851, personal: true },
]

export const CUSTOM_DEVICES_KEY = 'qa:device-custom'
export const SELECTED_DEVICE_KEY = 'qa:device-selected'

const MIN_WIDTH = 200
const MAX_WIDTH = 1200
const MIN_HEIGHT = 320
const MAX_HEIGHT = 1600

// A phone frame needs room around the screen for the bezel, so the scale is
// capped at 1 and floored so a tiny window still shows something clickable.
export function deviceScale(width: number, height: number, availWidth: number, availHeight: number): number {
  const scale = Math.min(availWidth / width, availHeight / height, 1)
  return Number.isFinite(scale) ? Math.max(0.2, scale) : 1
}

export function rotatePreset(preset: DevicePreset): DevicePreset {
  return { ...preset, width: preset.height, height: preset.width }
}

export function customDevice(name: string, width: number, height: number): DevicePreset | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null
  const w = Math.round(width)
  const h = Math.round(height)
  if (w < MIN_WIDTH || w > MAX_WIDTH || h < MIN_HEIGHT || h > MAX_HEIGHT) return null
  return {
    id: `custom:${w}x${h}:${Date.now().toString(36)}`,
    name: name.trim().slice(0, 40) || `${w} × ${h}`,
    width: w,
    height: h,
    custom: true,
  }
}
