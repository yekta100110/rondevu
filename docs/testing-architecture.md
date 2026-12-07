# rOndevu Test Mimarisi ve Genişletme Rehberi

Bu doküman **YEK-153 #14** kapsamında kurulan kapsamlı ve genişletilebilir otomatik test yapısını açıklar.

## 1. Test Katmanları

| Katman | Araç | Kapsam | Komut |
| :--- | :--- | :--- | :--- |
| **Birim & İş Mantığı** | Vitest (`node`) | Kupon/kampanya hesaplama ve doğrulama, sadakat indirimi (hizmet filtresi + TL/%), elle randevu girişi, sentetik `@sms.rondevu.*` e-posta gizleme, Yorum vs Geri Bildirim akışı | `TZ=UTC corepack yarn test:rondevu` |
| **Bileşen & Arayüz** | Vitest + Testing Library (`jsdom`) | `FluidSheet` responsive çekmece + `X` kapatma davranışı, `PanelEmptyState` boş durum CTA'ları | `TZ=UTC corepack yarn test:rondevu` |
| **Gerçek Tarayıcı E2E** | Playwright (`@rondevu/web-desktop` + `@rondevu/web-mobile`) | Masaüstü (`1440x900`) ve mobil (`390x844`) viewport'ta landing page, karanlık demo, 4 özellik kartı, pazarlama metinleri, interaktif panel önizleme, auth & rota duman testleri | `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3005 corepack yarn test:e2e:rondevu` |

## 2. Dosya Yerleşimi

- `packages/lib/isSmsCalEmail.test.ts` — Sentetik SMS e-posta tespiti
- `packages/features/coupons/lib/couponMath.test.ts` — Kupon indirimi matematiği ve sınır koşulları
- `packages/features/coupons/services/CouponService.test.ts` — Kampanya/kupon doğrulama, tekrar kullanım ve fiyat uygulama
- `packages/features/dashboard-home/lib/customerCrmMath.test.ts` — CRM kimlik birleştirme ve sadakat ilerlemesi
- `packages/features/dashboard-home/services/DashboardHomeService.test.ts` — Elle randevu girişi, sadakat indirimi uygulaması ve müşteri e-posta gizleme
- `packages/trpc/server/routers/publicViewer/reviewsFlow.test.ts` — `PUBLIC_REVIEW` vs `INTERNAL_FEEDBACK` görünürlük ve kayıt akışı
- `packages/ui/components/fluid/fluid-sheet.test.tsx` — Masaüstü/mobil drawer yönü ve `X` kapatma
- `apps/web/components/ui/PanelEmptyState.test.tsx` — Tasarımlı boş durum ve CTA etkileşimi
- `playwright.config.ts` — Masaüstü + mobil Playwright yapılandırması (NixOS Chromium otomatik algılama destekli)
- `apps/web/playwright/*.e2e.ts` — Gerçek tarayıcı E2E senaryoları

## 3. Yeni Özellikler İçin Test Ekleme Kuralı

1. **Yeni iş mantığı / fiyat / indirim / yetki kuralı eklendiğinde:** İlgili `packages/features/<alan>/services/*.test.ts` veya `lib/*.test.ts` dosyasına saf mock'lu birim/entegrasyon testi ekleyin ve `package.json` içindeki `test:rondevu` listesine dahil edin.
2. **Yeni UI bileşeni veya çekmece/boş durum eklendiğinde:** Bileşenin yanına `*.test.tsx` ekleyin (`vitest.workspace.ts` otomatik olarak `@rondevu/ui` veya `@rondevu/web/components` altında çalıştırır).
3. **Yeni sayfa veya kritik kullanıcı akışı eklendiğinde:** `apps/web/playwright/` altına `*.e2e.ts` senaryosu ekleyin; hem masaüstü hem mobil viewport'ta `0` console/pageerror ve `0` 5xx yanıt doğrulayın.
