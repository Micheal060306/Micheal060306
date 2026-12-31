"use client";
import { useState } from "react";
import { X } from "lucide-react";

export function SelfieThumb({ k, size = 32 }: { k: string; size?: number }) {
  const [open, setOpen] = useState(false);
  const src = `/api/files/${k}`;
  return (
    <>
      <button onClick={() => setOpen(true)} className="shrink-0 overflow-hidden rounded-full ring-2 ring-white shadow-card" style={{ width: size, height: size }} aria-label="View selfie">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-6 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="Selfie" className="max-h-[80vh] rounded-3xl shadow-pop" />
            <button className="absolute -right-3 -top-3 rounded-full bg-surface p-2 shadow-pop" aria-label="Close"><X size={16} /></button>
          </div>
        </div>
      )}
    </>
  );
}
