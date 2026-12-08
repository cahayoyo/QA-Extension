export type Bookmark = {
  name: string
  /** Target link. Empty = card renders muted and cannot be clicked. */
  url: string
  /** Logo image URL, or a path under public/ such as /bookmarks/jarvis.png. Empty = initials. */
  icon?: string
}

export type BookmarkGroup = {
  title: string
  /** Sprite id without the #, e.g. i-flask. */
  icon: string
  items: Bookmark[]
}

// Edit this list to add links or logos. Cards follow the array order.
const figmaIcon = new URL('../../assets/logo-figma.webp', import.meta.url).href
const dokuIcon = new URL('../../assets/logo-doku.png', import.meta.url).href
const meetIcon = new URL('../../assets/logo-gmeet.webp', import.meta.url).href

export const BOOKMARK_GROUPS: BookmarkGroup[] = [
  {
    title: 'MEA',
    icon: 'i-building',
    items: [
      {
        name: 'Jarvis',
        url: 'https://jarvis.smarketing.id',
        icon: new URL('../../assets/logo-jarvis.png', import.meta.url).href,
      },
      {
        name: 'Github Komunitas MEA',
        url: 'https://github.com/Komunitas-Mea',
        icon: new URL('../../assets/logo-github3.svg', import.meta.url).href,
      },
      {
        name: 'Unleash MEA',
        url: 'https://unleash.smarketing.id/projects',
        icon: new URL('../../assets/logo-unleash.png', import.meta.url).href,
      },
      {
        name: 'Figma Linkreator',
        url: 'https://www.figma.com/design/hfklJlfWst9CURz9gwC0Vh/MEA-Linkreator?node-id=0-1',
        icon: figmaIcon,
      },
      {
        name: 'Figma Tiksmart',
        url: 'https://www.figma.com/design/G9uflMx9zXzLoXw6qCymdW/MEA-Tiksmart?node-id=0-1&p=f&t=d9pWEVXA7fEn5klG-0',
        icon: figmaIcon,
      },
      {
        name: 'HRIS MEA',
        url: 'https://smarketing.id/',
        icon: new URL('../../assets/logo-hris.png', import.meta.url).href,
      },
    ],
  },
  {
    title: 'Sandbox Simulator',
    icon: 'i-flask',
    items: [
      {
        name: 'VA Sandbox Doku',
        url: 'https://sandbox.doku.com/gtw-config-v2/simulator',
        icon: new URL('../../assets/logo-sanboxdoku.png', import.meta.url).href,
      },
      {
        name: 'QRIS Sandbox Doku',
        url: 'https://sandbox.doku.com/qris-simulator/#/customer',
        icon: dokuIcon,
      },
      {
        name: 'SingaPay Sandbox',
        url: 'https://sandbox-payment-b2b.singapay.id/dashboard',
        icon: new URL('../../assets/logo-singapay.png', import.meta.url).href,
      },
      {
        name: 'DurianPay Sandbox',
        url: 'https://dashboard-sandbox.durianpay.id/#/home',
        icon: new URL('../../assets/logo-durian.png', import.meta.url).href,
      },
      {
        name: 'Midtrans Sandbox',
        url: 'https://simulator.sandbox.midtrans.com/v2/qris/index',
        icon: new URL('../../assets/logo-midtrans.png', import.meta.url).href,
      },
      {
        name: 'Sandbox KiriminAja',
        url: 'https://developer.kiriminaja.com/',
        icon: new URL('../../assets/logo-kiriminaja.svg', import.meta.url).href,
      },
    ],
  },
  {
    title: 'Link Meeting',
    icon: 'i-video',
    items: [
      { name: 'Daily Standup', url: 'https://meet.google.com/paz-shqq-jzg', icon: meetIcon },
      { name: 'Sprint Planning', url: 'https://meet.google.com/xnu-zcpi-fgg', icon: meetIcon },
      { name: 'Sprint Grooming', url: 'https://meet.google.com/cbk-zpiq-dha', icon: meetIcon },
      { name: 'Tech Meet', url: 'https://meet.google.com/wez-updk-ows', icon: meetIcon },
    ],
  },
]
