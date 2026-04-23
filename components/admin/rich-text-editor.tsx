"use client"

/**
 * components/admin/rich-text-editor.tsx
 *
 * Reusable rich text editor (contentEditable-based) สำหรับ Gallery description.
 * Lighter-weight version ของ NoteEditor — เน้น image + basic formatting.
 *
 * ฟีเจอร์หลัก:
 *  - Bold/Italic/Underline/Strike + H1/H2/H3 + Align + Lists
 *  - Color + Highlight presets
 *  - Image (URL + size + float + preview)
 *  - Link insert
 *  - Emoji quick-insert
 *  - Spoiler block (<details>)
 *  - Undo/Redo, Remove format
 *  - Paste sanitizer: URL → auto-link, external HTML → strip to text
 *  - Controlled via value/onChange (เก็บ HTML string)
 */

import { useCallback, useEffect, useRef, useState } from "react"

interface RichTextEditorProps {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  minHeight?: number
  maxHeight?: number
}

type Panel = "image" | "link" | "emoji" | null

const COLOR_PRESETS = ["#ffffff", "#f87171", "#fb923c", "#facc15", "#4ade80", "#38bdf8", "#a78bfa", "#f472b6"]
const HIGHLIGHT_PRESETS = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fecaca", "#e9d5ff", "transparent"]
const EMOJIS = [
  "🔥", "⭐", "💎", "👑", "🎯", "🚀", "💡", "✅", "❌", "⚠️",
  "🎁", "💰", "🔑", "🏆", "🎉", "💫", "🌟", "⚡", "🔔", "📌",
  "👀", "💪", "🎮", "📱", "💻", "🎨", "🧩", "📊", "🔐", "✨",
]

