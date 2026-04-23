"use client"

/**
 * components/shared/rich-text-view.tsx — v1.0
 *
 * Reusable HTML renderer ที่:
 * ─ Sanitize HTML ก่อน render (defense-in-depth)
 * ─ Backward-compat: ถ้า input เป็น plain text → render แบบ whitespace-pre-line
 * ─ Collapsible: auto-detect ถ้า content สูงกว่า maxHeightPx → แสดงปุ่ม "อ่านเพิ่มเติม / ย่อ"
 *                พร้อม fade-mask gradient ให้ดูลื่น
 * ─ Lazy-load รูป + error fallback
 *
 * ใช้ได้ทั้งใน gallery description, announcement note และที่อื่นๆ
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { isLikelyHtml, sanitizeHtml } from "@/lib/sanitize-html"

export interface RichTextViewProps {
  /** HTML string หรือ plain text */
  html: string
  /** เปิด collapsible mode (default: false) */
  collapsible?: boolean
  /** ความสูงสูงสุดตอน collapsed (px) — default 320 */
  maxHeightPx?: number
  /** force collapse-open ตั้งแต่แรก (ใช้ทดสอบ) */
  defaultExpanded?: boolean
  className?: string
  /** class สำหรับ plain-text fallback */
  plainTextClassName?: string
}

// use browser layout effect on client, no-op on server to avoid SSR warnings
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

export function RichTextView({
  html,
  collapsible = false,
  maxHeightPx = 320,
  defaultExpanded = false,
  className = "",
  plainTextClassName = "text-sm leading-relaxed whitespace-pre-line",
}: RichTextViewProps) {
  const contentRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [needsCollapse, setNeedsCollapse] = useState(false)
  const [sanitized, setSanitized] = useState<string | null>(null)

  const isHtml = isLikelyHtml(html)

  // Sanitize on client (SSR-safe)
  useEffect(() => {
    if (!isHtml) {
      setSanitized(null)
      return
    }
    setSanitized(sanitizeHtml(html))
  }, [html, isHtml])

  // Inject sanitized HTML + image error handlers
  useIsoLayoutEffect(() => {
    const el = contentRef.current
    if (!el || !isHtml || sanitized === null) return
    el.innerHTML = sanitized

    // Error fallback for broken images
    el.querySelectorAll("img").forEach((img) => {
      img.addEventListener("error", () => {
        img.style.opacity = "0.3"
        img.style.filter = "grayscale(1)"
        img.alt = img.alt || "โหลดรูปไม่สำเร็จ"
      }, { once: true })
    })

    // Measure for collapsible
    if (collapsible) {
      // Use setTimeout to let images register their dims (though we can't wait for load)
      const check = () => {
        const needed = el.scrollHeight > maxHeightPx + 24
        setNeedsCollapse(needed)
      }
      check()

      // Re-measure after any image loads (ใช้ Promise.all กับ img.decode)
      const imgs = Array.from(el.querySelectorAll("img"))
      Promise.all(
        imgs.map((img) =>
          img.complete ? Promise.resolve() : new Promise<void>((res) => {
            img.addEventListener("load", () => res(), { once: true })
            img.addEventListener("error", () => res(), { once: true })
          })
        )
      ).then(() => check())
    }
  }, [sanitized, isHtml, collapsible, maxHeightPx])

  // ─── Plain text fallback ───────────────────────────────────────────────
  if (!isHtml) {
    return <p className={`${plainTextClassName} ${className}`}>{html}</p>
  }

  // ─── HTML render ───────────────────────────────────────────────────────
  const shouldCollapse = collapsible && needsCollapse && !expanded

  return (
    <div className={className}>
      <div
        className="relative"
        style={shouldCollapse ? { maxHeight: maxHeightPx, overflow: "hidden" } : undefined}
      >
        <div
          ref={contentRef}
          className="rtv-content"
        />
        {shouldCollapse && (
          <div
            aria-hidden
            className="absolute inset-x-0 bottom-0 pointer-events-none"
            style={{
              height: 80,
              background: "linear-gradient(to bottom, transparent 0%, var(--rtv-fade, #0f0f11) 100%)",
            }}
          />
        )}
      </div>

      {needsCollapse && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors"
        >
          {expanded ? "ย่อ ↑" : "อ่านเพิ่มเติม ↓"}
        </button>
      )}

      <style>{`
        .rtv-content { color: inherit; line-height: 1.65; font-size: 0.925rem; word-wrap: break-word; overflow-wrap: break-word; }
        .rtv-content h1 { font-size: 1.7em; font-weight: 800; margin: 0.5em 0 0.25em; line-height: 1.25; }
        .rtv-content h2 { font-size: 1.35em; font-weight: 700; margin: 0.5em 0 0.25em; line-height: 1.3; }
        .rtv-content h3 { font-size: 1.15em; font-weight: 600; margin: 0.4em 0 0.2em; }
        .rtv-content h4 { font-size: 1em;    font-weight: 600; margin: 0.3em 0 0.2em; }
        .rtv-content p  { margin: 0.4em 0; }
        .rtv-content ul { list-style: disc;    padding-left: 1.5em; margin: 0.4em 0; }
        .rtv-content ol { list-style: decimal; padding-left: 1.5em; margin: 0.4em 0; }
        .rtv-content li { margin: 0.15em 0; }
        .rtv-content a  { color: #60a5fa; text-decoration: underline; text-underline-offset: 2px; word-break: break-all; }
        .rtv-content a:hover { color: #93c5fd; }
        .rtv-content hr { border: none; border-top: 1px solid rgba(255,255,255,0.12); margin: 1em 0; }
        .rtv-content img { max-width: 100%; height: auto; border-radius: 8px; }
        .rtv-content blockquote {
          border-left: 3px solid #2563eb;
          margin: 0.75em 0;
          padding: 6px 14px;
          background: rgba(37,99,235,0.07);
          border-radius: 0 8px 8px 0;
          font-style: italic;
        }
        .rtv-content pre {
          background: rgba(0,0,0,0.45);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 8px;
          padding: 10px 14px;
          font-family: 'Courier New', monospace;
          font-size: 0.85em;
          white-space: pre-wrap;
          overflow-x: auto;
          margin: 0.6em 0;
        }
        .rtv-content table {
          border-collapse: collapse;
          width: 100%;
          margin: 0.8em 0;
          font-size: 0.9em;
        }
        .rtv-content td, .rtv-content th {
          border: 1px solid rgba(255,255,255,0.12);
          padding: 6px 10px;
          vertical-align: top;
        }
        .rtv-content th {
          background: rgba(255,255,255,0.05);
          font-weight: 700;
          text-align: left;
        }
        .rtv-content svg { display: inline-block; vertical-align: middle; }
        .rtv-content::after { content: ""; display: table; clear: both; }
      `}</style>
    </div>
  )
}
