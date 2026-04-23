"use client"

/**
 * components/gallery/description-view.tsx
 *
 * Read-only renderer สำหรับ gallery description
 *
 * ฟีเจอร์:
 *  - Sanitized HTML render (allowlist-based, กัน XSS)
 *  - Auto click รูป → lightbox (ซูม/ปิด)
 *  - Auto collapse + "อ่านต่อ" เวลา desc ยาวเกิน threshold
 *  - Lazy-load รูปทั้งหมด (injected จาก sanitizer)
 *  - Backward-compat: ถ้าเป็น plain text เก่า render แบบ whitespace-pre-line
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { X, ZoomIn, ZoomOut } from "lucide-react"
import { isHtml, sanitizeHtml } from "@/lib/sanitize-html"

interface DescriptionViewProps {
  description: string
  /** ความสูงสูงสุดก่อนโชว์ปุ่ม "อ่านต่อ" (px) */
  maxCollapsedHeight?: number
}

export function DescriptionView({
  description,
  maxCollapsedHeight = 280,
}: DescriptionViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [needsExpand, setNeedsExpand] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  // Compute sanitized HTML (memoized)
  const html = useMemo(() => {
    if (!description) return ""
    if (!isHtml(description)) {
      // Legacy plain-text: escape + preserve newlines
      const escaped = description
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br>")
      return escaped
    }
    return sanitizeHtml(description)
  }, [description])

  // Measure whether content overflows the collapsed height
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const check = () => {
      if (!containerRef.current) return
      setNeedsExpand(containerRef.current.scrollHeight > maxCollapsedHeight + 32)
    }
    check()
    // Re-measure when images load (scrollHeight changes)
    const imgs = el.querySelectorAll("img")
    const unsubs: Array<() => void> = []
    imgs.forEach(img => {
      if (!img.complete) {
        const h = () => check()
        img.addEventListener("load", h)
        img.addEventListener("error", h)
        unsubs.push(() => {
          img.removeEventListener("load", h)
          img.removeEventListener("error", h)
        })
      }
    })
    return () => unsubs.forEach(u => u())
  }, [html, maxCollapsedHeight])

  // Click รูปใน description → เปิด lightbox
  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.tagName === "IMG") {
      const src = (target as HTMLImageElement).currentSrc || (target as HTMLImageElement).src
      if (src) {
        e.preventDefault()
        setLightboxUrl(src)
      }
    }
  }, [])

  if (!html) return null

  const collapsed = needsExpand && !expanded

  return (
    <>
      <div className="relative mb-3">
        <div
          ref={containerRef}
          onClick={handleClick}
          className="description-render text-sm text-zinc-300 leading-relaxed"
          style={{
            maxHeight: collapsed ? maxCollapsedHeight : undefined,
            overflow: collapsed ? "hidden" : undefined,
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {collapsed && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0f0f11] via-[#0f0f11]/70 to-transparent" />
        )}
        {needsExpand && (
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors"
          >
            {expanded ? "ย่อรายละเอียด ▲" : "อ่านต่อ ▼"}
          </button>
        )}
      </div>

      {lightboxUrl && (
        <DescriptionLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
      )}

      <style>{`
        .description-render { word-wrap: break-word; overflow-wrap: break-word; }
        .description-render h1 { font-size: 1.4em; font-weight: 800; margin: 0.5em 0 0.25em; color: #fafafa; line-height: 1.3; }
        .description-render h2 { font-size: 1.2em; font-weight: 700; margin: 0.5em 0 0.25em; color: #fafafa; line-height: 1.3; }
        .description-render h3 { font-size: 1.08em; font-weight: 600; margin: 0.4em 0 0.2em; color: #fafafa; line-height: 1.35; }
        .description-render h4 { font-size: 1em; font-weight: 600; margin: 0.3em 0; color: #e4e4e7; }
        .description-render p { margin: 0.35em 0; }
        .description-render ul { list-style: disc; padding-left: 1.5em; margin: 0.3em 0; }
        .description-render ol { list-style: decimal; padding-left: 1.5em; margin: 0.3em 0; }
        .description-render li { margin: 0.15em 0; }
        .description-render a { color: #60a5fa; text-decoration: underline; word-break: break-all; }
        .description-render a:hover { color: #93c5fd; }
        .description-render strong, .description-render b { font-weight: 700; color: #fafafa; }
        .description-render em, .description-render i { font-style: italic; }
        .description-render mark { background: rgba(250,204,21,0.25); color: inherit; padding: 0 2px; border-radius: 2px; }
        .description-render img { max-width: 100%; border-radius: 8px; margin: 6px 0; cursor: zoom-in; transition: opacity 0.2s, transform 0.2s; }
        .description-render img:hover { opacity: 0.92; }
        .description-render blockquote { border-left: 3px solid #60a5fa; margin: 8px 0; padding: 6px 12px; background: rgba(96,165,250,0.08); border-radius: 0 8px 8px 0; font-style: italic; color: #d4d4d8; }
        .description-render hr { border: none; border-top: 1px solid rgba(255,255,255,0.1); margin: 12px 0; }
        .description-render pre { background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; padding: 8px 12px; font-family: ui-monospace, monospace; font-size: 0.85em; white-space: pre-wrap; overflow-x: auto; color: #e4e4e7; }
        .description-render code { background: rgba(255,255,255,0.08); border-radius: 3px; padding: 1px 5px; font-family: ui-monospace, monospace; font-size: 0.9em; color: #fbbf24; }
        .description-render table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 0.85em; }
        .description-render th, .description-render td { border: 1px solid rgba(255,255,255,0.14); padding: 6px 10px; }
        .description-render th { background: rgba(255,255,255,0.05); font-weight: 700; text-align: left; }
        .description-render details { border-radius: 8px; border: 1px solid rgba(255,255,255,0.12); padding: 8px 12px; margin: 8px 0; background: rgba(255,255,255,0.03); }
        .description-render summary { cursor: pointer; font-weight: 600; color: #c084fc; user-select: none; outline: none; list-style: none; }
        .description-render summary::-webkit-details-marker { display: none; }
        .description-render summary::before { content: "▸"; display: inline-block; margin-right: 6px; transition: transform 0.2s; color: #a78bfa; }
        .description-render details[open] > summary::before { transform: rotate(90deg); }
        .description-render svg { display: inline-block; vertical-align: middle; }
        .description-render sub, .description-render sup { font-size: 0.75em; line-height: 0; }
      `}</style>
    </>
  )
}