export function RichTextEditor({
  value,
  onChange,
  placeholder = "เขียนรายละเอียด... (รองรับรูปภาพ, หัวข้อ, ลิงก์, Spoiler)",
  minHeight = 200,
  maxHeight = 420,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const lastSyncRef = useRef<string>("")

  const [activePanel, setActivePanel] = useState<Panel>(null)
  const [imageUrl, setImageUrl] = useState("")
  const [imageSize, setImageSize] = useState<"25%" | "50%" | "75%" | "100%">("100%")
  const [imageFloat, setImageFloat] = useState<"none" | "left" | "right">("none")
  const [linkUrl, setLinkUrl] = useState("")
  const [linkText, setLinkText] = useState("")

  // Sync incoming value → DOM (only when value changes from outside)
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    if (value !== lastSyncRef.current) {
      el.innerHTML = value || ""
      lastSyncRef.current = value || ""
    }
  }, [value])

  const syncOut = useCallback(() => {
    const html = editorRef.current?.innerHTML ?? ""
    lastSyncRef.current = html
    onChange(html)
  }, [onChange])

  const exec = useCallback((cmd: string, val?: string) => {
    editorRef.current?.focus()
    document.execCommand(cmd, false, val)
    syncOut()
  }, [syncOut])

  const insertHtml = useCallback((html: string) => {
    editorRef.current?.focus()
    document.execCommand("insertHTML", false, html)
    syncOut()
  }, [syncOut])

  // ── Paste handler: strip Word/Docs garbage + auto-link URLs ───────────
  const handlePaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData("text/plain")
    const html = e.clipboardData.getData("text/html")

    // Pure URL paste → auto-link
    if (text && !html && /^https?:\/\/\S+$/i.test(text.trim())) {
      e.preventDefault()
      const url = text.trim()
      insertHtml(`<a href="${url}" target="_blank" rel="noopener noreferrer" style="color:#60a5fa;text-decoration:underline;">${url}</a>`)
      return
    }

    // External HTML paste (Word/Docs/etc) → strip to plain text
    if (html && html.length > 300) {
      e.preventDefault()
      const clean = (text || "").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")
      insertHtml(clean)
    }
  }

  // ── Keyboard shortcuts ───────────────────────────────────────────────
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    const handler = (e: KeyboardEvent) => {
      if (!el.contains(document.activeElement)) return
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      if (k === "b") { e.preventDefault(); exec("bold") }
      else if (k === "i") { e.preventDefault(); exec("italic") }
      else if (k === "u") { e.preventDefault(); exec("underline") }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [exec])

  // ── Actions ──────────────────────────────────────────────────────────
  const insertImage = () => {
    const url = imageUrl.trim()
    if (!url) return
    const floatStyle = imageFloat !== "none"
      ? `float:${imageFloat};margin:${imageFloat === "left" ? "0 12px 8px 0" : "0 0 8px 12px"};`
      : "display:block;margin:8px auto;"
    insertHtml(
      `<img src="${url}" alt="" style="width:${imageSize};max-width:100%;border-radius:8px;${floatStyle}" loading="lazy" />`
      + (imageFloat !== "none" ? `<span style="display:block;clear:both;"></span>` : ""),
    )
    setImageUrl("")
    setActivePanel(null)
  }

  const insertLink = () => {
    const url = linkUrl.trim()
    const text = linkText.trim() || url
    if (!url) return
    insertHtml(`<a href="${url}" target="_blank" rel="noopener noreferrer" style="color:#60a5fa;text-decoration:underline;">${text}</a>`)
    setLinkUrl("")
    setLinkText("")
    setActivePanel(null)
  }

  const insertBlockquote = () => {
    insertHtml(
      `<blockquote style="border-left:3px solid #60a5fa;margin:8px 0;padding:6px 12px;background:rgba(96,165,250,0.08);border-radius:0 8px 8px 0;font-style:italic;">&nbsp;</blockquote><p><br></p>`,
    )
  }

  const insertSpoiler = () => {
    insertHtml(
      `<details style="border-radius:8px;border:1px solid rgba(255,255,255,0.12);padding:8px 12px;margin:8px 0;background:rgba(255,255,255,0.03);"><summary style="cursor:pointer;font-weight:600;color:#c084fc;">คลิกเพื่อดู (สปอยล์)</summary><div style="margin-top:8px;">ซ่อนเนื้อหาที่นี่...</div></details><p><br></p>`,
    )
  }

  const togglePanel = (p: Panel) => setActivePanel(prev => prev === p ? null : p)

  const btn = "px-2 py-1 text-xs rounded hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors border border-transparent hover:border-zinc-600 select-none cursor-pointer"
  const active = "bg-blue-600/20 text-blue-400 border-blue-600/30"
  const sep = <div className="w-px h-4 bg-zinc-700 mx-0.5" />

  return (
    <div className="flex flex-col gap-2">
      {/* TOOLBAR */}
      <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-1.5 flex flex-wrap items-center gap-0.5">
        <select
          onChange={(e) => { if (e.target.value) exec("formatBlock", e.target.value); e.target.value = "" }}
          defaultValue=""
          className="bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs rounded px-2 py-1 cursor-pointer outline-none hover:border-zinc-500"
        >
          <option value="" disabled>หัวข้อ</option>
          <option value="H1">H1</option>
          <option value="H2">H2</option>
          <option value="H3">H3</option>
          <option value="H4">H4</option>
          <option value="DIV">ปกติ</option>
          <option value="PRE">Code</option>
        </select>
        {sep}
        <button type="button" onClick={() => exec("bold")} className={`${btn} font-bold`} title="Bold (Ctrl+B)">B</button>
        <button type="button" onClick={() => exec("italic")} className={`${btn} italic`} title="Italic (Ctrl+I)">I</button>
        <button type="button" onClick={() => exec("underline")} className={`${btn} underline`} title="Underline (Ctrl+U)">U</button>
        <button type="button" onClick={() => exec("strikeThrough")} className={`${btn} line-through`} title="Strikethrough">S</button>
        <button type="button" onClick={() => exec("superscript")} className={btn} title="Superscript">x²</button>
        <button type="button" onClick={() => exec("subscript")} className={btn} title="Subscript">x₂</button>
        {sep}
        <button type="button" onClick={() => exec("justifyLeft")} className={btn} title="ชิดซ้าย">≡L</button>
        <button type="button" onClick={() => exec("justifyCenter")} className={btn} title="กึ่งกลาง">≡C</button>
        <button type="button" onClick={() => exec("justifyRight")} className={btn} title="ชิดขวา">≡R</button>
        {sep}
        <button type="button" onClick={() => exec("insertUnorderedList")} className={btn} title="Bullet list">• —</button>
        <button type="button" onClick={() => exec("insertOrderedList")} className={btn} title="Numbered list">1.</button>
        {sep}
        <div className="flex items-center gap-0.5" title="สีตัวอักษร">
          {COLOR_PRESETS.map(c => (
            <button type="button" key={c} onClick={() => exec("foreColor", c)}
              style={{ backgroundColor: c }}
              className="size-4 rounded-sm border border-white/10 hover:scale-110 transition-transform" />
          ))}
        </div>
        {sep}
        <span className="text-[10px] text-zinc-500">HL:</span>
        <div className="flex items-center gap-0.5">
          {HIGHLIGHT_PRESETS.map(c => (
            <button type="button" key={c}
              onClick={() => exec("hiliteColor", c === "transparent" ? "transparent" : c)}
              style={{
                backgroundColor: c === "transparent" ? "transparent" : c,
                border: c === "transparent" ? "1px dashed #52525b" : "1px solid rgba(255,255,255,0.1)",
              }}
              className="size-4 rounded-sm hover:scale-110 transition-transform" />
          ))}
        </div>
        {sep}
        <button type="button"
          onClick={() => insertHtml("<hr style='border:none;border-top:2px solid rgba(255,255,255,0.15);margin:12px 0;' />")}
          className={btn} title="เส้นคั่น">─</button>
        <button type="button" onClick={insertBlockquote} className={btn} title="Blockquote">❝</button>
        <button type="button" onClick={insertSpoiler} className={btn} title="Spoiler (ซ่อน)">▸</button>
        <button type="button" onClick={() => togglePanel("image")} className={`${btn} ${activePanel === "image" ? active : ""}`} title="แทรกรูป">🖼</button>
        <button type="button" onClick={() => togglePanel("link")} className={`${btn} ${activePanel === "link" ? active : ""}`} title="แทรกลิงก์">🔗</button>
        <button type="button" onClick={() => togglePanel("emoji")} className={`${btn} ${activePanel === "emoji" ? active : ""}`} title="Emoji">😊</button>
        {sep}
        <button type="button" onClick={() => exec("undo")} className={btn} title="Undo (Ctrl+Z)">↩</button>
        <button type="button" onClick={() => exec("redo")} className={btn} title="Redo (Ctrl+Y)">↪</button>
        <button type="button" onClick={() => exec("removeFormat")} className={btn} title="ล้าง format">✕</button>
      </div>

      {/* IMAGE PANEL */}
      {activePanel === "image" && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-3 space-y-2 animate-in fade-in slide-in-from-top-1">
          <input
            type="url"
            placeholder="URL รูปภาพ (https://...)"
            value={imageUrl}
            onChange={e => setImageUrl(e.target.value)}
            onKeyDown={e => e.key === "Enter" && insertImage()}
            className="w-full bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-white outline-none focus:border-blue-500"
          />
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <span className="text-zinc-500">ขนาด:</span>
            {(["25%", "50%", "75%", "100%"] as const).map(s => (
              <button type="button" key={s} onClick={() => setImageSize(s)}
                className={`px-2 py-0.5 rounded border transition-colors ${imageSize === s ? "border-blue-500 text-blue-400 bg-blue-600/10" : "border-zinc-700 text-zinc-500 hover:border-zinc-500"}`}>
                {s}
              </button>
            ))}
            <span className="text-zinc-500 ml-2">ตำแหน่ง:</span>
            {(["none", "left", "right"] as const).map(f => (
              <button type="button" key={f} onClick={() => setImageFloat(f)}
                className={`px-2 py-0.5 rounded border transition-colors ${imageFloat === f ? "border-blue-500 text-blue-400 bg-blue-600/10" : "border-zinc-700 text-zinc-500 hover:border-zinc-500"}`}>
                {f === "none" ? "กลาง" : f === "left" ? "◧ ซ้าย" : "◨ ขวา"}
              </button>
            ))}
          </div>
          {imageUrl && (
            <div className="rounded overflow-hidden border border-zinc-700 max-h-36 flex items-center justify-center bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="preview"
                style={{ width: imageSize, maxWidth: "100%", maxHeight: "144px", objectFit: "contain" }} />
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={insertImage}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded font-medium transition-colors">
              แทรกรูป
            </button>
            <button type="button" onClick={() => setActivePanel(null)}
              className="px-3 py-1.5 text-zinc-400 hover:text-white text-xs">
              ยกเลิก
            </button>
          </div>
        </div>
      )}

      {/* LINK PANEL */}
      {activePanel === "link" && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-3 flex gap-2 flex-wrap animate-in fade-in slide-in-from-top-1">
          <input type="text" placeholder="ข้อความลิงก์"
            value={linkText} onChange={e => setLinkText(e.target.value)}
            className="flex-1 min-w-[120px] bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-white outline-none focus:border-blue-500" />
          <input type="url" placeholder="URL (https://...)"
            value={linkUrl} onChange={e => setLinkUrl(e.target.value)}
            onKeyDown={e => e.key === "Enter" && insertLink()}
            className="flex-1 min-w-[180px] bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-white outline-none focus:border-blue-500" />
          <button type="button" onClick={insertLink}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded font-medium">แทรก</button>
          <button type="button" onClick={() => setActivePanel(null)}
            className="px-2 py-1.5 text-zinc-400 hover:text-white text-xs">✕</button>
        </div>
      )}

      {/* EMOJI PANEL */}
      {activePanel === "emoji" && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-2 grid grid-cols-10 gap-1 animate-in fade-in slide-in-from-top-1">
          {EMOJIS.map(em => (
            <button type="button" key={em} onClick={() => insertHtml(em)}
              className="text-lg hover:bg-zinc-700 rounded p-1 transition-colors hover:scale-110">
              {em}
            </button>
          ))}
        </div>
      )}

      {/* EDITOR CANVAS */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={syncOut}
        onBlur={syncOut}
        onPaste={handlePaste}
        spellCheck={false}
        className="bg-zinc-900 border border-zinc-700 rounded-lg p-3 text-sm text-zinc-100 outline-none focus:border-blue-500 overflow-y-auto rich-editor-canvas"
        style={{ minHeight, maxHeight, whiteSpace: "pre-wrap" }}
        data-placeholder={placeholder}
      />

      <style>{`
        .rich-editor-canvas:empty:before {
          content: attr(data-placeholder);
          color: #52525b;
          pointer-events: none;
        }
        .rich-editor-canvas h1 { font-size: 1.6em; font-weight: 800; margin: 0.4em 0; }
        .rich-editor-canvas h2 { font-size: 1.3em; font-weight: 700; margin: 0.4em 0; }
        .rich-editor-canvas h3 { font-size: 1.1em; font-weight: 600; margin: 0.3em 0; }
        .rich-editor-canvas h4 { font-size: 1em; font-weight: 600; margin: 0.2em 0; }
        .rich-editor-canvas p { margin: 0.3em 0; }
        .rich-editor-canvas pre { background: rgba(0,0,0,0.5); border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; padding: 8px; font-family: ui-monospace, monospace; font-size: 0.85em; white-space: pre-wrap; }
        .rich-editor-canvas ul { list-style: disc; padding-left: 1.5em; }
        .rich-editor-canvas ol { list-style: decimal; padding-left: 1.5em; }
        .rich-editor-canvas a { text-decoration: underline; color: #60a5fa; }
        .rich-editor-canvas img { max-width: 100%; border-radius: 6px; }
        .rich-editor-canvas blockquote { border-left: 3px solid #60a5fa; margin: 8px 0; padding: 6px 12px; background: rgba(96,165,250,0.08); border-radius: 0 8px 8px 0; font-style: italic; }
        .rich-editor-canvas hr { border: none; border-top: 2px solid rgba(255,255,255,0.15); margin: 12px 0; }
        .rich-editor-canvas details { border-radius: 8px; border: 1px solid rgba(255,255,255,0.12); padding: 8px 12px; margin: 8px 0; background: rgba(255,255,255,0.03); }
        .rich-editor-canvas summary { cursor: pointer; font-weight: 600; color: #c084fc; outline: none; }
      `}</style>
    </div>
  )
}
