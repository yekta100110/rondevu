# rOndevu Panel — Bütünsel UI/UX Yenileme Spesifikasyonu

> **Görev:** `YEK-129` (`YEK-127` üst görevi kapsamında)
> **Hazırlayan:** Estet (Head of Design)
> **Hedef Uygulayıcı:** Mimar (Lead Architect & Engineering)
> **Birincil Tasarım Anayasası:** [`docs/design-system.md`](./design-system.md) (Monokrom Dark-First + Apple Design §1–§17)
> **Ürün & Marka Kaynakları:** `/home/yekta/brain/brand.md`, `/home/yekta/brain/projects/rondevu.md`
> **Kapsam:** rOndevu yönetim panelinin tüm aktif yüzeyleri — Ortak Kabuk (App Shell), `/bugun`, `/istatistik`, `/kasa`, `/bookings/[status]`, `/availability`, `/availability/[schedule]`, `/ekip`, `/event-types`, `/event-types/[type]`, `/settings/*` ve tüm boş durumlar (empty states).

---

## 0. Tasarım Hedefi ve Anti-Slop Anayasası

Bu spesifikasyon, rOndevu panelini eski Cal.com/cal.diy mirasından ve yavan, düşük bilgi hiyerarşili ekranlardan tamamen çıkararak **bir işletme sahibinin müşterisinin yanında gururla açabileceği, sakin, keskin ve yüksek güven veren bir operasyon paneline** dönüştürür.

### 0.1 Mod ve Karakter: `Operate` (Operasyon Hassasiyeti)
Panel bir pazarlama vitrini değil, her gün onlarca kez açılan bir iş aracıdır. Bu yüzden her karar şu üç ölçüte göre verilir:
1. **Tek Bakışta Taranabilirlik:** Saat, müşteri, telefon, tutar ve durum bilgisi gizlenmez; optik hiyerarşi ve `tabular-nums` (`.tnum`) ile 1 saniyede okunur.
2. **Sıfır Şişkinlik (Zero Bloat):** Gereksiz widget, sahte bildirim sayısı, dekoratif gradyan, neon/glow veya "AI slop" kart süslemeleri kesinlikle yasaktır.
3. **Earning Familiarity (Doğal Aşinalık):** Kapatma, kaydetme, geri alma (Undo), arama (`⌘K`) ve çekmece sürükleme her sayfada birebir aynı yerde ve aynı fizikle (`SPRINGS`) çalışır.

### 0.2 Kesin Yasaklar (Anti-Slop Kapısı)
- **Renk Disiplini:** Panel yüzeyleri **%100 monokrom dark-first** (`--background`, `--card`, `--muted`, `--foreground`) kalır. İşletme `brandColor` rengi panel içine **asla** sızmaz (yalnızca herkese açık `/[user]` ve `/team/[slug]` sayfalarına aittir). Renk yalnızca **semantik durum noktalarında** (`--signal-ok`, `--signal-warn`, `--destructive`) sınırlı kullanılır.
- **Yasak Görsel Kalıplar:** Gradyan metin, neon gölge/glow, `border-dashed` içinde sönük gri ikonlu eski boş durum kutuları, başlık üstü `UPPERCASE MONO` eyebrow etiketleri, kare içinde `r` logosu, telefon çerçevesi mockup'ı, sabit `cubic-bezier(0.16, 1, 0.3, 1)` geçişleri, üst üste binmiş iki cam katman.
- **Dil Kuralları:** Kullanıcıya dönük hiçbir Türkçe metinde yasaklı **"altyapı"** kelimesi kullanılmaz. "Toplantı / Etkinlik" yerine **"Randevu / Hizmet"**, "OOO" yerine **"Ofis Dışı / İzinlerim"** kullanılır. Her yeni veya değişen metin hem `packages/i18n/locales/tr/common.json` hem `packages/i18n/locales/en/common.json` dosyalarına eşzamanlı eklenir.

---

## 1. Token, Yüzey, Tipografi ve Bileşen Sözleşmesi

Mimar yeni bir CSS değişkeni veya harici kütüphane (`yarn.lock` değişikliği yok) eklemeden, `apps/web/styles/globals.css`, `packages/config/theme/tokens.css` ve `packages/coss-ui/src/styles/globals.css` içinde halihazırda kurulu token ve bileşenleri kullanır.

### 1.1 Yüzey Katmanları
| Katman | Token / Sınıf | Kullanım Yeri |
| :--- | :--- | :--- |
| **Zemin (Canvas)** | `bg-background` (`oklch(0.115 0.004 260)` koyu / `oklch(0.988 0.002 260)` açık) | Ana çalışma alanı arkası |
| **İçerik Kartı** | `bg-card border border-border rounded-xl` (`.surface-card`) | KPI kartları, tablolar, form bölümleri, paralel detay paneli, `PanelEmptyState` |
| **İkincil Zemin / Satır Hover** | `bg-muted/40` → hover `bg-muted/70` | Tablo başlıkları, satır vurguları, mini etiketler |
| **Kalın Yapısal Cam** | `.material-thick` | Masaüstü Sidebar, `FluidSheet` / `FluidDrawer`, `Dialog`, `CommandPalette` |
| **Düzenli Krom Camı** | `.material-regular` + `ScrollEdge` | Yapışkan üst bar, mobil alt bar, yapışkan `SaveBar`, Undo toast |
| **İnce Kontrol Camı** | `.material-thin` | `OriginPopover`, `DropdownMenu`, grafik hover tooltip'i, yüzen "Şimdiye git" hapı |

> **Kural:** İki translucent cam katmanı üst üste bindirilmez. Kartların kendisi opak `--card` yüzeyidir; yalnızca kabuk kromu ve yüzen katmanlar camdır.

### 1.2 Sabit Panel Tipografi Ölçeği (`rem` — fluid clamp yok)
| Rol | Sınıf | Kullanım |
| :--- | :--- | :--- |
| **Sayfa Başlığı** | `.type-title-2` (`1.5rem`, `600`, `-0.022em`) | `Bugün`, `Randevular`, `İstatistik`, `Kasa`, `Müsaitlik`, `Ekip`, `Hizmetler`, `Ayarlar` |
| **Bölüm / Kart Başlığı** | `.type-title-3` (`1.125rem`, `600`, `-0.014em`) | KPI grup başlıkları, `FluidSheet` başlıkları, boş durum başlıkları |
| **KPI Ana Değeri** | `text-2xl font-semibold tracking-[-0.025em] tnum` | Ciro (`₺24.800`), Net Kasa, Randevu sayısı |
| **Satır / Kontrol Başlığı** | `.type-callout font-medium` (`0.875rem`) | Randevu başlığı, müşteri adı, buton metni, sekme etiketi |
| **İkincil Açıklama** | `.type-footnote text-muted-foreground` (`0.8125rem`) | Alt başlıklar, telefon numarası, tarih/saat ikincil metni |
| **Meta / Rozet** | `.type-caption` (`0.75rem`) / `.type-micro` (`0.6875rem`) | Durum rozetleri, saat dilimi, kısayol (`⌘K`), tablo kolon başlıkları |

### 1.3 Durum Göstergesi Standardı (`BookingStatusBadge` & Kasa Rozetleri)
Tüm panelde tek görsel dil (6px nokta + `.type-micro` metin, ince kenarlıklı `rounded-full px-2 py-0.5`):
- **Onaylı (`confirmed`):** Dolu yeşil nokta (`bg-[var(--signal-ok)]`) + `bg-muted/60 text-foreground`
- **Onay Bekliyor (`pending`):** İçi boş halka (`border-2 border-[var(--signal-warn)]`) + `bg-[var(--signal-warn)]/10 text-foreground`
- **Tamamlandı (`completed`):** Soluk nötr nokta (`bg-muted-foreground/60`) + `text-muted-foreground`
- **Gelmedi (`no_show`):** Dolu kırmızı nokta (`bg-destructive`) + `bg-destructive/10 text-destructive`
- **İptal / Reddedildi (`cancelled` / `rejected`):** Üstü çizili metin (`line-through text-muted-foreground`) + nötr çizgi

