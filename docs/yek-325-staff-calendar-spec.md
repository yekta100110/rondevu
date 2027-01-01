# rOndevu Personel Takvim Arayüzü — Baştan Tasarım Spesifikasyonu (`YEK-325`)

> **Durum:** Uygulamaya Hazır Tasarım & Bileşen Spesifikasyonu (Estet → Mimar)  
> **Anayasa & Sistem:** `docs/design-system.md` (Apple Design Sistemi §1–§17 + §20), `/home/yekta/brain/projects/rondevu.md`  
> **Kapsam Sınırı:** Yalnızca **ekip çalışma alanındaki günlük personel takvimi** (`TeamDaySchedule` ve `home-view.tsx` içindeki `showTeamScheduleMode` yüzeyi + personel ön-seçimli hızlı randevu akışı). Bireysel takvim (`NoScrollDayTimeline`, `NoScrollWeekTimeline`, `CompactMonthMatrix`), `/ekip`, `/istatistik`, `/kasa`, pazarlama sayfaları ve herkese açık randevu ekranlarına **dokunulmaz**.

---

## 1. Mevcut Arayüzün Verimsizlik Analizi (Neden Değişiyor?)

Mevcut [team-day-schedule.tsx](../apps/web/modules/dashboard/components/team-day-schedule.tsx) ve [home-view.tsx](../apps/web/modules/dashboard/views/home-view.tsx) incelemesinde tespit edilen 10 operasyonel darboğaz:

| # | Sorun | Mevcut Kodda Kök Neden | Günlük Operasyona Etkisi |
| :--- | :--- | :--- | :--- |
| 1 | **Boş saatler tıklanamıyor** | Personel sütunu yalnızca dolu randevuları render ediyor (`min-w-[232px] flex-1`), boş slot tıklama yok; `ManualBookingSheet` içinde `staffUserId` seçimi yok. | Resepsiyon veya salon sahibi boş saati gördüğü halde sağ üstteki `+ Yeni randevu` butonuna gidip saati elle yazıyor. |
| 2 | **Zoraki 8+4 bölünme ekranı daraltıyor** | `home-view.tsx` takvimi `lg:col-span-8` içine sıkıştırıyor; sağdaki `lg:col-span-4` detay paneli hiçbir randevu seçilmemişken bile alanın %33'ünü kalıcı yiyor. | 3-4 personel olduğunda hemen yatay kaydırma başlıyor; tüm ekibi tek bakışta görmek imkânsızlaşıyor. |
| 3 | **Üstte 5 katmanlı krom yığını** | Başlık + tarih okları + Gün/Hafta/Ay + KPI bandı + Waitlist bandı + 6'lı `ConfirmationFilterStrip` + `SectionCard` başlığı + sticky personel satırı. | Takvim ızgarası ekranın alt yarısında başlıyor; ilk bakış alanının ~%45'i tekrar eden kromla doluyor. |
| 4 | **Kısa ve çakışan randevular üst üste biniyor** | `Math.max(56, rawHeightPx - 3)` zorlaması ve `assignLanes` yokluğu (`z-[5]`). | 15–30 dk ardışık veya çakışan randevular birbirini örtüyor, okunmuyor. |
| 5 | **Yatay kaydırmada saat ekseni kayboluyor** | Sol saat ekseni (`w-14`) `sticky left-0` değil. | 4+ personelli işletmede sağa kaydırınca saatler ekrandan çıkıyor. |
| 6 | **Dikey akış kontrolsüz ve "Şu An" odağı yok** | Sabit `HOUR_HEIGHT_PX = 84`, iç scroll kapsayıcısı yok, açılışta `nowMinute` hizasına otomatik kaydırma yok, geçmiş saatler ayrışmıyor. | Öğleden sonra paneli açan kullanıcı hâlâ sabah 08:00'i görüyor; uzun sayfada aşağı inince kontrol çubuğu kayboluyor. |
| 7 | **Personel sütun başlığı pasif** | Yalnızca avatar + ad + sayı + 2px ince çizgi. | Tek personele odaklanma, hızlı `+` randevu ekleme veya sütunun kaç boş saati olduğunu görme imkânı yok. |
| 8 | **Boş günde tüm sütunlar siliniyor** | `allEntries.length === 0` durumunda tüm personel takvimi gizlenip tek bir `PanelEmptyState` gösteriliyor. | Yarın boşken bile personel sütunları üzerinden tıklayıp ilk randevuyu yazamıyorsun. |
| 9 | **Hızlı durum geçişinde sürtünme** | `...` menüsü hover'da müşteri adının üstüne biniyor (`absolute top-1.5 right-1.5`); tek tık onay kart üstünde yok. | Bekleyen randevuyu onaylamak için ya küçük ikonu yakalamak ya da sağ panele geçmek gerekiyor. |
| 10 | **Mobil görünüm düz liste, zaman akışı kopuk** | `<768px`'te iki ayrı yatay kaydırmalı filtre şeridi (durum + personel) ve düz kart listesi var; boş aralıklar görünmüyor. | Mobilde "Ahmet'in 11:00–13:00 arası boş mu?" sorusu cevaplanamıyor ve boşluğa dokunup randevu eklenemiyor. |

