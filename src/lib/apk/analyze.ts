import { findAll, parseAxml, ResourceTable, type ResValue, type XmlNode } from "./binary";
import { accentFrom, renderIcon } from "./icon";
import { ApkZip } from "./zip";

export type SiteMode = "web" | "remote" | "android";

export type Analysis = {
  packageName: string;
  label: string;
  versionName: string | null;
  minSdk: number | null;
  targetSdk: number | null;
  engine: string;
  mode: SiteMode;
  webRoot: string | null;
  remoteUrl: string | null;
  abis: string[];
  permissions: string[];
  icon: Buffer | null;
  accent: string | null;
};

/** An error whose message is written for the person who uploaded the file. */
export class ApkError extends Error {}

const WEB_ROOTS = ["public", "www", "web", "dist", "html", "app", "build", "site", "game", "webapp", "src"];

function detectEngine(names: string[], hasWeb: boolean): string {
  const has = (test: RegExp) => names.some((name) => test.test(name));
  if (has(/^lib\/[^/]+\/libflutter\.so$/)) return "Flutter";
  if (has(/^lib\/[^/]+\/libunity\.so$/)) return "Unity";
  if (has(/^lib\/[^/]+\/libgodot_android\.so$/)) return "Godot";
  if (has(/^lib\/[^/]+\/lib(UE4|Unreal)\.so$/)) return "Unreal Engine";
  if (has(/^lib\/[^/]+\/libyoyo\.so$/)) return "GameMaker";
  if (has(/^lib\/[^/]+\/libmonodroid\.so$/)) return ".NET / Xamarin";
  if (has(/^assets\/index\.android\.bundle$|libreactnative/)) return "React Native";
  if (has(/^assets\/capacitor\.config\.json$/)) return "Capacitor";
  if (has(/^assets\/www\/cordova\.js$/)) return "Cordova";
  return hasWeb ? "WebView" : "Kotlin / Java";
}

async function findWebRoot(zip: ApkZip): Promise<string | null> {
  const roots = ["assets/public/", "assets/www/", "assets/", ...WEB_ROOTS.slice(2).map((r) => `assets/${r}/`)];
  const nested = zip
    .names()
    .filter((name) => /^assets\/[^/]+\/index\.html?$/.test(name))
    .map((name) => name.slice(0, name.lastIndexOf("/") + 1))
    .filter((root) => !/help|doc|about|licen|privacy|legal|changelog/i.test(root));
  for (const root of new Set([...roots, ...nested])) {
    if (!zip.has(`${root}index.html`)) continue;
    const html = (await zip.read(`${root}index.html`, 8 * 1024 * 1024)).toString("utf8");
    if (/<script/i.test(html)) return root;
  }
  return null;
}

function httpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = /^(localhost|127\.|10\.|192\.168\.)/.test(url.hostname);
    return /^https?:$/.test(url.protocol) && !local ? url.href : null;
  } catch {
    return null;
  }
}

async function findRemoteUrl(zip: ApkZip, manifest: XmlNode, table: ResourceTable): Promise<string | null> {
  for (const meta of findAll(manifest, "meta-data")) {
    const name = table.string(meta.attrs.name) ?? "";
    if (/trusted\.DEFAULT_URL$/i.test(name)) {
      const url = httpUrl(table.string(meta.attrs.value ?? meta.attrs.resource));
      if (url) return url;
    }
  }
  if (zip.has("assets/capacitor.config.json")) {
    try {
      const config = JSON.parse((await zip.read("assets/capacitor.config.json", 1024 * 1024)).toString("utf8"));
      return httpUrl(config?.server?.url);
    } catch {
      return null;
    }
  }
  return null;
}

