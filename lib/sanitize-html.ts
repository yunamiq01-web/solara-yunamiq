/**
 * lib/sanitize-html.ts — v1.0
 *
 * In-house HTML sanitizer (zero deps).
 * ใช้ allowlist แบบ strict — ตัด tag/attr ที่ไม่อยู่ใน list ทิ้ง
 * และ block javascript:/data: URIs + event handlers ทั้งหมด
 *
 * ออกแบบให้ใช้ได้ทั้ง client (DOMParser) และ server (fallback: strip via regex)
 * Server-side ไม่ render HTML ลึก — client-side sanitize ซ้ำตอน render อีกที
 * ถือเป็น defense-in-depth
 */

// ─── Allowlist ────────────────────────────────────────────────────────────────

const ALLOWED_TAGS = new Set([
  // text
  "p", "br", "hr", "span", "div", "font",
  // inline style
  "b", "strong", "i", "em", "u", "s", "strike", "sub", "sup", "mark", "small",
  // heading
  "h1", "h2", "h3", "h4", "h5", "h6",
  // list
  "ul", "ol", "li",
  // media
  "a", "img",
  // SVG (icon insert)
  "svg", "path", "g", "circle", "rect", "line", "polyline", "polygon",
  // block
  "blockquote", "pre", "code",
  // table
  "table", "thead", "tbody", "tr", "td", "th", "caption",
])

const GLOBAL_ATTRS = new Set(["style", "align", "title", "data-rt"])

