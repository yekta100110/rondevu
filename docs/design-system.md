# rOndevu Apple Design Sistemi — Tek Kaynak Spesifikasyon

> **Durum:** Kesinleşmiş Mimari Spesifikasyon (YEK-20 / YEK-21 / YEK-22 + **YEK-260 Tasarım Zirvesi Faz 1** + **YEK-342 Saf Nötr Karbon Koyu Yüzey Merdiveni**)
> **Birincil Anayasa:** `/home/yekta/brain/skill-library/design/apple-design/SKILL.md` (§1–§17)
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

| Katman | CSS Sınıfı / Token | Açık Tema | Koyu Tema (Saf Nötr Karbon, `C = 0`) | Kullanım |
| :--- | :--- | :--- | :--- | :--- |
| **Zemin (Canvas)** | `--background` / `--surface-canvas` | `oklch(0.988 0.002 260)` | `oklch(0.133 0 0)` (`#080808`) | Ana sayfa ve panel zemini |
| **Yapısal Ray (Sidebar)** | `--sidebar` / `--surface-subtle` | `oklch(0.962 0.003 260)` | `oklch(0.160 0 0)` (`#0D0D0D`) | Kenar çubuğu, ikincil ray, kart içi gömülü kuyu |
| **İçerik Yüzeyi (Card)** | `--card` / `.surface-card` | `oklch(1 0 0)` | `oklch(0.182 0 0)` (`#121212`) | Kartlar, ayar blokları, form yüzeyleri (opak, net okunur) |
| **Yükseltilmiş Yüzey** | `--surface-elevated` / `--popover` | `oklch(0.998 0.001 260)` | `oklch(0.214 0 0)` (`#191919`) / `oklch(0.208 0 0)` (`#181818`) | Öne çıkan kartlar, auth/onboarding kabuğu, popover |
| **Kalın Yapısal Cam** | `.material-thick` | `oklch(0.975 0.002 260 / 90%)` + `blur(32px) saturate(180%)` | `oklch(0.155 0 0 / 88%)` (`#0C0C0C`) + `blur(32px) saturate(180%)` | **Sidebar**, modal `FluidSheet` / `Dialog`, `CommandPalette` |
| **Düzenli Krom Camı** | `.material-regular` | `oklch(0.99 0.002 260 / 82%)` + `blur(24px) saturate(180%)` | `oklch(0.175 0 0 / 82%)` (`#101010`) + `blur(24px) saturate(180%)` | `SiteNav`, Panel üst çubuğu, `SaveBar`, mobil özet çubuğu, `Toast` |
| **İnce Kontrol Camı** | `.material-thin` | `oklch(0.995 0.002 260 / 86%)` + `blur(24px) saturate(180%)` | `oklch(0.210 0 0 / 86%)` (`#181818`) + `blur(24px) saturate(180%)` | `OriginPopover`, `DropdownMenu`, bildirim kartları, yüzen haplar |

### 12.2 Işık Kenarı (Specular Edge) ve Bağlam Farkında Gölge
- **Üst kenar ışığı:** Cam yüzeylerin üst kenarı ışığı yakalar (`inset 0 0.5px 0 oklch(1 0 0 / 78%)` açıkta, `oklch(1 0 0 / 12%)` koyuda — `--glass-specular`). **Opak kartlarda** (`surface-card`, `bg-card`) `--glass-specular` yerine yalnızca sakin `--surface-rim` (`oklch(1 0 0 / 6%)`) kullanılır; böylece üst kenar sütsü/pastel parlamaz.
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

---

## 20. YEK-260 Tasarım Zirvesi — Bütünsel Mimari & Uygulama Reçeteleri (Faz 1 → Faz 2 & Faz 3)

> **Kapsam Notu:** Yekta'nın YEK-260 talebi doğrultusunda (yalnızca bu görev kapsamında) tasarım kapsam sınırı kaldırılmıştır. Hedef, rOndevu'nun **5 ana yüzey grubunun tamamını** Linear / Apple / Stripe seviyesinde mimari, tipografik ve fiziksel kusursuzluğa taşımaktır.
> Bu bölüm Faz 1 çekirdek yükseltmesini belgeler ve **Faz 2 (Panel, Onboarding, Mobil)** ile **Faz 3 (Pazarlama, Fiyatlandırma, Yasal, Herkese Açık Randevu/Ekip/Yorum)** için dosya ve bileşen bazlı uygulanabilir uygulama reçetelerini tanımlar.

### 20.1 Zirve Mimari Katmanları (Çekirdek Sözleşme)