---

## 2. Tasarım Hedefi ve Temel İlkeler

Yeni personel takvimi **Operate** modunda (yüksek tarama hızı, sıfır süs, yüksek zanaat) bir **operasyon masası** gibi çalışır:

1. **Tek Bakışta Tüm Ekip (12/12 Tam Genişlik):** Takvim her zaman tam genişlikte açılır. Detay paneli yalnızca bir randevu seçildiğinde sağdan **scrim'siz paralel çekmece** olarak açılır (`design-system.md` §12.3).
2. **Boş Alana Tıkla = Randevu Oluştur:** Her personel sütunu etkileşimli zaman ızgarasıdır. Boş bir saate tıklayınca o personel + o saat + o tarih önceden seçili hızlı randevu akışı açılır.
3. **Kromu Yarıya İndir:** Üstteki dağınık şeritler tek satırlık yapışkan bir **Operasyon Çubuğu**nda birleşir. Takvim ızgarası ilk ekranın %75+'ını kaplar.
4. **Sıfır Çakışma, Uyarlanabilir Kart Yoğunluğu:** Her personel sütununda `assignLanes` çalışır; blok içeriği süresine (15–30 dk, 45 dk, 60+ dk) göre kendini akıllıca düzenler.
5. **rOndevu Görsel DNA'sına %100 Sadakat:** Sakin nötr/monokrom panel (`--background`, `--card`, `--surface-subtle`), sol `3px` anlamsal durum çizgisi (zümrüt/amber/gri), `.material-regular` / `.material-thick`, `SPRINGS`, `.tactile`, `.tnum`. **Sıfır AI slop, sıfır renkli hap/rozet yığını, sıfır gereksiz kart çerçevesi.**

---

## 3. Ekran Mimarisi ve Yerleşim (Desktop & Mobil)