### 1.4 Zorunlu Etkileşim & Bileşen İçe Aktarmaları
- **Fizik & Jest:** `@rondevu/ui/components/fluid` (`SPRINGS`, `FluidSheet`, `FluidDrawer`, `OriginPopover`, `TactileButton`, `FluidSegmentedControl`, `ScrollEdge`, `CommandPalette`, `CountUp`)
- **UI Bileşenleri:** `@rondevu/ui/components/*` (export haritasına kesin uyum) ve `@coss/ui/components/*` (`Card`, `Table`, `Badge`, `Switch`, `Avatar`, `Button`, `Skeleton`, `Tooltip`).
- **Yükleme Durumu:** Hiçbir sayfada ekran ortasında dönen tekil spinner kullanılmaz; her bölüm kendi geometrisine birebir uyan `Skeleton` iskeleti gösterir.
- **Hata / Geri Al:** İptal, gizleme, gelmedi işaretleme, veresiye yazma, kasa kaydı silme ve izin silme işlemlerinde onay diyaloğu yerine **anında uygulama + 5 saniyelik `Undo` (Geri al) bandı** kullanılır. Onay diyaloğu yalnızca kalıcı hesap/hizmet/personel silmede çıkar.

---

## 2. Ortak Panel Kabuğu (App Shell)

**Hedef Dosyalar:** `apps/web/modules/shell/Shell.tsx`, `SideBar.tsx`, `TopNav.tsx`, `navigation/Navigation.tsx`, `navigation/NavigationItem.tsx`, `components/PublicPagePill.tsx`, `apps/web/app/(use-page-wrapper)/(main-nav)/ShellMainAppDir.tsx`.

### 2.1 Masaüstü Düzeni (`>=1024px`)
- **Sol Sidebar (`248px` açık / `64px` daraltılmış, `⌘B`):**
  - Yüzey: `.material-thick`, sağ kenarda yalnızca `border-r border-border/60` (ağır gölge yok).
  - **Üst Marka Satırı (`h-14`):** Sol hizalı yalın `rOndevu` wordmark (daraltınca kutusuz `r`), sağda daraltma ikonu (`PanelLeftClose`). Ekip hesabıysa hemen altında kompakt `WorkspaceSwitcher` hapı.
  - **Navigasyon Grupları (2 net grup, etiketler `.type-micro text-muted-foreground/70`):**
    - **Operasyon:**
      1. `Bugün` (`/bugun`, ikon: `layout-dashboard`)
      2. `Randevular` (`/bookings/upcoming`, ikon: `calendar`, sağda `UnconfirmedCountBadge` — yalnızca `> 0` ise görünür)
      3. `İstatistik` (`/istatistik`, ikon: `chart-bar`)
      4. `Kasa` (`/kasa`, ikon: `wallet`, yalnızca `showFinance` ise)
    - **İşletme:**
      5. `Hizmetler` (`/event-types`, ikon: `layers`)
      6. `Müsaitlik` (`/availability`, ikon: `clock`, `showAvailability` ise)
      7. `Ekip` (`/ekip`, ikon: `users`, sağda `teamMemberCount` sönük `.tnum` sayacı, `showTeam` ise)
  - **Aktif Öğe:** `layoutId="sidebar-active-pill"` (`SPRINGS.default`), `bg-foreground/[0.08]` + sol kenarda `2px` yüksek kontrastlı dikey gösterge değil, temiz hap dolgusu ve `text-foreground font-medium`.
  - **Sidebar Alt Alan (Sticky Bottom):**
    - `PublicPagePill`: Tek satır kompakt kart — `rondevu.org/kullanici` (truncate) + tek tık `Kopyala` ikonu + `Yeni sekmede aç` ikonu. (Daraltılmış modda tek ikon + tooltip.)
    - `Ayarlar` (`/settings/my-account/profile`)
    - Kullanıcı profil satırı (`UserDropdown` — avatar, ad, e-posta, tema seçici, çıkış).
- **Yapışkan Üst Bar (`DesktopTopBarContainer` — `h-14`, `.material-regular` + `ScrollEdge`):**
  - Mevcut durumda yalnızca `KBarSearchField` taşıyan boş üst bar yenilenir:
  - **Sol:** Sayfa bağlamı (detay sayfalarında `← Geri` + başlık; ana sayfalarda temiz kalır veya kaydırıldığında sayfa başlığı yumuşakça burada belirir).
  - **Orta/Sağ:**
    - `⌘K` Arama/Komut Paleti tetikleyicisi (`w-64`, `bg-muted/40 border border-border/70 rounded-lg`, placeholder: *"Randevu, müşteri veya sayfa ara..."*, sağda `<kbd>⌘K</kbd>`).
    - Tema değiştirici (`ThemeToggle` — tek tık açık/koyu).
    - Hızlı aksiyon slotu (sayfadan gelen `cta` veya varsayılan `Randevu linki kopyala`).
- **İçerik Alanı (`MainContainer`):**
  - Maksimum genişlik: `max-w-[1360px] mx-auto px-6 lg:px-8 py-6`.
  - Her ana sayfada tutarlı **Sayfa Başlık Bandı (`PageHeader`):** Solda `.type-title-2` başlık + altında tek satır `.type-footnote text-muted-foreground` özet; sağda kontroller (`FluidSegmentedControl`, ikincil buton, tek birincil CTA).

### 2.2 Mobil & Tablet Düzeni (`<1024px`)
- **Üst Bar (`h-14`, `.material-regular` + `ScrollEdge`):** Solda menü çekmecesi (`FluidDrawer`) + `rOndevu` wordmark; sağda `⌘K` arama ikonu + sayfanın tek birincil aksiyon ikonu.
- **Alt Sabit Navigasyon (`<768px`, `h-16`, `.material-regular`, safe-area padding'li):**
  - 4 sabit sekme (`44px+` dokunma hedefi): `Bugün`, `Randevular` (onay rozetli), `Hizmetler`, `Diğer` (dokununca `FluidSheet` açılır: `İstatistik`, `Kasa`, `Müsaitlik`, `Ekip`, `Ayarlar`, `Sayfamı kopyala`).

---

## 3. Ana Sayfa — Günlük Operasyon Merkezi (`/bugun`)

**Hedef Dosyalar:** `apps/web/modules/dashboard/views/home-view.tsx`, `components/no-scroll-timeline.tsx`, `components/cash-ledger-section.tsx`, `components/primitives.tsx`, `components/skeletons.tsx`.
**Veri Kaynağı:** `trpc.viewer.dashboardHome.get.useQuery({ period })` (`DashboardHomeDto`).

### 3.1 Sayfa Düzeni ve Hiyerarşi
1. **Üst Operasyon Başlığı:**
   - **Sol:** Başlık `Bugün` (hafta/ay seçiliyse `Bu Hafta` / `Bu Ay`), altında dinamik bağlam satırı (`.type-footnote .tnum`): *"7 Aralık Pazartesi · 6 randevu · 2 onay bekliyor"*.
   - **Sağ:** `FluidSegmentedControl` (`Bugün | Hafta | Ay` — `?period=` URL senkronlu), Yenile ikon butonu, `Linki kopyala` (ikincil) ve `+ Yeni randevu` (birincil, `/{username}` yeni sekme).
2. **Koşullu Dikkat Bandı (Yalnızca `pendingCount > 0` ise görünür):**
   - Tek satırlık yüksek kontrastlı şerit (`bg-card border border-[var(--signal-warn)]/35 rounded-xl px-4 py-2.5`):
   - Sol: Sarı halka göstergesi + *"Onay bekleyen 2 randevunuz var"*
   - Sağ: `İncele →` (`/bookings/unconfirmed`) + ilk bekleyen randevuyu doğrudan seçme kısayolu.
3. **4'lü Canlı KPI Şeridi (`grid-cols-2 lg:grid-cols-4 gap-3`):**
   - Her kart `bg-card border border-border rounded-xl p-4`, hover'da `border-border-strong` + sağ üstte ince yön oku (`ArrowUpRight`, hover'da `2px` hareket).
   - **`canViewFinance === true` için 4 kart:**
     1. **Dönem Cirosu** (`kpis.revenue`, `.tnum`): Sağ üstte `revenueDeltaPercent` hapı (`+%14` veya `-%6`, nötr/semantik), altta `"{bookingCount} randevu"` -> tıkla `/istatistik`.
     2. **Gelmeyenler** (`kpis.noShowCount`): Sağ üstte `%{noShowRate}` oranı, altta `"Tamamlanan: {completedCount}"` -> tıkla `/istatistik#no-show`.
     3. **Net Kasa** (`kpis.netCash`): Altta tek satır `"Gelir ₺X · Gider ₺Y"` -> tıkla `/kasa`.
     4. **Açık Veresiye** (`kpis.openCreditTotal`): Altta `"{openCreditCount} açık kayıt"` -> tıkla `/kasa?kind=credit&status=open`.
   - **`canViewFinance === false` (Personel) için 4 kart:**
     1. **Randevularım** (`bookingCount`)
     2. **Tamamlanan** (`completedCount`)
     3. **Gelmeyen** (`noShowCount` · `%{noShowRate}`)
     4. **Tamamlanma Oranı** (`%{completedCount / bookingCount}`)
