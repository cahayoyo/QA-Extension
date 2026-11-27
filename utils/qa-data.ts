export type QaMenuGroup = {
  id: string
  title: string
  values?: string[]
  groups?: QaMenuGroup[]
}

export type QaMenuCategory = QaMenuGroup

const fillToLength = (text: string, length: number): string =>
  text.repeat(Math.ceil(length / text.length)).slice(0, length)

const SPACED_TEXT = 'The quick brown fox jumps over the lazy dog. '
const UNSPACED_TEXT = 'abcdefghijklmnopqrstuvwxyz0123456789'

// Curated values, not random: every leaf is a case worth testing on purpose.
export const QA_MENUS: QaMenuCategory[] = [
  {
    id: 'names',
    title: 'Names',
    groups: [
      {
        id: 'full-name',
        title: 'Full name',
        values: [
          "John O'Grady",
          'José Casal-Giménez',
          'Björk Guðmundsdóttir',
          'Nguyễn Tấn Dũng',
          'Chloë Rømer',
          'Anugerah Cahaya Utama',
          'محمد عبد الرحمن',
          '王小明',
          '山田 太郎',
          '김민준',
          'राहुल शर्मा',
          'สมชาย ใจดี',
        ],
      },
      {
        id: 'first-name',
        title: 'First name',
        values: [
          'John',
          'José',
          'Björk',
          'Nguyễn',
          'Chloë',
          'محمد',
          '小明',
          '太郎',
          '민준',
          'राहुल',
          'สมชาย',
        ],
      },
      {
        id: 'username',
        title: 'Username',
        values: [
          'john.ogrady',
          'jose_cg',
          'bjork-g',
          'nguyen.td',
          'chloe_romer',
          'محمد_qa',
          '王小明',
          'taro_2026',
          'minjun.kim',
          'rahul_sharma',
        ],
      },
    ],
  },
  {
    id: 'contact',
    title: 'Contact',
    groups: [
      {
        id: 'email',
        title: 'Email',
        values: [
          'john.ogrady@yopmail.com',
          'jose.casal+qa@yopmail.com',
          'BJORK@YOPMAIL.COM',
          'nguyen.tan.dung@yopmail.com',
          'chloe.romer@yopmail.com',
        ],
      },
      {
        id: 'phone',
        title: 'Phone (ID)',
        values: [
          '+62 812-3456-7890',
          '081234567890',
          '+62 21 555 0123',
          '0813 9999 0000',
          '+62 878-1234-5678',
        ],
      },
      {
        id: 'address',
        title: 'Address (ID)',
        values: [
          'Jl. Jend. Sudirman No. 1, Jakarta Pusat',
          'Jl. Braga No. 12, Bandung',
          'Jl. Tunjungan No. 45, Surabaya',
          'Jl. Malioboro No. 8, Yogyakarta',
          'Jl. Gatot Subroto No. 99, Denpasar',
        ],
      },
    ],
  },
  {
    id: 'text',
    title: 'Text',
    groups: [
      {
        id: 'sentence',
        title: 'Sentence',
        values: [
          'The quick brown fox jumps over the lazy dog.',
          'Testing checkout with a digital product.',
          'Pesanan berhasil dibuat dan siap dibayar.',
          'Cek kembali email konfirmasi Anda.',
          'Link landing page berhasil dipublikasikan.',
          'Testing Purposes',
        ],
      },
      {
        id: 'paragraph',
        title: 'Paragraph',
        values: [
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
          'Produk ini dibuat untuk pengujian QA. Deskripsi mencakup dua kalimat, tanda baca, dan angka 123. Pastikan teks tampil utuh setelah disimpan.',
          'QA smoke test paragraph with a line break.\nSecond line to check whitespace handling and text wrapping.',
        ],
      },
      {
        id: 'long-text',
        title: 'Long text',
        values: [
          'This description is intentionally long so it crosses the 255 character boundary that many product forms enforce. It keeps going with a second sentence about checkout, invoices, and email notifications. Add a third sentence to make sure the field either accepts the full text or shows a clear validation message instead of cutting it silently.',
          'Deskripsi panjang ini sengaja melewati batas 255 karakter untuk menguji validasi form produk. Isinya mencakup informasi harga, stok, dan tautan unduhan. Tambahkan satu kalimat lagi agar panjangnya cukup untuk melihat apakah teks dipotong, ditolak, atau tersimpan utuh di halaman publik.',
        ],
      },
      {
        id: 'testing',
        title: 'Testing',
        groups: [
          { id: '256-chars', title: '256 Chars', values: [fillToLength(SPACED_TEXT, 256)] },
          {
            id: '255-chars-no-space',
            title: '255 Chars Without Space',
            values: [fillToLength(UNSPACED_TEXT, 255)],
          },
          {
            id: '255-chars-with-space',
            title: '255 Chars With Space',
            values: [fillToLength(SPACED_TEXT, 255)],
          },
          { id: '254-chars', title: '254 Chars', values: [fillToLength(SPACED_TEXT, 254)] },
        ],
      },
      {
        id: 'unicode',
        title: 'Unicode Symbols',
        values: [
          '🙂🚀✨ QA test 你好 مرحبا',
          'Ça va? Größe: 42 € — naïve café',
          '𝔘𝔫𝔦𝔠𝔬𝔡𝔢 𝕗𝕒𝕟𝕔𝕪 𝟙𝟚𝟛',
          'مرحبا بالعالم — اختبار',
          '<b>bold</b> & "quotes" \'apostrophe\'',
        ],
      },
      {
        id: 'lorems',
        title: 'Lorems',
        groups: [
          {
            id: 'latin',
            title: 'Latin',
            values: [
              'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
              'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
            ],
          },
          {
            id: 'cyrillic',
            title: 'Cyrillic',
            values: [
              'Лорем ипсум долор сит амет, консектетур адиписцинг элит.',
              'Седо эиусмод темпор инцидидунт ут лаборе эт долоре магна аликуа.',
            ],
          },
          {
            id: 'arabic',
            title: 'Arabic (RTL)',
            values: [
              'لوريم إيبسوم دولور سيت أميت، كونسيكتيتور أديبيسكينغ إيليت.',
              'سيد دو إيوسمود تيمبور إنسيديدونت أوت لابوري إت دولوري ماغنا أليكوا.',
            ],
          },
          {
            id: 'chinese',
            title: 'Chinese',
            values: [
              '测试中文文本显示效果，段落内容需要完整展示。',
              '这是一段用于质量检查的中文段落，包含标点符号。',
            ],
          },
          {
            id: 'mixed',
            title: 'Mixed charsets',
            values: [
              'Lorem 测试 Лорем العربية 123 🚀',
              'Mixed: Latin, 你好, مرحبا, Привет, ไทย',
            ],
          },
          {
            id: 'czech',
            title: 'Czech',
            values: [
              'Příliš žluťoučký kůň úpěl ďábelské ódy.',
              'Nechť již hříšné saxofony ďáblů rozezvučí síň úděsnými tóny.',
            ],
          },
          {
            id: 'thai',
            title: 'Thai',
            values: [
              'ลอเรม อิปซัม โดลอร์ ซิท อาเมท',
              'ทดสอบการแสดงผลข้อความภาษาไทยให้ครบถ้วน',
            ],
          },
          {
            id: 'hindi',
            title: 'Hindi',
            values: [
              'लोरेम इप्सम डोलर सिट अमेट, कंसेक्टेचर एडिपिसिंग एलीट।',
              'यह हिंदी पाठ के प्रदर्शन का परीक्षण है।',
            ],
          },
          {
            id: 'unicode-symbols',
            title: 'Unicode symbols (non letters)',
            values: [
              '★☆ ♥ ♦ ♣ ♠ → ← ↑ ↓',
              '≈ ≠ ≤ ≥ ∞ ± × ÷ √ ∑ ∆',
              '™ © ® § ¶ † ‡ • …',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'rekening',
    title: 'Rekening',
    groups: [
      {
        id: 'singapay',
        title: 'SingaPay',
        groups: [
          {
            id: 'bri',
            title: 'BRI',
            groups: [
              { id: 'success', title: 'Success', values: ['200212345678900'] },
              { id: 'failed', title: 'Failed', values: ['20051234567890'] },
              { id: 'hold', title: 'Hold', values: ['20061234567890'] },
              { id: 'unknown', title: 'Unknown', values: ['20041234567890'] },
            ],
          },
          {
            id: 'mandiri',
            title: 'Mandiri',
            groups: [
              { id: 'success', title: 'Success', values: ['30031234567890'] },
              { id: 'failed', title: 'Failed', values: ['30051234567890'] },
              { id: 'hold', title: 'Hold', values: ['30061234567890'] },
              { id: 'unknown', title: 'Unknown', values: ['30041234567890'] },
            ],
          },
          {
            id: 'bni',
            title: 'BNI',
            groups: [
              { id: 'success', title: 'Success', values: ['40031234567890'] },
              { id: 'failed', title: 'Failed', values: ['40051234567890'] },
              { id: 'hold', title: 'Hold', values: ['40061234567890'] },
              { id: 'unknown', title: 'Unknown', values: ['40041234567890'] },
            ],
          },
          {
            id: 'permata',
            title: 'Permata',
            groups: [
              { id: 'success', title: 'Success', values: ['50031234567890'] },
              { id: 'failed', title: 'Failed', values: ['50051234567890'] },
              { id: 'hold', title: 'Hold', values: ['50061234567890'] },
              { id: 'unknown', title: 'Unknown', values: ['50041234567890'] },
            ],
          },
          {
            id: 'danamon',
            title: 'Danamon',
            groups: [
              { id: 'success', title: 'Success', values: ['60031234567890'] },
              { id: 'failed', title: 'Failed', values: ['60051234567890'] },
              { id: 'hold', title: 'Hold', values: ['60061234567890'] },
              { id: 'unknown', title: 'Unknown', values: ['60041234567890'] },
            ],
          },
          {
            id: 'maybank',
            title: 'Maybank',
            groups: [
              { id: 'success', title: 'Success', values: ['70031234567890'] },
              { id: 'failed', title: 'Failed', values: ['70051234567890'] },
              { id: 'hold', title: 'Hold', values: ['70061234567890'] },
              { id: 'unknown', title: 'Unknown', values: ['70041234567890'] },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'exploit',
    title: 'Exploit Format',
    groups: [
      {
        id: 'sql-injection',
        title: 'SQL Injection',
        values: [
          "' OR '1'='1' --",
          '" OR "1"="1" --',
          '1; DROP TABLE users; --',
          "admin'--",
          "' UNION SELECT NULL, NULL --",
        ],
      },
      {
        id: 'js-script',
        title: 'JS Script Injection',
        values: [
          '<script>alert(1)</script>',
          "<script>console.log('qa')</script>",
          'javascript:alert(document.domain)',
          '<img src=x onerror=alert(1)>',
        ],
      },
      {
        id: 'xss-single-quote',
        title: 'JS String (XSS) Injection - single quote',
        values: [
          "'-alert(1)-'",
          "';alert(1);//",
          "'><script>alert(1)</script>",
          "\\';alert(1);//",
        ],
      },
      {
        id: 'xss-double-quote',
        title: 'JS String (XSS) Injection - double quote',
        values: [
          '"-alert(1)-"',
          '";alert(1);//',
          '"><script>alert(1)</script>',
          '\\";alert(1);//',
        ],
      },
      {
        id: 'html-parsing',
        title: 'HTML parsing',
        values: [
          '<div><b>bold</b> &amp; entities</div>',
          '<p>Paragraph with <a href="https://example.com">link</a></p>',
          '<table><tr><td>cell</td></tr></table>',
          '<span title="quote">emoji 🚀</span>',
        ],
      },
      {
        id: 'broken-html',
        title: 'Broken HTML',
        values: [
          '<div><span>unclosed',
          '<b>bold <i>italic</b></i>',
          '</div><p>stray closing tags',
          '<a href="https://example.com">broken link',
        ],
      },
    ],
  },
]

// Single id format shared by menu registration and clicked-item lookup.
export function qaMenuId(path: string[], index?: number): string {
  return ['qa-data', ...path, ...(index === undefined ? [] : [String(index)])].join(':')
}

function findGroup(groups: QaMenuGroup[], ids: string[]): QaMenuGroup | undefined {
  const [head, ...rest] = ids
  const group = groups.find((item) => item.id === head)
  if (!group) return undefined
  return rest.length ? findGroup(group.groups ?? [], rest) : group
}

export function qaValue(menuId: string): string | null {
  const [prefix, categoryId, ...path] = menuId.split(':')
  if (prefix !== 'qa-data' || !categoryId || path.length < 1) return null
  const category = QA_MENUS.find((item) => item.id === categoryId)
  if (!category) return null

  const index = Number(path.at(-1))
  if (path.length >= 2 && Number.isInteger(index)) {
    const group = findGroup(category.groups ?? [], path.slice(0, -1))
    return group?.values?.[index] ?? null
  }

  // A group with exactly one value is a clickable menu item, not a submenu.
  const group = findGroup(category.groups ?? [], path)
  return group && !group.groups?.length && group.values?.length === 1
    ? (group.values[0] ?? null)
    : null
}

// Native menus have no icons, so trim long samples to keep the list readable.
export function qaMenuLabel(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim()
  return text.length > 48 ? `${text.slice(0, 47)}…` : text
}
