import assert from 'node:assert/strict'
import { fitWindowBounds } from '../utils/viewport.ts'

const display = {
  bounds: { left: 0, top: 0, width: 1920, height: 1080 },
  workArea: { left: 0, top: 0, width: 1920, height: 1032 },
}

// A snapped-right window that was maximized stores full-screen bounds. Keeping
// that width at the unmaximized position used to push it mostly off-screen.
assert.deepEqual(fitWindowBounds({ left: 960, top: 0, width: 1936, height: 1048 }, [display]), {
  left: 0,
  top: 0,
  width: 1920,
  height: 1032,
})

assert.deepEqual(fitWindowBounds({ left: -8, top: -8, width: 1936, height: 1048 }, [display]), {
  left: 0,
  top: 0,
  width: 1920,
  height: 1032,
})

// Bounds already on screen are restored untouched.
assert.deepEqual(fitWindowBounds({ left: 10, top: 10, width: 1296, height: 854 }, [display]), {
  left: 10,
  top: 10,
  width: 1296,
  height: 854,
})

// A snapshot from a monitor that is no longer connected falls back to the
// first display and stays fully visible.
assert.deepEqual(fitWindowBounds({ left: 3000, top: 200, width: 800, height: 600 }, [display]), {
  left: 1120,
  top: 200,
  width: 800,
  height: 600,
})

// Windows with a docked taskbar shrink to the work area.
assert.deepEqual(
  fitWindowBounds(
    { left: 0, top: 0, width: 1920, height: 1080 },
    [{ bounds: display.bounds, workArea: { left: 0, top: 48, width: 1920, height: 984 } }],
  ),
  { left: 0, top: 48, width: 1920, height: 984 },
)

// No display information: keep the saved values.
assert.deepEqual(fitWindowBounds({ left: 5, top: 6, width: 700, height: 800 }, []), {
  left: 5,
  top: 6,
  width: 700,
  height: 800,
})

console.log('viewport.test: ok')