const int = (value: ResValue | undefined) => {
  if (value?.kind === "number") return value.value;
  const parsed = value?.kind === "string" ? Number.parseInt(value.value, 10) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

export async function analyzeApk(path: string): Promise<Analysis> {
  let zip: ApkZip;
  try {
    zip = await ApkZip.open(path);
  } catch {
    throw new ApkError("Bu dosya açılamadı. Bozuk olabilir ya da APK değil.");
  }

  try {
    if (!zip.has("AndroidManifest.xml")) {
      if (zip.names().some((name) => name.endsWith(".apk"))) {
        throw new ApkError("Bu bir XAPK/APKS paketi. Uzantısını .zip yapıp aç, içindeki base.apk dosyasını yükle.");
      }
      if (zip.has("base/manifest/AndroidManifest.xml")) {
        throw new ApkError("Bu bir AAB dosyası. Önce ondan bir APK üretmen gerekiyor.");
      }
      throw new ApkError("Bu dosyada Android uygulaması bulunamadı.");
    }

    let manifest: XmlNode;
    try {
      manifest = parseAxml(await zip.read("AndroidManifest.xml", 16 * 1024 * 1024));
    } catch {
      throw new ApkError("APK'nın manifest dosyası okunamadı. Dosya bozuk ya da korumalı olabilir.");
    }

    const emptyTable = Buffer.from([2, 0, 12, 0, 12, 0, 0, 0, 0, 0, 0, 0]);
    let table: ResourceTable;
    try {
      table = new ResourceTable(zip.has("resources.arsc") ? await zip.read("resources.arsc") : emptyTable);
    } catch {
      table = new ResourceTable(emptyTable);
    }

    const packageName = table.string(manifest.attrs.package) ?? "bilinmeyen.paket";
    const app = findAll(manifest, "application")[0];
    const sdk = findAll(manifest, "uses-sdk")[0];
    const launcher = [...findAll(manifest, "activity"), ...findAll(manifest, "activity-alias")].find((activity) =>
      findAll(activity, "category").some(
        (category) => table.string(category.attrs.name) === "android.intent.category.LAUNCHER",
      ),
    );
    const label =
      table.string(app?.attrs.label, ["tr"]) ??
      table.string(launcher?.attrs.label, ["tr"]) ??
      packageName.split(".").pop() ??
      packageName;

    const names = zip.names();
    const webRoot = await findWebRoot(zip);
    const engine = detectEngine(names, webRoot !== null);
    const nativeEngine = !["Capacitor", "Cordova", "WebView", "Kotlin / Java"].includes(engine);
    const remoteUrl = await findRemoteUrl(zip, manifest, table);
    const mode: SiteMode = remoteUrl ? "remote" : webRoot && !nativeEngine ? "web" : "android";

    const icon = await renderIcon(zip, table, [
      app?.attrs.icon,
      launcher?.attrs.icon,
      app?.attrs.roundIcon,
      app?.attrs.logo,
    ]);

    return {
      packageName: packageName.slice(0, 200),
      label: label.replace(/\s+/g, " ").trim().slice(0, 80) || packageName,
      versionName: table.string(manifest.attrs.versionName)?.slice(0, 60) ?? null,
      minSdk: int(sdk?.attrs.minSdkVersion),
      targetSdk: int(sdk?.attrs.targetSdkVersion),
      engine: remoteUrl && engine === "Kotlin / Java" ? "TWA" : engine,
      mode,
      webRoot,
      remoteUrl,
      abis: [
        ...new Set(names.map((name) => /^lib\/([^/]+)\/[^/]+\.so$/.exec(name)?.[1]).filter((abi) => abi !== undefined)),
      ],
      permissions: [
        ...new Set(
          [...findAll(manifest, "uses-permission"), ...findAll(manifest, "uses-permission-sdk-23")]
            .map((node) => table.string(node.attrs.name))
            .filter((name) => name !== null),
        ),
      ].slice(0, 200),
      icon,
      accent: icon ? await accentFrom(icon).catch(() => null) : null,
    };
  } finally {
    zip.close();
  }
}
