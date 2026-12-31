"use client";
import { useEffect, useRef } from "react";

/** Sets sensitiveTouched=1 once any identity/bank field is edited, so untouched data is never rewritten. */
export function SensitiveWatch() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const box = ref.current?.closest("details");
    const on = () => { if (ref.current) ref.current.value = "1"; };
    box?.addEventListener("input", on);
    return () => box?.removeEventListener("input", on);
  }, []);
  return <input ref={ref} type="hidden" name="sensitiveTouched" defaultValue="0" />;
}
