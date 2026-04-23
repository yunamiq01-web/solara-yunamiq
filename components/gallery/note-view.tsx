"use client"

/**
 * components/gallery/note-view.tsx — v4.0
 *
 * Thin wrapper รอบ RichTextView (shared)
 * รองรับ HTML ทุก feature จาก RichTextEditor (image float/resize, SVG, table, blockquote, highlight)
 * + sanitize ในตัว + collapsible (ไม่เปิดที่นี่ — note เต็มจอ scroll ได้เลย)
 */

import type { AnnouncementNote } from "@/lib/db"
import { RichTextView } from "@/components/shared/rich-text-view"

interface NoteViewProps {
  note: AnnouncementNote | null
}

export function NoteView({ note }: NoteViewProps) {
  if (!note || !note.content_html) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px] text-muted-foreground gap-3">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="opacity-30">
          <rect x="5" y="2" width="14" height="20" rx="2" />
          <line x1="9" y1="7" x2="15" y2="7" />
          <line x1="9" y1="11" x2="15" y2="11" />
          <line x1="9" y1="15" x2="13" y2="15" />
        </svg>
        <p className="text-sm font-medium opacity-50">ยังไม่มีประกาศ</p>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="relative bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-r from-primary via-primary/60 to-transparent" />

        <div className="p-6 md:p-10">
          <RichTextView html={note.content_html} className="max-w-none" />
        </div>

        <div className="px-6 md:px-10 pb-6 text-xs text-muted-foreground/50 text-right">
          อัปเดตเมื่อ {new Date(note.updated_at).toLocaleString("th-TH", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </div>
      </div>
    </div>
  )
}
