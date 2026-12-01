export type DevicePreset = {
  id: string
  name: string
  width: number
  height: number
  notch?: boolean
  custom?: boolean
}

export const DEVICE_PRESETS: DevicePreset[] = [
  { id: 'iphone-14-pro', name: 'iPhone 14 Pro', width: 393, height: 852, notch: true },
  { id: 'iphone-15-pro-max', name: 'iPhone 15 Pro Max', width: 430, height: 932, notch: true },
  { id: 'iphone-se', name: 'iPhone SE', width: 375, height: 667 },
  { id: 'galaxy-s21', name: 'Galaxy S21', width: 360, height: 800 },
  { id: 'pixel-7', name: 'Pixel 7', width: 412, height: 915 },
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