### 3.1 Masaüstü (`>= 1024px`) — Tam Genişlik Takvim + Paralel Çekmece

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│ [A] ÜST BAŞLIK + DÖNEM (mevcut HomeView başlığı korunur, ekip modunda sadeleşir) │
│     Bugün · 29 Aralık Salı                 [ Gün | Hafta | Ay ]   [+ Yeni randevu]│
├──────────────────────────────────────────────────────────────────────────────────┤
│ [B] TEK SATIRLIK OPERASYON ÇUBUĞU (.material-regular, sticky top-0 z-30)         │
│  ‹ [Bugün] ›  29 Ara, Salı   │  Tümü 14 · ● Bekleyen 3 · ● Onaylı 9 · İptal 2    │
│                              │  [Takvim | Liste]  [≡ Yoğunluk]  [Şimdiye git]    │
├──────────────────────────────────────────────────────────────────────────────────┤
│ [C] ÇİFT EKSENLİ STICKY TAKVİM IZGARASI (h-[calc(100dvh-230px)], min-h-[540px])  │
│ ┌──────┬──────────────────┬──────────────────┬──────────────────┬──────────────┐ │
│ │ Saat │ (AY) Ahmet Y. [+]│ (ZK) Zeynep K.[+]│ (CD) Can D.   [+]│ (EB) Elif [+]│ │
│ │ TR   │ 5 rnd · 3 sa boş │ 4 rnd · 4 sa boş │ 3 rnd · 5 sa boş │ 2 rnd · 6 sa │ │
│ │      │ ━━━━━━━━░░░░░░░░ │ ━━━━━━░░░░░░░░░░ │ ━━━━░░░░░░░░░░░░ │ ━━━░░░░░░░░░ │ │
│ ├──────┼──────────────────┼──────────────────┼──────────────────┼──────────────┤ │
│ │09:00 │ ░░░░ (geçmiş tül)│ ░░░░░░░░░░░░░░░░ │ ░░░░░░░░░░░░░░░░ │ ░░░░░░░░░░░░ │ │
│ │10:00 │ ┃Ayşe Demir    ● │                  │ ┃Mert Aksoy    ● │              │ │
│ │      │ ┃10:00–10:45     │                  │ ┃10:00–11:00     │              │ │
│ │      │ ┃Saç Kesimi      │                  │ ┃Bakım           │              │ │
│ │11:00 │ ──────────────── │ ──────────────── │ ──────────────── │ ──────────── │ │
│ │[11:25]●═══════════════════════════════════════════════════════════════════════│ │
│ │11:30 │ ┌ + 11:30 Ahmet ┐│ ┃Selin Kaya   ○✓ │                  │ ┃Burak Ö.  ● │ │
│ │      │ └ (hover ghost) ┘│ ┃11:30–12:00     │                  │ ┃11:30–12:30 │ │
│ │12:00 │                  │ ┃Fön · Arandı    │                  │ ┃Komple      │ │
│ └──────┴──────────────────┴──────────────────┴──────────────────┴──────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────┘
                                       │
         (Randevuya tıklanınca sağdan scrim'siz 368px paralel çekmece açılır)
```

- **Konteyner Yüksekliği:** Takvim ızgarası kendi içinde çift eksenli kaydırılabilir (`overflow-auto`) sabit çerçevede yaşar: `h-[calc(100dvh-236px)] min-h-[520px] max-h-[920px]`. Böylece hem sayfa sonuna kadar uzayıp kaybolmaz hem de personel başlıkları ve saat ekseni her an göz önünde kalır.
- **Paralel Detay Çekmecesi (`TeamBookingInspector`):**
  - Masaüstünde (`>=1024px`) başlangıçta **kapalıdır** (takvim tam genişlikte).
  - Bir randevuya tıklanınca sağ kenardan **`368px`** genişliğinde, **scrim'siz** paralel panel olarak `SPRINGS.drawer` ile açılır (takvim konteyneri yanında esnekçe daralır veya `xl` altında sağa yaslı yüzen `.material-thick` katman olur; arka plan karartılmaz ve küçültülmez).
  - Başka bir randevuya tıklanınca çekmece kapanıp açılmaz, içeriği anında (cross-fade `SPRINGS.snappy`) güncellenir.
  - `Esc`, çekmece `X` butonu veya seçili randevuya tekrar tıklama ile kapanır.

### 3.2 Tablet (`768px – 1023px`)
- Aynı çift eksenli sticky ızgara kullanılır; personel sütunları `min-w-[196px]` ile yatay kaydırılabilir, sol `52px` saat ekseni `sticky left-0` kalır.
- Randevuya tıklanınca alttan 1:1 sürüklenebilir `FluidSheet` açılır.

### 3.3 Mobil (`< 768px`) — Boşluk Farkında Zaman Akışı (Gap-Aware Agenda)

```text
┌─────────────────────────────────────┐
│ ‹  29 Ara, Salı  ›    [Bugün]  [+ ] │  ← Tek satır tarih + ekle
├─────────────────────────────────────┤
│ [Tümü 14] [Ahmet 5] [Zeynep 4] ...  │  ← Tek yatay şerit: personel
│ Filtre: Tümü ▾        [Takvim|Liste]│  ← Kompakt durum filtresi + mod
├─────────────────────────────────────┤
│ 10:00  ┃ Ayşe Demir              ●  │
│ 45 dk  ┃ Saç Kesimi                 │
│        ┃ [✓ Onayla] [📞 Ara]   [···]│
├╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┤
│ 10:45 – 12:00 · 1 sa 15 dk boş  [+] │  ← Dokunulabilir boş aralık!
├╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┤
│ 12:00  ┃ Selin Kaya              ○  │
│ 30 dk  ┃ Fön · Arandı 11:10         │
└─────────────────────────────────────┘
```

- Mobilde çift yatay kaydırmalı şerit (önceki durum + personel hapları) kaldırılır.
- Yatay kaydırma **yalnızca personel seçiciye** ayrılır (`Tümü` + her personel + sayı).
- Durum filtresi tek bir `OriginPopover` tetikleyicisine indirgenir (`Tümü`, `Bekleyen (3)`, `Arandı (1)`, `Onaylı (9)`, `İptal (2)`). Aktif filtre varken tek dokunuşla temizleme (`×`) görünür.
- **Boş Aralık Satırları:** Tek bir personel seçiliyken ve aktif durum filtresi `"all"` iken, iki randevu arasında `≥ 30 dk` boşluk varsa araya kesikli çizgili ince bir satır eklenir (`10:45 – 12:00 · 1 sa 15 dk boş · + Ekle`). Dokunulduğunda `startTime = "10:45"` ve o personel ön-seçili `ManualBookingSheet` açılır.

---

## 4. Bileşen Detay Spesifikasyonu

### 4.1 Tek Satırlık Operasyon Çubuğu (`StaffCalendarToolbar`)

`SectionCard` başlığı + `ConfirmationFilterStrip` + dağınık tarih kontrolünün yerini alır.

- **Yüzey:** `rounded-t-xl border-b border-[var(--hairline)] px-3 py-2` (takvim çerçevesinin üst kenarı).
- **Sol Grup (Tarih & Gezinme):**
  - `‹` (önceki gün, `size-7`), `Bugün` (aktif gün bugünse soluk/pasif, başka gündeyse yüksek kontrastlı), `›` (sonraki gün, `size-7`).
  - Kısa tarih etiketi (`29 Ara, Salı`, `.tnum font-medium text-xs`) — tıklanınca kompakt `<input type="date">` veya takvim popover açar.
  - Eğer bugün seçiliyse ve canlı çizgi görünür alandan çıktıysa küçük `Şimdi` butonu belirir (tıklayınca `nowMinute` hizasına smooth scroll).
- **Orta Grup (Yalın Durum Filtresi — Sıfır Kutu/Hap Yığını):**
  - Eski 6 ayrı kenarlıklı kutu yerine tek bir kompakt şerit:
    - `Tümü 14`
    - `Bekleyen 3` (amber halka)
    - `Arandı 1` (sarı nokta — yalnızca `counts.called > 0` veya aktifse görünür)
    - `Onaylı 9` (zümrüt nokta — `confirmed + trusted` birlikte veya ayrı `Güvenilir` yalnız `> 0` ise)
    - `İptal 2` (gri nokta — yalnız `counts.cancelled > 0` veya aktifse görünür)
  - Aktif öğe: `bg-foreground/[0.08] dark:bg-white/[0.10] text-foreground font-medium rounded-md px-2 py-1`. Pasif öğe: kenarlıksız `text-muted-foreground hover:text-foreground`.
- **Sağ Grup (Görünüm & Yoğunluk):**
  - `Segmented` (`Takvim` | `Liste`, `h-7`).
  - Yoğunluk seçici (`OriginPopover`):
    - **Kompakt:** `56px / saat` (tüm 12 saatlik günü tek ekranda kaydırmadan görmek isteyenler için)
    - **Standart (varsayılan):** `76px / saat` (dengeli okunurluk)
    - **Geniş:** `104px / saat` (15 dk yoğun randevulu klinikler/berberler için)
    - Seçim `localStorage` (`rondevu:staff-cal-density`) ile kalıcı tutulur.
  - **Personel Görünürlük Menüsü (4+ personel varsa):** Hangi personellerin sütun olarak görüneceğini aç/kapa (tümünü göster / tek personele odaklan).

### 4.2 Özet Metrik Şeridi (Ekip Modunda Sadeleştirme)

- Ekip takvimi modunda (`showTeamScheduleMode === true`), üstteki `HomeKpiStrip` korunur **ancak** görsel ağırlığı azaltılır (`min-h-[38px] py-1.5` tek satır kompakt bar, takvimi aşağı itmez). `ConfirmationFilterStrip` ayrı bant olarak tamamen kaldırılır çünkü durum sayaçları doğrudan `StaffCalendarToolbar` içine taşınır.
- Böylece takvim ızgarası mevcut tasarıma göre **~110px daha yukarıdan** başlar.

### 4.3 Personel Sütun Başlığı (`StaffColumnHeader`)

Her sütun için `min-w-[200px] flex-1` (sütun sayısı 1–4 iken ekranı eşit doldurur; 5+ iken `min-w-[208px]` ile yatay kayar).

```text
┌─────────────────────────────────────┐
│ (AY)  Ahmet Yılmaz              [+] │
│       5 randevu · 3,5 sa boş        │
│ ━━━━━━━━━━━░░░░░░░░░░░░░░░░░░░░░░░░ │  ← 2px doluluk çubuğu
└─────────────────────────────────────┘
```

- **Sol:** `26px` avatar (fotoğraf varsa `avatarUrl`, yoksa monogram).
- **Orta:**
  - Satır 1: `font-medium text-[12.5px] text-foreground truncate` (Personel adı). Tıklanınca **Odak Modu** (yalnızca bu personelin sütununu tam genişlikte açar; tekrar tıklayınca tüm ekibe döner — küçük bir `Odak · Tüm ekip` etiketiyle).
  - Satır 2: `.type-micro .tnum text-muted-foreground` — `{count} randevu · {freeHours} boş`.
- **Sağ:** `size-6` gizli/sakin `+` ikonu (hover veya odak halinde belirginleşir, mobilde her zaman görünür). Tıklanınca doğrudan bu personel için bir sonraki uygun saatle hızlı randevu oluşturmayı açar (`aria-label="{name} için randevu ekle"`).
- **Alt Çizgi:** `h-[2px] bg-border/40` üzerinde `occPct` genişliğinde doluluk çubuğu (`occPct >= 85` ise `bg-foreground`, normalde `bg-foreground/60`).

### 4.4 Çift Eksenli Sticky Izgara ve Zaman Katmanları (`StaffTimelineGrid`)

1. **Sol Saat Ekseni (`w-14 shrink-0 sticky left-0 z-20 bg-card/95 backdrop-blur-sm border-r border-[var(--hairline)]`):**
   - Her tam saat (`09:00`, `10:00`...) sağa yaslı `.type-micro .tnum font-mono text-muted-foreground/80`.
   - Yatay kaydırmada sabit kalır; sağ kenarda kaydırma varken yumuşak gölge (`shadow-[4px_0_12px_-6px_rgba(0,0,0,0.18)]`).
   - Sol üst köşe hücresi (`sticky top-0 left-0 z-40 bg-card`) sabit durur.
2. **Kılavuz Çizgileri:**
   - Tam saat çizgisi: `border-t border-[var(--hairline)]` (1px).
   - Yarım saat (`:30`) çizgisi: `border-t border-dashed border-border/25`.
   - Çalışma penceresi: `startHour` ile `endHour` arası (`windowRange` ve mevcut randevuların kapsadığı aralık, en az 8 saat).
3. **Geçmiş Saat Tülü (Yalnızca Bugün):**
   - `top: 0` ile `height: nowTopPx` arasına `pointer-events-none bg-muted/25 dark:bg-black/20` katmanı. Gözü geçmişten koparıp canlı operasyon saatlerine odaklar.
4. **Canlı "Şu An" Çizgisi:**
   - Sol eksende `bg-foreground text-background` (koyuda `#F4F4F2` / `#121214`) kompakt saat etiketi (`14:25`, `rounded px-1.5 py-0.5 text-[10px] font-mono tnum`).
   - Tüm sütunlar boyunca `h-[1.5px] bg-foreground/90 z-15` ve sol kenarda `size-2 rounded-full bg-foreground`.
   - **Auto-scroll:** Takvim bugün modunda ilk yüklendiğinde (`useEffect`, tek seferlik) scroll konteyneri `Math.max(0, nowTopPx - 96)` konumuna kaydırılır.
5. **Boş Gün Davranışı:**
   - Gün boş olsa bile personel sütunları ve saat ızgarası **gizlenmez**.
   - Izgara üstünde (toolbar'ın hemen altında) ince, kapatılabilir veya sakin tek satırlık durum şeridi gösterilir: *"Bu gün için henüz randevu yok. Herhangi bir boş saate tıklayarak hızlıca oluşturabilirsiniz."*

### 4.5 Boş Slota Tıkla / Sürükle — Hızlı Randevu Oluşturma (`EmptySlotOverlay` + `QuickBookingPopover`)

Verimlilik artışının kalbi burasıdır:

1. **Koordinat → Zaman Snap (15 dk hassasiyet):**
   - Kullanıcı bir personel sütunundaki boş bir alana geldiğinde (`onPointerMove`), `pointerY` konumu `15 dk` adımına yuvarlanır:
     ```ts
     const rawMinute = startHour * 60 + (offsetY / hourHeightPx) * 60;
     const snappedMinute = Math.floor(rawMinute / 15) * 15;
     ```
2. **Hover Hayaleti (Ghost Preview):**
   - Fare boş alandayken (bir randevu bloğu üzerinde değilken) o sütunda `height = 30dk` (veya `min 34px`) yüksekliğinde hafif kesikli çerçeveli hayalet blok belirir:
     - Stil: `rounded-lg border border-dashed border-foreground/30 bg-foreground/[0.04] dark:bg-white/[0.05] px-2.5 flex items-center justify-between`
     - İçerik: `+ 14:30` (`.tnum font-mono text-[11px] font-medium text-foreground/85`) + sağda `Tıkla ekle` (yalnız geniş sütunlarda).
3. **Sürükleyerek Süre Belirleme (İsteğe Bağlı İleri Etkileşim):**
   - Kullanıcı `pointerdown` yapıp `>= 10px` (`DRAG_HYSTERESIS_PX`) aşağı sürüklerse hayalet blok 15'er dakikalık adımlarla uzar (`14:30 – 15:15 · 45 dk`), bırakınca o aralıkla açılır. Tek tık (`< 10px` hareket) varsayılan başlangıç saatini seçer.
4. **Tetikleyiciye Çıpalı Hızlı Oluşturma (`QuickBookingPopover` / `ManualBookingSheet`):**
   - **Seçenek A (Önerilen — Hızlı ve Düşük Sürtünme):** Tıklanan slot için `ManualBookingSheet` doğrudan şu 3 ön-dolu değerle açılır:
     - `defaultDateKey={effectiveTeamDateKey}`
     - `defaultStartTime={fmtClock(snappedMinute)}`
     - `defaultStaffUserId={member.userId}`
   - `ManualBookingSheet` içine **Personel seçici** alanı eklenir (ekip modunda görünür; tıklanan sütundaki personel otomatik seçili gelir, istenirse değiştirilebilir).
   - **Klavye hızı:** Sheet açıldığında ilk boş kritik alana (müşteri arama/ad) otomatik odaklanılabilir; hizmet zaten varsayılan seçiliyse kullanıcı sadece müşteri adını/telefonunu yazıp `Enter` ile randevuyu 4 saniyede kaydeder.

### 4.6 Çakışma-Korumalı, Uyarlanabilir Randevu Bloğu (`StaffBookingBlock`)

1. **Çakışma Düzeni (`assignLanes`):**
   - `@rondevu/features/dashboard/lib/viewUtils` içindeki `assignLanes` her personelin `memberBookings` dizisi için ayrı ayrı çalıştırılır.
   - Her blok `left: ${(lane / lanes) * 100}%` ve `width: ${100 / lanes}%` (arada `3px` yatay boşluk) ile konumlanır. Artık 15 dakikalık ardışık veya çakışan randevular **asla birbirini örtmez**.
2. **Yükseklik Hesabı:**
   - `rawHeight = (Math.max(15, booking.durationMinutes) / 60) * hourHeightPx`
   - `height = Math.max(28, rawHeight - 2)` (Kompakt modda 15–20 dk blokların taşmasını önler; artık zoraki `56px` üst üste bindirme yok!).
3. **Süreye Göre Uyarlanabilir İçerik (3 Seviye):**
   - **Seviye 1 — Mikro Blok (`height < 42px`, örn. 15–25 dk):**
     - Tek satır: `[3px sol şerit] [14:00 (mono)] [Ayşe Demir (truncate)] [durum noktası]`
     - Hover'da tam bilgi `title` veya kısa tooltip ile görünür.
   - **Seviye 2 — Standart Blok (`42px <= height < 68px`, örn. 30–45 dk):**
     - Satır 1: `Ayşe Demir` (`font-medium text-[12.5px] leading-tight truncate`) + sağda kompakt durum göstergesi (`ConfirmationBadge compact`).
     - Satır 2: `14:00–14:30 · Saç Kesimi` (`text-[11px] text-muted-foreground truncate`).
   - **Seviye 3 — Uzun Blok (`height >= 68px`, örn. 60+ dk):**
     - Satır 1: `Ayşe Demir` + durum göstergesi (etiketli veya ikonlu).
     - Satır 2: `Saç Kesimi` (`text-[11.5px] text-foreground/85 truncate`).
     - Satır 3: `14:00–15:00 · 60 dk` + (varsa) `Arandı 13:10` veya `Güvenilir` mikro metni (`text-[10.5px] text-muted-foreground`).
4. **Görsel Durum Kodlaması (Monokrom + Keskin Sinyal):**
   - **Onaylı / Güvenilir:** `bg-card border-border/85` + sol `3px bg-emerald-500/90`.
   - **Bekleyen:** `bg-card border-amber-500/35` + sol `3px bg-amber-400/90`.
   - **Arandı (cevap yok / aranıyor):** `bg-card border-[var(--signal-warn)]/40` + sol `3px bg-[var(--signal-warn)]`.
   - **İptal:** `bg-muted/35 border-border/50 opacity-60` + sol `3px bg-muted-foreground/35` + müşteri adı `line-through`.
   - **Seçili Blok:** `z-15 ring-[1.5px] ring-foreground border-foreground bg-accent/70 shadow-sm`.
5. **Üstüne Binmeyen Hızlı Eylem Kümeciği (Hover Quick-Actions):**
   - Masaüstünde bloğun üzerine gelince sağ üst köşede **yüzeyle uyumlu opak kapsül** (`bg-card/95 border border-border/80 shadow-xs rounded-md p-0.5 flex items-center gap-0.5`) içinde:
     - `status === "pending" || status === "called"` ise: **Tek Tık Onay (`✓`)** butonu (tıklayınca anında `handlers.onConfirm(booking)` + haptik + 6 sn Undo!) + **`···` Menü** (`OriginPopover`).
     - Diğer durumlarda yalnızca **`···` Menü**.
   - Kapsül yalnız hover/focus-within durumunda görünür (`opacity-0 group-hover:opacity-100 group-focus-within:opacity-100`), normalde kartın sağ kenarı tertemizdir.

### 4.7 Akışı Kesmeyen Paralel Detay Çekmecesi (`TeamBookingInspector`)

Mevcut `TeamBookingDetailPanel` içeriğini korur, operasyonel hız için 3 net geliştirme ekler:
1. **Tek Bakış Başlık:** Üstte durum rozeti + saat aralığı (`14:00 – 14:45 · 45 dk`) + kapat (`×`) butonu.
2. **Müşteri & İletişim Bloğu:** Müşteri adı, hizmet, personel adı, telefon numarası yanında **Kopyala / Ara / WhatsApp** tek dokunuş düğmeleri (hepsi `min-h-[32px]` / mobilde `44px`).
3. **Birincil Durum Geçişleri (Hiyerarşik):**
   - Bekleyen/Arandı randevuda en belirgin birincil buton: **`Randevuyu onayla`** (tam genişlik, `pointerdown` tepkili).
   - Altında 2'li ikincil satır: **`Tekrar ara`** (5 dk bekleme süresi canlı görünür) ve **`Güvenilir ekle/çıkar`**.
   - En altta ince ayırıcı sonrası sessiz yıkıcı eylem: **`Randevuyu iptal et`** (onay penceresi yok → anında iptal + 6 sn **Geri al** bandı).
   - Sesli onay arama geçmişi varsa (`calledAt`, `attempts`, `digitPressed`, `lastError`) sade 2 satırlık zaman damgalı bilgi kutusunda gösterilir.

---

## 5. Klavye Kısayolları & Fizik/Hareket Kuralları

### 5.1 Klavye Kısayolları (Masaüstü, input odağı dışındayken)
| Kısayol | Eylem |
| :--- | :--- |
| `←` / `→` | Önceki / sonraki güne geç |
| `T` | Bugüne dön ve canlı saat çizgisine odaklan |
| `N` | Yeni randevu çekmecesini aç |
| `1` / `2` | `Takvim` / `Liste` görünümü arası geç |
| `Esc` | Açık detay çekmecesini veya personel odak modunu kapat |

### 5.2 Apple Design Hareket & Erişilebilirlik Sözleşmesi
- **Yaylar:** Tüm çekmece açılış/kapanışları `SPRINGS.drawer`, segmente/filtre geçişleri `SPRINGS.default`, popover'lar `OriginPopover` + `SPRINGS.snappy`. **Tüm Framer Motion düğümleri `m.*` kullanır (`<LazyMotion strict>`).**
- **Dokunsallık:** Tüm tıklanabilir bloklar, slotlar ve butonlar `.tactile` (`scale(0.97)` on `pointerdown`, `touch-action: manipulation`, 10px drag hysteresis).
- **Haptik:** Slot seçimi / tarih değişimi / filtre → `selection`; randevu onayı / oluşturma → `success`; iptal → `warning`.
- **3 Erişilebilirlik Sinyali:** `prefers-reduced-motion` (kayma yerine 160ms fade), `prefers-reduced-transparency` (`.material-*` tam solid), `prefers-contrast: more` (belirgin kenarlıklar).

---

## 6. Mimar İçin Bileşen Planı ve Dosya Haritası

### 6.1 Dokunulacak Dosyalar (Sıkı Kapsam)

| Dosya | İşlem | Sorumluluk |
| :--- | :--- | :--- |
| `apps/web/modules/dashboard/components/staff-calendar/types.ts` | **Yeni** | Yoğunluk tipi (`"compact" \| "comfortable" \| "spacious"`), `EmptySlotSelection` (`staffUserId`, `startTimeHHMM`, `durationMinutes`), `StaffFocusState`. |
| `apps/web/modules/dashboard/components/staff-calendar/StaffCalendarToolbar.tsx` | **Yeni** | Tek satırlık operasyon çubuğu: tarih okları + bugün + yalın durum filtresi + Takvim/Liste anahtarı + yoğunluk/personel görünürlük `OriginPopover` + `Şimdiye git`. |
| `apps/web/modules/dashboard/components/staff-calendar/StaffTimelineGrid.tsx` | **Yeni** | Çift eksenli sticky masaüstü/tablet ızgarası, `StaffColumnHeader`, geçmiş saat tülü, canlı `now` çizgisi + auto-scroll, 15 dk snap hover hayaleti + tıklama/sürükleme ile boş slot seçimi, `assignLanes` entegrasyonu. |
| `apps/web/modules/dashboard/components/staff-calendar/StaffBookingBlock.tsx` | **Yeni** | Süreye duyarlı (mikro / standart / uzun) randevu kartı, sol 3px anlamsal çubuk, hover'da tek tık `✓ Onayla` + `···` menü. |
| `apps/web/modules/dashboard/components/staff-calendar/StaffMobileAgenda.tsx` | **Yeni** | `<768px` tek satır personel şeridi + kompakt durum filtre popover'ı + boşluk farkında (`≥30 dk`) dokunulabilir boş aralık satırları + randevu kartları. |
| `apps/web/modules/dashboard/components/staff-calendar/TeamBookingInspector.tsx` | **Yeni** | Masaüstü scrim'siz paralel çekmece (`368px`) ve mobil `FluidSheet` içeriği; kapatma butonu, tek tık iletişim ve hiyerarşik durum geçişleri. |
| `apps/web/modules/dashboard/components/team-day-schedule.tsx` | **Güncelle** | Mevcut dış API'yi koruyarak yeni `staff-calendar/*` alt bileşenlerini orkestre eder (`mode === "schedule"` yeni takvimi, `mode === "list"` mevcut onay tablosunu korur). |
| `apps/web/modules/dashboard/views/home-view.tsx` | **Güncelle (dar)** | Yalnızca `showTeamScheduleMode` dalında: (1) 8+4 yerine tam genişlik 12-kolon + koşullu paralel `TeamBookingInspector`, (2) ayrı `ConfirmationFilterStrip` şeridini kaldırıp toolbar içine alma, (3) `onSelectEmptySlot({ staffUserId, startTimeHHMM })` bağlantısı, (4) `selectedTeamEntry` başlangıçta `null` (zorla ilk randevuyu açma yok). |
| `apps/web/modules/dashboard/components/manual-booking-sheet.tsx` | **Güncelle (dar)** | Opsiyonel `defaultStaffUserId?: number | null` ve `staffOptions?: { userId: number; name: string }[]` desteği; ekip modunda personel seçici alanını gösterme. |
| `packages/trpc/server/routers/viewer/dashboardHome/_router.ts` & `packages/features/dashboard-home/services/DashboardHomeService.ts` | **Güncelle (küçük)** | `ZCreateManualBookingSchema`'ya opsiyonel `staffUserId: z.number().int().positive().nullable().optional()` ekleyip manuel randevuyu seçilen personele atama (yetki/ekip üyeliği doğrulamasıyla). |

### 6.2 TypeScript Prop Sözleşmesi (Özet)

```ts
export type CalendarDensity = "compact" | "comfortable" | "spacious";

export const DENSITY_HOUR_HEIGHT: Record<CalendarDensity, number> = {
  compact: 56,
  comfortable: 76,
  spacious: 104,
};

export interface EmptySlotSelection {
  staffUserId: number;
  staffName: string;
  startMinute: number;
  startTimeHHMM: string;
  suggestedDurationMinutes?: number;
}

export interface TeamDayScheduleProps {
  schedule: TeamDailyScheduleDto;
  mode: "schedule" | "list";
  onModeChange: (next: "schedule" | "list") => void;
  filter: ConfirmationFilter;
  onFilterChange: (next: ConfirmationFilter) => void;
  selectedBookingId: number | null;
  onSelectBooking: (entry: TeamBookingWithStaff | null) => void;
  onSelectEmptySlot: (slot: EmptySlotSelection) => void;
  handlers: ConfirmationActionHandlers;
  nowMinute: number;
  isToday: boolean;
  dateKey: string;
  todayDateKey: string;
  onDateChange: (nextDateKey: string) => void;
  windowRange: { start: number; end: number };
  onOpenManualBooking: () => void;
}
```

### 6.3 Doğal Türkçe Metin Anahtarları (Yeni / Güncellenecek)

`turkish-humanizer` standardında yalın, günlük operasyon dili (jargonsuz):

| Anahtar | Türkçe Metin |
| :--- | :--- |
| `dash_cal_density` | `Görünüm yoğunluğu` |
| `dash_cal_density_compact` | `Kompakt` |
| `dash_cal_density_comfortable` | `Standart` |
| `dash_cal_density_spacious` | `Geniş` |
| `dash_cal_jump_now` | `Şimdiye git` |
| `dash_cal_empty_day_hint` | `Bu gün için randevu yok. Boş bir saate tıklayarak hemen ekleyebilirsiniz.` |
| `dash_cal_slot_add_hint` | `Randevu ekle` |
| `dash_cal_free_gap` | `{{duration}} boş` |
| `dash_cal_staff_focus` | `Yalnızca bu personel` |
| `dash_cal_staff_show_all` | `Tüm ekip` |
| `dash_cal_staff_add_booking` | `{{name}} için randevu ekle` |
| `dash_manual_booking_staff` | `Personel` |

---

## 7. Doğrulama & Kabul Kriterleri (Mimar & Denetci İçin)

Kodlama sonrası aşağıdaki kontrol listesi açık ve koyu temada, masaüstü (`1440px`) ve mobil (`390px`) kırılımlarında doğrulanmalıdır:

- [ ] **Tam genişlik sahne:** Ekip takvimi açıldığında 12 kolon tam genişlikte görünür; detay çekmecesi yalnızca bir randevuya tıklanınca scrim'siz açılır, `Esc` ile kapanır.
- [ ] **Çift eksenli sticky:** 5+ personel varken sağa kaydırınca sol saat ekseni sabit kalır; aşağı kaydırınca personel başlık satırı sabit kalır.
- [ ] **Çakışma koruması:** Aynı personelde 15 dk ardışık veya aynı saate çakışan 2 randevu `assignLanes` ile yan yana temiz oturur, üst üste binmez.
- [ ] **Boş slottan 1 tık randevu:** Boş bir saat dilimine hover yapınca hayalet blok görünür, tıklayınca `ManualBookingSheet` o personel + o saat + o tarih dolu açılır ve kaydedilince doğrudan o personelin sütununda belirir.
- [ ] **Boş gün kullanılabilirliği:** Hiç randevu olmayan bir güne geçildiğinde personel sütunları ve boş slotlar açık kalır; tek tıkla ilk randevu oluşturulabilir.
- [ ] **Tek tık durum geçişi & Undo:** Bekleyen/Arandı randevuda hover `✓` veya çekmecedeki `Onayla` / `İptal et` anında çalışır ve 6 saniyelik `Geri al` çubuğu sunar.
- [ ] **Mobil zaman akışı:** `390px` genişlikte tek yatay personel şeridi, kompakt durum filtresi, `≥30 dk` boş aralık satırları ve dokununca `ManualBookingSheet` açılması sorunsuz çalışır.
- [ ] **İzolasyon:** Bireysel takvim, hafta/ay görünümleri, `/ekip`, `/istatistik`, `/kasa` ve herkese açık sayfalarda sıfır görsel/davranışsal regresyon.
