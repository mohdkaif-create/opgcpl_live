"use client";
import { useRouter } from "next/navigation";
import { ChevronRight } from "./icons";

/** Back button for any screen opened from a list. Goes to the previous page, or to `fallback` on a fresh tab. */
export default function BackLink({ fallback = "/" }: { fallback?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="backlink"
      onClick={() => { if (window.history.length > 1) router.back(); else router.push(fallback); }}
    >
      <ChevronRight size={13} style={{ transform: "rotate(180deg)" }} />
      <span>Back</span>
    </button>
  );
}
