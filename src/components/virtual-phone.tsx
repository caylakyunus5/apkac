"use client";

import { useSyncExternalStore } from "react";

type Props = { slug: string; title: string; size: string; supported: boolean; runsHere: boolean };

const PHONE_URL = "https://wasmdroid.dev/?android=17";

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
  const button =
    "mt-3 inline-flex min-h-12 items-center justify-center rounded-lg bg-ink px-5 font-semibold text-white hover:bg-ink-lift";

  // The web version already works on an iPhone, so there is nothing to add there.
  if (runsHere && device === "iphone") return null;

  if (device === "android") {
    return (
      <div>
        <h2 className="text-2xl font-semibold">Telefonuna kur</h2>
        <p className="mt-2 leading-relaxed text-ink-soft">
          Android kullanıyorsun, uygulamayı doğrudan kurabilirsin. Telefonun bilinmeyen kaynaklar için izin isteyebilir.
        </p>
        <a href={download} className={button}>
          APK&apos;yı indir ({size})
        </a>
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
      <h2 className="text-2xl font-semibold">{runsHere ? "Android sürümünü dene" : "Tarayıcında dene"}</h2>
      <p className="mt-2 leading-relaxed text-ink-soft">
        {runsHere
          ? "Uygulamanın Android'e özgü özellikleri bu sitede çalışmaz. Asıl halini tarayıcıda açılan bir Android telefonda deneyebilirsin."
          : `${title}, kurulum yapmadan tarayıcıda açılan bir Android telefonda çalışır.`}
      </p>
      <ol className="mt-6 space-y-6">
        <li className="border-t border-line pt-5">
          <p className="font-semibold">1. Uygulamayı bilgisayarına indir</p>
          <a href={download} className={button}>
            APK&apos;yı indir ({size})
          </a>
        </li>
        <li className="border-t border-line pt-5">
          <p className="font-semibold">2. Sanal telefonu aç ve Start&apos;a bas</p>
          <a href={PHONE_URL} target="_blank" rel="noopener noreferrer" className={button}>
            Sanal telefonu aç
          </a>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">
            İlk açılışta yaklaşık 400 MB iner. Bilgisayarında 3 GB kadar boş bellek olsun. Chrome ya da Edge öneririz.
          </p>
        </li>
        <li className="border-t border-line pt-5">
          <p className="font-semibold">3. İndirdiğin APK&apos;yı telefonun üzerine sürükle</p>
          <p className="mt-1 leading-relaxed text-ink-soft">Kurulum bitince uygulama telefonda açılmaya hazırdır.</p>
        </li>
      </ol>
    </div>
  );
}
