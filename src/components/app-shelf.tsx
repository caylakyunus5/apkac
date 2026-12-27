"use client";

import Link from "next/link";
import { useState } from "react";
import type { ClientSite } from "@/lib/sites";
import { formatSize } from "@/lib/text";
import { SiteIcon } from "./site-icon";

const action = (site: ClientSite) => {
  if (site.mode === "web") return { href: `/s/${site.slug}/app`, label: "Aç" };
  if (site.mode === "android" && site.virtualPhone && site.allowDownload) {
    return { href: `/s/${site.slug}/telefon`, label: "Aç" };
  }
  return { href: `/s/${site.slug}`, label: site.mode === "remote" ? "Git" : "Detay" };
};

const kind = (site: ClientSite) =>
  site.mode === "web" ? "Tarayıcıda çalışır" : site.mode === "remote" ? "Web sitesi" : "Android uygulaması";

export function AppShelf({ apps }: { apps: ClientSite[] }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase("tr");
  const found = needle
    ? apps.filter((app) => `${app.title} ${app.tagline} ${app.packageName}`.toLocaleLowerCase("tr").includes(needle))
    : apps;

  return (
    <>
      <div className="bg-parcel">
        <div className="mx-auto max-w-6xl px-5 pb-10 sm:px-8 sm:pb-14">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Uygulama ara"
            aria-label="Uygulama ara"
            className="block min-h-14 w-full max-w-xl rounded-xl border-2 border-ink bg-white px-5 text-lg text-ink placeholder:text-ink-soft focus:outline-3 focus:outline-offset-2 focus:outline-ink"
          />
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14" aria-live="polite">
        {apps.length === 0 ? (
          <div className="py-10">
            <h2 className="text-3xl font-semibold">Raf henüz boş</h2>
            <p className="mt-3 text-lg text-ink-soft">İlk uygulama eklendiğinde burada görünecek.</p>
          </div>
        ) : found.length === 0 ? (
          <p className="py-10 text-lg text-ink-soft">&ldquo;{query}&rdquo; için bir uygulama yok. Başka bir ad dene.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-x-12 md:grid-cols-2 lg:grid-cols-3">
            {found.map((app) => {
              const { href, label } = action(app);
              return (
                <li key={app.slug} className="flex min-w-0 items-center gap-4 border-b border-line py-5">
                  <Link href={`/s/${app.slug}`} className="flex min-w-0 flex-1 items-center gap-4">
                    <SiteIcon {...app} className="size-16" />
                    <span className="min-w-0">
                      <span className="block truncate font-display text-xl font-semibold">{app.title}</span>
                      <span className="block truncate text-sm text-ink-soft">{app.tagline || kind(app)}</span>
                      <span className="block text-sm text-ink-soft">{formatSize(app.sizeBytes)}</span>
                    </span>
                  </Link>
                  <Link
                    href={href}
                    aria-label={`${app.title}: ${label}`}
                    className="inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-full bg-ink px-4 font-semibold text-white hover:bg-ink-lift"
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
