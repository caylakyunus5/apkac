"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

type Props = { slug: string; title: string; size: string; supported: boolean };

type Device = "computer" | "android" | "iphone";

function readDevice(): Device {
  const agent = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(agent) || (/Macintosh/i.test(agent) && navigator.maxTouchPoints > 1)) return "iphone";
  return /Android/i.test(agent) ? "android" : "computer";
}

const subscribe = () => () => undefined;

export function PhoneRunner({ slug, title, size, supported }: Props) {
  const device = useSyncExternalStore<Device>(subscribe, readDevice, () => "computer");
  const download = `/api/sites/${slug}/apk`;

  if (!supported || device === "iphone") {
    return (
      <div className="grid flex-1 place-items-center bg-mist px-5 py-12">
        <div className="max-w-lg rounded-2xl bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-semibold">
            {device === "iphone" ? "iPhone ve iPad'de çalışmıyor" : "Sanal telefon bu APK'yı desteklemiyor"}
          </h1>
          <p className="mt-3 leading-relaxed text-ink-soft">
            {device === "iphone"
              ? `${title} bir Android uygulaması. Tarayıcıdaki sanal Android şu an iPhone ve iPad'de çalışmıyor. Bilgisayarda Chrome veya Edge ile açabilirsin.`
              : "Bu APK 64 bit ARM sürümü içermiyor, bu yüzden tarayıcıdaki sanal telefonda çalışmaz. APK'yı indirip gerçek bir Android telefonda açabilirsin."}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {device !== "iphone" && (
              <a
                href={download}
                className="inline-flex min-h-11 items-center rounded-lg bg-ink px-5 font-semibold text-white hover:bg-ink-lift"
              >
                APK&apos;yı indir ({size})
              </a>
            )}
            <Link
              href={`/s/${slug}`}
              className="inline-flex min-h-11 items-center rounded-lg border border-ink/30 px-5 font-semibold hover:border-ink"
            >
              Uygulama sayfasına dön
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const emuSrc = `/emu?apk=${encodeURIComponent(download)}&name=${encodeURIComponent(`${slug}.apk`)}&start=1`;

  return (
    <div className="relative min-h-0 flex-1 bg-black">
      <iframe
        src={emuSrc}
        title={`${title} — Sanal Android`}
        allow="fullscreen; autoplay; gamepad; clipboard-write"
        className="block size-full border-0"
      />
    </div>
  );
}
