"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

type Props = { slug: string; title: string; size: string; supported: boolean; runsHere: boolean };

type Device = "computer" | "android" | "iphone";

function readDevice(): Device {
  const agent = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(agent) || (/Macintosh/i.test(agent) && navigator.maxTouchPoints > 1)) return "iphone";
  return /Android/i.test(agent) ? "android" : "computer";
}

const subscribe = () => () => undefined;

export function VirtualPhone({ slug, title, size, supported, runsHere }: Props) {
  const device = useSyncExternalStore<Device>(subscribe, readDevice, () => "computer");
  const download = `/api/sites/${slug}/apk`;
  const phoneRoute = `/s/${slug}/telefon`;
  const button =
    "mt-3 inline-flex min-h-12 items-center justify-center rounded-lg bg-ink px-5 font-semibold text-white hover:bg-ink-lift";

  // The web version already works on an iPhone, so there is nothing to add there.
  if (runsHere && device === "iphone") return null;

  if (device === "android") {
    return (
      <div>
        <h2 className="text-2xl font-semibold">Telefonunda aç</h2>
        <p className="mt-2 leading-relaxed text-ink-soft">
          Android kullanıyorsun. Uygulamayı doğrudan cihazına indirip kurabilir veya tarayıcıda sanal Android içinde açabilirsin.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href={download} className={button}>
            APK&apos;yı indir ({size})
          </a>
          {supported && (
            <Link
              href={phoneRoute}
              className="mt-3 inline-flex min-h-12 items-center justify-center rounded-lg border border-ink/30 px-5 font-semibold hover:border-ink"
            >
              Sitede aç
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (!supported || device === "iphone") {
    return (
      <div>
        <h2 className="text-2xl font-semibold">Android telefonda aç</h2>
        <p className="mt-2 leading-relaxed text-ink-soft">
          {device === "iphone"
            ? "Bu uygulama Android için yapılmış ve iPhone ya da iPad'de çalışmıyor. Denemek için sayfayı bir bilgisayarda aç."
            : "Bu APK 64 bit ARM sürümü içermiyor, bu yüzden tarayıcıdaki sanal telefonda çalışmaz. İndirip Android telefonuna kurabilirsin."}
        </p>
        {device !== "iphone" && (
          <a href={download} className={button}>
            APK&apos;yı indir ({size})
          </a>
        )}
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-semibold">{runsHere ? "Android sürümünü sitede aç" : "Doğrudan sitede aç"}</h2>
      <p className="mt-2 leading-relaxed text-ink-soft">
        {runsHere
          ? "Uygulamanın Android'e özgü özellikleri web sürümünde çalışmaz. Asıl halini doğrudan bu sitede açılan sanal Android telefonda çalıştırabilirsin."
          : `${title}, hiçbir şey kurmadan doğrudan bu sitede açılan sanal Android telefonda çalışır.`}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Link href={phoneRoute} className={button}>
          Sitede aç
        </Link>
        <a
          href={download}
          className="mt-3 inline-flex min-h-12 items-center font-semibold underline underline-offset-4"
        >
          APK&apos;yı indir ({size})
        </a>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        İlk açılışta Android sistemi (~440 MB) tarayıcına iner ve önbelleğe alınır; sonraki açılışlarda hızlı başlar.
        Bilgisayarında yaklaşık 3 GB boş bellek olması ve Chrome ya da Edge kullanman önerilir.
      </p>
    </div>
  );
}
