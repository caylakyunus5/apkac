"use client";

import { useEffect, useRef, useState } from "react";
import { SANDBOX } from "@/lib/sandbox";

type Props = { slug: string; title: string; className?: string; onlyWide?: boolean };

const MAX_SAVED = 2 * 1024 * 1024;

/**
 * Shows an uploaded web app in an isolated frame. The frame has no storage of its own, so its saved data
 * is handed in through the frame's name and written back here, separately for each app.
 */
export function AppFrame({ slug, title, className = "", onlyWide = false }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [blank, setBlank] = useState(false);

  useEffect(() => {
    if (onlyWide && !window.matchMedia("(min-width: 1024px)").matches) return;
    const key = `apkac:app:${slug}`;
    let data: unknown = {};
    try {
      data = JSON.parse(localStorage.getItem(key) ?? "{}");
    } catch {
      // Unreadable data means the app starts fresh.
    }

    const frame = document.createElement("iframe");
    frame.name = JSON.stringify({ apk: true, data });
    frame.title = title;
    frame.setAttribute("sandbox", SANDBOX);
    frame.allow = "fullscreen; autoplay; gamepad; clipboard-write";
    frame.className = "block size-full border-0 bg-white";
    frame.src = `/run/${slug}/index.html`;

    const receive = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow || !event.data?.apk) return;
      if (event.data.type === "blank") setBlank(true);
      if (event.data.type === "store") {
        const text = JSON.stringify(event.data.data ?? {});
        if (text.length > MAX_SAVED) return;
        try {
          localStorage.setItem(key, text);
        } catch {
          // A full or blocked store only costs the app its saved data.
        }
      }
    };
    window.addEventListener("message", receive);
    holder.current?.append(frame);
    return () => {
      window.removeEventListener("message", receive);
      frame.remove();
    };
  }, [slug, title, onlyWide]);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div ref={holder} className="size-full" />
      {blank && (
        <div role="status" className="absolute inset-x-3 bottom-3 rounded-lg bg-ink p-4 text-sm leading-relaxed text-white">
          <p>
            Uygulama açıldı ama ekrana bir şey çizmedi. Android&apos;e özgü bir özelliği bekliyor olabilir. Sayfanın
            altındaki sanal telefonla deneyebilirsin.
          </p>
          <button type="button" onClick={() => setBlank(false)} className="mt-2 min-h-11 font-semibold underline underline-offset-4">
            Kapat
          </button>
        </div>
      )}
    </div>
  );
}
