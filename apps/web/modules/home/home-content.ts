import type { Locale } from "./i18n/home-translations";

export type DemoAppointment = {
  id: string;
  start: number;
  end: number;
  client: string;
  service: string;
  status: "done" | "confirmed" | "pending";
  note: string;
  block?: boolean;
};

export interface FeatureChapter {
  title: string;
  body: string;
  points: string[];
}

export interface FeatureTour {
  title: string;
  subtitle: string;
  series: FeatureChapter & {
    ui: {
      tab: string;
      toggle: string;
      every: string;
      weeks: string;
      upTo: string;
      sessions: string;
      reminder: string;
      more: string;
      group: string;
      groupWhen: string;
      seatsLeft: string;
      seatsTotal: string;
    };
  };
  calendar: FeatureChapter & {
    ui: {
      source: string;
      privateEvent: string;
      day: string;
      busy: string;
      open: string;
      booked: string;
      bookedWho: string;
      location: string;
      linkAdded: string;
      written: string;
    };
  };
  control: FeatureChapter & {
    ui: {
      request: string;
      requestWho: string;
      pending: string;
      approve: string;
      decline: string;
      approved: string;
      declined: string;
      undo: string;
      rulesTitle: string;
      rules: { label: string; value: string }[];
    };
  };
  client: FeatureChapter & {
    ui: {
      phone: string;
      phoneValue: string;
      code: string;
      codeSent: string;
      verified: string;
      smsFrom: string;
      sms: string;
      bookingsTitle: string;
      noShow: string;
      report: string;
      rows: { client: string; time: string; noShows: number }[];
    };
  };
  page: FeatureChapter & {
    ui: {
      service: string;
      where: string;
      discount: string;
      until: string;
      duration: string;
      minutes: string;
      question: string;
      answer: string;
      embed: string;
    };
  };
  team: FeatureChapter & {
    ui: {
      step: string;
      any: string;
      anyHint: string;
      staff: { name: string; initials: string; role: string }[];
      assigned: string;
      when: string;
    };
  };
}

export interface HomeContent {
  nav: { product: string; how: string; pricing: string; faq: string; theme: string };
  hero: {
    title: string;
    subtitle: string;
    primary: string;
    secondary: string;
    ringIdle: string;
    ringTomorrow: string;
    ringFree: string;
    ringBooked: string;
  };
  preview: {
    url: string;
    caption: string;
    sidebar: { label: string; items: { label: string; badge?: string }[] }[];
    today: string;
    newBooking: string;
    stats: { label: string; sub: string }[];
    statFormats: { bookings: string; hours: string; minutes: string };
    timeline: string;
    status: Record<DemoAppointment["status"], string>;
    visit: string;
    time: string;
    duration: string;
    minutes: string;
    confirm: string;
    reschedule: string;
    appointments: DemoAppointment[];
    notifications: { title: string; body: string }[];
    now: string;
  };
  booking: {
    title: string;
    body: string;
    demoNote: string;
    host: { name: string; initials: string; role: string };
    steps: string[];
    services: { id: string; name: string; duration: number; where: string; price: string }[];
    minutes: string;
    next: string;
    back: string;
    pickDay: string;
    dayFull: string;
    nameLabel: string;
    phoneLabel: string;
    phoneHint: string;
    phoneError: string;
    confirm: string;
    doneTitle: string;
    doneBody: string;
    doneService: string;
    doneTime: string;
    doneWhere: string;
    again: string;
    change: string;
  };
  features: FeatureTour;
  how: { title: string; waiting: string; steps: { title: string; body: string; meta: string }[] };
  pricing: {
    title: string;
    subtitle: string;
    monthlyLabel: string;
    yearlyLabel: string;
    yearlyNote: string;
    included: string[];
    proIncluded: string[];
    cta: string;
    detailLink: string;
    planNote: string;
  };
  faq: { title: string; items: { q: string; a: string }[] };
  cta: { title: string; body: string; button: string; secondary: string };
}