1. **Heykelsi Koyu-Öncelikli Yüzey Merdiveni — Saf Nötr Karbon (YEK-342 Güncellemesi):**
   - Koyu temada soğuk mavi-slate sapması (`oklch(... 260)`, `#0d0e11`) **kesinlikle yasaktır**. Tüm koyu yüzeyler saf akromatik karbon (`C = 0`, `R = G = B`) merdivenini izler (tam spesifikasyon ve geçiş reçetesi için bkz. **§21**):
     - **Seviye 0 — Zemin (`--surface-canvas` / `--background`):** Koyu `oklch(0.133 0 0)` (`#080808`), açık `oklch(0.988 0.002 260)`.
     - **Seviye 1 — Yapısal Ray (`--surface-subtle` / `--sidebar`):** Koyu `oklch(0.160 0 0)` (`#0D0D0D`), açık `oklch(0.962 0.003 260)`.
     - **Seviye 2 — Çalışma Kartı (`--card` / `.surface-card`):** Koyu `oklch(0.182 0 0)` (`#121212`), açık `oklch(1 0 0)` + `1px solid var(--border)` + ince üst kenar rim (`inset 0 0.5px 0 var(--surface-rim)`).
     - **Seviye 3 — Yükseltilmiş Yüzey (`--surface-elevated` / `.surface-elevated`):** Koyu `oklch(0.214 0 0)` (`#191919`), açık `oklch(0.998 0.001 260)` + `inset 0 0.5px 0 var(--surface-rim-strong)` + `--elev-md`.
     - **Seviye 4 — Translucent Krom & Katmanlar (`.material-thick`, `.material-regular`, `.material-thin`):** İki açık cam katman asla üst üste binmez.
   - **Etkileşimli Yüzeyler (`.surface-interactive`):** Hover'da kenar kontrastı artar (`--border-strong`), `pointerdown` anında `scale(0.97)` ile anında dokunsal karşılık verir.
2. **Optik Tipografi & Sayısal Disiplin:**
   - Çekirdek ölçeğe ek olarak **`.type-kpi`** (`clamp(1.375rem, 2.2vw, 1.875rem)`, `leading 1.08`, `tracking -0.032em`, `weight 620`, `tabular-nums`) ve **`.type-overline`** (`0.6875rem`, `tracking +0.06em`, `weight 550`, üst başlık ayrımı — hap/pill rozet yerine yalın tipografi) zorunlu standarttır.
   - Gövde paragraflarında `text-wrap: pretty` (`.text-pretty`), başlıklarda `text-wrap: balance` (`.text-balance`), tüm rakam/saat/tutar/sayaç alanlarında `.tnum` kullanılır.
   - 4px / 8px yapısal boşluk ritmi: sayfa kabuğu `gap-6` (`24px`), bölüm içi `gap-4` (`16px`), kart içi başlık-içerik `gap-3` (`12px`), kontrol içi `gap-2` (`8px`).
3. **`<LazyMotion strict>` & `m.*` Sıfır-İhlal Kuralı:**
   - `@rondevu/ui` içindeki tüm animasyonlu bileşenler (`FluidSheet`, `OriginPopover`, `CommandPalette`, `FluidSegmentedControl`, `SegmentedControl`, `HorizontalTabItem`, `StageProvider`, `Reveal`, `WordsIn`) `%100` `m.*` kullanır ve `<LazyMotion strict features={domMax}>` içinde hatasız çalışır.
   - **Faz 2 & Faz 3 Zorunlu Göç:** `apps/web/modules/*` altında kalan tüm `import { motion } from "framer-motion"` kullanımları `import { m } from "framer-motion"` (`<m.div>`, `<m.span>`, `<m.circle>`, `<m.path>` vb.) olarak dönüştürülecek; dönüşüm tamamlandığında `MotionProvider` üzerinde `strict` etkinleştirilecektir.
4. **Sıfır AI Slop & Değişmez Ürün Korumaları:**
   - Jenerik kart yığını, abartılı pazarlama rozetleri, hap (pill) rozet spam'i, `01 / 02` numara kutuları, "10 ay fiyatına 12 ay" veya her butonda "7 gün ücretsiz başla" tekrarı **kesinlikle yasaktır**.
   - **Marka İzolasyonu:** Yönetim paneli `%100` rafine monokrom kalır; işletme marka rengi (`--brand`) yalnızca `.brand-scope` taşıyan herkese açık randevu yüzeylerinde uygulanır.
   - **Doğal Türkçe:** Kullanıcıya dönük metinlerde `Katılmadı` (Gelmedi yerine), `Alacak` (Veresiye yerine), `Randevu / Hizmet`, `Ofis Dışı / İzinlerim` kullanılır; dahili teknik izler (`@sms.rondevu.*`, enum kodları) ve `AGENTS.md` yasaklı kelimesi asla gösterilmez.

---

### 20.2 Yüzey Grubu 1 — Pazarlama, Fiyatlandırma & Yasal (Faz 3 Reçetesi)

