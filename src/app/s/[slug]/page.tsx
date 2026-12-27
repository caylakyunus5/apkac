import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame } from "@/components/app-frame";
import { SiteIcon } from "@/components/site-icon";
import { VirtualPhone } from "@/components/virtual-phone";
import { getSite, toClient } from "@/lib/sites";
import { hasApk } from "@/lib/store";
import { androidVersion, describePermissions, formatSize, readableOn } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await getSite((await params).slug);
  if (!site) return { title: "Site bulunamadı" };
  const description = site.tagline || `${site.title} uygulamasının sitesi`;
  const icon = site.icon ? `/api/sites/${site.slug}/icon?v=${site.updatedAt.getTime()}` : undefined;
  return {
    title: site.title,
    description,
    robots: { index: false },
    icons: icon,
    openGraph: { title: site.title, description, images: icon },
  };
}

export default async function SitePage({ params }: Props) {
  const row = await getSite((await params).slug);
  if (!row) notFound();

  const site = toClient(row);
  const available = await hasApk(row.id);
  const on = readableOn(site.accent);
  const size = formatSize(site.sizeBytes);
  const permissions = describePermissions(row.permissions);
  const runsHere = site.mode === "web" && available;
  const canDownload = site.allowDownload && available;
  const main = "inline-flex min-h-13 items-center justify-center rounded-lg px-7 text-lg font-semibold";

  const facts = [
    ["Sürüm", site.versionName],
    ["En düşük Android", androidVersion(site.minSdk)],
    ["Boyut", size],
    ["Paket adı", site.packageName],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <main>
      <section style={{ background: site.accent, color: on }}>
        <div
          className={`mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-5 py-14 sm:px-8 lg:items-center lg:py-20 ${
            runsHere ? "lg:grid-cols-[1fr_24rem]" : ""
          }`}
        >
          <div>
            <Link href="/" className="mb-10 inline-flex min-h-11 items-center font-display text-xl font-bold">
              Apkaç
            </Link>
            <br />
            <SiteIcon {...site} className="size-24 bg-white/95 p-1 sm:size-28" />
            <h1 className="mt-8 break-words text-[clamp(2.75rem,8vw,5.5rem)] font-bold leading-[0.95] tracking-[-0.03em]">
              {site.title}
            </h1>
            {site.tagline && <p className="mt-5 max-w-[42ch] text-xl leading-relaxed">{site.tagline}</p>}
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              {runsHere && (
                <Link href={`/s/${site.slug}/app`} className={main} style={{ background: on, color: site.accent }}>
                  Uygulamayı aç
                </Link>
              )}
              {site.mode === "remote" && site.remoteUrl && (
                <a href={site.remoteUrl} rel="noopener" className={main} style={{ background: on, color: site.accent }}>
                  {new URL(site.remoteUrl).hostname} adresine git
                </a>
              )}
              {site.mode === "android" && canDownload && (
                site.virtualPhone ? (
                  <Link href={`/s/${site.slug}/telefon`} className={main} style={{ background: on, color: site.accent }}>
                    Uygulamayı aç
                  </Link>
                ) : (
                  <a href="#dene" className={main} style={{ background: on, color: site.accent }}>
                    Uygulamayı indir
                  </a>
                )
              )}
              {canDownload && (
                <a
                  href={`/api/sites/${site.slug}/apk`}
                  className="inline-flex min-h-11 items-center text-lg font-semibold underline underline-offset-4"
                >
                  APK&apos;yı indir ({size})
                </a>
              )}
            </div>
            {!available && (
              <p className="mt-8 max-w-[50ch] font-medium">
                Bu uygulamanın dosyası artık sunucuda değil. Yakında yeniden yüklenebilir.
              </p>
            )}
          </div>

          {runsHere && (
            <AppFrame
              slug={site.slug}
              title={site.title}
              onlyWide
              className="hidden h-[42rem] rounded-[1.75rem] border-[6px] border-black/80 bg-white lg:block"
            />
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-x-20 gap-y-14 px-5 py-16 sm:px-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-12">
          {site.description && (
            <p className="max-w-[65ch] whitespace-pre-line text-lg leading-relaxed">{site.description}</p>
          )}
          {canDownload && (
            <div id="dene" className="max-w-xl scroll-mt-8">
              <VirtualPhone slug={site.slug} title={site.title} size={size} supported={site.virtualPhone} runsHere={runsHere} />
            </div>
          )}
          {!canDownload && available && site.mode === "android" && (
            <p className="max-w-[60ch] text-lg text-ink-soft">Bu uygulama indirmeye kapalı.</p>
          )}
        </div>

        <div>
          <h2 className="text-2xl font-semibold">Uygulama bilgileri</h2>
          <dl className="mt-4 border-t border-line">
            {facts.map(([name, value]) => (
              <div key={name} className="flex justify-between gap-6 border-b border-line py-3">
                <dt className="shrink-0 text-ink-soft">{name}</dt>
                <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-10 text-2xl font-semibold">Kurulunca istediği izinler</h2>
          <p className="mt-3 leading-relaxed text-ink-soft">
            {permissions.length > 0 ? permissions.join(", ") : "Özel bir izin istemiyor."}
          </p>
        </div>
      </div>

      <footer className="border-t border-line">
        <p className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            Tüm uygulamalar
          </Link>
        </p>
      </footer>
    </main>
  );
}
