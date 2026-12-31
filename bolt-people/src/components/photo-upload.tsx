"use client";
import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { updateMyPhoto } from "@/app/actions/workspace";

/** Picks an image, crops it square to 320px in the browser, then uploads it. */
export function PhotoUpload() {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function pick(f: File) {
    setErr("");
    if (!f.type.startsWith("image/")) return setErr("Choose an image file.");
    setBusy(true);
    try {
      const img = await createImageBitmap(f);
      const s = Math.min(img.width, img.height), c = document.createElement("canvas");
      c.width = c.height = 320;
      c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 320, 320);
      await updateMyPhoto(c.toDataURL("image/jpeg", 0.85));
    } catch { setErr("Couldn't upload that photo."); }
    setBusy(false);
  }
  return (
    <>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      <button onClick={() => ref.current?.click()} disabled={busy} className="btn-ghost btn-sm mt-3"><Camera size={14} />{busy ? "Uploading…" : "Change photo"}</button>
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </>
  );
}
