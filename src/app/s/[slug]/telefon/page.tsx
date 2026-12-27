import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PhoneRunner } from "@/components/phone-runner";
import { SiteIcon } from "@/components/site-icon";
import { getSite, toClient } from "@/lib/sites";
import { hasApk } from "@/lib/store";
import { formatSize, readableOn } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await getSite((await params).slug);
  return { title: site ? `${site.title} — Sanal Telefon` : "Site bulunamadı", robots: { index: false } };
}

export default async function PhonePage({ params }: Props) {
  const row = await getSite((await params).slug);
  if (!row) notFound();

  const site = toClient(row);
  const available = await hasApk(row.id);
  const size = formatSize(site.sizeBytes);
  const on = readableOn(site.accent);

  if (!available || !site.allowDownload) {
    return (
      <main className="grid min-h-dvh place-items-center bg-mist px-5 py-12">
        <div className="max-w-lg rounded-2xl bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-semibold">Uygulama şu an açılamıyor</h1>
          <p className="mt-3 text-ink-soft">
            {!site.allowDownload
              ? "Bu uygulama indirmeye ve sanal telefonda çalıştırmaya kapalı."
              : "APK dosyası şu an sunucuda bulunamadı."}
          </p>
          <Link
            href={`/s/${site.slug}`}
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-ink px-5 font-semibold text-white"
          >
            Siteye dön
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-dvh flex-col">
      <div
        className="flex min-h-12 items-center gap-3 px-4 font-semibold"
        style={{ background: site.accent, color: on }}
      >
        <Link href={`/s/${site.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
          <SiteIcon {...site} className="size-7" />
          <span className="min-w-0 truncate">{site.title}</span>
        </Link>
        <a
          href={`/api/sites/${site.slug}/apk`}
          className="hidden text-sm underline underline-offset-4 sm:inline"
        >
          APK&apos;yı indir ({size})
        </a>
        <Link href={`/s/${site.slug}`} className="text-sm underline underline-offset-4">
          Siteye dön
        </Link>
      </div>
      <PhoneRunner slug={site.slug} title={site.title} size={size} supported={site.virtualPhone} />
    </main>
  );
}