// ── Inline lightbox สำหรับรูปใน description ─────────────────────────────
function DescriptionLightbox({ url, onClose }: { url: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "+" || e.key === "=") setZoom(z => Math.min(4, z + 0.5))
      if (e.key === "-") setZoom(z => Math.max(1, z - 0.5))
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", h)
    return () => {
      window.removeEventListener("keydown", h)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/95 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setZoom(z => Math.max(1, z - 0.5)) }}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all"
          aria-label="ซูมออก"
        >
          <ZoomOut size={15} />
        </button>
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setZoom(z => Math.min(4, z + 0.5)) }}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all"
          aria-label="ซูมเข้า"
        >
          <ZoomIn size={15} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all"
          aria-label="ปิด"
        >
          <X size={18} />
        </button>
      </div>

      {zoom > 1 && (
        <div className="absolute top-4 left-4 z-10 px-2 py-1 rounded-full bg-black/60 border border-white/15 text-[11px] text-white/70 font-mono">
          {Math.round(zoom * 100)}%
        </div>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        onClick={e => e.stopPropagation()}
        className="max-w-[95vw] max-h-[90vh] object-contain rounded-lg select-none"
        style={{ transform: `scale(${zoom})`, transition: "transform 0.2s ease" }}
        draggable={false}
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  )
}
