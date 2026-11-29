# rOndevu Apple Design Sistemi — Tek Kaynak Spesifikasyon

> **Durum:** Kesinleşmiş Mimari Spesifikasyon (YEK-20 / YEK-21 / YEK-22 — Faz 1 & Faz 2A)
> **Birincil Anayasa:** `/home/yekta/brain/skills/apple-design/SKILL.md` (§1–§17)
> **Marka & Ürün Çerçevesi:** `/home/yekta/brain/brand.md` ve `/home/yekta/brain/projects/rondevu.md` (§3–§4)
> **Referans İnteraktif Prototip:** `/home/yekta/atolye/rondevu-design`
> **Kapsam:** rOndevu'nun tüm yüzeyleri (Pazarlama, Fiyatlandırma, Yasal, Kimlik/Onboarding/Faturalama, Panel/Shell, Ayarlar/Admin/Apps/Video, Herkese Açık Bireysel & Ekip Randevu, Erteleme ve Embed).

Bu belge rOndevu'nun yeni tasarım sisteminin tek doğruluk kaynağıdır. Önceki statik, sabit `cubic-bezier`, sıfır translucency ve sert 1px tel-kafes kısıtları Apple'ın akışkan arayüz ilkeleri lehine tamamen yenilenmiştir. Her kural doğrudan CSS, TypeScript ve bileşen davranışına çevrilmiştir; `atolye/rOndevu` uygulaması doğrudan bu belgeyi ve `rondevu-design` referans prototipini baz alır.

---

## 0. Çekirdek Felsefe ve Değişmez Ürün Gerçekleri

### 0.1 Temel Tez
Bir arayüz, hareket **ekrandaki mevcut değerden başladığında**, **kullanıcının parmak/işaretçi hızını devraldığında**, **momentumu ileriye projekte ettiğinde** ve **hareketin ortasında istenildiği an yakalanıp tersine çevrilebildiğinde** canlı hissedilir. Bu mimaride hareket sonradan eklenen bir süs değil, arayüzün fiziksel davranışıdır.

Her karar dört insani ihtiyaca hizmet eder: **güven/öngörülebilirlik**, **anlama**, **başarı** ve **keyif**.

### 0.2 Önceki Sistemden Bilinçli Kopuşlar

| Önceki Sistem | Yeni Apple Design Sistemi | Gerekçe (`SKILL.md`) |
| :--- | :--- | :--- |
| Sabit `cubic-bezier(0.16, 1, 0.3, 1)` ve sabit süreler | Kesilebilir fiziksel yaylar (`damping`, `response`), hız devri ve momentum projeksiyonu | §3 Interruptibility, §4 Springs, §5–§6 |
| Opak, düz yüzeyler ve her yerde sert `1px` çizgiler | Katmanlı translucent cam (`backdrop-filter: blur() saturate(180%)`) + scroll edge fade/blur | §12 Materials & Depth |
| Yalnızca tıklama sonrası tepki / `translate-y-px` | `pointerdown` anında `scale(0.97)`, `touch-action: manipulation`, 10px hysteresis | §1 Response, §10 Gestures |
| Statik sheet ve merkezden açılan popover | 1:1 `setPointerCapture` sürüklenebilir `FluidSheet` / `FluidDrawer`, rubber-banding, tetikleyiciye çıpalı `OriginPopover` | §2 Direct Manipulation, §7, §9 |
| Harici `Geist` + sabit tracking | Platform sistem fontu (`system-ui` / SF Pro) + boyuta özel tracking + ters orantılı leading + `rem`/`em` ölçekleme | §15 Typography |
| Sadece `prefers-reduced-motion` | Üç bağımsız erişilebilirlik sinyali: `reduced-motion`, `reduced-transparency`, `contrast: more` | §14 Accessibility |

### 0.3 Değişmez Ürün ve Marka Gerçekleri (Asla Bozulamaz)
1. **Fiyat & Paket Tek Gerçeği (`projects/rondevu.md` §4):**
   - Tek tam paket: **Aylık `990 TL / ay`** veya **Yıllık `9.900 TL / yıl`** (yıllıkta **2 ay ücretsiz**, aylık karşılığı `825 TL`).
   - Aylık ve yıllık paket tüm özelliklerde (Özel Alan Adı / CNAME dahil) **birebir eşittir**.
   - **7 günlük kartlı ücretsiz deneme** sunulur (deneme bitmeden ücret alınmaz).
2. **Kapsam Dışı Yasaklar:**
   - **API / Webhook erişimi** ve **"rOndevu Markasını Gizleme / White-label"** hiçbir pazarlama, fiyatlandırma veya ürün metninde vaat edilmez ve satılmaz.
3. **İletişim & KVKK Künyesi:**
   - Yalnızca doğrulanmış gerçek iletişim bilgileri yazılır: **`0552 119 19 87`**, **`destek@rondevu.org`** ve **WhatsApp destek**.
   - Sahte fiziksel adres veya uydurma şirket unvanı kesinlikle yazılmaz.
4. **İşletme `brandColor` İstisnası:**
   - rOndevu paneli ve pazarlama yüzeyleri sakin nötr (monokrom + materyal derinliği) kalır.
   - Yalnızca herkese açık işletme randevu sayfalarında (`/[user]`, `/team/[slug]`, `/reschedule/[uid]`, embed) işletmenin `--brand` rengi katı aksiyon elemanlarında, seçili haplarda ve kapak şeridinde kullanılır.