4. **Ana 2 Kolonlu Operasyon Alanı (`grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-4 items-start`):**
   - **Sol — Zaman Çizelgesi Kartı (`bg-card border border-border rounded-xl`):**
     - **Üst araç çubuğu:** Gün/dönem etiketi + çalışma saatleri özeti (`09:00 – 19:00`) + günlük modda `.material-thin` **"Şimdiye git"** hapı.
     - **Günlük Mod (`FullDayTimeline`):**
       - Sol saat cetveli (`w-14 .tnum .type-micro text-muted-foreground`).
       - Çalışma saatleri dışı alanlar çok hafif çapraz taralı veya `bg-muted/20`; çalışma saatleri temiz `--card`.
       - Canlı **"Şimdi" çizgisi:** Sol kenarda saat hapı (`15:20`), boyunca `1.5px` yüksek kontrastlı çizgi.
       - **Randevu Blokları:** Sol kenarda `3px` durum şeridi (onaylı = `--signal-ok`, bekleyen = `--signal-warn`, gelmedi = `destructive`, tamamlandı = `muted`), içinde tek satırda Saat (`.tnum`) + Müşteri Adı, ikinci satırda Hizmet Adı + Fiyat (varsa) + Veresiye/Gelmeyen mikro rozeti. Seçili blok `ring-1 ring-foreground/40 bg-muted/60`.
     - **Haftalık (`NoScrollWeekTimeline`) & Aylık (`CompactMonthMatrix`):** Aynı monokrom ızgara dili, her gün başlığında randevu adedi sayacı, seçili gün/randevu sağ paneli anında günceller.
   - **Sağ — Paralel Randevu Detay Paneli (`HomeAppointmentDetail`, masaüstünde scrim'siz sabit kart, mobilde `FluidSheet`):**
     - **Üst Kimlik:** Durum rozeti (`BookingStatusBadge`) + Saat & Süre (`.tnum`) + kapat/seçim değiştir.
     - **Müşteri Kartı (İç Blok, `bg-muted/35 rounded-lg p-3`):**
       - Müşteri adı (`.type-callout font-semibold`) + ziyaret sayacı (`visits > 1` ise `"3. ziyaret"` hapı) + geçmiş no-show varsa uyarı rozeti (`"Daha önce 2 kez gelmedi"`).
       - Telefon (`clientPhone`) varsa tek satırda formatlı numara + **3 hızlı ikon aksiyonu:** `WhatsApp` (`https://wa.me/{e164Digits}`), `Ara` (`tel:{e164}`), `Kopyala`.
       - E-posta (`!isSmsGeneratedEmail(clientEmail)` ise gösterilir; sentetik `@sms.rondevu.org` gizlenir).
     - **Hizmet & Finans Bilgisi:** Hizmet adı, süre, tahmini fiyat (`.tnum`), varsa veresiye durumu (`Açık veresiye: ₺600` + tek tık `Tahsil et` butonu) ve müşteri notu.
     - **Aksiyon Çubuğu:**
       - `status === "pending"` ise: Birincil `Onayla` + ikincil `Ertele`.
       - Diğer durumlarda: Birincil `Yeniden planla` (`RescheduleDialog`) + ikincil `Detaya git` (`/booking/{uid}`).
       - Sağda `OriginPopover` (`...`): `Gelmedi işaretle / Geri al`, `Veresiye yaz / Kaldır`, `İptal et` (tüm durum değişimleri 5 sn **Undo** destekli).
5. **Alt Bölge — Günlük Kasa Akışı (`CashLedgerSection`, yalnızca `canViewFinance` ise):**
   - Tek bir `bg-card border border-border rounded-xl` kartı.
   - **Başlık Satırı:** `Kasa Akışı` + sağda `FluidSegmentedControl` (`Tümü | Nakit | Veresiye`) + `+ Kayıt ekle` (`FluidSheet`) + `Tüm kasa →` (`/kasa`).
   - **Oransal Dağılım Çubuğu (`h-1.5 rounded-full`):** Gelir / Açık Veresiye / Gider oranlarını tek çizgide gösterir; altında 3 kompakt `.tnum` etiket.
   - **Tablo (İlk 6 kayıt):** Tür noktası, Başlık & Kategori, Tarih/Saat (`.tnum`), Durum, Tutar (`.tnum`, sağa hizalı), satır içi hızlı aksiyon (`Tahsil et` / `Ödendi` / `...` Sil). Hafta/Ay modunda `CSV indir`.

---

## 4. Kasa & İstatistik (`/istatistik` ve `/kasa`)

**Hedef Dosyalar:** `apps/web/modules/dashboard/views/stats-view.tsx`, `apps/web/modules/dashboard/views/cash-view.tsx`.
**Veri Kaynakları:** `trpc.viewer.dashboardHome.getDetailedStats` (`DetailedStatsDto`) ve `trpc.viewer.dashboardHome.listLedger` (`LedgerListResultDto`).

### 4.1 İstatistik Ekranı (`/istatistik`)
Yekta'nın "çok basit ve yavan" geri bildirimini doğrudan çözen, işletme sahibinin dönem performansını gururla inceleyeceği 4 katmanlı analitik mimarisi:

1. **Üst Kontrol Bandı:**
   - **Sol:** `İstatistik` + seçili tarih aralığı etiketi (`"8 Kas – 7 Ara 2026"`).
   - **Sağ:** `FluidSegmentedControl` (`7 gün | 30 gün | 90 gün | 12 ay | Özel`), `Özel` seçilince açılan kompakt tarih aralığı popover'ı, `CSV indir` (ikincil) ve `Kasa defteri →` (`/kasa`).
2. **4'lü Ana Performans KPI Şeridi (`grid-cols-2 lg:grid-cols-4 gap-3`):**
   - **`canViewFinance === true`:**
     1. **Gerçekleşen Ciro:** `kpis.revenue` (`.tnum`), altında şeffaf sorumluluk notu (`.type-micro text-muted-foreground`): *"Onaylı ve tamamlanan hizmet fiyatlarından hesaplanır."*
     2. **Randevu Performansı:** `kpis.totalBookings` (`.tnum`), altta `"{completedBookings} tamamlandı · %{noShowRate} gelmeyen"` + mini tamamlanma oranı çubuğu (`h-1`).
     3. **Net Kasa:** `kpis.netCash` (`.tnum`), altta `"Gelir ₺{totalIncome} · Gider ₺{totalExpense}"`.
     4. **Açık Alacak & Borç:** `kpis.openCreditTotal` (`.tnum` alacak), altta `"Açık borç: ₺{openDebtTotal}"` -> tıkla `/kasa?status=open`.
   - **`canViewFinance === false`:** Toplam Randevu, Tamamlanan, Gelmeyen, Gelmeme Oranı.
3. **Ana Trend Grafiği Kartı (Tam Genişlik — `DailyTrendChart` yenilemesi):**
   - **Üst Satır:** Başlık (`"Günlük Trend"`), yanında dönem toplamı ve günlük ortalama (`.tnum`), sağda `FluidSegmentedControl` (`Gelir (₺) | Randevu`).
   - **Görselleştirme (Özel SVG + Framer Motion, 0 yeni paket):**
     - Monokrom yüksek kontrastlı çubuk + yumuşak alan katmanı (gelir modunda `foreground/85` dolgu + üst kenar vurgusu; randevu modunda tamamlanan `foreground/80` + gelmeyen `destructive/70` yığılmış çubuk).
     - Yatayda 4 adet çok ince kılavuz çizgisi (`stroke-border/40`), solda sade `.tnum` Y ekseni, altta akıllı seyreltilmiş tarih etiketleri (90 gün/12 ay modunda çakışmaz).
     - **Etkileşimli Hover Tooltip (`.material-thin`):** İmlecin/dokunuşun olduğu günün üzerinde dikey ince rehber çizgi + kart: Tarih, Toplam Randevu, Tamamlanan, Gelmeyen, Ciro (`.tnum`).
     - `prefers-reduced-motion: reduce` altında çubuklar büyüme animasyonu olmadan anında çizilir.
4. **2 Kolonlu Orta Kırılım (`grid-cols-1 lg:grid-cols-12 gap-4`):**
   - **Sol (`lg:col-span-7`) — Hizmet Performansı (`services[]`):**
     - Temiz veri tablosu: `Hizmet` | `Randevu` | `Gelmeyen` | `Ciro` + her satırın altında toplam ciro içindeki payını gösteren `3px` monokrom oran çubuğu ve `%` etiketi.
   - **Sağ (`lg:col-span-5`) — Kategori Bazlı Kasa Özeti (`ledgerByCategory[]`, `canViewFinance` ise):**
     - Her kategori için: Kategori adı, kayıt adedi, Gelir (`+₺`), Gider (`-₺`), varsa Açık Veresiye/Borç; tıklayınca `/kasa?category=...` sayfasına filtreli gider.
5. **2 Kolonlu Alt Kırılım (`grid-cols-1 lg:grid-cols-2 gap-4`):**
   - **Sol (`staff[]`, yalnızca `canViewTeamStats` ise) — Ekip / Personel Performansı:**
     - Avatar, Personel adı, Randevu sayısı, Tamamlanma oranı mini çubuğu, Gelmeyen sayısı, Ciro (`.tnum`).
   - **Sağ (`#no-show`, `topNoShowClients[]`) — Gelmeyen Müşteri Takibi:**
     - En çok gelmeyen müşteriler (max 20, ilk 6 görünür + "Tümünü göster"): Müşteri adı, telefon (tek tık kopyala / WhatsApp), son gelmeme tarihi, kırmızı noktalı `N kez gelmedi` rozeti.

> **Opsiyonel Backend Genişletmesi (Mimar Notu — Faz 1.5):** `DetailedStatsDto` şu an önceki dönem karşılaştırması (`previousRevenue`, `revenueDeltaPercent`) ve iptal edilen randevu sayısını (`cancelledBookings`) döndürmüyor. UI bu alanlar `undefined` olduğunda delta hapını gizleyerek %100 mevcut API ile çalışır; Mimar `DashboardHomeService.getDetailedStats` içine 15–20 satırlık önceki dönem sorgusu eklerse KPI kartlarındaki dönem karşılaştırma hapları (`+%12` / `-%4`) otomatik devreye girer. Ödeme yöntemi (`nakit / kart / havale`) şu an veritabanında yoktur; bu nedenle uydurma alan eklenmez.

### 4.2 Kasa Defteri (`/kasa`)
1. **Üst Kontrol:** `Kasa` başlığı + alt açıklama (*"Gelir, gider, veresiye ve borç kayıtlarınız"*), sağda `CSV indir` + birincil `+ Yeni kayıt` (`FluidSheet`).
2. **4'lü Etkileşimli Özet Şeridi (`totals` — kartlar aynı zamanda hızlı filtre gibi çalışır):**
   - **Toplam Gelir** (`totals.income`) · **Toplam Gider** (`totals.expense`) · **Net Kasa** (`totals.net`, en belirgin tipografi) · **Açık Veresiye / Borç** (`totals.openCredit` / `totals.openDebt`).
   - Bir karta tıklamak aşağıdaki tür filtresini doğrudan o türe çeker; aktif kart `ring-1 ring-foreground/30` alır.
3. **Filtre & Arama Çubuğu:**
   - `FluidSegmentedControl`: `Tümü | Gelir | Gider | Veresiye | Borç`
   - Sağda: Durum hapları (`Tümü | Açık | Kapalı`), Kategori `OriginPopover` seçici, Tarih aralığı filtresi.
4. **Kasa Tablosu (`entries[]`):**
   - Kolonlar: `Tarih` (`.tnum`) · `Tür` (semantik nokta + etiket) · `Açıklama & Not` · `Kategori` (hap) · `Durum` (`Açık` / `Tahsil edildi` / `Ödendi`) · `Tutar` (sağa hizalı `.tnum`, `+₺` / `-₺`) · `İşlem`.
   - Satır içi hızlı aksiyon: Açık veresiyede doğrudan **`Tahsil et`** butonu, açık borçta **`Ödendi`** butonu; `OriginPopover` (`...`) içinde `Düzenle` (`FluidSheet`), `Yeniden aç` ve `Sil` (5 sn **Undo**).
5. **Kayıt Ekle / Düzenle `FluidSheet`:**
   - Tür seçimi (`FluidSegmentedControl`: `Gelir | Gider | Veresiye | Borç`), Tutar (`.tnum`, TL formatlı, inline validation), Başlık, Kategori (mevcut kategorilerden hızlı öneri hapları + yeni yazma), Tarih, Not.

---

## 5. Rezervasyonlar (`/bookings/[status]`)

**Hedef Dosyalar:** `apps/web/modules/bookings/views/bookings-view.tsx`, `components/BookingListContainer.tsx`, `components/BookingList.tsx`, `apps/web/components/booking/BookingListItem.tsx`, `BookingStatusBadge.tsx`, `BookingActionsDropdown.tsx`.
**Veri Kaynağı:** `trpc.viewer.bookings.get.useQuery(...)`.

### 5.1 Üst Bar, Durum Sekmeleri ve Filtreler
- **Üst Başlık:** `Randevular`, sağda görünüm seçici (`Liste | Takvim`), `Filtrele` butonu (aktif filtre varsa sayı rozetli `OriginPopover` / `FluidSheet`) ve `+ Yeni randevu`.
- **Durum Sekmeleri (`FluidSegmentedControl`):**
  - `Yaklaşan` (`/bookings/upcoming`)
  - `Onay bekleyen` (`/bookings/unconfirmed` — bekleyen sayı rozetli)
  - `Tekrarlayan` (`/bookings/recurring`)
  - `Geçmiş` (`/bookings/past`)
  - `İptal` (`/bookings/cancelled`)
- **Aktif Filtre Çipleri:** Hizmet, personel, müşteri arama veya tarih aralığı seçiliyse sekme barının hemen altında tek satırda kaldırılabilir haplar + `"Filtreleri temizle"` bağlantısı görünür.

### 5.2 Modern Randevu Satırı (`BookingListItem` Yenilemesi)
Eski yoğun ve dağınık Cal.com tablo satırı yerine, tek kart konteyneri içinde ince ayırıcılarla (`divide-y divide-border/60`) bölünmüş, **4 sütunlu yüksek taranabilirlikli satır yapısı**:

- **Grup Başlıkları (`upcoming` sekmesi):** `"Bugün"` ve `"Sonraki Günler"` için yapışkan ince başlık satırı (`bg-muted/30 px-4 py-1.5 .type-caption font-medium`).
- **Her Satır (`px-4 py-3.5 hover:bg-muted/35 transition-colors`):**
  1. **Sütun 1 — Tarih & Saat (`w-[148px] shrink-0`, `.tnum`):**
     - Üst: `7 Ara, Pzt` (`.type-caption text-muted-foreground`)
     - Orta: `14:00 – 14:45` (`.type-callout font-semibold text-foreground`)
     - Alt: Konum etiketi (örn. `Yüz yüze` veya `rOndevu Video` — online ise doğrudan `Katıl` bağlantısı).
  2. **Sütun 2 — Hizmet, Müşteri & İletişim (`flex-1 min-w-0`):**
     - Üst satır: **Hizmet Adı** (`.type-callout font-medium truncate`) + varsa **Fiyat etiketi** (`eventType.price` / `displayPrice`, `.tnum .type-caption bg-muted/60 px-2 py-0.5 rounded-md`) + ekip randevusuysa ekip/personel adı.
     - Alt satır: **Müşteri Adı** + **görünür telefon numarası** (`attendee.phoneNumber` varsa formatlı `0532 123 45 67` — artık dropdown içine gizlenmez!) + geçmiş no-show varsa (`historicalNoShowCount > 0`) kırmızı noktalı `"{N} kez gelmedi"` mikro rozeti + müşteri notu varsa tek satır kısaltılmış italik önizleme.
  3. **Sütun 3 — Durum (`w-[130px] shrink-0`):**
     - Standart `BookingStatusBadge` + ödeme uygulaması bağlıysa ödeme rozeti (`Ödendi` / `Ödeme bekliyor`).
  4. **Sütun 4 — Tek Tık Hızlı Aksiyonlar (`shrink-0 flex items-center gap-1.5`):**
     - `pending` ise: Doğrudan **`Onayla`** (birincil küçük buton) + **`Reddet`** (ikincil ikon/metin).
     - Tüm durumlarda:
       - Telefon varsa doğrudan **`WhatsApp`** ikon butonu (`https://wa.me/{e164Digits}`, tooltip: *"WhatsApp ile mesaj gönder"*)
       - **`Ertele`** ikon/kısa butonu (`/reschedule/{uid}` — iptal/geçmiş hariç)
       - **`OriginPopover` (`...`)**: `Numarayı kopyala`, `Konum değiştir`, `Kişi ekle`, `Personel değiştir` (ekip ise), `Gelmedi işaretle / Geri al`, `İptal et` (5 sn **Undo** destekli).
- **Satır Tıklama → Detay `FluidSheet` (`BookingDetailsSheet`):**
  - Masaüstünde sağdan (`440px`), mobilde alttan 1:1 sürüklenebilir `FluidSheet`. Müşteri iletişim kartı (WhatsApp + Ara + E-posta + Kopyala), hizmet/fiyat/ödeme, tam notlar, geçmiş no-show uyarısı ve tüm düzenleme aksiyonları tek yüzeyde toplanır.

---

## 6. Müsaitlik (`/availability` ve `/availability/[schedule]`)

**Hedef Dosyalar:** `apps/web/modules/availability/availability-view.tsx`, `apps/web/modules/availability/[schedule]/schedule-view.tsx`, `packages/features/schedules/components/ScheduleListItem.tsx`, `ScheduleComponent.tsx`, `DateOverrideList.tsx`, `DateOverrideInputDialog.tsx`.
**Veri Kaynağı:** `viewer.availability.list`, `viewer.availability.schedule.get`, `viewer.travelSchedules.get`.

### 6.1 Liste Ekranı (`/availability`)
Eski düz liste + sayfa dibinde kaybolan "Ofis Dışı" bağlantısı yerine iki net sekme/bağlamlı modern görünüm:
- **Üst Başlık:** `Müsaitlik` + alt açıklama (*"Haftalık çalışma saatlerinizi ve izin günlerinizi yönetin"*), sağda `+ Yeni program` (`NewScheduleButton` → `FluidSheet`).
- **Üst Bağlam Geçişi (`FluidSegmentedControl`):** `Çalışma Programları` (aktif) | `Ofis Dışı & İzinler` (doğrudan `/settings/my-account/out-of-office` rotasına gider; artık sayfa altında küçük bir link değil).
- **Modern Çalışma Programı Kartları (`space-y-3`):**
  - Her kart `bg-card border border-border rounded-xl p-5 hover:border-border-strong transition-colors cursor-pointer`:
  - **Üst Satır:** Program adı (`.type-title-3`) + `isDefault` ise `Varsayılan` hapı + sağda `OriginPopover` (`Varsayılan yap`, `Çoğalt`, `Sil` — son programda silme devre dışı + tooltip açıklaması).
  - **Orta — 7 Günlük Görsel Mini-Hafta Şeridi (`Pzt Sal Çar Per Cum Cmt Paz`):**
    - Açık günler: `bg-foreground text-background` veya `bg-muted text-foreground font-medium border border-border-strong` yuvarlatılmış küçük haplar (`rounded-md px-2 py-0.5 .type-micro`).
    - Kapalı günler: `text-muted-foreground/45 bg-transparent border border-border/40`.
    - Hemen yanında özet saat aralığı (`.tnum .type-footnote`, örn. `09:00 – 18:00`, birden fazla aralık varsa kompakt özet).
  - **Alt Meta Satırı:** Saat dilimi (`GlobeIcon` + `Europe/Istanbul`) · varsa tarih istisnası adedi (`2 tarih istisnası`).

### 6.2 Program Detay & Düzenleme Ekranı (`/availability/[schedule]`)
Eski form görüntüsünden tamamen çıkılarak **2 kolonlu çalışma stüdyosu** kurulur (`grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start`):
- **Üst Bar:** `← Müsaitlik` + satır içi düzenlenebilir program adı + sağda `Varsayılan yap` anahtarı + `Kaydet`.
- **Sol Kolon — Modern Haftalık Çalışma Izgarası (`bg-card border border-border rounded-xl divide-y divide-border/60`):**
  - 7 gün satırı (`Pazartesi`..`Pazar`), her satır `px-5 py-3.5`:
    - **Sol (`w-36 shrink-0`):** Yaylı `Switch` (haptik `light`) + gün adı (açıksa `text-foreground font-medium`, kapalıysa `text-muted-foreground`).
    - **Orta (`flex-1`):**
      - Açıksa: Saat aralığı satırları (`Select` başlangıç — `Select` bitiş, `.tnum`, `h-9`). Öğle arası veya parçalı mesai için her aralığın yanında silme (`Trash`) ve satır sonunda `+ Aralık ekle` ikonu.
      - Kapalıysa: Sade, hizalı *"Kapalı"* metni (`.type-footnote text-muted-foreground/70`).
    - **Sağ (`shrink-0`):** `Diğer günlere kopyala` ikon butonu → `OriginPopover` içinde 7 gün checkbox'ı + `Uygula` (tek tıkla hafta içine kopyalama).
- **Sağ Kolon — Saat Dilimi & Tarih İstisnaları:**
  - **Kart 1 — Saat Dilimi & Kapsam:** Saat dilimi seçici (`TimezoneSelect`) + `"Tüm hizmetlere uygula"` (`BulkEditDefaultForEventsModal` kısayolu).
  - **Kart 2 — Tarih İstisnaları (`DateOverrideList`):**
    - Başlık (`"Tarih İstisnaları"`) + açıklama (*"Resmi tatil veya özel günlerde saatlerinizi tek seferlik değiştirin"*) + `+ İstisna ekle` butonu (`FluidSheet` açar: takvim seçimi, `"Tüm gün kapalı"` anahtarı veya özel saat aralığı).
    - Her istisna satırı: Tarih (`.tnum font-medium`), saat aralığı veya `Tüm gün kapalı` rozeti, düzenle/sil ikonları.
- **Alt Yapışkan `SaveBar` (`.material-regular`):** Form kirli (`isDirty`) olduğunda alttan yayla (`SPRINGS.reposition`) yükselir: *"Kaydedilmemiş değişiklikler var"* · `Geri al` · `Değişiklikleri kaydet`.

---

## 7. Ekip Yönetimi (`/ekip`)

**Hedef Dosyalar:** `apps/web/modules/team/views/team-view.tsx`, `components/staff-sheets.tsx`, `components/service-sheet.tsx`, `components/team-edit-sheet.tsx`, `components/working-hours-editor.tsx`.
**Veri Kaynağı:** `viewer.teams.get`, `viewer.teams.pendingInvites`, `viewer.me.get`.

Yekta'nın "felaket basit" olarak işaretlediği ekip ekranı, salon/klinik/ofis sahibinin tüm ekibini, uzmanlıklarını ve ortak randevu sayfasını tek merkezden yönettiği oturaklı bir işletme ekranına dönüştürülür:

### 7.1 Üst İşletme & Ekip Paylaşım Vitrini
Tek parça üst kart (`bg-card border border-border rounded-xl p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between`):
- **Sol (Kimlik):** Ekip logosu (`48×48px` yuvarlak/squircle monogram veya yüklenmiş logo), Ekip Adı (`.type-title-2`), kısa bio, ve 2 sade sayaç hapı (`"{staff.length} personel"` · `"{services.length} hizmet"`, `.tnum`).
- **Sağ (Paylaşım & Aksiyonlar):**
  - **Ekip Randevu Linki Hapı:** `rondevu.org/{team.slug}` (`bg-muted/50 border border-border rounded-lg px-3 py-2 flex items-center gap-2`) + tek tık `Kopyala` (anlık tik + haptik `selection`) + `Önizle` (yeni sekme).
  - `Ekibi düzenle` (`TeamEditSheet`, ikincil) + **`+ Personel ekle`** (`AddStaffSheet`, birincil).
- **Bekleyen Davetler Bandı (`PendingInvitesList`):** Varsa üstte ince bilgilendirme şeridi + tek tık `Daveti kabul et`.

### 7.2 Bölüm 1 — Personel Kartları (`grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4`)
Mevcut dar 4'lü basit kutular yerine bilgi yoğunluğu dengeli, ferah 3'lü personel kartları:
- **Üst Satır:** `Avatar` (`40px`), Ad + Ünvan (`staff.title`), sağ üstte `OriginPopover` (`Düzenle`, `Çalışma saatleri`, `Yetkiler`, `Davete çevir` [managed ise], `Ekipten çıkar`).
- **Rol & Durum Rozetleri:** `Kurucu` / `Yönetici` / `Personel` / `Davet bekliyor` (`pending`) + özel RBAC varsa `Özel yetki` mikro rozeti.
- **Orta — Operasyon Özeti (2'li mini ızgara, `bg-muted/35 rounded-lg p-2.5`):**
  - Sol: **Bugün** → `"{todayCount} randevu"` (`.tnum font-semibold`)
  - Sağ: **Çalışma Durumu** → bugünün çalışma saati özeti (`09:00 – 18:00` veya `Bugün izinli`)
- **Alt — Atanan Hizmetler:**
  - `serviceIds.length > 0` ise ilk 3 hizmet adı kompakt haplar halinde (`+2` taşma sayacıyla); yoksa sönük *"Henüz hizmet atanmadı"* + karta tıklayınca `EditStaffSheet` açılır.

### 7.3 Bölüm 2 — Uzmanlık & Hizmet Eşleştirme Matrisi
- **Kart Başlığı:** `Uzmanlık ve Hizmet Matrisi` + kısa açıklama (*"Hangi personelin hangi hizmeti vereceğini tek tıkla açıp kapatın"*) + sağda **`+ Hizmet ekle`** (`ServiceSheet`).
- **Etkileşimli Tablo:**
  - Sol sütun (`sticky left-0 bg-card z-10 min-w-[180px]`): Personel avatarı + adı.
  - Sütun başlıkları: Hizmet adı, altında tek satırda süre (`45 dk`) + `PriceTag` (`.tnum`) + `hidden` ise `Gizli` rozeti + düzenle ikonu (`ServiceSheet`).
  - **Hücre Toggle Butonları:** En az `44×44px` dokunma hedefi, ortada `28×28px` yuvarlatılmış kare (`rounded-lg .tactile`):
    - Atanmış: `bg-foreground text-background` + keskin tik ikonu (`Check`).
    - Atanmamış: `bg-muted/30 border border-border hover:border-border-strong`.
    - Tıklamada anlık optimistic güncelleme + `selection` haptik + `SPRINGS.snappy` ölçek tepkisi.

### 7.4 Bölüm 3 — Herkese Açık Ekip Randevu Akışı (Artık Gizli Değil)
Collapsible arkasına saklanan ayarlar temiz, açık bir 2'li kart bölümüne çıkarılır:
- **Randevu Seçim Sırası (`bookingOrder`):** 2 görsel radyo kartı (`grid-cols-1 sm:grid-cols-2 gap-3`):
  1. **Önce personel seçilsin:** Altında mini adım şeması (`Personel → Hizmet → Saat`) + açıklama (*"Müşteriler belirli bir uzmanı tercih ediyorsa idealdir."*).
  2. **Önce hizmet seçilsin:** Altında mini adım şeması (`Hizmet → Personel → Saat`) + açıklama (*"Önce işlem seçilip ardından uygun uzman gösterilir."*).
- **"Fark etmez" Seçeneği (`allowAnyStaff`):** Alt satırda temiz `Switch` satırı — *"Müşterilerin personel seçmeden ilk uygun saati almasına izin ver"* + sağda `"Önizle →"` (`previewHref`).

### 7.5 Korunan Özel Ekip Durumları
- **Üye (Non-admin) Ekranı (`!overview && me?.hasTeam`):** Sadeleştirilmiş kişisel özet kartı (ekip linki kopyala + kendi randevularım + kendi müsaitliğim kısayolları).
- **Paywall / Limit Kartı (`data-testid="team-paywall-card"`):** Test ID korunur; monokrom kart içinde tek paket gerçeği (`990 TL/ay` veya `9.900 TL/yıl`) ile `/plan-bilgi` yönlendirmesi.

---

## 8. Hizmet Türleri (`/event-types`) & Ayarlar (`/settings/*`)

### 8.1 Hizmet Türleri Listesi (`/event-types`)
**Hedef Dosyalar:** `apps/web/modules/event-types/views/event-types-listing-view.tsx` ve `components/*`.
- **Üst Bar:** Başlık (`Hizmetler`), sağda kompakt arama (`TextField`), kişisel/ekip grubu varsa `FluidSegmentedControl`, ve birincil `+ Yeni hizmet` (`CreateEventTypeDialog` → `FluidSheet`).
- **Modern Hizmet Satırları (`bg-card border border-border rounded-xl divide-y divide-border/60`):**
  - **Sol:** Yukarı/aşağı sıralama kontrolleri (hover'da görünür), Hizmet Adı (`.type-callout font-semibold`) + kısa yol (`/slug`, `.type-caption text-muted-foreground`), altında tek satır meta şeridi:
    - Süre hapı (`30 dk`, `.tnum`)
    - Fiyat hapı (`displayPrice` varsa: `₺850`, indirimliyse üstü çizili eski fiyat + `-%20` rozeti, `.tnum`)
    - Konum ikonu + onay gerektiriyorsa `Onay gerekli` rozeti
  - **Sağ:**
    - Aktif/Pasif `Switch` (`!type.hidden`, optimistic + Undo)
    - Tek tık `Linki kopyala` ikonu + `Önizle` ikonu
    - `OriginPopover` (`...`): `Düzenle`, `Çoğalt`, `Özel link kopyala`, `Siteye göm`, `Sil` (onay diyaloğu).

### 8.2 Hizmet Detayı (`/event-types/[type]`)
- **Üst Bar:** `← Hizmetler`, satır içi düzenlenebilir başlık, aktif/pasif anahtarı, `Önizle`, `Linki kopyala`.
- **3 Bölgeli Masaüstü Düzen (`>=1280px`):**
  - **Sol (`200px`):** Dikey sekme listesi (`Genel`, `Fiyat`, `Müsaitlik`, `Sınırlar`, `Tekrar`, `Gelişmiş`; ekip ise `Ekip`).
  - **Orta (`minmax(0,1fr)`):** Temiz bölüm kartları (`--card`), inline validation.
  - **Sağ (`320px`, scrim'siz paralel önizleme):** Müşterinin göreceği canlı hizmet kartı önizlemesi (ad, süre, fiyat/indirim, konum).
- **Alt:** Değişiklik yapıldığında alttan yükselen `.material-regular` `SaveBar`.

### 8.3 Ayarlar (`/settings/*`)
**Hedef Dosyalar:** `apps/web/app/(use-page-wrapper)/settings/(settings-layout)/SettingsLayoutAppDirClient.tsx` ve alt view'lar.
- **Kabuk:** Sol sticky menü (`13rem`, `layoutId="settings-nav-pill"` aktif hap), sağ içerik kolonu (`max-w-3xl`). Mobilde üstte yatay kaydırılabilir hap menüsü (`ScrollEdge`).
- **3 Net Menü Grubu (+ Admin):**
  1. **Hesabım:** Profil, Genel, Görünüm, Bildirimler, Abonelik & Faturalama
  2. **Takvim & İzinler:** Bağlı Takvimler, Video Görüşme, **Ofis Dışı / İzinlerim**
  3. **Güvenlik:** Şifre, İki Adımlı Doğrulama
  4. **Yönetim** *(yalnızca `ADMIN`)*: Kullanıcılar, Erişim, Plan İletişim, Webhook Teslimatları, SMS, Özellikler
- **Kart Standardı:** Her ayar bloğu `bg-card border border-border rounded-xl` içinde: üstte başlık + tek satır açıklama, ortada form alanları (inline validation), değişiklik olunca alttan yükselen `.material-regular` `SaveBar` (`Geri al` · `Değişiklikleri kaydet`).
- **Ofis Dışı / İzinlerim (`/settings/my-account/out-of-office`):**
  - Üstte `FluidSegmentedControl` (`İzinlerim | Resmi Tatiller`), sağda `+ İzin ekle` (`FluidSheet`).
  - Her izin satırı: Tarih aralığı (`.tnum font-medium`), neden etiketi, varsa yönlendirilen kişi, düzenle/sil (5 sn **Undo**).

---

## 9. Bütünsel Boş Durum Sistemi (`PanelEmptyState`)

Yekta'nın *"Yaklaşan rezervasyonu yok benzeri boş durumlar eskiden kalma tasarım"* geri bildiriminin kalıcı çözümü olarak tüm panelde eski `border-dashed` `EmptyScreen` şablonu terk edilir ve tek bir **`PanelEmptyState`** bileşeni kurulur.

### 9.1 Bileşen Mimarisi (`apps/web/components/ui/PanelEmptyState.tsx`)
- **Yüzey:** `bg-card border border-border rounded-2xl px-6 py-14 text-center flex flex-col items-center justify-center relative overflow-hidden` (asla `border-dashed` yok; üst kenarda `inset 0 1px 0 var(--glass-specular)` ince ışık çizgisi).
- **Görsel İmza (Stok İllüstrasyon Yok — Mimari Ürün Skeçi):**
  - Ortada eski gri daire+ikon yerine, o sayfanın gerçek arayüzünü çağrıştıran **monokrom, düşük kontrastlı, ince çizgili (`1px stroke`) mini UI skeç SVG'si** (`w-44 h-24` veya kompakt modda `w-12 h-12` katmanlı cam ikon kutusu).
  - Örnek skeçler:
    - *Randevular / Bugün:* 3 hayalet zaman satırı + ortada ince saat çizgisi.
    - *İstatistik:* 5 yükselen monokrom hayalet çubuk + yumuşak eğri çizgisi.
    - *Kasa:* 2 hayalet gelir/gider satırı + sağda `₺` tutar çizgisi.
    - *Ekip:* 3 bağlı avatar/hizmet matris düğümü.
    - *Müsaitlik:* 7 günlük mini hafta çubuğu skeçi.
- **Tipografi & Aksiyon Yapısı (En fazla 4 öğe, `max-w-[42ch]`):**
  1. Mini ürün skeçi (veya kompakt varyantta `40px` yüzey kutusu içinde Lucide ikon)
  2. Başlık (`.type-title-3 text-foreground mt-4`)
  3. Açıklama (`.type-footnote text-muted-foreground mt-1.5 leading-relaxed`)
  4. Aksiyon satırı (`mt-6 flex flex-wrap items-center justify-center gap-2.5`): **1 Birincil CTA (`TactileButton`) + opsiyonel 1 İkincil CTA**.
- **5 Standart Varyant (`variant` prop'u):**
  - `first-use`: Tam boy (`py-14`), ürün skeçi + birincil & ikincil CTA.
  - `clear`: Sakin orta boy (`py-12`), gün/durum boş + pratik yönlendirme CTA'sı.
  - `no-results`: Kompakt (`py-10`), arama/filtre sıfır sonuç + tek tık `"Filtreleri temizle"`.
  - `restricted`: Yetki veya plan kilidi + net neden + tek yönlendirme CTA'sı.
  - `error`: Yükleme hatası + `"Tekrar dene"`.

### 9.2 Tüm Panel Boş Durumları — Türkçe Kopya ve CTA Matrisi
Tüm metinler `turkish-humanizer` standardında (doğal, kısa, jargonsuz, yasak kelimesiz) hazırlanmıştır:

| Ekran / Senaryo | Varyant | Başlık | Açıklama | Birincil CTA | İkincil CTA |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`/bugun` — İlk kullanım (hiç randevu/kasa yok)** | `first-use` | İlk randevunuzu almaya hazırsınız | Randevu sayfanızı müşterilerinizle paylaşın; gelen talepler ve günlük kasa akışınız burada toplanır. | `Randevu linkini kopyala` | `Hizmetleri düzenle` (`/event-types`) |
| **`/bugun` — Bugün randevu yok (geçmişte var)** | `clear` | Bugün planlı randevu yok | Gün boyu takviminiz boş görünüyor. Dilerseniz yeni randevu ekleyebilir veya haftalık görünüme geçebilirsiniz. | `Randevu linkini kopyala` | `Haftalık görünüm` |
| **`/bugun` — Detay paneli (seçili randevu yok)** | `clear` | Detayları görmek için bir randevu seçin | Zaman çizelgesinden herhangi bir randevuya tıkladığınızda müşteri bilgileri ve hızlı işlemler burada açılır. | *(yok — pasif rehber)* | *(yok)* |
| **`/bookings/upcoming` — Yaklaşan yok** | `clear` | Yaklaşan randevu bulunmuyor | Yeni randevular alındıkça saat sırasıyla burada listelenir. Linkinizi paylaşarak ilk rezervasyonu alabilirsiniz. | `Randevu linkini kopyala` | `Geçmiş randevular` |
| **`/bookings/unconfirmed` — Onay bekleyen yok** | `clear` | Onay bekleyen randevu yok | Tüm randevu talepleri yanıtlandı. Yeni onay gereken bir talep geldiğinde burada görünür. | `Yaklaşan randevular` | *(yok)* |
| **`/bookings/past` — Geçmiş yok** | `clear` | Henüz tamamlanmış randevu yok | Gerçekleşen randevularınız zaman içinde burada arşivlenir. | `Yaklaşan randevular` | *(yok)* |
| **`/bookings/cancelled` — İptal yok** | `clear` | İptal edilen randevu yok | İptal veya reddedilen randevular burada kayıt altında tutulur. | `Yaklaşan randevular` | *(yok)* |
| **`/bookings/*` — Arama/filtre sonucu yok** | `no-results` | Eşleşen randevu bulunamadı | Seçili filtrelerle uyuşan kayıt yok. Filtreleri sıfırlayıp tüm listeye dönebilirsiniz. | `Filtreleri temizle` | *(yok)* |
| **`/istatistik` — Dönemde veri yok** | `first-use` | Bu dönem için henüz veri oluşmadı | Seçili tarih aralığında tamamlanan randevu veya kasa hareketi yok. Farklı bir dönem seçebilir veya ilk randevunuzu alabilirsiniz. | `Son 90 günü göster` | `Randevu linkini kopyala` |
| **`/istatistik` — No-show listesi boş** | `clear` | Bu dönemde gelmeyen müşteri yok | Seçili aralıkta gelmedi olarak işaretlenen randevu bulunmuyor. | *(yok)* | *(yok)* |
| **`/kasa` — Kayıt yok** | `first-use` | Kasa defteriniz henüz boş | Gelir, gider, veresiye ve borç kalemlerinizi buradan takip edebilirsiniz. | `İlk kaydı ekle` | `İstatistiklere git` |
| **`/kasa` — Filtre sonucu yok** | `no-results` | Bu filtrede kasa kaydı yok | Seçili tür, kategori veya tarih aralığında eşleşen hareket bulunamadı. | `Filtreleri temizle` | `Yeni kayıt ekle` |
| **`/availability` — Program yok** | `first-use` | Çalışma saatlerinizi belirleyin | Müşterilerinizin hangi gün ve saatlerde randevu alabileceğini ilk çalışma programınızla tanımlayın. | `Çalışma programı oluştur` | *(yok)* |
| **`/availability/[schedule]` — Tarih istisnası yok** | `clear` | Özel tarih istisnası eklenmedi | Tatil veya farklı çalışacağınız günler için tek seferlik saat değişikliği ekleyebilirsiniz. | `Tarih istisnası ekle` | *(yok)* |
| **`/ekip` — Ekip henüz kurulmadı** | `first-use` | Ekibinizi tek takvimde toplayın | Personelinizi ekleyin, hangi hizmeti kimin vereceğini eşleştirin ve ortak ekip randevu linkinizi paylaşın. | `Ekip oluştur` *(inline form)* | *(yok)* |
| **`/ekip` — Hizmet matrisi boş** | `first-use` | Henüz ekip hizmeti tanımlanmadı | Personelinizle eşleştirmek için ilk hizmetinizi ekleyin; süre ve fiyat bilgisi ortak randevu sayfanızda görünür. | `İlk hizmeti ekle` | *(yok)* |
| **`/event-types` — Hizmet yok** | `first-use` | İlk hizmetinizi oluşturun | Müşterilerinize sunduğunuz hizmetleri süre ve fiyat bilgisiyle ekleyip randevu almaya başlayın. | `Yeni hizmet ekle` | *(yok)* |
| **`/settings/my-account/out-of-office` — İzin yok** | `clear` | Planlı izin kaydınız yok | Ofis dışında olacağınız tarihleri eklediğinizde o günler randevuya otomatik kapanır. | `İzin ekle` | `Resmi tatilleri yönet` |

---

## 10. Mobil Kırılımlar, Erişilebilirlik ve Performans

### 10.1 Kırılım Davranışı
| Ekran | Mobil (`<768px`) | Tablet (`768–1023px`) | Masaüstü (`>=1024px`) |
| :--- | :--- | :--- | :--- |
| **Kabuk** | Üst bar + alt sabit 4'lü bar + `FluidDrawer` / `FluidSheet` | Daraltılmış veya çekmece sidebar + üst bar | `248px` (daraltınca `64px`) `.material-thick` sidebar + `.material-regular` üst bar |
| **`/bugun`** | 2×2 KPI, tam genişlik timeline, satıra dokununca `FluidSheet` detay, altında kasa kartı | 2×2 KPI, timeline + alt/sheet detay | 4'lü KPI, `1fr + 380px` scrim'siz paralel detay, altta kasa tablosu |
| **`/istatistik` & `/kasa`** | 2×2 KPI, yatay kaydırılabilir dönem hapları, tam genişlik grafik, kart görünümüne dönen tablo satırları | 2×2 KPI, 1 kolon grafik + 2 kolon kırılımlar | 4'lü KPI, tam genişlik grafik, `7/5` ve `6/6` kırılım ızgarası |
| **`/bookings`** | Yatay kaydırılabilir durum hapları, kartlaşan randevu satırları (üstte saat+durum, ortada müşteri+telefon, altta WhatsApp/Onayla/`...`) | Kompakt 3 sütunlu satır | 4 sütunlu taranabilir satır + sağdan `FluidSheet` detay |
| **`/availability/[schedule]`** | Tek kolon; gün satırları dikey istiflenir, tarih istisnaları altta | Tek kolon | `1fr + 340px` iki kolon + altta yapışkan `SaveBar` |
| **`/ekip`** | Tek kolon paylaşım kartı, tek kolon personel kartları, yatay kaydırılabilir matris (sol personel sütunu sticky) | 2 kolon personel kartları | Üst vitrin şeridi, 3 kolon personel kartları, sticky matris |

### 10.2 Erişilebilirlik ve Performans Kuralları
- **Dokunma Hedefi:** Mobilde tüm tıklanabilir kontroller (sekme, matris hücresi, WhatsApp/kopyala ikonu, switch) en az **`44×44px`**.
- **Üçlü OS Sinyali:** `prefers-reduced-motion: reduce` (yaylar `REDUCED_TRANSITION` cross-fade'e döner), `prefers-reduced-transparency: reduce` (tüm `.material-*` sınıfları tam opak `--card`/`--background` olur), `prefers-contrast: more` (`1.5px solid var(--border-strong)`).
- **Klavye:** `⌘K` komut paleti, `⌘B` sidebar daralt/aç, `Esc` tüm sheet/popover kapatır, `FluidSegmentedControl` sol/sağ ok tuşlarıyla gezinir.
- **Performans:** Yalnızca compositor özellikleri (`transform`, `opacity`) canlandırılır; `Date`/epoch hesaplamalarında $O(n^2)$ döngü kurulmaz; tüm grafik ve listeler mevcut tRPC verisini tek geçişte (memoized `Map`/reduce) işler.

---

## 11. Mimar İçin Uygulama Yol Haritası (PR Dilimleme)

`AGENTS.md` PR boyut sınırlarına (`<500` satır, `<10` kod dosyası) tam uyum için yenileme 6 bağımsız, sırayla birleştirilebilir PR'a bölünür:

1. **PR 1 — Ortak Temel (`PanelEmptyState` + App Shell):**
   - `PanelEmptyState` bileşeni (5 varyant + 5 mini SVG skeç) + `SideBar`, `TopNav`, `ShellMainAppDir`, `PublicPagePill` yenilemesi + `tr`/`en` ortak çeviri anahtarları.
2. **PR 2 — Ana Sayfa (`/bugun`):**
   - `HomeView` operasyon başlığı, koşullu dikkat bandı, 4'lü KPI şeridi, yenilenmiş `DayTimeline` + WhatsApp/telefonlu paralel `HomeAppointmentDetail`, `CashLedgerSection` ve boş durumlar.
3. **PR 3 — Kasa & İstatistik (`/istatistik` ve `/kasa`):**
   - `StatsView` (4'lü KPI, yenilenmiş SVG/Motion `DailyTrendChart` + `.material-thin` tooltip, 7/5 ve 6/6 kırılım düzeni), `CashView` (etkileşimli 4'lü özet filtre kartları, tablo + `FluidSheet` + Undo) ve boş durumlar. *(Opsiyonel: `previousKpis` backend eklemesi.)*
4. **PR 4 — Rezervasyonlar (`/bookings/[status]`):**
   - `BookingListContainer` (`FluidSegmentedControl` durum sekmeleri), yenilenmiş 4 sütunlu `BookingListItem` (görünür telefon, tek tık WhatsApp, fiyat etiketi, hızlı aksiyonlar, `OriginPopover`), `FluidSheet` detay ve boş durumlar.
5. **PR 5 — Müsaitlik (`/availability` ve `/availability/[schedule]`):**
   - `AvailabilityView` (Ofis Dışı sekme geçişi + 7 günlük mini-hafta kartları), `ScheduleView` (2 kolonlu haftalık ızgara + "diğer günlere kopyala" + tarih istisnaları `FluidSheet` + `SaveBar`) ve boş durumlar.
6. **PR 6 — Ekip, Hizmet Türleri & Ayarlar (`/ekip`, `/event-types`, `/settings/*`):**
   - `TeamView` (paylaşım vitrini, 3'lü zengin personel kartları, sticky haptikli matris, açık randevu sırası seçici), `EventTypes` satır/detay hizalaması ve `Settings` / `OutOfOffice` kart + `PanelEmptyState` birleştirmesi.

### Teslim Öncesi Kalite Kapısı (Mimar & Denetçi)
- [ ] Panel yüzeylerinde sıfır `brandColor` sızıntısı; koyu ve açık temada tam monokrom disiplin.
- [ ] Hiçbir sayfada eski `border-dashed` boş durum kutusu kalmadı; tüm boş durumlar `PanelEmptyState` + aksiyonlu CTA kullanıyor.
- [ ] Tüm yeni/değişen Türkçe metinler hem `tr/common.json` hem `en/common.json` içinde; yasaklı kelime yok, "Randevu / Hizmet" ve "Ofis Dışı / İzinlerim" terminolojisi %100 tutarlı.
- [ ] `yarn type-check:ci --force`, `yarn biome check --write .` ve ilgili `TZ=UTC yarn test` temiz; masaüstü (`1440px`) ve mobil (`390px`) açık/koyu tema görsel doğrulaması geçti.
