import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppFrame } from "@/components/app-frame";
import { SiteIcon } from "@/components/site-icon";
import { getSite, toClient } from "@/lib/sites";
import { readableOn } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await getSite((await params).slug);
  return { title: site?.title ?? "Site bulunamadı", robots: { index: false } };
}

export default async function FullAppPage({ params }: Props) {
  const row = await getSite((await params).slug);
  if (!row) notFound();
  if (row.mode !== "web") redirect(`/s/${row.slug}`);
  const site = toClient(row);

  return (
    <main className="flex h-dvh flex-col">
      <Link
        href={`/s/${site.slug}`}
        className="flex min-h-12 items-center gap-3 px-4 font-semibold"
        style={{ background: site.accent, color: readableOn(site.accent) }}
      >
        <SiteIcon {...site} className="size-7" />
        <span className="min-w-0 flex-1 truncate">{site.title}</span>
        <span className="text-sm underline underline-offset-4">Siteye dön</span>
      </Link>
      <AppFrame slug={site.slug} title={site.title} className="min-h-0 flex-1" />
    </main>
  );
}
