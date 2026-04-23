/**
 * lib/sanitize-html.ts — Lightweight allowlist HTML sanitizer
 *
 * WHY หัวใจ:
 *  - ไม่ใช้ DOMPurify (SSR ยุ่ง + bundle 20KB) → roll our own
 *  - ทำงานทั้งฝั่ง client + server (pure regex/string, ไม่พึ่ง DOM)
 *  - Allowlist-based → ปลอดภัยกว่า denylist
 *
 * ใช้กับ:
 *  - Gallery description (rich HTML ที่บันทึกจาก contentEditable)
 *  - Note editor content
 *
 * ป้องกัน:
 *  - <script>, <iframe>, <object>, <embed>, <form>, <input>
 *  - Event handlers (onclick, onerror, onload, ...)
 *  - javascript:, vbscript:, data: (non-image) URL schemes
 *  - CSS expression(), @import, url(javascript:)
 */

const ALLOWED_TAGS = new Set<string>([
  "p", "br", "hr", "div", "span",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "strong", "b", "em", "i", "u", "s", "strike", "sup", "sub", "mark", "small",
  "ul", "ol", "li",
  "blockquote", "pre", "code", "kbd",
  "a", "img", "figure", "figcaption",
  "svg", "path", "circle", "rect", "line", "polyline", "polygon", "g",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
  "details", "summary",
  "font", // legacy จาก document.execCommand
])

const GLOBAL_ATTRS = new Set<string>([
  "class", "style", "title", "dir", "id",
])

const TAG_ATTRS: Record<string, Set<string>> = {
  a:       new Set(["href", "target", "rel"]),
  img:     new Set(["src", "alt", "width", "height", "loading"]),
  svg:     new Set(["xmlns", "viewbox", "viewBox", "width", "height", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"]),
  path:    new Set(["d", "fill", "stroke", "stroke-width"]),
  circle:  new Set(["cx", "cy", "r", "fill", "stroke"]),
  rect:    new Set(["x", "y", "width", "height", "rx", "ry", "fill", "stroke"]),
  line:    new Set(["x1", "y1", "x2", "y2", "stroke", "stroke-width"]),
  polyline:new Set(["points", "fill", "stroke"]),
  polygon: new Set(["points", "fill", "stroke"]),
  g:       new Set(["fill", "stroke", "transform"]),
  font:    new Set(["color", "face", "size"]),
  td:      new Set(["colspan", "rowspan"]),
  th:      new Set(["colspan", "rowspan", "scope"]),
  details: new Set(["open"]),
  table:   new Set(["border", "cellpadding", "cellspacing"]),
}

const URL_ATTRS = new Set<string>(["href", "src"])

function isSafeUrl(url: string): boolean {
  const u = url.trim().toLowerCase()
  if (!u) return false
  if (u.startsWith("javascript:")) return false
  if (u.startsWith("vbscript:")) return false
  if (u.startsWith("data:") && !u.startsWith("data:image/")) return false
  return true
}

function sanitizeStyle(style: string): string {
  return style
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/vbscript\s*:/gi, "")
    .replace(/@import[^;]*/gi, "")
    .replace(/url\s*\(\s*['"]?\s*(javascript|vbscript|data)\s*:[^)]*\)/gi, "")
}

/**
 * Sanitize HTML string — เก็บเฉพาะ tag/attribute ที่อยู่ใน allowlist
 */
export function sanitizeHtml(input: string): string {
  if (!input || typeof input !== "string") return ""

  // 1) ลบ comments + CDATA
  let html = input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")

  // 2) ลบ dangerous block tags + content (script, style, iframe, object, ...)
  html = html.replace(
    /<(script|style|iframe|object|embed|link|meta|form|input|button|textarea|select|option|noscript|frame|frameset)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    "",
  )
  html = html.replace(
    /<(script|style|iframe|object|embed|link|meta|form|input|button|textarea|select|option|noscript|frame|frameset)\b[^>]*\/?>/gi,
    "",
  )

  // 3) Process แต่ละ tag
  html = html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (_m, closing, tagRaw, attrsRaw) => {
    const tag = tagRaw.toLowerCase()
    if (!ALLOWED_TAGS.has(tag)) return ""
    if (closing) return `</${tag}>`

    const cleanAttrs: string[] = []
    const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_:.-]*)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g
    let m: RegExpExecArray | null
    while ((m = attrRegex.exec(attrsRaw)) !== null) {
      const name = m[1].toLowerCase()
      let value = m[3] ?? m[4] ?? m[5] ?? ""

      // ❌ block event handlers (onclick, onerror, onload, ...)
      if (name.startsWith("on")) continue
      // ❌ block xmlns:xlink/xlink:href (SVG exploit vector) — keep only safe xmlns
      if (name.startsWith("xlink:")) continue
      if (name.includes(":") && name !== "xmlns") continue

      // Allowlist check
      const allowed = GLOBAL_ATTRS.has(name) || TAG_ATTRS[tag]?.has(name)
      if (!allowed) continue

      // URL scheme check
      if (URL_ATTRS.has(name)) {
        if (!isSafeUrl(value)) continue
      }

      // Style filter
      if (name === "style") {
        value = sanitizeStyle(value)
      }

      // Escape quotes
      value = String(value).replace(/"/g, "&quot;")
      cleanAttrs.push(`${name}="${value}"`)
    }

    // Inject safe defaults
    if (tag === "a") {
      if (!cleanAttrs.some(a => a.startsWith("target="))) cleanAttrs.push('target="_blank"')
      if (!cleanAttrs.some(a => a.startsWith("rel="))) cleanAttrs.push('rel="noopener noreferrer"')
    }
    if (tag === "img" && !cleanAttrs.some(a => a.startsWith("loading="))) {
      cleanAttrs.push('loading="lazy"')
    }

    return cleanAttrs.length ? `<${tag} ${cleanAttrs.join(" ")}>` : `<${tag}>`
  })

  return html
}

/** ตรวจว่า string มี HTML tag หรือไม่ — ใช้แยก legacy plain-text กับ rich HTML */
export function isHtml(s: string | null | undefined): boolean {
  if (!s) return false
  return /<[a-zA-Z][\s\S]*?>/.test(s)
}

/** ดึง plain text ออกจาก HTML (สำหรับ list preview, SEO meta) */
export function stripHtml(html: string | null | undefined): string {
  if (!html) return ""
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
}
