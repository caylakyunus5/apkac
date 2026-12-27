import { AppShelf } from "@/components/app-shelf";
import { listSites } from "@/lib/sites";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const apps = await listSites();
  return (
    <main className="flex min-h-dvh flex-col">
      <header className="bg-parcel">
        <div className="mx-auto max-w-6xl px-5 pb-6 pt-8 sm:px-8 sm:pt-12">
          <p className="font-display text-xl font-bold">Apkaç</p>
          <h1 className="mt-6 max-w-[16ch] text-[clamp(2.5rem,7vw,4.5rem)] font-bold leading-[0.95] tracking-[-0.03em]">
            Seç, aç, kullan.
          </h1>
          <p className="mt-4 max-w-[52ch] text-lg leading-relaxed">
            Buradaki uygulamalar herkese açık ve ücretsiz. Hesap açman gerekmez.
          </p>
        </div>
      </header>

      <div className="flex-1">
        <AppShelf apps={apps} />
      </div>

      <footer className="bg-mist">
        <p className="mx-auto max-w-6xl px-5 py-8 text-sm leading-relaxed text-ink-soft sm:px-8">
          Web tabanlı uygulamalar doğrudan tarayıcında açılır. Diğer Android uygulamaları için sanal telefonu, bağımsız bir
          proje olan{" "}
          <a className="underline underline-offset-4" href="https://github.com/Aditya1404Sal/wasmdroid">
            wasmdroid
          </a>{" "}
          sağlar.
        </p>
      </footer>
    </main>
  );
}