5. **Türkçe Dil ve Yasak Kuralları:**
   - Varsayılan dil Türkçe (`tr`). Doğal, yalın, jargonsuz Türkçe.
   - **Yasak terimler:** Kullanıcıya dönük metinde `AGENTS.md` yasaklı kelimesi kesinlikle kullanılmaz. "Toplantı / Etkinlik" yerine **"Randevu / Hizmet"** (URL veya eski alan zorunlu kılmadıkça), "OOO" yerine **"Ofis Dışı / İzinlerim"** kullanılır.
   - Başlık üstü eyebrow mono etiketleri, telefon çerçevesi mockup'ları ve kare içinde `r` logosu kullanılmaz; logo yalın **`rOndevu`** wordmark'ıdır (daraltılmış sidebar'da kutusuz `r`).

---

## 1. Tepki Süresi — Gecikmeyi Öldür (§1)

Gecikme hissedildiği anda doğrudanlık illüzyonu tamamen çöker. Her etkileşim anında fiziksel karşılık verir:

- **`pointerdown` anında tepki:** Tüm butonlar, seçilebilir kartlar, sekme tetikleyicileri ve liste öğeleri `click` (bırakma) anını beklemez; **`pointerdown` (dokunma) karesinde** tepki verir.
- **300ms dokunma gecikmesini sıfırla:** Tüm etkileşimli elemanlarda `touch-action: manipulation` ve `-webkit-tap-highlight-color: transparent` zorunludur.
- **Sürekli geri bildirim:** Sürükleme, kaydırıcı ve çekmeceler yalnızca bırakıldığında değil, hareketin her karesinde 1:1 güncellenir.
- **Yapay gecikme yasağı:** Girdi yolunda gereksiz `setTimeout`, yapay debounce (arama dışı) veya animasyon kilidi bulunmaz.

```css
/* Temel dokunsal tepki — pointerdown anında */
.tactile {
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  transition: transform 110ms cubic-bezier(0.2, 0, 0, 1);
}
.tactile:active:not(:disabled),
.tactile[data-pressed="true"] {
  transform: scale(0.97);
}
```

> **Not:** `TactileButton` ve `Button` bileşenleri CSS `:active` desteğine ek olarak Pointer Events (`pointerdown` → `pointermove` 10px hysteresis → `pointerup`/`pointercancel`) kullanır; böylece parmak 10px dışarı sürüklenirse basma durumu iptal edilir, geri gelirse yeniden aktifleşir (§10).

---

## 2. Doğrudan Manipülasyon — 1:1 Takip (§2)

> *"Dokunuş ve içerik birlikte hareket etmelidir."*

- **Grab offset korunur:** Sürüklenen öğe asla işaretçinin merkezine zıplamaz. `pointerdown` anında başlangıç noktası (`startX`, `startY`) ve öğenin o anki ekrandaki (`presentation`) konumu kaydedilir; delta doğrudan bu değerin üstüne eklenir.
- **`setPointerCapture`:** Sürükleme başlatıldığında `el.setPointerCapture(e.pointerId)` çağrılır; işaretçi öğe dışına çıksa bile 1:1 takip kopmaz.
- **Hız geçmişi (`VelocityTracker` / `useVelocityTracker`):** Yalnızca son iki olay değil, son **100ms penceresindeki** `(x, y, t)` örnekleri saklanır. Bırakma anında bu pencereden ağırlıklı hız `(vx, vy)` (`px/s`) hesaplanır; tek karelik titreşimler (jitter) filtrelenir.

```ts
// @rondevu/ui/lib/fluid-motion sözleşmesi
export class VelocityTracker {
  add(x: number, y: number, time?: number): void;
  getVelocity(): { vx: number; vy: number }; // px/s
  reset(): void;
}
```

---

## 3. Kesilebilirlik (Interruptibility) — En Önemli İlke (§3)

> *"Düşünce ve hareket paralel gerçekleşir."*

1. **Girdi asla kilitlenmez:** Bir sheet kapanırken, bir popover açılırken veya bir sekme kayarken kullanıcı yeni bir dokunuş/sürükleme yapabilir. `pointer-events: none` yalnızca tamamen kapalı (`!open`) ve görünmez katmanlarda uygulanır.
2. **Daima ekrandaki canlı (presentation) değerden başla:** Kesinti anında hedef (logical) değer değil, `MotionValue.get()` veya `getComputedStyle(el).transform` üzerinden okunan **o anki gerçek ekrandaki değer** başlangıç noktası olarak alınır.
3. **Etkileşimli hareketlerde CSS `transition` / `@keyframes` yasaktır:** Sürüklenebilir veya hızla yeniden hedeflenebilir öğeler (sheet, drawer, sekme hapı, modal, menü) **Motion yayları (`animate(mv, target, spring)`)** ile sürülür; yeni hedef verildiğinde mevcut hızı kesmeden harmanlar ("tuğla duvar" etkisi oluşmaz).
4. **2B hareketlerde ayrık X ve Y yayları:** Yatay ve dikey eksenler (örn. sürüklenebilir yüzen öğeler veya 2B kartlar) asla tek bir mesafe yayıyla değil, bağımsız `x` ve `y` `MotionValue` yaylarıyla yönetilir.

---

## 4. Animasyon Yerine Davranış — Yaylar (§4)

Sabit süreli animasyonlar yerine tüm arayüz fiziksel yay parametreleriyle (`dampingRatio`, `response`) tanımlanır.

### 4.1 Apple `(damping, response)` → Fiziksel Yay Dönüşümü

```ts
export function appleSpring(dampingRatio: number, response: number) {
  const safeResponse = Math.max(0.08, response);
  const omega = (2 * Math.PI) / safeResponse;
  return {
    type: "spring" as const,
    stiffness: omega * omega,
    damping: 2 * dampingRatio * omega,
    mass: 1,
  };
}
```

### 4.2 rOndevu Resmi Yay Tablosu

| Profil Adı | Damping Ratio | Response (sn) | Karakter | Kullanım Alanı |
| :--- | :---: | :---: | :--- | :--- |
| `SPRINGS.default` | `1.0` | `0.36` | Kritik sönümlü, sıfır salınım | Sekme hapı, filtre geçişi, kart açılma, durum değişimi, varsayılan tüm UI |
| `SPRINGS.snappy` | `1.0` | `0.24` | Çok seri, sıfır salınım | Buton basma bırakma, switch/toggle, checkbox tik, tooltip/origin popover |
| `SPRINGS.reposition` | `1.0` | `0.40` | Pürüzsüz yer değiştirme | Düzen değişimi, kaydet çubuğu (`SaveBar`), bildirim yerleşimi, PiP |
| `SPRINGS.sheet` / `SPRINGS.drawer` | `0.80` | `0.30` | Hafif fiziksel yerleşme | `FluidSheet` / `FluidDrawer` alt çekmece ve yan panel (sürükleme bırakma dahil) |
| `SPRINGS.momentum` | `0.80` | `0.36` | Momentumlu hafif sekme | **Yalnızca** flick/sürükleme bırakma sonrası atılan kart veya kaydırma snap'i |
| `SPRINGS.rotation` | `0.80` | `0.40` | Fiziksel döndürme | İkon/gösterge açısal geçişleri |

> **Sert Kural:** Salt tıklama ile açılan veya beliren (hız taşımayan) bir menüye veya karta **asla sekme (`damping < 1.0`) eklenmez**. Sekme yalnızca kullanıcının fiziksel momentum verdiği (flick/drag-release) anlara aittir.

---

## 5. Hız Devri (Velocity Handoff) (§5)

Sürükleme bittiği anda (`pointerup`), öğenin o anki parmak hızı doğrudan yaya devredilir; sürükleme ile yaylanma arasında hiçbir dikiş/duraksama görülmez.

- **Framer Motion (`framer-motion`) mutlak `px/s` alır:** `animate(y, target, { ...SPRINGS.sheet, velocity: vy })`.
- **Normalize hız gereken API'lerde:**
  ```ts
  export function relativeVelocity(gestureVelocity: number, current: number, target: number): number {
    const distance = target - current;
    if (Math.abs(distance) < 0.001) return 0;
    return gestureVelocity / distance;
  }
  ```

---

## 6. Momentum Projeksiyonu (§6)

> *"Küçük bir hareketten büyük bir sonuç üret."*

Bırakma anında öğeyi en yakın sınıra değil, **parmağın hızıyla varacağı projekte edilmiş durağan noktaya** en yakın snap noktasına göndeririz. Fizik ders kitabı $v^2 / (2a)$ formülü değil, Apple'ın *Designing Fluid Interfaces* (WWDC 2018) üstel yavaşlama formülü kullanılır:

```ts
// decelerationRate: 0.998 (normal iOS scroll hissi) | 0.990 (daha keskin snap)
export function projectMomentum(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

export function nearestSnapPoint(projectedValue: number, snapPoints: readonly number[]): number {
  if (snapPoints.length === 0) return projectedValue;
  return snapPoints.reduce((closest, point) =>
    Math.abs(point - projectedValue) < Math.abs(closest - projectedValue) ? point : closest
  );
}
```

**Örnek (`FluidSheet`):** 480px yüksekliğinde bir alt çekmece açık (`y = 0`) iken kullanıcı yalnızca `40px` aşağı çekip `850 px/s` hızla fırlatırsa:
`projected = 40 + projectMomentum(850, 0.998) = 40 + 424 = 464px` → kapatma noktasına (`480px`) çok yakın olduğu için çekmece doğal hızını koruyarak kapanır.

---

## 7. Mekânsal Tutarlılık — Simetrik Yollar ve Çıpalı Kökenler (§7)

> *"Bir şey bir yönden kayboluyorsa, geldiği yerden geri çıkmasını bekleriz."*

1. **Simetrik giriş ve çıkış:**
   - Sağdan açılan yan panel sağa kapanır.
   - Alttan yükselen mobil `FluidSheet` alta kapanır.
   - Randevu akışında ileri adım (`direction = +1`) sağdan girip sola çıkar; **"Geri"** düğmesine basıldığında (`direction = -1`) yön simetrik olarak tersine döner (soldan girer, sağa çıkar).
2. **Tetikleyiciye çıpalı köken (`OriginPopover` / `Popover` / `DropdownMenu`):**
   - Menüler, açılır listeler ve işlem popover'ları ekran ortasından veya kendi merkezinden değil, **kendilerini açan düğmenin koordinatından (`transform-origin`)** büyüyerek açılır ve kapanırken aynı noktaya çekilir.
   - Uygulama: Tetikleyici `rect` ile popover `rect` arasındaki farktan dinamik `transformOrigin: "${ox}px ${oy}px"` (veya Radix/Base UI `--radix-*-content-transform-origin` / `--transform-origin`) hesaplanır.

---

## 8. Hareket Yönünü Sezdirme (Hinting) (§8)

İnsan beyni son durumu ara karelerin gidişatından tahmin eder:
- Bir kart/sheet açılırken yalnızca opaklık değil, geldiği yöne doğru hafif `scale(0.96 → 1)` ve yönelimsel `translate` ile "oraya doğru yerleşiyorum" mesajı verir.
- Ok ikonlu birincil düğmeler hover'da ok yönünde `2px` ilerler; geri düğmeleri sola `-2px` işaret eder.
- Mobil `FluidSheet` kapatma eşiğine yaklaştıkça arka plandaki sayfa ölçeği ve scrim opaklığı **sürükleme ilerlemesine 1:1 bağlı olarak** kademeli geri döner — kullanıcı bırakmadan önce bırakırsa ne olacağını görür.

---

## 9. Rubber-Banding — Yumuşak Sınırlar (§9)

Sert bir duvara çarpmak "dondu/bozuldu" hissi verir; artan direnç "tepkiliyim ama daha ileri yok" hissi verir.

```ts
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
```

**Kullanım yerleri:**
- `FluidSheet` / `FluidDrawer` tamamen açıkken (`y = 0`) kullanıcı daha yukarı (veya sağ çekmeceyi daha sola) çektiğinde sert durmaz; `rubberband(overshoot, sheetDimension, 0.55)` ile elastik direnç gösterir, bırakınca `SPRINGS.sheet` ile yerine oturur.
- Yatay kaydırılabilir sekmeler ve sürüklenebilir kart sınırları.

---

## 10. Hareket Tasarımı İnce Ayarları (§10)

| Hareket | Kural |
| :--- | :--- |
| **Tap (Dokunma)** | `pointerdown` anında vurgu (`scale(0.97)`), `pointerup` anında commit. Öğe sınırının dışına **~10px hysteresis** tamponu; daha uzağa sürüklenirse iptal, geri dönülürse tekrar aktif. |
| **Drag / Swipe** | Yön kilidinden önce **`DRAG_HYSTERESIS_PX = 10`** eşiği beklenir. Eşik geçildikten sonra dikey scroll vs yatay/çekmece sürüklemesi net ayrılır ve kaybeden jest iptal edilir; kazanan 1:1 takibe geçer. |
| **Çift Dokunma Yasağı** | Çift dokunma gerektirmeyen hiçbir yerde double-tap dinleyicisi koyulmaz (tek dokunmayı geciktirir). |
| **Paralel Algılama** | İçinde kaydırılabilir içerik olan `FluidSheet`, `scrollTop === 0` iken aşağı sürüklemeyi kesintisiz şekilde çekmece sürüklemesine devreder. |

---

## 11. Kare Düzeyinde Akıcılık (§11)

- **Yalnızca compositor özellikleri:** Hareket eden her katman sadece `transform` (`translate3d`, `scale`, `rotate`) ve `opacity` (giriş/çıkışta kontrollü `filter: blur()`) canlandırır. `top`, `left`, `width`, `height` animasyonları sürükleme yolunda yasaktır.
- **`requestAnimationFrame`:** `DayRing` canvas'ı ve özel fizik döngüleri yalnızca `requestAnimationFrame` ile ekran yenileme hızına kilitlenir; ekran dışındayken (`IntersectionObserver`) durdurulur.
- **`will-change` disiplini:** Her öğeye körü körüne `will-change` yazılmaz; yalnızca aktif sürükleme (`isDragging`) sırasında veya ölçülmüş kare düşüşünde uygulanır.

---

## 12. Materyaller ve Derinlik — Translucency Hiyerarşisi (§12)

Translucent cam katmanlar odağı çalmadan yapısal bağlam kurar. **İçerik kromun altında akmaya devam eder.**

### 12.1 Materyal Katman Hiyerarşisi (Kesin Kural)

> **Asla iki açık cam katmanı üst üste bindirme — okunurluk anında çöker.**

| Katman | CSS Sınıfı / Token | Açık Tema | Koyu Tema | Kullanım |
| :--- | :--- | :--- | :--- | :--- |
| **Zemin (Canvas)** | `--background` | `oklch(0.988 0.002 260)` | `oklch(0.115 0.004 260)` | Ana sayfa ve panel zemini |
| **İçerik Yüzeyi (Card)** | `--card` | `oklch(1 0 0)` | `oklch(0.165 0.005 260)` | Kartlar, form yüzeyleri (opak, net okunur) |
| **Kalın Yapısal Cam** | `.material-thick` | `oklch(0.975 0.002 260 / 90%)` + `blur(32px) saturate(180%)` | `oklch(0.145 0.005 260 / 88%)` + `blur(32px) saturate(180%)` | **Sidebar**, modal `FluidSheet` / `Dialog`, `CommandPalette` |
| **Düzenli Krom Camı** | `.material-regular` | `oklch(0.99 0.002 260 / 82%)` + `blur(24px) saturate(180%)` | `oklch(0.16 0.005 260 / 80%)` + `blur(24px) saturate(180%)` | `SiteNav`, Panel üst çubuğu, `SaveBar`, mobil özet çubuğu, `Toast` |
| **İnce Kontrol Camı** | `.material-thin` | `oklch(0.995 0.002 260 / 86%)` + `blur(24px) saturate(180%)` | `oklch(0.2 0.006 260 / 86%)` + `blur(24px) saturate(180%)` | `OriginPopover`, `DropdownMenu`, bildirim kartları, yüzen haplar |

### 12.2 Işık Kenarı (Specular Edge) ve Bağlam Farkında Gölge
- **Üst kenar ışığı:** Cam yüzeylerin üst kenarı ışığı yakalar (`inset 0 0.5px 0 oklch(1 0 0 / 78%)` açıkta, `oklch(1 0 0 / 15%)` koyuda).
- **Boyutla artan kalınlık:** Küçük bir chip/menü hafif gölge (`--elev-sm`) + `24px` blur alır; büyük bir modal/sheet derin çift katmanlı gölge (`--elev-xl`) + `32px` blur alır.
- **Sert 1px çizgi yerine `ScrollEdge`:** Yapışkan üst çubuklar ve kaydırılabilir başlıklar sabit `border-b` çizgisi taşımaz. `ScrollEdge` bileşeni içerik alta kaydığında yumuşak `backdrop-filter` + gradyan kenar sönümlemesi (fade/blur edge) uygular; içerik en üstteyken kenar çizgisi tamamen görünmezdir.

### 12.3 Odaklamak için Karart, Akışı Korumak için Ayır
- **Modal görevler** (Yeni randevu, Personel ekle, `⌘K` arama, mobil detay çekmecesi):
  - Arka planda `--scrim` (`oklch(0.12 0.005 260 / 36%)` açıkta, `oklch(0 0 0 / 58%)` koyuda) dimming scrim kullanılır.
  - Arka plandaki ana kabuk (`data-fluid-stage`) modal açıldıkça **`scale(0.972)`** ile hafifçe geri itilir ve üst köşeleri yumuşar; modal kapanınca yayla yerine döner.
- **Paralel, akışı kesmeyen yüzeyler** (Masaüstü Bugün randevu detayı, Etkinlik türü canlı önizleme, Randevu özeti):
  - **Scrim kullanılmaz**, arka plan itilmez; kullanıcı iki yüzey arasında sıfır sürtünmeyle çalışır.

### 12.4 Vibrancy (Cam Üstü Metin Okunurluğu)
- Cam yüzeylerin üzerinde soluk gri metin kullanılmaz; metin kontrastı artırılır (`--foreground` veya yüksek kontrastlı `--muted-foreground`), ikincil etiketlere hafif ağırlık (`font-medium`) ve `+0.01em` harf aralığı desteği (`.vibrant-text`, `.vibrant-muted`) verilir.
- İşletme `--brand` rengi cam ön yüzeye düşük kontrastlı metin olarak konmaz; opak vurgu dolgusuna veya kontrastı beyazla dengelenmiş `--brand-ink` katmanına uygulanır.

### 12.5 "Materialize" Giriş / Çıkış
Cam yüzeyler (`OriginPopover`, `DropdownMenu`, `Dialog`, `SaveBar`, `CommandPalette`, bildirimler) salt opacity fade ile değil, **blur + scale + opacity birlikte** maddeleşerek (materialize) belirir ve aynı şekilde çözünür:
- Giriş: `{ opacity: 0, scale: 0.94, filter: "blur(8px)" }` → `{ opacity: 1, scale: 1, filter: "blur(0px)" }` (`SPRINGS.snappy`).

---

## 13. Çok Duyulu Geri Bildirim — Haptik + Hareket (§13)

Üç kural: **Nedensellik (Causality)**, **Uyum (Harmony)**, **Fayda (Utility)**.

- **Aynı karede tetikleme:** `triggerHaptic()` çağrısı görsel durum güncellemesiyle **aynı olay/kare içinde** yapılır (CSS geçiş sonuna geciktirilmez).
- **Yalnızca anlamlı anlarda:**
  - `selection` (`6ms`): SegmentedControl değişimi, randevu saati seçimi, personel/hizmet seçimi.
  - `light` (`9ms`): `FluidSheet` snap noktasına oturduğunda, switch aç/kapa.
  - `success` (`[10, 28, 14]`): Randevu onaylandı, ayarlar kaydedildi, personel eklendi.
  - `warning` (`[14, 24, 14]`): İptal/geri al veya form doğrulama uyarısı.
  - `error` (`[20, 32, 20]`): İşlem hatası.
- **Güvenli degradasyon:** `navigator.vibrate` desteklemeyen masaüstü/iOS tarayıcılarda ve `prefers-reduced-motion: reduce` altında sessizce no-op olur.

---

## 14. Azaltılmış Hareket ve Erişilebilirlik (§14)

Üç bağımsız işletim sistemi sinyali tüm bileşenlerde ve CSS katmanında eksiksiz karşılanır:

### 14.1 `prefers-reduced-motion: reduce`
- `MotionConfig reducedMotion="user"` uygulama kökünde aktiftir.
- Yaylı kaymalar, paralaks (`rotateX`), `WordsIn` yükselmeleri ve `DayRing` sürekli dönüşü devre dışı bırakılır.
- Yerine **kısa (`160ms`), vestibüler olmayan opaklık cross-fade** (`REDUCED_TRANSITION`) kullanılır; tüm sekme (`bounce`) değerleri `0` yapılır; `FluidSheet` kaymak yerine yumuşakça fade ile açılır/kapanır.
- Anlam taşıyan renk/durum değişimleri korunur.

### 14.2 `prefers-reduced-transparency: reduce`
- `.material-thick`, `.material-regular`, `.material-thin` ve `.translucent-chrome` sınıflarında `backdrop-filter: none` uygulanır ve arka plan opaklığı **`1` (tam solid)** değerine yükseltilir.
- `ScrollEdge` bulanıklık katmanı solid ince ayırıcıya döner.

### 14.3 `prefers-contrast: more`
- Cam yüzeyler tam solid olur; tüm etkileşimli yüzeylere, kartlara ve kontrol kenarlıklarına yüksek kontrastlı belirgin sınır (`1.5px solid var(--border-strong)`) ve güçlü odak halkası uygulanır.

### 14.4 Tema Geçişi ve Vestibüler Güvenlik
- Açık ↔ koyu tema değişiminde ani parlaklık patlamasını yumuşatmak için kısa geçiş desteği; tam ekran dönen/salınan 0.2 Hz arka planlar yasaktır.

---

## 15. Tipografi — Optik Boyutlama, Tracking, Leading (§15)

### 15.1 Font Kararı: Neden Sistem Fontu (`system-ui` / SF Pro)?
Önceki sistemdeki harici `Geist` yerine **platformun yerel sistem fontu** standart kabul edilir:
- **Gerekçe:**
  1. `SKILL.md` §15 doğrudan emreder: *"Default to the platform's system font before a custom face; it already ships optical sizing, tracking tables, and legibility tuning."*
  2. macOS ve iOS cihazlarda gerçek **SF Pro Display / SF Pro Text** (ve `SF Mono`) otomatik optik boyutlama ve harf aralığı tablolarıyla çalışır; Windows'ta Segoe UI Variable, Android/Linux'ta Roboto/sistem fontu sıfır gecikmeyle yüklenir.
  3. **0 KB font transferi**, sıfır FOUT/FOIT, Türkçe karakterlerde (`ğ, ş, ı, İ, ö, ü, ç`) kusursuz optik denge.
- **Yığınlar:**
  - `--font-sans` / `--font-apple-sans`: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
  - `--font-mono` / `--font-apple-mono`: `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace`

### 15.2 Boyuta Özel Tracking ve Ters Orantılı Leading Tablosu
**Sabit tek bir `letter-spacing` değeri sistem genelinde yasaktır.**

| Rol / Sınıf | Boyut (`rem` / `clamp`) | Line-Height (Leading) | Letter-Spacing (Tracking) | Ağırlık | Optik Özellik |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `.type-display` | `clamp(2.35rem, 5.4vw, 4.5rem)` | `1.02` | `-0.036em` | `650` | `font-optical-sizing: auto; text-wrap: balance` |
| `.type-title-1` | `clamp(1.75rem, 3vw, 2.65rem)` | `1.08` | `-0.028em` | `620` | `font-optical-sizing: auto; text-wrap: balance` |
| `.type-title-2` | `1.5rem` (24px) | `1.18` | `-0.022em` | `600` | Sayfa başlıkları (`Bugün`, `İstatistik`, `Ekip`) |
| `.type-title-3` | `1.125rem` (18px) | `1.28` | `-0.014em` | `600` | Kart / çekmece başlıkları |
| `.type-body` | `0.9375rem` (15px) | `1.52` | `0em` | `400` | Temel gövde metni (en fazla `52ch`) |
| `.type-callout` | `0.875rem` (14px) | `1.44` | `-0.004em` | `400/500` | Kontrol metinleri, butonlar, liste satırları |
| `.type-footnote` | `0.8125rem` (13px) | `1.42` | `+0.005em` | `400` | İkincil açıklamalar |
| `.type-caption` | `0.75rem` (12px) | `1.38` | `+0.012em` | `450` | Meta bilgiler, alt notlar |
| `.type-micro` | `0.6875rem` (11px) | `1.35` | `+0.022em` | `500` | Durum rozetleri, saat etiketleri, kısayollar |

- **Dynamic Type uyumu:** Tüm tipografi, bileşen iç boşlukları ve konteyner boyutları `rem`/`em` birimleriyle ölçeklenir; tarayıcı kök yazı boyutu %125–%150 büyütüldüğünde metin taşmaz veya kesilmez.
- **Rakamlar:** Tüm fiyat, saat, süre, KPI ve sayaç değerleri `font-variant-numeric: tabular-nums` (`.tnum`) kullanır.

---

## 16. Tasarım Temelleri — 8 İlke ve Taktik Kurallar (§16)

1. **Purpose (Amaç):** Her ekran tek bir ana işi çözer. Gereksiz istatistik widget'ları, sahte bildirim rozetleri veya kurumsal doldurma kartları eklenmez.
2. **Agency (Kontrol ve Bağışlayıcılık):**
   - İptal, gizleme, sıralama değişikliği gibi işlemlerde onay diyaloğu yerine **anında uygulama + "Geri al" (Undo)** sunulur.
   - Onay diyaloğu **yalnızca geri dönüşsüz ve yıkıcı** işlemlerde (hesap silme, kalıcı hizmet/personel silme) kullanılır.
3. **Responsibility (Sorumluluk):**
   - Gizlilik şeffaftır: randevu formunda e-posta zorunlu değildir; cep telefonunun neden istendiği tam o anda açıklanır ("Onay ve hatırlatma SMS/WhatsApp ile gelir").
   - İstatistikte tahmini ciro açıkça "Hizmet fiyatlarından hesaplanır; tahsilat değildir" notuyla belirtilir.
4. **Familiarity (Aşinalık):**
   - Kapatma, geri dönme, kaydetme ve arama (`⌘K`) her ekranda aynı yerdedir ve aynı fizikle çalışır.
   - Durum göstergeleri tutarlıdır: dolu nokta = onaylı, gri = tamamlandı, halka = bekliyor, üstü çizili = iptal.
5. **Flexibility (Esneklik):**
   - **Mobil (`<768px`):** Başparmak erişim bölgesinde `FluidSheet` alt çekmeceleri, en az `44px` dokunma hedefleri, yapışkan özet çubuğu.
   - **Masaüstü (`>=1024px`):** Paralel scrim'siz detay panelleri, `⌘K` komut paleti, daraltılabilir sidebar, klavye kısayolları (`D` tema, `⌘K` arama, `Esc` kapat).
6. **Simplicity — Not Minimalism (Yalınlık, Minimalizm Değil):**
   - Seçenekleri körü körüne gizlemek minimalizm ama karmaşıktır. Sık kullanılan yol (ör. Bugün zaman çizelgesi + seçili randevu detayı) ilk seviyede açık; gelişmiş ayarlar (sınırlar, tekrar, gelişmiş) bir seviye derinde tutulur.
   - Bağlam eklemek gerektiğinde sadeleştirir: örneğin randevu sayfasında "İlk uygun: Yarın 10:00" rozeti veya indirim bitiş tarihi kararı hızlandırır.
7. **Craft (Zanaat):**
   - Her boşluk, tracking, blur yarıçapı ve yay parametresi savunulabilir bir tercihtir. Kayma, zıplama (CLS), taşan Türkçe karakter, kırık mobil döndürme kabul edilmez.
8. **Delight (Keyif):**
   - Üstüne serpilmiş konfeti değil; ilk yedi ilkenin kusursuz işlemesi: sürükleyip fırlattığınız sheet'in parmak hızınızla yerleşmesi, randevu onayında çizilen sade SVG halka + senkron haptik, `DayRing`'in seçili saati öne çevirmesi.

### Taktik Kurallar
- **4 Geri Bildirim Türü:**
  1. **Durum (Status):** Devam eden iş / canlı durum (`İlk uygun`, `Kaydedilmemiş değişiklikler var`, OTP gönderildi).
  2. **Tamamlanma (Completion):** Anlamlı eylem onayı (randevu onaylandı, ayarlar kaydedildi — toast + haptik).
  3. **Uyarı (Warning):** Sorun olmadan önce önleme (açık renk marka seçimi kontrast uyarısı, indirim bitiş tarihi).
  4. **Hata (Error) & Inline Validation:** Form gönderimine (submit) bırakılmaz; kullanıcı yazarken veya alandan çıkarken anında, **örnekli** ve çözüme yönlendiren hata gösterilir (örn. `"5 ile başlayan 10 haneli numaranızı yazın. Örnek: 532 123 45 67"`).
- **Wayfinding (Yön Bulma):** Her ekran şu 4 soruyu tek bakışta yanıtlar: *Neredeyim?* (aktif sidebar öğesi + sayfa başlığı), *Nereye gidebilirim?* (net navigasyon), *Orada ne var?* (sayaçlar / alt başlık), *Nasıl çıkarım?* (geri bağlantısı / çekmece sürükleme / `Esc`).
- **Yakınlık ve Eşleme (Proximity & Mapping):** Bir kontrol, değiştirdiği verinin hemen yanında yaşar (ör. fiyat önizlemesi fiyat formunun yanında, personel/hizmet matrisi doğrudan hücre içinde).
- **Spesifik Navigasyon Etiketleri:** Genel "Ana Sayfa" veya "Yönetim" yerine doğrudan içeriği söyleyen adlar: **Bugün**, **Randevular**, **İstatistik**, **Müşteriler**, **Hizmet türleri**, **Müsaitlik**, **Ekip**, **Ayarlar**.

---

## 17. Ortak Bileşen ve Modül Sözleşmeleri (§17)

`atolye/rOndevu` üretim paketleri (`@rondevu/ui` ve `@coss/ui`) ile `rondevu-design` prototip referanslarının birebir eşleşmesi:

| Modül / Bileşen | Üretim İçe Aktarma Yolu (`@rondevu/ui` / `@coss/ui`) | Prototip Referansı (`rondevu-design`) | Sorumluluk |
| :--- | :--- | :--- | :--- |
| Fizik & Jest Çekirdeği | `@rondevu/ui/components/fluid` (`@rondevu/ui/lib/fluid-motion`) & `@coss/ui/lib/fluid` | `lib/fluid-motion.ts` | `appleSpring`, `SPRINGS`, `REDUCED_TRANSITION`, `projectMomentum` (`project`), `nearestSnapPoint`, `rubberband`, `applyRubberbandBounds`, `relativeVelocity`, `VelocityTracker`, `useVelocityTracker`, `capturePointerWithGrabOffset`, `usePointerDrag`, `useTactilePress`, `DRAG_HYSTERESIS_PX`, `triggerHaptic`, `useAccessibilityPrefs` |
| Hareket & Sahne Sarmalayıcıları | `@rondevu/ui/components/fluid` | `components/motion.tsx`, `components/fluid/stage-context.tsx` | `MotionProvider` (`reducedMotion="user"`), `StageProvider` / `useStage` (`data-fluid-stage`), `Reveal`, `WordsIn`, `CountUp` |
| Dokunsal Buton | `@rondevu/ui/components/fluid` & `@rondevu/ui/components/button` & `@coss/ui/components/button` | `components/fluid/tactile-button.tsx` | `TactileButton`, `Button` (`pointerdown` `scale(0.97)`, 10px hysteresis drag-cancel, `touch-action: manipulation`, haptik) |
| Akışkan Çekmece | `@rondevu/ui/components/fluid` & `@rondevu/ui/components/sheet` & `@coss/ui/components/sheet` | `components/fluid/fluid-sheet.tsx` | `FluidSheet` / `FluidDrawer` / `Sheet`: 1:1 `setPointerCapture`, grab offset, kesilebilir yay, `projectMomentum(v, 0.998)`, `rubberband(..., 0.55)`, modal scrim + stage push-back vs scrim'siz paralel panel |
| Çıpalı Popover / Menü / Diyalog | `@rondevu/ui/components/fluid` & `@rondevu/ui/components/{popover,dropdown,dialog}` & `@coss/ui/components/{popover,menu,dialog}` | `components/fluid/origin-popover.tsx` | `OriginPopover`, `Popover`, `DropdownMenu`, `Dialog`: tetikleyiciden `transform-origin`, blur+scale materialize simetrik giriş/çıkış |
| Kenar Bulanıklığı | `@rondevu/ui/components/fluid` & `@rondevu/ui/components/scroll-edge` | `components/fluid/scroll-edge.tsx` | `ScrollEdge`, `ScrollEdgeBar`, `ScrollEdgeContainer`: sert `1px` çizgi yerine kaydırmaya bağlı yumuşak fade/blur krom kenarı |
| Segment Kontrolü & Sekmeler | `@rondevu/ui/components/fluid` & `@rondevu/ui/components/{segmented-control,navigation}` & `@coss/ui/components/tabs` | `components/fluid/segmented-control.tsx` | `FluidSegmentedControl`, `SegmentedControl`, `HorizontalTabs`, `Tabs`: `layoutId` + `SPRINGS.default` kayan hap, `pointerdown` + `selection` haptik, klavye ok tuşları |
| Komut Paleti (`⌘K`) | `@rondevu/ui/components/fluid` | `components/fluid/command-palette.tsx` | `CommandPalette`: hızlı randevu/sayfa/eylem arama, materialize + scrim, `⌘K`/`Ctrl+K` kısayolu |

---

## 18. Tüm rOndevu Yüzeyleri Dönüşüm Haritası

Aşağıdaki harita, `/home/yekta/atolye/rOndevu/apps/web/app/` altındaki **tüm aktif rotaları** kapsar ve Faz 2 uygulamasına doğrudan kılavuzluk eder.

### 18.1 Pazarlama, Fiyatlandırma ve Yasal Yüzeyler
- **Rotalar:** `/`, `/en`, `/pricing`, `/en/pricing`, `/privacy`, `/tos`, `/plan-bilgi`, `/maintenance` (308 yönlendirmeler: `/gizlilik`, `/gizlilik-politikasi`, `/kullanim-kosullari`).
- **Uygulama:**
  - `SiteNav`: `.material-regular` yüzen cam üst bar + `ScrollEdge` (scroll=0'da temiz, kaydırınca cam + yumuşak kenar).
  - `Hero`: `DayRing` parçacık halkası (reduced-motion'da sabit), `.type-display` sistem tipografisi, yaylı kelime girişi, gerçek panel önizlemesi ve materialize bildirim kartları.
  - `Features`: API/white-label vaadi olmadan 6 çekirdek yetenek (Takvim eşitleme, WhatsApp & SMS hatırlatma, Ön ödeme/kapora, Ekip takvimi, Özel alan adı/CNAME, Siteye gömme).
  - `Flow`: Kullanıcının da adım seçebildiği interaktif 4 adım.
  - `Pricing`: `SegmentedControl` (Aylık `₺990/ay` vs Yıllık `₺9.900/yıl — 2 ay ücretsiz`), tek tam paket, 7 gün kartlı deneme.
  - Yasal sayfalar (`/privacy`, `/tos`): `52–65ch` okuma kolonu, `.type-title-1`/`.type-body` optik hiyerarşi, yalnızca gerçek iletişim künyesi (`0552 119 19 87`, `destek@rondevu.org`).

### 18.2 Kimlik, Onboarding ve Faturalama Yüzeyleri
- **Rotalar:** `/auth/login`, `/auth/signin`, `/auth/logout`, `/auth/forgot-password`, `/auth/setup`, `/auth/verify`, `/auth/verify-email`, `/auth/verify-email-change`, `/auth/error`, `/signup`, `/getting-started/[[...step]]`, `/onboarding/getting-started`, `/onboarding/team`, `/onboarding/personal/settings`, `/billing/checkout`, `/billing/success`, `/upgrade`, `/payment/[uid]`, `/refer`, `/more`.
- **Uygulama:**
  - Odaklı tek kolon cam/kart kabuğu (`.material-thick` veya yüksek kontrastlı kart), dikkat dağıtan kenar süsleri yok.
  - Tüm form alanlarında **inline validation** (e-posta, şifre gücü, telefon E.164 `+90`, slug doğrulama) — gönder butonunu beklemeden anlık rehberlik.
  - Onboarding adımları simetrik yönlü yay geçişi (ileri sağdan, geri soldan) ve net adım göstergesi (Wayfinding).
  - `/billing/checkout` & `/billing/success`: `990 TL/ay` ve `9.900 TL/yıl` tek gerçek özet; başarı ekranında SVG onay halkası + haptik.
  - Demo sahiplenme (`/auth/forgot-password` → ödeme): "15 günlük demo hesabınızı kalıcı hesaba çevirin" net bağlam mesajı.

### 18.3 Panel Kabuğu ve Ana Çalışma Alanı (Shell & Main Nav)
- **Rotalar:** `/(main-nav)/bugun`, `/(main-nav)/bookings/[status]`, `/(main-nav)/istatistik`, `/(main-nav)/event-types`, `/event-types/[type]`, `/(main-nav)/availability`, `/availability/[schedule]`, `/availability/troubleshoot`, `/(main-nav)/ekip`.
- **Uygulama:**
  - **Sidebar:** `.material-thick` (ağır yapısal cam), yatay ortalı `rOndevu` wordmark (daraltınca kutusuz `r`), spesifik etiketler (*Bugün, Randevular, İstatistik, Müşteriler / Hizmet türleri, Müsaitlik, Ekip / Sayfanız, Ayarlar*).
  - **Panel Üst Bar:** `.material-regular` + `ScrollEdge` (sert çizgi yok), çalışan `⌘K` `CommandPalette`, tema değiştirici, hızlı eylem.
  - **Bugün (`/bugun`):** 4 KPI kartı + `DayTimeline` + masaüstünde paralel scrim'siz detay paneli, mobilde 1:1 sürüklenebilir `FluidSheet` detay çekmecesi; `OriginPopover` satır işlemleri; iptalde **Undo (Geri al)**.
  - **Randevular (`/bookings/[status]`):** `SegmentedControl` durum filtreleri (Yaklaşan, Onay bekleyen, Geçmiş, İptal), satır tıklayınca `FluidSheet` detay, toplu/tekil işlemlerde Undo.
  - **İstatistik (`/istatistik`):** `SegmentedControl` dönem seçici (`7 gün`, `30 gün`, `90 gün`, `12 ay`), yaylı alan grafiği, sonuç çubuğu, gün×saat yoğunluk haritası, hizmet/ekip dağılımı ve tahmini ciro açıklaması.
  - **Hizmet Türleri (`/event-types`, `/event-types/[type]`):** Liste satırlarında anlık aç/kapa + Undo, `FluidSheet` ile yeni hizmet, detayda `SegmentedControl` sekmeleri (Genel, Fiyat, Sınırlar, Tekrar, Gelişmiş) + sağda paralel canlı randevu kartı önizlemesi.
  - **Müsaitlik (`/availability`, `/availability/[schedule]`):** Gün bazlı yaylı aç/kapa satırları, tarih istisnaları (Ofis Dışı / İzinlerim) için `FluidSheet` seçici, yapışkan translucent `SaveBar`.
  - **Ekip (`/ekip`):** Personel kartları, `FluidSheet` "Personel ekle" (Ben yöneteyim / Davet gönder), personel × hizmet matrisinde yaylı + haptikli hücre butonları, randevu sırası seçici (`Önce personel` / `Önce hizmet`).

### 18.4 Ayarlar, Admin, Uygulamalar ve Video Yüzeyleri
- **Rotalar:** `/settings/my-account/{profile,general,appearance,billing,calendars,conferencing,out-of-office,push-notifications}`, `/settings/security/{password,two-factor-auth}`, `/settings/admin/{users,billing-access,plan-contact,webhook-deliveries,sms,lockedSMS,flags,apps/[category],oauth}`, `/apps/*`, `/video/[uid]`, `/video/no-meeting-found`.
- **Uygulama:**
  - **Ayarlar:** URL senkronlu `SegmentedControl` / yan sekme, değişiklik olunca alttan yayla beliren `.material-regular` `SaveBar` (`Geri al` + `Kaydet`).
  - **Ofis Dışı / İzinlerim (`/settings/my-account/out-of-office`):** Tarih aralığı ve yönlendirme için `FluidSheet`, silmede Undo.
  - **Admin ekranları:** Yüksek veri yoğunluğuna rağmen temiz optik tipografi (`.tnum`), `webhook-deliveries` replay ve `billing-access` aç/kapa işlemlerinde anlık durum rozeti + Undo/onay ayrımı (kalıcı silme dışı işlemler onay penceresiz, anlık).
  - **Apps (`/apps/*`):** Yalnızca aktif 19 çekirdek eklenti, temiz kategori `SegmentedControl`, bağlantı/kurulum akışı `FluidSheet` içinde.
  - **rOndevu Video (`/video/[uid]`):** Koyu sinematik tuval, alt kontrol çubuğu `.material-thick` yüzen hap + `pointerdown` tepkili mikrofon/kamera/ayrıl düğmeleri, ayrılma eylemi tek yıkıcı kırmızı vurgu.

### 18.5 Herkese Açık Randevu, Erteleme ve Gömme Yüzeyleri
- **Rotalar:** `/[user]`, `/[user]/[type]`, `/[user]/embed`, `/team/[slug]`, `/booking/[uid]`, `/booking-successful/[uid]`, `/reschedule/[uid]`, `/reschedule/[uid]/embed`.
- **Uygulama:**
  - **Zemin ve Marka Rengi:** Saf `--background`, işletmenin `--brand` rengi yalnızca kapak bandında, aktif adım/hizmet/gün/saat hapında ve birincil düğmede.
  - **Simetrik Çok Adımlı Akış:** Bireysel (`Hizmet → Zaman → Bilgiler`) veya Ekip (`Personel ↔ Hizmet → Zaman → Bilgiler`, başında `Fark etmez`). İleri/geri adım geçişi yönle simetrik (`±x` + hafif blur).
  - **Telefon + 6 Haneli SMS OTP:** E-posta zorunlu değil; numara yazılırken anlık inline doğrulama; 6 haneli kod girilince haptik + SVG onay halkası.
  - **Özet:** Masaüstünde soldaki kartla eşit boy paralel (`items-stretch`, scrim'siz) özet kartı; mobilde alt translucent `.material-regular` özet çubuğu (dokununca `FluidSheet` ile tam özet açılır).
  - **Embed (`/embed`):** Çerçevesiz, dış üst bar/footer olmadan doğrudan akış kabuğu, şeffaf/uyumlu zemin.
  - **Erteleme (`/reschedule/[uid]`):** Eski zamanı üstü çizili gösteren karşılaştırmalı özet + tek adımda yeni saat seçimi.

---

## 19. Faz 2 (Üretime Geçiş) Doğrulama Kontrol Listesi

Mimar Faz 2'de her ekranı taşırken şu kapıdan geçirir:
- [ ] `cubic-bezier(0.16, 1, 0.3, 1)` ve sabit süreli jest animasyonu kalmadı; tüm etkileşimler `fluid-motion.ts` yaylarıyla çalışıyor.
- [ ] Tüm buton/seçim yüzeyleri `pointerdown` anında tepki veriyor (`scale(0.97)`, `touch-action: manipulation`, 10px hysteresis).
- [ ] Mobil çekmece ve yan paneller 1:1 `setPointerCapture`, grab offset, `projectMomentum(v, 0.998)` ve `rubberband(..., 0.55)` destekliyor.
- [ ] Popover/menüler tetikleyiciye çıpalı (`transform-origin`) ve materialize (blur+scale) çalışıyor.
- [ ] İki açık cam katman üst üste binmiyor; yapışkan üst barlar sert 1px çizgi yerine `ScrollEdge` kullanıyor.
- [ ] Sistem fontu (`system-ui`) + boyuta özel tracking + ters orantılı leading + `rem`/`em` ölçekleme aktif.
- [ ] `prefers-reduced-motion`, `prefers-reduced-transparency` ve `prefers-contrast: more` test edildi.
- [ ] Pazarlama/fiyat/iletişim metinleri `projects/rondevu.md` §4 ile %100 tutarlı (`990 TL/ay`, `9.900 TL/yıl`, `0552 119 19 87`, `destek@rondevu.org`, API/white-label ve yasaklı terim yok).
- [ ] Açık ve koyu temada masaüstü (`1440px`) + mobil (`390px`) görsel kalite kontrolü geçti.
