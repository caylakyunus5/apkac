import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col justify-center bg-parcel px-5 py-16 sm:px-16">
      <h1 className="max-w-[14ch] text-5xl font-bold tracking-tight sm:text-7xl">Bu adreste bir uygulama yok.</h1>
      <p className="mt-5 max-w-[48ch] text-lg">Bağlantı eksik kopyalanmış ya da uygulama kaldırılmış olabilir.</p>
      <p className="mt-8">
        <Link href="/" className="inline-flex min-h-12 items-center rounded-lg bg-ink px-6 font-semibold text-white hover:bg-ink-lift">
          Tüm uygulamalar
        </Link>
      </p>
    </main>
  );
}