| Dosya / Bileşen | Zirve Tasarım Reçetesi (Somut Uygulama) |
| :--- | :--- |
| `apps/web/modules/home/components/MarketingHeader.tsx` | Sabit üst çizgi yerine `ScrollEdge` + `.material-regular`; `scroll=0` iken tamamen şeffaf, kaydırınca specular üst kenarlı cam şerit. Yalın `rOndevu` wordmark, en fazla 3–4 doğrudan bağlantı, tek birincil CTA (spam yok). `motion.div` → `m.div`. |
| `apps/web/modules/home/components/Hero.tsx` & `DayRing.tsx` | Başlık `.type-display` (maks 22ch, dengeli kırılım), alt metin `.type-body` (`48ch`, `.text-pretty`), başlık üstü eyebrow pill **yok**. `DayRing` arkada düşük kontrastlı dingin atmosfer katmanı (reduced-motion'da sabit). Panel çerçevesi `.surface-elevated` + hairline rim + scroll perspektifi (`m.div`). |
| `apps/web/modules/home/components/HomePreview.tsx` & `HomePreviewPages.tsx` | **1:1 Landing ↔ Gerçek Panel Paritesi (Zorunlu):** Sidebar genişliği (`248px`/`64px`), aktif hap stili (specular rim + koyu cam dolgu), menü adları (*Bugün, Randevular, Müşteriler, İstatistik, Kasa, Hizmetler, Müsaitlik, Ekip, İndirim & Yorum*), 4'lü `.type-kpi` + `.tnum` kartları, zaman çizelgesi ve koyu tema yüzey merdiveni gerçek `SideBar.tsx` + `home-view.tsx` ile birebir aynı olmalıdır. Tüm `motion.*` → `m.*`. |
| `apps/web/modules/home/components/FeatureTour.tsx` & `Sections.tsx` | `01 / 02` numara kutuları ve boş metin kartları yasak; 6 çekirdek yetenek etkileşimli görsel önizleme + kısa doğal Türkçe açıklama ile sunulur. API/Webhook veya White-label vaadi kesinlikle yok. `motion.*` → `m.*`. |
| `apps/web/modules/home/components/BookingDemo.tsx` | Gerçek herkese açık randevu akışıyla (`Booker.tsx`) görsel ve etkileşim paritesi: simetrik yönlü adım geçişi (`m.div`), anlık saat seçimi, telefon OTP önizlemesi, onayda çizilen SVG halka. |
| `apps/web/modules/home/components/Pricing.tsx`, `apps/web/modules/pricing/pricing-view.tsx`, `apps/web/modules/plan-bilgi/plan-bilgi-view.tsx` | `FluidSegmentedControl` ile **Aylık `990 TL / ay`** vs **Yıllık `9.900 TL / yıl`** (**2 ay ücretsiz**, aylık karşılığı `825 TL` — "10 ay fiyatına 12 ay" klişesi yasak). Tek tam paket, tüm özellikler (Özel Alan Adı/CNAME dahil) birebir eşit; 7 günlük kartlı ücretsiz deneme tek ve sakin bir not olarak belirtilir. |
| `apps/web/modules/legal/privacy-view.tsx`, `tos-view.tsx`, `MarketingFooter.tsx` | `62ch` okuma kolonu, `.type-title-1` / `.type-title-3` / `.type-body` editoryal hiyerarşi, `.surface-card` içinde doğrulanmış iletişim künyesi (`0552 119 19 87`, `destek@rondevu.org`, WhatsApp); sahte adres veya şirket unvanı yok. |

---

### 20.3 Yüzey Grubu 2 — Herkese Açık Randevu, Ekip & Müşteri Yorum Sayfaları (Faz 3 Reçetesi)

| Dosya / Bileşen | Zirve Tasarım Reçetesi (Somut Uygulama) |
| :--- | :--- |
| `apps/web/modules/bookings/components/Booker.tsx`, `BookerStepper.tsx`, `AvailableTimes.tsx`, `EventMeta.tsx` | Kök `.brand-scope` izolasyonu (`--brand`, `--brand-ink`, `--brand-fg`). `Booker` içindeki `<LazyMotion strict>` korunur; tüm alt bileşenler `%100` `m.*` kullanır. Hizmet/saat kartları `.surface-interactive` + `.tnum` saat ızgarası; seçili saatte katı `--brand` dolgu + `selection` haptik. Masaüstünde sağ özet kartı `items-stretch` eşit boy + `.surface-elevated`; mobilde altta `.material-regular` yapışkan özet çubuğu (dokununca `FluidSheet`). |
| `apps/web/modules/team/views/team-public-booking-view.tsx` | İşletme ayarlı akış sırası (`Personel ↔ Hizmet → Zaman → Bilgiler`), "Fark etmez" seçeneği ilk sırada dingin kart olarak. Personel avatarları + süre/fiyat `.tnum` hizalı. Adım geçişleri yönle simetrik (`±x`, `SPRINGS.default`). |
| `apps/web/modules/users/views/users-public-view.tsx`, `users-type-public-view.tsx` | İşletme profil başlığı: kapak şeridinde kontrollü `--brand` tonu, net çalışma/konum/puan özeti, hizmet listesinde fiyat ve indirim (`displayPrice`) yüksek kontrastlı ama abartısız `.tnum` gösterimi. |
| `apps/web/modules/bookings/components/BookingSuccessCard.tsx`, `apps/web/app/reschedule/[uid]/page.tsx` | Onayda çizilen SVG halka (`m.circle` / `m.path`) + `success` haptik; takvime ekle ve WhatsApp/SMS bilgilendirme özeti net tek kartta. Ertelemede eski saat üstü çizili, yeni saat vurgulu karşılaştırmalı özet. |
| `apps/web/modules/reviews/ReviewsDrawer.tsx` | `FluidSheet` (`side="responsive"`) içinde ortalama puan `.type-kpi` + `.tnum`, yıldız dağılım çubukları ve yalın müşteri yorum kartları; kaydırılabilir alanda `.scroll-edge-mask-y`. |

---

### 20.4 Yüzey Grubu 3 — Bireysel & Ekip Onboarding, Kimlik & Faturalama (Faz 2 Reçetesi)

| Dosya / Bileşen | Zirve Tasarım Reçetesi (Somut Uygulama) |
| :--- | :--- |
| `apps/web/modules/onboarding/getting-started/onboarding-view.tsx`, `apps/web/modules/getting-started/[[...step]]/onboarding-view.tsx` | Odaklı tek kolon `.surface-elevated` kabuk (maks `32rem`–`38rem`), üstte ince kesintisiz ilerleme çizgisi (kaba numaralı adım kutuları yerine). İleri/geri adımlar simetrik `m.section` geçişi (`SPRINGS.default`). Tüm alanlarda anlık inline doğrulama. |
| `apps/web/modules/onboarding/team/team-onboarding-view.tsx`, `apps/web/modules/onboarding/components/AccountSwitchWizard.tsx`, `OnboardingCard.tsx` | Bireysel ↔ Ekip modu seçiminde net 2'li `.surface-interactive` kart (ikon + tek cümle fark, pazarlama jargonu yok). Personel ekleme/slug önizlemesi `.tnum` ve anlık uygunluk geri bildirimi. Tüm `motion.*` → `m.*`. |
| `apps/web/modules/auth/components/AuthShell.tsx`, `login-view.tsx`, `forgot-password-view.tsx`, `verify-view.tsx`, `apps/web/modules/signup-view.tsx` | Koyu-öncelikli dingin tuval ortasında hairline rim'li `.surface-elevated` kart, üstte yalın `rOndevu` wordmark. Demo sahiplenme (`/auth/forgot-password`) akışında sakin bağlam notu. 6 haneli OTP girişinde otomatik odak + doğrulama anında `m.circle`/`m.path` onay halkası + haptik. |
| `apps/web/modules/billing/billing-success-view.tsx`, `apps/web/modules/upgrade/upgrade-view.tsx` | `990 TL / ay` ve `9.900 TL / yıl` tek gerçek fiyat özeti, 7 gün ücretsiz deneme açıklaması, başarıda sade onay halkası (`m.*`) ve doğrudan panele dönüş CTA'sı. |

---

### 20.5 Yüzey Grubu 4 — Yönetim Paneli (Faz 2 Reçetesi)

> **Değişmez Panel Kuralı:** Panelin tamamı rafine monokromdur. Renk yalnızca durum noktalarında (onaylı, bekliyor, iptal/hata) ve yıkıcı eylemde kontrollü kullanılır; işletme marka rengi panele asla sızmaz.

| Modül / Dosya | Zirve Tasarım Reçetesi (Somut Uygulama) |
| :--- | :--- |
| **Shell & Navigasyon:** `apps/web/modules/shell/{Shell,SideBar,TopNav,Kbar}.tsx`, `components/{PublicPagePill,WorkspaceSwitcher,Wordmark}.tsx` | `SideBar`: `.material-thick` yapısal cam, üstte ortalı `rOndevu` wordmark (daraltınca kutusuz `r`), aktif öğede specular rim'li `m.span` (`layoutId`) hap. `TopNav`: `ScrollEdge` + `.material-regular` (sert `border-b` yok), `⌘K` `CommandPalette` tetikleyicisi, tek tıkla herkese açık sayfa bağlantısı (`PublicPagePill`). `StageProvider` ana çalışma alanını sararak modal çekmecelerde `scale(0.972)` derinlik hissi verir. |
| **Bugün (`/bugun`):** `apps/web/modules/dashboard/views/home-view.tsx`, `components/{primitives,today-parts,no-scroll-timeline,team-day-schedule,manual-booking-sheet}.tsx` | Üstte 4'lü kompakt KPI şeridi (`.surface-card`, `.type-kpi`, `.tnum`, gereksiz ikon çerçevesi yok). Orta alanda `no-scroll-timeline` / `team-day-schedule` saat çizgisi + mevcut saat göstergesi; masaüstünde sağda **scrim'siz paralel detay paneli**, mobilde 1:1 sürüklenebilir `FluidSheet`. Yeni randevu `manual-booking-sheet` `FluidSheet` ile. Durum etiketleri doğal Türkçe (`Katılmadı`, `Onaylandı`, `Bekliyor`). |
| **Randevular (`/bookings/[status]`):** `apps/web/modules/bookings/views/{bookings-view,bookings-single-view}.tsx` | Üstte `FluidSegmentedControl` durum sekmeleri; satırlarda optik 3-katmanlı hiyerarşi (saat `.tnum` → müşteri + hizmet → durum noktası + `OriginPopover` satır menüsü). İptal/katılmadı aksiyonlarında onay penceresi yerine anında uygulama + Undo toast. |
| **Hizmetler (`/event-types`):** `apps/web/modules/event-types/views/event-types-listing-view.tsx`, `components/tabs/**` | Liste satırları `.surface-interactive` + anlık switch (Undo destekli) + süre/fiyat `.tnum` gösterimi. Detay sayfasında `FluidSegmentedControl` sekmeleri + sağda paralel canlı randevu kartı önizlemesi; `EventPriceTab` içindeki `motion.div` → `m.div`. |
| **Müşteriler (`/musteriler`):** `apps/web/modules/dashboard/views/customers-view.tsx` | Arama + filtre tek satırda; müşteri satırlarında toplam randevu, son ziyaret, **`Alacak`** (Veresiye yerine) ve **`Katılmadı`** sayacı `.tnum` ile hizalı. Satır tıklandığında sağdan/alttan açılan `FluidSheet` müşteri dosyası (geçmiş randevular, notlar, alacak hareketleri). |
| **Sadakat / İndirim / Yorum (`/indirim-yorum`):** `apps/web/modules/dashboard/views/incentives-reviews-view.tsx`, `components/{coupons-section,loyalty-restriction-tab}.tsx`, `apps/web/modules/reviews/FeedbackTabView.tsx` | Üstte 3'lü `FluidSegmentedControl` (`Kuponlar`, `Sadakat`, `Yorumlar` + okunmamış sayaç). Kupon ve sadakat kuralları yalın `.surface-card` bloklarında; `motion.div` → `m.div`. |
| **Kasa (`/kasa`):** `apps/web/modules/dashboard/views/cash-view.tsx`, `components/{cash-ledger-section,recurring-expenses-section}.tsx` | Gelir / Gider / Net / Alacak 4'lü `.type-kpi` + `.tnum` özeti; defter satırlarında net tutar hizalaması (`text-right tnum`), yeni işlem girişi `FluidSheet` içinde. |
| **İstatistik (`/istatistik`):** `apps/web/modules/dashboard/views/stats-view.tsx` | `FluidSegmentedControl` dönem seçici (`7 gün`, `30 gün`, `90 gün`, `12 ay`), monokrom yüksek kontrastlı alan/çubuk grafikleri (`--chart-1..5`), yoğunluk haritası ve tahmini ciro notu ("Hizmet fiyatlarından hesaplanır; tahsilat değildir"). `motion.*` → `m.*`. |
| **Ekip (`/ekip`):** `apps/web/modules/team/views/team-view.tsx` | Personel kartları + `FluidSheet` ile personel ekleme; personel × hizmet matrisinde `tactile` + haptikli hücre butonları; randevu sırası seçimi `FluidSegmentedControl` ile. |
| **Müsaitlik & Ayarlar:** `apps/web/modules/availability/**`, `apps/web/modules/settings/**` | Gün bazlı yaylı aç/kapa satırları, tarih istisnaları (`Ofis Dışı / İzinlerim`) için `FluidSheet`. Ayar sayfalarında URL senkronlu sekme, değişiklik olduğunda alttan `SPRINGS.reposition` ile beliren `.material-regular` yüzen `SaveBar`. |

---

### 20.6 Yüzey Grubu 5 — Mobil & Mikro-Etkileşim / Motion (Faz 2 & Faz 3 Ortak Reçetesi)

| Alan / Bileşen | Zirve Tasarım Reçetesi (Somut Uygulama) |
| :--- | :--- |
| **Mobil Alt Navigasyon:** `apps/web/modules/shell/useBottomNavItems.ts`, `navigation/Navigation.tsx` | `.material-regular` yüzen alt bar, üst specular kenar, `pb-[env(safe-area-inset-bottom)]`, her öğe `min-h-11 min-w-11` (`44px`), aktif öğede `m.span` gösterge + `selection` haptik. |
| **Mobil Çekmeceler & Popoverlar:** `packages/ui/components/fluid/{fluid-sheet,origin-popover,command-palette}.tsx`, `packages/coss-ui/src/components/{sheet,dialog,popover,menu}.tsx` | Alt çekmecelerde 1:1 `setPointerCapture` sürükleme, `projectMomentum(v, 0.998)`, `rubberband(..., 0.55)`, safe-area alt boşluğu, `.material-thick` + hairline rim ve kapatma `X` düğmesi `>=44px` dokunma alanı. |
| **Dokunsal Mikro-Etkileşimler:** `Button`, `TactileButton`, `FluidSegmentedControl`, `SegmentedControl`, `HorizontalTabItem`, `Tabs` | `pointerdown` anında `scale(0.97)` + `10px` hysteresis, `touch-action: manipulation`, ok ikonlarında hover yönelimi (`±2px`), tüm geçişlerde `SPRINGS.default` / `SPRINGS.snappy` (salt tıklamada `bounce = 0`). |
| **Erişilebilirlik Üçlüsü:** `apps/web/styles/globals.css`, `packages/coss-ui/src/styles/globals.css`, `packages/config/theme/tokens.css` | `prefers-reduced-motion: reduce` (160ms opaklık cross-fade, sıfır transform), `prefers-reduced-transparency: reduce` (tam opak yüzey + `backdrop-filter: none`), `prefers-contrast: more` (`1.5px solid var(--border-strong)` + `2px` odak halkası). |


---

## 21. YEK-342 Koyu Tema Yüzey Mimarisi — Saf Nötr Karbon Merdiveni & Geçiş Reçetesi

> **Karar Tarihi:** 2027-01-01 (`YEK-341` / `YEK-342`)
> **Hedef:** `#0d0e11` ve `oklch(... 260)` kaynaklı soğuk/soluk pastelimsi mavi-gri kart görünümünü tamamen tasfiye etmek; panel, eski/yeni tüm ayar sayfaları ve landing page'i tek, derin, yüksek zanaatlı bir **Saf Nötr Karbon (`C = 0`)** koyu yüzey merdiveninde birleştirmek.

### 21.1 Kök Neden Analizi (`#0d0e11` Nereden Geliyordu?)

1. **Matematiksel Kaynak:** Hem `packages/coss-ui/src/styles/globals.css` (`.dark`, satır 149) hem `packages/config/theme/tokens.css` (`.dark`, satır 425 & 466) içinde tanımlanan `--card: oklch(0.165 0.005 260)` ve `--rondevu-bg-muted: oklch(0.165 0.005 260)` değerleri sRGB uzayında **birebir `#0d0e11` (`rgb(13, 14, 17)`)** üretmektedir.
2. **Neden Soğuk/Pastelimsi Görünüyordu?**
   - **Mavi-slate sapma (`H = 260°`, `C = 0.005–0.006`):** Tüm koyu yüzeylerde `B > G > R` (`#040506` → `#0d0e11` → `#121417` → `#17181b` → `#1c1e21`) bulunması, düşük parlaklıkta insan gözünde tozlu/pastelimsi mavi-gri algısı yaratıyordu.
   - **Tersine dönmüş `--muted` hiyerarşisi:** Eski sistemde `--muted` (`oklch(0.21 0.005 260)` = `#17181b`), `--surface-elevated`'dan (`#131518`) daha açıktı; kart içindeki `bg-muted/20..40` kutucuklar ve opak kartlara yanlışlıkla basılan `shadow-[inset_0_1px_0_var(--glass-specular)]` (`15%` beyaz üst parlama) yüzeyi sütsü/soluk gösteriyordu.
3. **Eski vs Yeni Ayar Sayfaları & Landing Page Tutarsızlığı:**
   - **Eski ayar sayfaları** (`profile-view.tsx` ana gövde, `general-view.tsx`, `appearance-view.tsx`, `password-view.tsx`, `two-factor-auth-view.tsx`, `holidays-view.tsx`, `push-notifications-view.tsx`, `WhatsAppPreferences.tsx`, `OutOfOfficeEntriesList.tsx`, `plan-contact-view.tsx`, `sms-view.tsx`, `billing-view.tsx:323`): legacy `bg-default` (`--rondevu-bg` = `#040506`, zeminle aynı siyah) kullanıyordu.
   - **Bölünmüş kart hatası:** `packages/features/settings/appDir/SettingsHeader.tsx:48` üst başlığa `bg-card` (`#0d0e11`) verirken hemen altındaki gövde `bg-default` (`#040506`) veriyordu — aynı kart iki farklı tona bölünüyordu.
   - **Yeni ayar sayfaları & Dashboard kartları** (`billing-view.tsx` üst kartlar, `voice-confirmation-view.tsx`, `admin/billing-access-view.tsx`, `admin/WebhookDeliveryAdmin.tsx`, `profile-view.tsx:683`, `dashboard/*`): `surface-card` / `bg-card` (`#0d0e11`) kullanıyordu.
   - **Çelişkili ortak bileşenler:** `packages/ui/components/card/{Card,StepCard}.tsx` ve `Table.tsx` aynı elementte hem `surface-card` hem `bg-default` taşıyarak birbirini eziyordu; `FormCard.tsx` ve `PanelCard.tsx` ise `surface-card` üstüne `bg-muted/60` basıyordu.
   - **Landing Page (`apps/web/modules/home/`):** Geniş `#040506` (`bg-background`) nefes alanı ve `FeatureTour` içinde yarı saydam katmanlama kullandığı için dashboard'daki büyük opak `#0d0e11` blok etkisini üretmiyordu; yeni token merdiveniyle landing ve panel %100 aynı derin karbon dilinde birleşir.

### 21.2 Araştırılan Koyu Yüzey Alternatifleri & Final Seçim

| Alternatif | Zemin → Ray → Kart → Yükseltilmiş | Chroma / Hue | Değerlendirme |
| :--- | :--- | :--- | :--- |
| **A — Saf Nötr Karbon (Seçilen)** | `#080808` → `#0D0D0D` → `#121212` → `#191919` | `C = 0` (`R = G = B`) | **En uygun.** Sıfır mavi-pastel ve sıfır kahverengi sapma; OLED/IPS her ekranda derin, keskin ve mimari; her seviye arasında net `5–7` RGB tonaj adımı; herkese açık randevu sayfalarındaki her işletme `--brand` rengiyle nötr uyum; %100 monokrom panel kuralıyla tam örtüşme. |
| **B — Sıcak Opsidyen (Apple Pro / Studio)** | `#0A0908` → `#0F0E0E` → `#151413` → `#1C1B1A` | `H = 65°`, `C = 0.002–0.003` | Sıcak ve organik derinlik sunar; ancak herkese açık sayfalarda soğuk işletme `--brand` renkleriyle (klinik mavisi, zümrüt) hafif ton çatışması riski taşır ve bazı panellerde hafif sepya/kahve algılanabilir. |
| **C — Derin Mürekkep Karbon** | `#060606` → `#0C0C0C` → `#111111` → `#181818` | `C = 0` | Zemin çok derin; ancak düşük parlaklıklı IPS ekranlarda `#0C0C0C` ray ile `#111111` kart farkı fazla sıkışır. |

### 21.3 Kesin Koyu Tema Token Tablosu (`.dark` — Tek Doğruluk Kaynağı)

> **Kural:** `packages/config/theme/tokens.css` ve `packages/coss-ui/src/styles/globals.css` içindeki `.dark` blokları aşağıdaki değerlerle **birebir senkron** tutulur. Açık tema (`:root`) değerlerine dokunulmaz.

| Seviye / Rol | CSS Değişkeni | OKLCH | HEX | RGB | Kontrast (`--foreground` `#F4F4F4` / `--muted-foreground` `#A3A3A3`) |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **L0 — Zemin** | `--background`, `--surface-canvas`, `--rondevu-bg`, `--rondevu-bg-launch-dark` | `oklch(0.133 0 0)` | `#080808` | `8, 8, 8` | `18.21:1` (AAA) / `7.94:1` (AAA) |
| **L1 — Yapısal Ray** | `--sidebar`, `--surface-subtle` | `oklch(0.160 0 0)` | `#0D0D0D` | `13, 13, 13` | `17.67:1` (AAA) / `7.70:1` (AAA) |
| **L2 — Çalışma Kartı** | `--card`, `--code`, `--rondevu-bg-muted` | `oklch(0.182 0 0)` | `#121212` | `18, 18, 18` | `17.03:1` (AAA) / `7.43:1` (AAA) |
| **L2.5 — İç Kuyu / Muted** | `--muted`, `--rondevu-bg-subtle`, `--rondevu-bg-info`, `--rondevu-bg-success`, `--rondevu-bg-semantic-info-subtle`, `--rondevu-bg-semantic-success-subtle` | `oklch(0.200 0 0)` | `#161616` | `22, 22, 22` | `16.46:1` (AAA) / `7.18:1` (AAA) |
| **L3 — Popover** | `--popover` | `oklch(0.208 0 0)` | `#181818` | `24, 24, 24` | `16.14:1` (AAA) / `7.04:1` (AAA) |
| **L3 — Yükseltilmiş Yüzey** | `--surface-elevated` | `oklch(0.214 0 0)` | `#191919` | `25, 25, 25` | `15.99:1` (AAA) / `6.97:1` (AA+) |
| **Etkileşim — Secondary** | `--secondary`, `--code-highlight` | `oklch(0.228 0 0)` | `#1C1C1C` | `28, 28, 28` | `15.50:1` (AAA) / `6.76:1` (AA+) |
| **Etkileşim — Accent / Hover** | `--accent`, `--rondevu-bg-emphasis`, `--rondevu-bg-primary-muted`, `--rondevu-bg-brand-muted`, `--rondevu-brand-muted`, `--rondevu-bg-attention`, `--rondevu-bg-semantic-attention-subtle` | `oklch(0.252 0 0)` | `#222222` | `34, 34, 34` | `14.54:1` (AAA) / `6.34:1` (AA) |
| **Cam — Kalın** | `--glass-thick-bg` | `oklch(0.155 0 0 / 88%)` | `#0C0C0C` @ 88% | `12, 12, 12` | Sidebar / Dialog / Sheet |
| **Cam — Düzenli** | `--glass-regular-bg` | `oklch(0.175 0 0 / 82%)` | `#101010` @ 82% | `16, 16, 16` | TopNav / SiteNav / SaveBar |
| **Cam — İnce** | `--glass-thin-bg` | `oklch(0.210 0 0 / 86%)` | `#181818` @ 86% | `24, 24, 24` | Popover / DropdownMenu |
| **Kenarlık & Rim** | `--hairline` / `--border` / `--input` / `--border-strong` / `--surface-rim` / `--surface-rim-strong` / `--glass-specular` | `oklch(1 0 0 / 6%)` / `8%` / `12%` / `22%` / `6%` / `10%` / `12%` | — | — | Opak kartlarda yalnızca `--surface-rim` (`6%`) |
| **Metin Hiyerarşisi** | `--foreground` / `--rondevu-text` / `--muted-foreground` / `--rondevu-text-muted` | `oklch(0.968 0 0)` / `oklch(0.885 0 0)` / `oklch(0.715 0 0)` / `oklch(0.635 0 0)` | `#F4F4F4` / `#D9D9D9` / `#A3A3A3` / `#8A8A8A` | — | Tüm yüzeylerde `--rondevu-text-muted` >= `5.09:1` (WCAG AA) |
| **Birincil & Grafik** | `--primary` / `--primary-foreground` / `--chart-1..5` | `oklch(0.955 0 0)` / `oklch(0.133 0 0)` / `0.92, 0.72, 0.56, 0.42, 0.30` (`C=0`) | `#F0F0F0` / `#080808` | — | `%100` akromatik nötr |

### 21.4 Eski & Yeni Tüm Ayar Sayfaları + Dashboard Birleştirme Kuralları (`Mimar` Reçetesi)

1. **Tek Token Kaynağı Senkronizasyonu:**
   - `packages/config/theme/tokens.css` (`.dark` bloğu, satır 422–558) ve `packages/coss-ui/src/styles/globals.css` (`.dark` bloğu, satır 146–213) içindeki tüm `oklch(... 260)` koyu yüzey, metin, grafik ve cam değişkenleri §21.3 tablosuna geçirilir.
   - `packages/config/theme/tokens.css` ve `packages/coss-ui/src/styles/globals.css` arasındaki `--glass-thick-bg` farkı (`0.145` vs `0.132`) tek değerde (`oklch(0.155 0 0 / 88%)`) eşitlenir.
2. **Ayar Sayfalarının Tek Yüzey Standardında Birleştirilmesi (`bg-default` → `bg-card` / `surface-card`):**
   - `packages/features/settings/appDir/SettingsHeader.tsx:48`: `borderInShellHeader` başlığı `bg-card` (`#121212`) + `border-[var(--hairline)]` kalır; altındaki gövdelerle tam renk bütünlüğü sağlanır.
   - **Eski ayar gövdeleri (`bg-default` taşıyanlar → `bg-card` ve `border-[var(--hairline)]`):**
     - `apps/web/modules/settings/my-account/profile-view.tsx` (satır 355, 376, 718 — üstteki satır 683 kartından `shadow-[inset_0_1px_0_var(--glass-specular)]` kaldırılıp `surface-card` kullanılır)
     - `apps/web/modules/settings/my-account/general-view.tsx` (satır 213, 268, 406, 420, 434, 438)
     - `apps/web/modules/settings/my-account/appearance-view.tsx` (satır 337, 351)
     - `apps/web/modules/settings/my-account/holidays-view.tsx` (satır 234, 252, 276)
     - `apps/web/modules/settings/my-account/push-notifications-view.tsx` (satır 17)
     - `apps/web/modules/settings/my-account/WhatsAppPreferences.tsx` (satır 66)
     - `apps/web/modules/settings/my-account/billing-view.tsx` (satır 323 — üstteki `surface-card` kartlarla tek tona birleştirilir)
     - `apps/web/modules/settings/security/password-view.tsx` (satır 37, 153, 176, 244, 248)
     - `apps/web/modules/settings/security/two-factor-auth-view.tsx` (satır 58)
     - `apps/web/modules/settings/outOfOffice/OutOfOfficeEntriesList.tsx` (satır 84)
     - `apps/web/modules/settings/admin/plan-contact-view.tsx` (kart kabukları)
     - `apps/web/modules/settings/admin/sms-view.tsx` (satır 155, 325, 415, 482)
   - **Yeni ayar sayfaları (`voice-confirmation-view.tsx`, `admin/billing-access-view.tsx`, `admin/WebhookDeliveryAdmin.tsx`, `admin/voice-confirmation-view.tsx`):** Token güncellemesiyle otomatik `#121212` Saf Nötr Karbon olur; `voice-confirmation-view.tsx:177` üzerindeki `shadow-[inset_0_1px_0_var(--glass-specular)]` kaldırılıp `.surface-card` standardına çekilir.
3. **Ortak Kart Bileşenlerindeki Çift-Sınıf Çakışmasının Temizlenmesi:**
   - `packages/ui/components/card/Card.tsx:158`, `packages/ui/components/card/StepCard.tsx:3`, `packages/ui/components/table/Table.tsx:45`: `surface-card` yanındaki ezici `bg-default` kaldırılır (yalnızca `surface-card`).
   - `packages/ui/components/card/FormCard.tsx:122` ve `packages/ui/components/card/PanelCard.tsx:51`: `surface-card` yanındaki `bg-muted/60` kaldırılır (yüzeyin sütsü açılmasını önler).
4. **Dashboard Kartları & Hardcoded Hex Kalıntılarının Temizlenmesi:**
   - Opak kartlarda `--glass-specular` yasağı: `apps/web/modules/dashboard/views/stats-view.tsx` (satır 669, 671), `apps/web/modules/event-types/components/EventTypeLayout.tsx` (satır 285), `apps/web/modules/settings/my-account/profile-view.tsx` (satır 683), `apps/web/modules/settings/my-account/voice-confirmation-view.tsx` (satır 177) → `shadow-[inset_0_1px_0_var(--glass-specular)]` yerine `surface-card` (`--surface-rim` `6%`).
   - Hardcoded koyu hex kalıntıları (`dark:bg-[#F4F4F2] dark:text-[#121214]` ve `dark:bg-[#141414]`): `home-view.tsx:660`, `cash-view.tsx:838`, `team-day-schedule.tsx:112`, `no-scroll-timeline.tsx:429,646`, `StaffTimelineGrid.tsx:436`, `StaffMobileAgenda.tsx:273,293`, `cash-ledger-section.tsx:468`, `voice-confirmation-view.tsx:293,318`, `staff-permissions-editor.tsx:230` → doğrudan `bg-foreground text-background` / `bg-background` semantik tokenlarına bırakılır.
5. **Landing Page 1:1 Parite Doğrulaması:**
   - `apps/web/modules/home/components/{FeatureTour,Pricing,Sections,MarketingHeader}.tsx` zaten `bg-background`, `surface-card`, `surface-elevated` ve `bg-card` tükettiği için §21.3 token güncellemesi landing page ile paneli otomatik olarak aynı `#080808 → #0D0D0D → #121212 → #191919` Saf Nötr Karbon merdiveninde hizalar.