export const homeContent: Record<Locale, HomeContent> = {
  tr: {
    nav: { product: "Ürün", how: "Nasıl çalışır", pricing: "Fiyat", faq: "Sık sorulanlar", theme: "Temayı değiştir" },
    hero: {
      title: "Günün her dakikası yerli yerinde.",
      subtitle:
        "Müsait saatlerinizi tek bağlantıyla paylaşın. Müşteriniz saatini seçer, onay ve hatırlatma SMS ve e-postayla gider.",
      primary: "Hemen başla",
      secondary: "Nasıl çalışır",
      ringIdle: "1440 dakika, tek halkada",
      ringTomorrow: "yarın",
      ringFree: "boş",
      ringBooked: "rezerve edildi",
    },
    preview: {
      url: "app.rondevu.org/bugun",
      caption: "Örnek ekran, kurgusal veriler",
      sidebar: [
        {
          label: "Çalışma alanı",
          items: [
            { label: "Bugün", badge: "5" },
            { label: "Randevular", badge: "23" },
            { label: "İstatistik" },
            { label: "Müşteriler" },
          ],
        },
        {
          label: "Kurulum",
          items: [{ label: "Hizmetler" }, { label: "Müsaitlik" }, { label: "Ekip" }],
        },
      ],
      today: "Bugün",
      newBooking: "Yeni randevu",
      stats: [
        { label: "Bugün", sub: "2'si tamamlandı" },
        { label: "Dolu süre", sub: "Günün yarısına yakın" },
        { label: "Haftalık doluluk", sub: "Geçen haftadan 9 puan yüksek" },
        { label: "SMS hatırlatma", sub: "Bu hafta gönderilen" },
      ],
      statFormats: { bookings: "randevu", hours: "sa", minutes: "dk" },
      timeline: "Zaman çizelgesi",
      status: { done: "Geldi", confirmed: "Onaylı", pending: "Onay bekliyor" },
      visit: "görüşme",
      time: "Saat",
      duration: "Süre",
      minutes: "dk",
      confirm: "Onayla",
      reschedule: "Yeniden planla",
      appointments: [
        { id: "a1", start: 540, end: 570, client: "Elif Karaca", service: "Cilt bakımı", status: "done", note: "Hassas cilt. Bir sonraki bakım üç hafta sonra." },
        { id: "a2", start: 630, end: 675, client: "Mert Aydın", service: "İlk muayene", status: "done", note: "Bir önceki seansı SMS'teki linkten kendisi erteledi." },
        { id: "b1", start: 720, end: 780, client: "Öğle arası", service: "", status: "confirmed", note: "", block: true },
        { id: "a3", start: 870, end: 915, client: "Zeynep Arslan", service: "Saç boyama", status: "confirmed", note: "Yeni müşteri. Numarasını SMS koduyla doğruladı." },
        { id: "a4", start: 960, end: 1020, client: "Burak Şahin", service: "Diyet görüşmesi", status: "pending", note: "Saati onaylamanız bekleniyor." },
      ],
      notifications: [
        { title: "Yeni randevu", body: "Zeynep Arslan · yarın 14:30" },
        { title: "Onay e-postası gitti", body: "Elif Karaca · bugün 09:00" },
        { title: "Hatırlatma gönderildi", body: "Burak Şahin · bugün 16:00" },
      ],
      now: "şimdi",
    },
    booking: {
      title: "Müşteriniz üç dokunuşta randevu alır.",
      body: "Hizmeti seçer, boş saate dokunur, adını ve numarasını yazar. Uygulama indirmez. Onay mesajı SMS ile gelir.",
      demoNote: "Bu bir örnek akış. Girdiğiniz bilgiler kaydedilmez.",
      host: { name: "Ayşe Demir", initials: "AD", role: "Güzellik merkezi · İstanbul" },
      steps: ["Hizmet", "Zaman", "Bilgiler"],
      services: [
        { id: "cilt", name: "Cilt bakımı", duration: 45, where: "Salonda", price: "₺900" },
        { id: "kas", name: "Kaş ve kirpik", duration: 30, where: "Salonda", price: "₺450" },
        { id: "danisma", name: "Ön görüşme", duration: 15, where: "Telefonda", price: "Ücretsiz" },
      ],
      minutes: "dk",
      next: "Devam",
      back: "Geri",
      pickDay: "Bir gün seçin",
      dayFull: "Bu gün dolu. Başka bir gün seçin.",
      nameLabel: "Ad soyad",
      phoneLabel: "Cep telefonu",
      phoneHint: "Onay ve hatırlatma bu numaraya gelir.",
      phoneError: "Geçerli bir numara yazın. Örnek: 0532 123 45 67",
      confirm: "Randevuyu onayla",
      doneTitle: "Randevunuz alındı",
      doneBody: "Onay mesajı SMS ile gönderildi.",
      doneService: "Hizmet",
      doneTime: "Zaman",
      doneWhere: "Yer",
      again: "Baştan dene",
      change: "Değiştir",
    },
    features: {
      title: "Randevuyla ilgili her şey, tek yerde.",
      subtitle: "Aşağıdaki ekranlar gerçek paneldeki ayarlardan alındı. Veriler kurgusal.",
      series: {
        title: "Haftalık danışan tek seferde, grup tek linkte.",
        body: "Her hafta gelen danışan tüm seriyi bir kerede alır. Grup seansında kaç yer kaldığı sayfada görünür.",
        points: [
          "Her 1 ya da 2 haftada bir, en fazla seçtiğiniz seans kadar",
          "Her seansa ayrı SMS hatırlatma",
          "Grup seansında yer sayısı ve kalan yer",
        ],
        ui: {
          tab: "Tekrar",
          toggle: "Yinelenen randevu",
          every: "Her",
          weeks: "haftada",
          upTo: "en fazla",
          sessions: "seans",
          reminder: "SMS",
          more: "seans daha",
          group: "Nefes atölyesi",
          groupWhen: "Cumartesi 11:00 · 90 dk",
          seatsLeft: "yer kaldı",
          seatsTotal: "8 kişilik",
        },
      },
      calendar: {
        title: "Özel takviminiz doluysa randevu o saate düşmez.",
        body: "Google, Apple, Outlook ya da CalDAV takviminizi bağlayın. Oradaki dolu saatler randevu sayfanızda kapanır, yeni randevu takviminize yazılır. Online seansın görüşme linki kendiliğinden eklenir.",
        points: [
          "Google, Apple (iCloud), Outlook, Office 365, CalDAV",
          "Aynı saate iki randevu verilmez",
          "rOndevu Video, Google Meet, Zoom ya da Teams linki",
        ],
        ui: {
          source: "Google Takvim",
          privateEvent: "Diş hekimi",
          day: "Perşembe",
          busy: "dolu",
          open: "boş",
          booked: "Yeni randevu",
          bookedWho: "Mert Aydın · 11:00",
          location: "rOndevu Video",
          linkAdded: "Görüşme linki eklendi",
          written: "Takviminize yazıldı",
        },
      },
      control: {
        title: "Takviminiz sizin kurallarınızla çalışır.",
        body: "Onaylı randevuda siz onaylamadan hiçbir saat kesinleşmez. Seans arası tampon, günlük sınır, tatil ve izin günleri de sizin elinizde.",
        points: [
          "Onaylı randevu: talebi onaylayın ya da reddedin",
          "Önce ve sonra tampon, günlük ve haftalık sınır, en az bildirim süresi",
          "Resmî tatiller, Ofis Dışı günleri ve tarihe özel saatler",
        ],
        ui: {
          request: "Randevu talebi",
          requestWho: "Can Öztürk · Perşembe 16:00",
          pending: "Onay bekliyor",
          approve: "Onayla",
          decline: "Reddet",
          approved: "Onaylandı",
          declined: "Reddedildi",
          undo: "Geri al",
          rulesTitle: "Sınırlar",
          rules: [
            { label: "Seans öncesi / sonrası", value: "10 dk / 10 dk" },
            { label: "Günlük en fazla", value: "6 randevu" },
            { label: "En az bildirim süresi", value: "2 saat" },
            { label: "Resmî tatiller", value: "Kapalı" },
            { label: "Ofis Dışı", value: "12–16 Şubat" },
          ],
        },
      },
      client: {
        title: "Danışan e-posta vermez, saatini kendisi değiştirir.",
        body: "Randevu telefon numarasıyla alınır ve SMS koduyla doğrulanmadan kesinleşmez. Ertelemek isteyen danışan SMS'teki linkten yeni saat seçer, size yazmaz. Gelmeyeni bir dokunuşla işaretlersiniz.",
        points: [
          "Telefonla randevu, e-posta zorunlu değil",
          "SMS kodu olmadan randevu kesinleşmez",
          "Danışan kendi saatini değiştirir, en az bildirim süresini siz belirlersiniz",
          "Gelmeyen danışan için Katılmadı işareti ve sayacı",
        ],
        ui: {
          phone: "Cep telefonu",
          phoneValue: "0532 123 45 67",
          code: "SMS kodu",
          codeSent: "Kod gönderildi",
          verified: "Numara doğrulandı, randevu kesinleşti",
          smsFrom: "rOndevu",
          sms: "Randevunuz 4 Aralik 14:30. Saati degistirmek icin: rondevu.org/r/k7m2",
          bookingsTitle: "Geçmiş randevular",
          noShow: "Katılmadı",
          report: "Rezervasyonu bildir",
          rows: [
            { client: "Zeynep Arslan", time: "2 Ara · 14:30", noShows: 0 },
            { client: "Burak Şahin", time: "28 Kas · 16:00", noShows: 2 },
          ],
        },
      },
      page: {
        title: "Sizin sayfanız, sizin fiyatınız, sizin sorularınız.",
        body: "Hizmetin fiyatını ve indirimini sayfada gösterin. Danışan süreyi seçer, randevudan önce sorularınızı yanıtlar. Sayfayı kendi sitenize de gömebilirsiniz.",
        points: [
          "Fiyat ve indirim gösterimi, isterseniz son gün tarihiyle",
          "Birden çok süre seçeneği ve randevu soru formu",
          "Marka rengi, gizli link ve sitenize gömme",
        ],
        ui: {
          service: "Cilt bakımı",
          where: "Salonda",
          discount: "%15 indirim",
          until: "son gün 30 Kasım",
          duration: "Süre",
          minutes: "dk",
          question: "Cildinizde hassasiyet var mı?",
          answer: "Kısaca yazın",
          embed: "Sitenize gömün",
        },
      },
      team: {
        title: "Ekipte danışan personeli seçer ya da “Fark etmez” der.",
        body: "Personel ekleyin, kimin hangi hizmeti verdiğini belirleyin. Danışan isterse kişiyi seçer. “Fark etmez” derse randevu o saatte uygun olan personele atanır.",
        points: [
          "Randevu sayfasında personel seçimi",
          "“Fark etmez” seçilince uygun personele otomatik atama",
          "Hizmet bazında personel eşleştirme",
        ],
        ui: {
          step: "Personel",
          any: "Fark etmez",
          anyHint: "O saatte uygun olan",
          staff: [
            { name: "Deniz Yılmaz", initials: "DY", role: "Cilt bakımı" },
            { name: "Ece Kaya", initials: "EK", role: "Kaş ve kirpik" },
            { name: "Selin Ak", initials: "SA", role: "Cilt bakımı" },
          ],
          assigned: "Atanan",
          when: "Perşembe 14:30",
        },
      },
    },
    how: {
      title: "Bağlantıdan hatırlatmaya, siz uğraşmadan.",
      waiting: "bekliyor",
      steps: [
        { title: "Saatlerinizi belirleyin", body: "Çalışma günlerinizi, randevu sürelerini ve araları girin.", meta: "Pzt–Cmt · 09:00–19:00" },
        { title: "Bağlantınızı paylaşın", body: "Instagram profilinize, sitenize ya da mesajlarınıza ekleyin.", meta: "rondevu.org/salonunuz" },
        { title: "Müşteri saatini seçer", body: "Yalnız gerçekten boş saatler görünür. Numara SMS koduyla doğrulanır.", meta: "14:30 · 45 dk" },
        { title: "Mesajlar kendiliğinden gider", body: "Onay ve hatırlatma SMS ve e-postayla gönderilir.", meta: "12:30 · gönderildi" },
      ],
    },
    pricing: {
      title: "İhtiyacınıza göre iki paket",
      subtitle: "Bireysel çalışma için Plus, ekip ve işletmeler için Pro. Yıllık ödemede 2 ay ücretsiz, iki pakette de ilk 7 gün ücretsiz.",
      monthlyLabel: "Aylık",
      yearlyLabel: "Yıllık",
      yearlyNote: "2 ay ücretsiz",
      included: [
        "Kişisel randevu sayfası ve müsaitlik yönetimi",
        "SMS ve e-posta hatırlatmaları",
        "SMS koduyla numara doğrulama",
        "Takvim eşitleme ve görüntülü görüşme",
      ],
      proIncluded: [
        "Plus paketindeki her şey",
        "Ekip sayfası ve personel seçimi",
        "Hesaplı ve hesapsız personel yönetimi",
        "Otomatik personel dağıtımı (Fark etmez)",
      ],
      cta: "Hemen başla",
      detailLink: "Fiyat sayfası",
      planNote: "7 gün ücretsiz deneyin. Kart bilgisi gerekir; deneme bitmeden iptal ederseniz ücret alınmaz, sonra da istediğiniz an iptal edebilirsiniz.",
    },
    faq: {
      title: "Sık sorulanlar",
      items: [
        {
          q: "Müşterim uygulama indirmek zorunda mı?",
          a: "Hayır. Randevu sayfası tarayıcıda açılır. Telefon numarasını SMS koduyla doğrulaması yeterli.",
        },
        {
          q: "Ücretsiz deneme nasıl işler?",
          a: "Planı seçip hesabınızı açarsınız, ardından kart bilgisini girersiniz. İlk 7 gün ücret alınmaz. Deneme bitmeden iptal ederseniz hiç ödeme yapmazsınız; iptal etmezseniz seçtiğiniz plan başlar.",
        },
        {
          q: "Kendi takvimimdeki dolu saatlere randevu düşer mi?",
          a: "Takviminizi bağladıysanız düşmez. Dolu saatler müşteriye açılmaz.",
        },
        {
          q: "Plus ve Pro arasındaki fark nedir?",
          a: "Plus, tek başına çalışan profesyoneller içindir (aylık 990 TL, yıllık 9.900 TL). Pro, ekip ve personel yönetimi gereken işletmeler içindir (aylık 1.990 TL, yıllık 19.900 TL). İkisinde de yıllık ödemede 2 ay ücretsizdir.",
        },
        {
          q: "Verilerim nasıl işleniyor?",
          a: "Ayrıntılar gizlilik politikası ve kullanım koşullarında yer alır. Sorularınız için destek hattımıza yazabilirsiniz.",
        },
      ],
    },
    cta: {
      title: "İlk randevunuz bugün gelsin.",
      body: "7 gün ücretsiz deneyin. Kart gerekir, istediğiniz an iptal edebilirsiniz.",
      button: "Hemen başla",
      secondary: "Fiyatları gör",
    },
  },
  en: {
    nav: { product: "Product", how: "How it works", pricing: "Pricing", faq: "FAQ", theme: "Toggle theme" },
    hero: {
      title: "Every minute of the day in its place.",
      subtitle:
        "Share your open hours with a single link. Clients pick their time, and confirmations and reminders go out by SMS and email.",
      primary: "Get started",
      secondary: "How it works",
      ringIdle: "1440 minutes, one ring",
      ringTomorrow: "tomorrow",
      ringFree: "open",
      ringBooked: "booked",
    },
    preview: {
      url: "app.rondevu.org/today",
      caption: "Sample screen, fictional data",
      sidebar: [
        {
          label: "Workspace",
          items: [
            { label: "Today", badge: "5" },
            { label: "Bookings", badge: "23" },
            { label: "Insights" },
            { label: "Clients" },
          ],
        },
        {
          label: "Setup",
          items: [{ label: "Services" }, { label: "Availability" }, { label: "Team" }],
        },
      ],
      today: "Today",
      newBooking: "New booking",
      stats: [
        { label: "Today", sub: "2 completed" },
        { label: "Booked time", sub: "Close to half the day" },
        { label: "Weekly occupancy", sub: "9 points above last week" },
        { label: "SMS reminders", sub: "Sent this week" },
      ],
      statFormats: { bookings: "bookings", hours: "h", minutes: "min" },
      timeline: "Timeline",
      status: { done: "Arrived", confirmed: "Confirmed", pending: "Awaiting approval" },
      visit: "visit",
      time: "Time",
      duration: "Length",
      minutes: "min",
      confirm: "Confirm",
      reschedule: "Reschedule",
      appointments: [
        { id: "a1", start: 540, end: 570, client: "Elif Karaca", service: "Facial care", status: "done", note: "Sensitive skin. Next treatment in three weeks." },
        { id: "a2", start: 630, end: 675, client: "Mert Aydın", service: "First consultation", status: "done", note: "Moved the previous session himself from the SMS link." },
        { id: "b1", start: 720, end: 780, client: "Lunch break", service: "", status: "confirmed", note: "", block: true },
        { id: "a3", start: 870, end: 915, client: "Zeynep Arslan", service: "Hair coloring", status: "confirmed", note: "New client. Verified the number with an SMS code." },
        { id: "a4", start: 960, end: 1020, client: "Burak Şahin", service: "Diet session", status: "pending", note: "Waiting for you to approve the time." },
      ],
      notifications: [
        { title: "New booking", body: "Zeynep Arslan · tomorrow 14:30" },
        { title: "Confirmation email sent", body: "Elif Karaca · today 09:00" },
        { title: "Reminder sent", body: "Burak Şahin · today 16:00" },
      ],
      now: "now",
    },
    booking: {
      title: "Clients book in three taps.",
      body: "They pick a service, tap a free slot and enter their name and number. No app to install. The confirmation arrives by SMS.",
      demoNote: "This is a sample flow. Nothing you enter is saved.",
      host: { name: "Ayşe Demir", initials: "AD", role: "Beauty center · Istanbul" },
      steps: ["Service", "Time", "Details"],
      services: [
        { id: "cilt", name: "Facial care", duration: 45, where: "At the salon", price: "₺900" },
        { id: "kas", name: "Brows and lashes", duration: 30, where: "At the salon", price: "₺450" },
        { id: "danisma", name: "Intro call", duration: 15, where: "By phone", price: "Free" },
      ],
      minutes: "min",
      next: "Continue",
      back: "Back",
      pickDay: "Pick a day",
      dayFull: "This day is full. Pick another one.",
      nameLabel: "Full name",
      phoneLabel: "Mobile number",
      phoneHint: "Confirmations and reminders go to this number.",
      phoneError: "Enter a valid number. Example: 0532 123 45 67",
      confirm: "Confirm booking",
      doneTitle: "You're booked",
      doneBody: "The confirmation was sent by SMS.",
      doneService: "Service",
      doneTime: "Time",
      doneWhere: "Place",
      again: "Start over",
      change: "Change",
    },
    features: {
      title: "Everything about bookings, in one place.",
      subtitle: "The screens below come from the real panel settings. The data is fictional.",
      series: {
        title: "Weekly clients book once, groups fill from one link.",
        body: "A client who comes every week books the whole series at once. For group sessions, the page shows how many seats are left.",
        points: [
          "Every 1 or 2 weeks, up to the number of sessions you set",
          "A separate SMS reminder for each session",
          "Seat count and seats left for group sessions",
        ],
        ui: {
          tab: "Recurring",
          toggle: "Recurring booking",
          every: "Every",
          weeks: "weeks",
          upTo: "up to",
          sessions: "sessions",
          reminder: "SMS",
          more: "more sessions",
          group: "Breathwork workshop",
          groupWhen: "Saturday 11:00 · 90 min",
          seatsLeft: "seats left",
          seatsTotal: "8 seats",
        },
      },
      calendar: {
        title: "Busy in your own calendar? Nobody can book that slot.",
        body: "Connect Google, Apple, Outlook or CalDAV. Busy times there close on your booking page, and new bookings are written back to your calendar. Online sessions get a meeting link on their own.",
        points: [
          "Google, Apple (iCloud), Outlook, Office 365, CalDAV",
          "No double bookings",
          "rOndevu Video, Google Meet, Zoom or Teams links",
        ],
        ui: {
          source: "Google Calendar",
          privateEvent: "Dentist",
          day: "Thursday",
          busy: "busy",
          open: "open",
          booked: "New booking",
          bookedWho: "Mert Aydın · 11:00",
          location: "rOndevu Video",
          linkAdded: "Meeting link added",
          written: "Added to your calendar",
        },
      },
      control: {
        title: "Your calendar runs on your rules.",
        body: "With approval required, no slot is final until you approve it. Buffers between sessions, daily limits, holidays and days off are yours to set too.",
        points: [
          "Approval required: approve or decline each request",
          "Buffers before and after, daily and weekly limits, minimum notice",
          "Public holidays, Out of Office days and date-specific hours",
        ],
        ui: {
          request: "Booking request",
          requestWho: "Can Öztürk · Thursday 16:00",
          pending: "Awaiting approval",
          approve: "Approve",
          decline: "Decline",
          approved: "Approved",
          declined: "Declined",
          undo: "Undo",
          rulesTitle: "Limits",
          rules: [
            { label: "Before / after session", value: "10 min / 10 min" },
            { label: "Daily maximum", value: "6 bookings" },
            { label: "Minimum notice", value: "2 hours" },
            { label: "Public holidays", value: "Closed" },
            { label: "Out of Office", value: "Feb 12–16" },
          ],
        },
      },
      client: {
        title: "Clients skip the email and move their own slot.",
        body: "Bookings are made with a phone number and are not final until the SMS code is verified. A client who needs to reschedule picks a new time from the SMS link instead of messaging you. Mark no-shows with one tap.",
        points: [
          "Book by phone, email is optional",
          "No booking is final without the SMS code",
          "Clients reschedule themselves, within the minimum notice you set",
          "A No-show mark with a running count",
        ],
        ui: {
          phone: "Mobile number",
          phoneValue: "0532 123 45 67",
          code: "SMS code",
          codeSent: "Code sent",
          verified: "Number verified, booking confirmed",
          smsFrom: "rOndevu",
          sms: "Your booking is on 4 Dec 14:30. To change the time: rondevu.org/r/k7m2",
          bookingsTitle: "Past bookings",
          noShow: "No-show",
          report: "Report booking",
          rows: [
            { client: "Zeynep Arslan", time: "2 Dec · 14:30", noShows: 0 },
            { client: "Burak Şahin", time: "28 Nov · 16:00", noShows: 2 },
          ],
        },
      },
      page: {
        title: "Your page, your prices, your questions.",
        body: "Show the price of each service and any discount on your page. Clients pick a length and answer your questions before the appointment. You can embed the page on your own site too.",
        points: [
          "Price and discount display, with an optional last day",
          "Several length options and a booking question form",
          "Brand color, private links and embedding on your site",
        ],
        ui: {
          service: "Facial care",
          where: "At the salon",
          discount: "15% off",
          until: "last day Nov 30",
          duration: "Length",
          minutes: "min",
          question: "Is your skin sensitive?",
          answer: "Write a short note",
          embed: "Embed on your site",
        },
      },
      team: {
        title: "With a team, clients pick a person or choose “Anyone”.",
        body: "Add staff and decide who offers which service. Clients can pick a person. If they choose “Anyone”, the booking goes to whoever is free at that time.",
        points: [
          "Staff selection on the booking page",
          "“Anyone” assigns a free staff member automatically",
          "Match staff to services",
        ],
        ui: {
          step: "Staff",
          any: "Anyone",
          anyHint: "Whoever is free then",
          staff: [
            { name: "Deniz Yılmaz", initials: "DY", role: "Facial care" },
            { name: "Ece Kaya", initials: "EK", role: "Brows and lashes" },
            { name: "Selin Ak", initials: "SA", role: "Facial care" },
          ],
          assigned: "Assigned",
          when: "Thursday 14:30",
        },
      },
    },
    how: {
      title: "From link to reminder, without lifting a finger.",
      waiting: "waiting",
      steps: [
        { title: "Set your hours", body: "Enter your working days, appointment lengths and breaks.", meta: "Mon–Sat · 09:00–19:00" },
        { title: "Share your link", body: "Add it to your Instagram profile, your site or your messages.", meta: "rondevu.org/your-salon" },
        { title: "Clients pick a time", body: "Only truly free slots show. The number is verified with an SMS code.", meta: "14:30 · 45 min" },
        { title: "Messages go out on their own", body: "Confirmations and reminders are sent by SMS and email.", meta: "12:30 · sent" },
      ],
    },
    pricing: {
      title: "Two plans, clear pricing",
      subtitle: "Plus for solo professionals, Pro for teams and businesses. Yearly billing gives 2 months free, and both start with 7 free days.",
      monthlyLabel: "Monthly",
      yearlyLabel: "Yearly",
      yearlyNote: "2 months free",
      included: [
        "Personal booking page and availability management",
        "SMS and email reminders",
        "Number verification by SMS",
        "Calendar sync and video meetings",
      ],
      proIncluded: [
        "Everything in Plus",
        "Team booking page and staff selection",
        "Managed and invited staff members",
        "Automatic round-robin staff assignment",
      ],
      cta: "Get started",
      detailLink: "Pricing page",
      planNote: "Try it free for 7 days. A card is required; cancel before the trial ends and you pay nothing, or cancel anytime after.",
    },
    faq: {
      title: "FAQ",
      items: [
        {
          q: "Do clients have to install an app?",
          a: "No. The booking page opens in the browser. Verifying the phone number with an SMS code is enough.",
        },
        {
          q: "How does the free trial work?",
          a: "Pick a plan, create your account and add a card. The first 7 days are free. Cancel before the trial ends and you are never charged; otherwise the plan you picked starts.",
        },
        {
          q: "Can a booking land on a slot that is busy in my calendar?",
          a: "Not once your calendar is connected. Busy slots are not offered to clients.",
        },
        {
          q: "What is the difference between Plus and Pro?",
          a: "Plus is built for solo professionals (990 TL/mo or 9,900 TL/yr). Pro adds team and staff management for businesses (1,990 TL/mo or 19,900 TL/yr). Yearly billing gives 2 months free on both.",
        },
        {
          q: "How is my data handled?",
          a: "Details are in the privacy policy and terms of use. You can write to our support line with any question.",
        },
      ],
    },
    cta: {
      title: "Let your first booking come in today.",
      body: "Try it free for 7 days. A card is required, cancel anytime.",
      button: "Get started",
      secondary: "See pricing",
    },
  },
};
