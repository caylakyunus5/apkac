# Apkaç

Herkese açık uygulama vitrini. APK'lar ayrı bir yönetim sitesinden yüklenir.

## Parçalar

| Parça | Yer | Kaynak |
| --- | --- | --- |
| Herkese açık site ve API | Render (Docker) | bu depo |
| Yönetim sitesi | Surge | `public/yonetim/` |
| Kalıcı depo | Hugging Face özel dataset | `HF_DATASET` |

## Ortam değişkenleri (Render)

| Ad | Açıklama |
| --- | --- |
| `ADMIN_PASSWORD` | Yönetim sitesinin şifresi |
| `ADMIN_ORIGIN` | Yönetim sitesinin adresi, örnek `https://ornek.surge.sh` |
| `HF_TOKEN` | Yalnızca depo dataset'ine yazabilen Hugging Face anahtarı |
| `HF_DATASET` | `kullanici/dataset-adi` |

## Güncelleme

Render: değişikliği `main` dalına gönder, ardından panelden "Manual Deploy".

Yönetim sitesi: `public/yonetim/` klasörünü kopyala, kopyadaki `config.js` içine herkese açık sitenin adresini yaz ve `surge` ile yayınla.