const TAG_ATTRS: Record<string, Set<string>> = {
  a:       new Set(["href", "target", "rel"]),
  img:     new Set(["src", "alt", "width", "height", "loading", "decoding", "referrerpolicy"]),
  svg:     new Set(["xmlns", "width", "height", "viewbox", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"]),
  path:    new Set(["d", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"]),
  circle:  new Set(["cx", "cy", "r", "fill", "stroke", "stroke-width"]),
  rect:    new Set(["x", "y", "width", "height", "rx", "ry", "fill", "stroke", "stroke-width"]),
  line:    new Set(["x1", "y1", "x2", "y2", "stroke", "stroke-width"]),
  polyline:new Set(["points", "fill", "stroke", "stroke-width"]),
  polygon: new Set(["points", "fill", "stroke", "stroke-width"]),
  g:       new Set(["fill", "stroke", "stroke-width", "transform"]),
  font:    new Set(["size", "color", "face"]),
  td:      new Set(["colspan", "rowspan"]),
  th:      new Set(["colspan", "rowspan", "scope"]),
}

/** อักขระ URL ที่ถือว่าปลอดภัย — http, https, mailto, ลิงก์ภายใน, tel */
const SAFE_URL_RE = /^(?:https?:|mailto:|tel:|\/|#|\.\/|\.\.\/)/i
const JS_URL_RE = /^\s*(javascript|data|vbscript|file):/i

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Sanitize HTML string.
 * - Client: ใช้ DOMParser (แม่น)
 * - Server: ใช้ regex strip (ป้องกันขั้นต่ำ) — client จะ sanitize ซ้ำอีกรอบตอน render
 */
export function sanitizeHtml(html: string): string {
  if (typeof html !== "string" || html.length === 0) return ""
  if (typeof document === "undefined") {
    // SSR fallback — strip script / iframe / event handlers / javascript: URIs
    return html
      .replace(/<\s*script\b[\s\S]*?<\s*\/\s*script\s*>/gi, "")
      .replace(/<\s*iframe\b[\s\S]*?<\s*\/\s*iframe\s*>/gi, "")
      .replace(/<\s*(script|iframe|object|embed|style|link|meta)\b[^>]*\/?>/gi, "")
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\shref\s*=\s*"\s*javascript:[^"]*"/gi, ' href="#"')
      .replace(/\shref\s*=\s*'\s*javascript:[^']*'/gi, " href='#'")
  }

  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html")
  walk(doc.body)
  return doc.body.innerHTML
}

function walk(node: Node): void {
  const children = Array.from(node.childNodes)
  for (const child of children) {
    if (child.nodeType !== 1 /* ELEMENT_NODE */) continue
    const el = child as Element
    const tag = el.tagName.toLowerCase()

    if (!ALLOWED_TAGS.has(tag)) {
      // unwrap — เอาลูกออกมาแทนที่ element ที่ห้าม
      const parent = el.parentNode
      if (parent) {
        while (el.firstChild) parent.insertBefore(el.firstChild, el)
        parent.removeChild(el)
      }
      continue
    }

    // strip disallowed attributes
    const attrs = Array.from(el.attributes)
    const tagAttrs = TAG_ATTRS[tag]
    for (const attr of attrs) {
      const name = attr.name.toLowerCase()

      // event handler — block เสมอ
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name)
        continue
      }

      const allowed = GLOBAL_ATTRS.has(name) || (tagAttrs ? tagAttrs.has(name) : false)
      if (!allowed) {
        el.removeAttribute(attr.name)
        continue
      }

      // URL safety
      if ((name === "href" || name === "src") && JS_URL_RE.test(attr.value)) {
        el.removeAttribute(attr.name)
        continue
      }
      if (name === "href" && !SAFE_URL_RE.test(attr.value) && attr.value.trim() !== "") {
        // relax: ถ้าไม่มี scheme → prefix https:// ให้
        if (!/^[a-z]+:/i.test(attr.value)) {
          el.setAttribute("href", `https://${attr.value.replace(/^\/+/, "")}`)
        }
      }

      // style sanitization — block url() / expression / javascript:
      if (name === "style") {
        const cleaned = sanitizeStyle(attr.value)
        if (cleaned) el.setAttribute("style", cleaned)
        else el.removeAttribute("style")
      }
    }

    // enforce rel on external links
    if (tag === "a") {
      const target = el.getAttribute("target")
      if (target === "_blank") {
        el.setAttribute("rel", "noopener noreferrer")
      }
    }

    // enforce img defaults
    if (tag === "img") {
      if (!el.getAttribute("loading")) el.setAttribute("loading", "lazy")
      if (!el.getAttribute("decoding")) el.setAttribute("decoding", "async")
      if (!el.getAttribute("referrerpolicy")) el.setAttribute("referrerpolicy", "strict-origin-when-cross-origin")
      if (!el.getAttribute("alt")) el.setAttribute("alt", "")
    }

    walk(el)
  }
}

function sanitizeStyle(style: string): string {
  // allow: color, background-color, background, text-align, font-family, font-weight,
  //        font-style, text-decoration, width, height, max-width, float, margin, padding,
  //        border*, border-radius, display, clear, vertical-align
  const ALLOWED_PROPS = new Set([
    "color", "background-color", "background", "text-align", "font-family", "font-weight",
    "font-style", "text-decoration", "width", "height", "max-width", "max-height",
    "float", "margin", "margin-left", "margin-right", "margin-top", "margin-bottom",
    "padding", "padding-left", "padding-right", "padding-top", "padding-bottom",
    "border", "border-left", "border-radius", "border-top", "border-bottom",
    "display", "clear", "vertical-align", "line-height", "letter-spacing",
    "font-size",
  ])

  return style
    .split(";")
    .map((decl) => decl.trim())
    .filter(Boolean)
    .filter((decl) => {
      const colonIdx = decl.indexOf(":")
      if (colonIdx < 0) return false
      const prop = decl.slice(0, colonIdx).trim().toLowerCase()
      const val  = decl.slice(colonIdx + 1).trim().toLowerCase()
      if (!ALLOWED_PROPS.has(prop)) return false
      if (/(javascript|expression|url\s*\()/i.test(val)) return false
      return true
    })
    .join("; ")
}

/**
 * Quick test ว่า string เป็น HTML หรือ plain text
 * ใช้เพื่อ backward-compat — gallery เก่าที่ description เป็น plain text
 * จะ render ด้วย whitespace-pre-line แทนการ parse
 */
export function isLikelyHtml(input: string): boolean {
  if (!input) return false
  return /<(?:[a-z][a-z0-9]*|\/[a-z][a-z0-9]*)\b[^>]*>/i.test(input)
}
