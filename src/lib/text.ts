/** White or near-black, whichever reads better on the given colour. Always at least 4.5:1. */
export function readableOn(hex: string) {
  const channel = (at: number) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? "#ffffff" : "#050505";
}

export function formatSize(bytes: number) {
  const mb = bytes / 1024 / 1024;
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb.toLocaleString("tr-TR", { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}

const ANDROID: Record<number, string> = {
  14: "4.0", 15: "4.0.3", 16: "4.1", 17: "4.2", 18: "4.3", 19: "4.4", 21: "5.0", 22: "5.1", 23: "6.0",
  24: "7.0", 25: "7.1", 26: "8.0", 27: "8.1", 28: "9", 29: "10", 30: "11", 31: "12", 32: "12L",
  33: "13", 34: "14", 35: "15", 36: "16", 37: "17",
};

export const androidVersion = (sdk: number | null) => {
  if (sdk === null) return null;
  return ANDROID[sdk] ? `Android ${ANDROID[sdk]}` : `API ${sdk}`;
};

export const MODE_TEXT = {
  web: "Web tabanlı, sitenin içinde çalışır",
  remote: "Bir web sitesini açıyor",
  android: "Native, sanal telefonda çalışır",
} as const;

const PERMISSIONS: Array<[RegExp, string]> = [
  [/\.CAMERA$/, "Kamera"],
  [/RECORD_AUDIO$/, "Mikrofon"],
  [/ACCESS_(FINE|COARSE|BACKGROUND)_LOCATION$/, "Konum"],
  [/(READ|WRITE|GET)_(CONTACTS|ACCOUNTS)$/, "Kişiler ve hesaplar"],
  [/(READ|SEND|RECEIVE)_(SMS|MMS)$/, "SMS"],
  [/(CALL_PHONE|READ_PHONE|ANSWER_PHONE|CALL_LOG)/, "Telefon ve aramalar"],
  [/(READ|WRITE)_CALENDAR$/, "Takvim"],
  [/(EXTERNAL_STORAGE|READ_MEDIA_)/, "Fotoğraflar ve dosyalar"],
  [/POST_NOTIFICATIONS$/, "Bildirimler"],
  [/BLUETOOTH/, "Bluetooth"],
  [/\.NFC$/, "NFC"],
  [/(USE_BIOMETRIC|USE_FINGERPRINT)$/, "Parmak izi ve yüz tanıma"],
  [/(BODY_SENSORS|ACTIVITY_RECOGNITION)$/, "Hareket ve sağlık sensörleri"],
  [/SYSTEM_ALERT_WINDOW$/, "Diğer uygulamaların üzerinde görünme"],
  [/REQUEST_INSTALL_PACKAGES$/, "Uygulama yükleme"],
  [/\.INTERNET$/, "İnternet"],
];

/** The permissions a visitor would care about, in plain words. */
export function describePermissions(names: string[]) {
  return PERMISSIONS.filter(([test]) => names.some((name) => test.test(name))).map(([, label]) => label);
}
