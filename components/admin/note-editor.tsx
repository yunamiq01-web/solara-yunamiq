"use client"

/**
 * components/admin/note-editor.tsx — v4.0
 *
 * Thin wrapper รอบ RichTextEditor (shared)
 * รับ initialNote, เก็บ html/text ใน state, เรียก adminSaveNote ตอนกด Save
 *
 * ลด duplication ~500 lines vs v3 — ตัวจริงอยู่ใน components/shared/rich-text-editor.tsx
 */

import { useState, useTransition, useCallback } from "react"
import type { AnnouncementNote } from "@/lib/db"
import { adminSaveNote } from "@/app/admin/actions"
import { toast } from "sonner"
import { RichTextEditor } from "@/components/shared/rich-text-editor"

export function NoteEditor({ initialNote }: { initialNote: AnnouncementNote | null }) {
  const [html, setHtml] = useState<string>(initialNote?.content_html ?? "")
  const [text, setText] = useState<string>("")
  const [isPending, startTransition] = useTransition()

  const handleChange = useCallback((h: string, t: string) => {
    setHtml(h)
    setText(t)
  }, [])

  const handleSave = useCallback(() => {
    startTransition(async () => {
      try {
        await adminSaveNote(html, text)
        toast.success("บันทึกแล้ว ✓")
      } catch {
        toast.error("บันทึกไม่สำเร็จ")
      }
    })
  }, [html, text])

  return (
    <div className="flex flex-col gap-3 h-full">
      <RichTextEditor
        value={html}
        onChange={handleChange}
        placeholder="เขียนประกาศที่นี่... (Ctrl+S เพื่อบันทึก)"
        maxChars={50_000}
        variant="full"
        minHeight="420px"
        onCtrlSave={handleSave}
        className="flex-1"
      />

      <div className="flex items-center justify-end gap-2">
        <button
          id="note-save-btn"
          type="button"
          onClick={handleSave}
          disabled={isPending}
          className="px-6 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl transition-colors"
        >
          {isPending ? "กำลังบันทึก..." : "บันทึก Note"}
        </button>
      </div>
    </div>
  )
}
