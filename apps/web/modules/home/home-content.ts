import type { Locale } from "./i18n/home-translations";

export type StageBookingStatus = "completed" | "confirmed" | "pending";

export interface StageBooking {
  id: string;
  startMinute: number;
  durationMinutes: number;
  client: string;
  phone: string;
  service: string;
  price: number;
  status: StageBookingStatus;
  note: string;
  isNew?: boolean;
}

export interface StageService {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  priceLabel: string;
}

export interface ProductChapterCopy {
  id: string;
  title: string;
  body: string;
  points: string[];
}

export interface HomeContent {
  nav: {
    product: string;
    pricing: string;
    faq: string;
  };
  hero: {
    title: string;
    subtitle: string;
    primary: string;
    secondary: string;
  };
  stage: {
    mobileTabs: { client: string; panel: string };
    host: {
      name: string;
      initials: string;
      category: string;
      url: string;
      rating: string;
    };
    bookingCard: {
      serviceLabel: string;
      slotLabel: string;
      namePlaceholder: string;
      defaultName: string;
      phonePlaceholder: string;
      confirmCta: string;
      confirmedTitle: string;
      confirmedSub: string;
      resetCta: string;
      smsNote: string;
    };
    panel: {
      todayTitle: string;
      dateLabel: string;
      periodTabs: [string, string, string];
      addBooking: string;
      sidebarPrimary: string[];
      sidebarSecondary: string[];
      kpis: {
        bookings: string;
        pending: string;
        revenue: string;
        freeHours: string;
      };
      nowLabel: string;
      inspectorTitle: string;
      statusLabels: Record<StageBookingStatus, string>;
      actions: {
        confirm: string;
        confirmed: string;
        whatsapp: string;
        call: string;
        completed: string;
        noShow: string;
        addCredit: string;
      };
      liveToastPrefix: string;
      minutesShort: string;
      hoursShort: string;
    };
    services: StageService[];
    openSlots: number[];
    initialBookings: StageBooking[];
  };
  chapters: {
    team: ProductChapterCopy & {
      dateLabel: string;
      filterAll: string;
      filterPending: string;
      specialists: {
        name: string;
        role: string;
        slots: { time: string; client: string; service: string; status: StageBookingStatus }[];
      }[];
      remindCta: string;
      remindedLabel: string;
    };
    crmCash: ProductChapterCopy & {
      client: {
        name: string;
        phone: string;
        visitsLabel: string;
        visitsValue: string;
        noShowLabel: string;
        noShowValue: string;
        loyaltyLabel: string;
        loyaltyProgress: string;
        loyaltyReward: string;
        note: string;
      };
      cash: {
        incomeLabel: string;
        incomeValue: string;
        expenseLabel: string;
        expenseValue: string;
        netLabel: string;
        netValue: string;
        creditLabel: string;
        creditOpenValue: string;
        creditSettledValue: string;
        entryTitle: string;
        entryClient: string;
        settleCta: string;
        settledLabel: string;
      };
    };
    publicBooking: ProductChapterCopy & {
      url: string;
      businessName: string;
      serviceName: string;
      slotLabel: string;
      otpLabel: string;
      otpVerified: string;
      calendarsTitle: string;
      calendars: { name: string; status: string }[];
      blockedNote: string;
    };
  };
  pricing: {
    title: string;
    subtitle: string;
    monthlyLabel: string;
    yearlyLabel: string;
    includedTitle: string;
    included: string[];
    cta: string;
    detailLink: string;
    contactPrefix: string;
    contactOr: string;
    planNote: string;
  };
  faq: {
    title: string;
    items: { q: string; a: string }[];
  };
  closing: {
    title: string;
    body: string;
    primary: string;
    whatsappCta: string;
  };
}

export const homeContent: Record<Locale, HomeContent> = {
  tr: {
    nav: {
      product: "Ürün",
      pricing: "Fiyat",
      faq: "Sorular",
    },
    hero: {
      title: "Randevunuzu bağlantınız alsın, gününüz tek ekranda aksın.",
      subtitle:
        "Klinik, kuaför, güzellik merkezi ve danışmanlık ofisleri için; telefon trafiğini bitiren, WhatsApp ve SMS hatırlatmalı, müşteri hafızası ve kasası içinde randevu sistemi.",
      primary: "Hemen Başla",
      secondary: "Canlı dene",
    },
    stage: {
      mobileTabs: {
        client: "Müşteri Gözünden",
        panel: "Senin Panelin",
      },
      host: {
        name: "Ayşe Demir Stüdyo",
        initials: "AD",
        category: "Güzellik & Bakım · Kadıköy",
        url: "rondevu.org/ayse-demir",
        rating: "4.9 · 38 yorum",
      },
      bookingCard: {
        serviceLabel: "Hizmet",
        slotLabel: "Bugün müsait saatler",
        namePlaceholder: "Adınız soyadınız",
        defaultName: "Selin Yılmaz",
        phonePlaceholder: "0532 418 22 10",
        confirmCta: "Randevuyu Onayla",
        confirmedTitle: "Randevunuz panele düştü",
        confirmedSub: "WhatsApp ve SMS onayı müşteriye iletildi.",
        resetCta: "Başka saat dene",
        smsNote: "6 haneli SMS koduyla doğrulanır",
      },
      panel: {
        todayTitle: "Bugün",
        dateLabel: "25 Aralık Cuma",
        periodTabs: ["Gün", "Hafta", "Ay"],
        addBooking: "Randevu",
        sidebarPrimary: ["Bugün", "Randevular", "Müşteriler", "Kasa"],
        sidebarSecondary: ["Hizmetler", "Çalışma Saatleri", "İndirim & Yorum", "İstatistik", "Ekip"],
        kpis: {
          bookings: "Randevu",
          pending: "Onay Bekleyen",
          revenue: "Tahmini Ciro",
          freeHours: "Boş Saat",
        },
        nowLabel: "Şimdi 11:15",
        inspectorTitle: "Randevu Detayı",
        statusLabels: {
          completed: "Tamamlandı",
          confirmed: "Onaylı",
          pending: "Onay Bekliyor",
        },
        actions: {
          confirm: "Onayla",
          confirmed: "Onaylandı",
          whatsapp: "WhatsApp",
          call: "Ara",
          completed: "Tamamlandı",
          noShow: "Katılmadı",
          addCredit: "Alacak Ekle",
        },
        liveToastPrefix: "WhatsApp & SMS onayı gönderildi",
        minutesShort: "dk",
        hoursShort: "sa",
      },
      services: [
        { id: "cilt", name: "Cilt Bakımı", durationMinutes: 45, price: 900, priceLabel: "₺900" },
        { id: "kas", name: "Kaş & Kirpik", durationMinutes: 30, price: 450, priceLabel: "₺450" },
        { id: "sac", name: "Saç Şekillendirme", durationMinutes: 60, price: 750, priceLabel: "₺750" },
      ],
      openSlots: [690, 810, 930, 1020], // 11:30, 13:30, 15:30, 17:00
      initialBookings: [
        {
          id: "b-1",
          startMinute: 570, // 09:30
          durationMinutes: 45,
          client: "Elif Karaca",
          phone: "0533 214 88 12",
          service: "Cilt Bakımı",
          price: 900,
          status: "completed",
          note: "Hassas cilt. 4. ziyareti, sonraki randevuda %15 sadakat indirimi açılıyor.",
        },
        {
          id: "b-2",
          startMinute: 630, // 10:30
          durationMinutes: 45,
          client: "Mert Aydın",
          phone: "0542 619 30 45",
          service: "Saç Şekillendirme",
          price: 750,
          status: "confirmed",
          note: "SMS bağlantısından saatini kendisi 10:30'a aldı.",
        },
        {
          id: "b-3",
          startMinute: 870, // 14:30
          durationMinutes: 45,
          client: "Zeynep Arslan",
          phone: "0535 901 44 18",
          service: "Cilt Bakımı",
          price: 900,
          status: "pending",
          note: "Yeni müşteri. Telefon numarası 6 haneli SMS koduyla doğrulandı.",
        },
      ],
    },
    chapters: {
      team: {
        id: "gunluk-akis",
        title: "Tek ekranda günlük akış ve ekip programı.",
        body: "İster tek başınıza çalışın ister 6 kişilik bir salon yönetin. Onay bekleyen randevular, uzman sütunları ve boş saatler tek çizelgede durur; tek dokunuşla WhatsApp hatırlatması çıkar.",
        points: [
          "Boş saate tıklayıp telefonla gelen müşteriyi 4 saniyede ekleyin",
          "Ekip modunda uzman sütunları ve “Fark etmez — en erken uzman” dağıtımı",
          "Onay, erteleme ve yaklaşan randevu için otomatik WhatsApp ve SMS bildirimi",
        ],
        dateLabel: "25 Aralık Cuma · 3 uzman",
        filterAll: "Tümü",
        filterPending: "Onay Bekleyen (1)",
        specialists: [
          {
            name: "Ayşe Demir",
            role: "Cilt & Bakım",
            slots: [
              { time: "10:00", client: "Elif Karaca", service: "Cilt Bakımı", status: "completed" },
              { time: "14:30", client: "Zeynep Arslan", service: "Cilt Bakımı", status: "pending" },
            ],
          },
          {
            name: "Kerem Kaya",
            role: "Saç Tasarım",
            slots: [
              { time: "11:00", client: "Mert Aydın", service: "Kesim & Fön", status: "confirmed" },
              { time: "15:00", client: "Burak Şahin", service: "Sakal & Bakım", status: "confirmed" },
            ],
          },
          {
            name: "Derya Ak",
            role: "Kaş & Kirpik",
            slots: [
              { time: "12:00", client: "Seda Çelik", service: "Kaş Laminasyon", status: "confirmed" },
              { time: "16:30", client: "Nisa Öztürk", service: "Kirpik Lifting", status: "confirmed" },
            ],
          },
        ],
        remindCta: "WhatsApp Hatırlat",
        remindedLabel: "Hatırlatma gönderildi",
      },
      crmCash: {
        id: "musteri-kasa",
        title: "Müşteri hafızası, sadakat ve günlük kasa aynı yerde.",
        body: "Kağıt defterde kaybolan notlar, gelmeyen müşteriler ve açık alacaklar artık ayrı araçlarda değil. Her müşterinin ziyaret geçmişi, otomatik sadakat indirimi ve kasa hareketi birbirine bağlı çalışır.",
        points: [
          "Katılmadı sayısına göre otomatik kısıtlama kuralı",
          "Düzenli gelen müşteriye belirlediğiniz ziyarette otomatik indirim",
          "Gelir, sabit gider ve açık alacak takibi — tek tıkla tahsilat",
        ],
        client: {
          name: "Elif Karaca",
          phone: "0533 214 88 12",
          visitsLabel: "Ziyaret",
          visitsValue: "4",
          noShowLabel: "Katılmadı",
          noShowValue: "0",
          loyaltyLabel: "Sadakat",
          loyaltyProgress: "4 / 5 ziyaret",
          loyaltyReward: "Sonraki randevuda %15 indirim",
          note: "Hassas cilt. Ürün alerjisi yok, öğleden sonra saatlerini tercih ediyor.",
        },
        cash: {
          incomeLabel: "Gelir",
          incomeValue: "₺14.850",
          expenseLabel: "Gider",
          expenseValue: "₺3.200",
          netLabel: "Net Kasa",
          netValue: "₺11.650",
          creditLabel: "Açık Alacak",
          creditOpenValue: "₺900",
          creditSettledValue: "₺0",
          entryTitle: "Cilt Bakımı · Açık Alacak",
          entryClient: "Elif Karaca · 25 Ara",
          settleCta: "Tahsil Et",
          settledLabel: "Tahsil edildi",
        },
      },
      publicBooking: {
        id: "randevu-sayfasi",
        title: "Kendi sayfanız, 15 saniyede randevu.",
        body: "Instagram biyografinize veya WhatsApp profilinize tek bağlantı bırakın. Müşteriniz uygulama indirmeden hizmeti seçer, 6 haneli SMS koduyla numarasını doğrular ve randevusunu alır.",
        points: [
          "İşletmenizin kendi marka rengi ve özel alan adıyla açılan sayfa",
          "Google, Apple ve Outlook takviminizdeki dolu saatler kendiliğinden kapanır",
          "Sahte randevulara karşı tek kullanımlık 6 haneli SMS doğrulaması",
        ],
        url: "rondevu.org/ayse-demir",
        businessName: "Ayşe Demir Stüdyo",
        serviceName: "Cilt Bakımı · 45 dk · ₺900",
        slotLabel: "Bugün · 15:30",
        otpLabel: "SMS Doğrulama Kodu",
        otpVerified: "Numara doğrulandı · Randevu kesinleşti",
        calendarsTitle: "Takvim Eşitlemesi",
        calendars: [
          { name: "Google Takvim", status: "Bağlı" },
          { name: "Apple Calendar", status: "Bağlı" },
          { name: "Outlook", status: "Bağlı" },
        ],
        blockedNote: "13:00 – 14:00 arası takviminizde dolu olduğu için müşteriye kapalı.",
      },
    },
    pricing: {
      title: "Tek paket, komisyonsuz.",
      subtitle: "Aylık ve yıllık planda tüm özellikler birebir aynıdır; yıllık ödemede 2 ay ücretsiz.",
      monthlyLabel: "Aylık",
      yearlyLabel: "Yıllık",
      includedTitle: "Pakete eksiksiz dahil",
      included: [
        "Sınırsız randevu, hizmet türü ve müşteri kaydı",
        "Otomatik WhatsApp, SMS ve e-posta onay + hatırlatma",
        "Google, Apple ve Outlook takvim eşitleme",
        "Bireysel ve ekip takvimi, uzman seçimi",
        "Müşteri geçmişi, Katılmadı koruması ve sadakat programı",
        "Günlük kasa, sabit gider ve açık alacak takibi",
        "İndirim kuponları ve müşteri yorumları",
        "6 haneli SMS telefon doğrulaması",
        "Özel alan adı (CNAME) ve işletme marka rengi",
        "Randevu başı komisyon veya mesaj başı ek ücret yok",
      ],
      cta: "Hemen Başla",
      detailLink: "Detaylı fiyat sayfası",
      contactPrefix: "Doğrudan sorunuz mu var?",
      contactOr: "veya",
      planNote:
        "İlk 7 gün ücretsiz. Kart bilgisi gerekir; deneme bitmeden iptal ederseniz ücret alınmaz, sonrasında dilediğiniz an tek tıkla iptal edebilirsiniz.",
    },
    faq: {
      title: "Sık sorulan sorular",
      items: [
        {
          q: "Randevu başına komisyon veya SMS ücreti var mı?",
          a: "Hayır. Sabit paket ücreti (aylık ₺990 veya yıllık ₺9.900) dışında randevu başına komisyon ya da onay/hatırlatma SMS'i için ek fatura çıkmaz.",
        },
        {
          q: "WhatsApp ve SMS bildirimleri nasıl çalışıyor?",
          a: "Müşteriniz randevu aldığında 6 haneli SMS koduyla numarasını doğrular. Onay, erteleme ve yaklaşan saat hatırlatmaları otomatik olarak iletilir; müşteri uygulama indirmez.",
        },
        {
          q: "Mevcut Google, Apple veya Outlook takvimimle çalışır mı?",
          a: "Evet. Takviminizi bağladığınızda oradaki dolu saatler randevu sayfanızda kendiliğinden kapanır; çakışan randevu düşmez.",
        },
        {
          q: "Ekip veya personel eklemek ek ücret mi?",
          a: "Hayır. Bireysel ve ekip kullanımı tek pakete dahildir. Kurulumda seçebilir, işiniz büyüdüğünde Ayarlar'dan ekibe geçebilirsiniz.",
        },
        {
          q: "7 günlük ücretsiz deneme nasıl işler?",
          a: "Planı seçip hesabınızı açar ve kartınızı tanımlarsınız. İlk 7 gün hiç ücret alınmaz; deneme bitmeden iptal ederseniz ödeme yapmazsınız.",
        },
        {
          q: "İstediğim zaman iptal edebilir miyim?",
          a: "Evet. Abonelik ayarlarından tek tıkla iptal edebilirsiniz; taahhüt veya cayma bedeli yoktur.",
        },
      ],
    },
    closing: {
      title: "İlk randevunuzu bugün bağlantınızdan alın.",
      body: "Hizmetlerinizi ve saatlerinizi 60 saniyede girin; telefon trafiğini rOndevu'ya bırakın.",
      primary: "Hemen Başla",
      whatsappCta: "WhatsApp'tan sor",
    },
  },
  en: {
    nav: {
      product: "Product",
      pricing: "Pricing",
      faq: "FAQ",
    },
    hero: {
      title: "Let your link take the bookings. Run your day from one screen.",
      subtitle:
        "Built for clinics, salons, beauty studios, and consultants—online booking with SMS and WhatsApp reminders, client history, and daily cash flow in one place.",
      primary: "Get Started",
      secondary: "Try live demo",
    },
    stage: {
      mobileTabs: {
        client: "Client View",
        panel: "Your Panel",
      },
      host: {
        name: "Ayşe Demir Studio",
        initials: "AD",
        category: "Beauty & Skincare · Kadıköy",
        url: "rondevu.org/ayse-demir",
        rating: "4.9 · 38 reviews",
      },
      bookingCard: {
        serviceLabel: "Service",
        slotLabel: "Open times today",
        namePlaceholder: "Your full name",
        defaultName: "Selin Yılmaz",
        phonePlaceholder: "0532 418 22 10",
        confirmCta: "Confirm Booking",
        confirmedTitle: "Added to your panel",
        confirmedSub: "WhatsApp & SMS confirmation sent to the client.",
        resetCta: "Try another slot",
        smsNote: "Verified via 6-digit SMS code",
      },
      panel: {
        todayTitle: "Today",
        dateLabel: "Friday, Dec 25",
        periodTabs: ["Day", "Week", "Month"],
        addBooking: "Booking",
        sidebarPrimary: ["Today", "Bookings", "Clients", "Cash"],
        sidebarSecondary: ["Services", "Availability", "Perks & Reviews", "Stats", "Team"],
        kpis: {
          bookings: "Bookings",
          pending: "Pending",
          revenue: "Est. Revenue",
          freeHours: "Open Time",
        },
        nowLabel: "Now 11:15",
        inspectorTitle: "Booking Inspector",
        statusLabels: {
          completed: "Completed",
          confirmed: "Confirmed",
          pending: "Pending",
        },
        actions: {
          confirm: "Confirm",
          confirmed: "Confirmed",
          whatsapp: "WhatsApp",
          call: "Call",
          completed: "Completed",
          noShow: "No-show",
          addCredit: "Add Balance",
        },
        liveToastPrefix: "WhatsApp & SMS confirmation sent",
        minutesShort: "min",
        hoursShort: "h",
      },
      services: [
        { id: "cilt", name: "Facial Skincare", durationMinutes: 45, price: 900, priceLabel: "₺900" },
        { id: "kas", name: "Brow & Lash", durationMinutes: 30, price: 450, priceLabel: "₺450" },
        { id: "sac", name: "Hair Styling", durationMinutes: 60, price: 750, priceLabel: "₺750" },
      ],
      openSlots: [690, 810, 930, 1020],
      initialBookings: [
        {
          id: "b-1",
          startMinute: 570,
          durationMinutes: 45,
          client: "Elif Karaca",
          phone: "0533 214 88 12",
          service: "Facial Skincare",
          price: 900,
          status: "completed",
          note: "Sensitive skin. 4th visit—next booking unlocks 15% loyalty discount.",
        },
        {
          id: "b-2",
          startMinute: 630,
          durationMinutes: 45,
          client: "Mert Aydın",
          phone: "0542 619 30 45",
          service: "Hair Styling",
          price: 750,
          status: "confirmed",
          note: "Rescheduled to 10:30 directly via the SMS link.",
        },
        {
          id: "b-3",
          startMinute: 870,
          durationMinutes: 45,
          client: "Zeynep Arslan",
          phone: "0535 901 44 18",
          service: "Facial Skincare",
          price: 900,
          status: "pending",
          note: "New client. Phone verified with a 6-digit SMS code.",
        },
      ],
    },
    chapters: {
      team: {
        id: "gunluk-akis",
        title: "Your daily schedule and team roster on one screen.",
        body: "Whether you work solo or run a 6-person salon, pending approvals, specialist columns, and open slots sit on one clean timeline—with one-tap WhatsApp reminders.",
        points: [
          "Click any open slot on the timeline to log a phone booking in seconds",
          "Team columns with specialist choice or “Any specialist — earliest slot”",
          "Automatic WhatsApp and SMS confirmations, reschedules, and reminders",
        ],
        dateLabel: "Friday, Dec 25 · 3 specialists",
        filterAll: "All",
        filterPending: "Pending (1)",
        specialists: [
          {
            name: "Ayşe Demir",
            role: "Skincare",
            slots: [
              { time: "10:00", client: "Elif Karaca", service: "Facial Skincare", status: "completed" },
              { time: "14:30", client: "Zeynep Arslan", service: "Facial Skincare", status: "pending" },
            ],
          },
          {
            name: "Kerem Kaya",
            role: "Hair Design",
            slots: [
              { time: "11:00", client: "Mert Aydın", service: "Cut & Blow-dry", status: "confirmed" },
              { time: "15:00", client: "Burak Şahin", service: "Beard & Grooming", status: "confirmed" },
            ],
          },
          {
            name: "Derya Ak",
            role: "Brows & Lashes",
            slots: [
              { time: "12:00", client: "Seda Çelik", service: "Brow Lamination", status: "confirmed" },
              { time: "16:30", client: "Nisa Öztürk", service: "Lash Lifting", status: "confirmed" },
            ],
          },
        ],
        remindCta: "Send WhatsApp",
        remindedLabel: "Reminder sent",
      },
      crmCash: {
        id: "musteri-kasa",
        title: "Client history, loyalty, and daily cash in one place.",
        body: "No more scattered notebooks or separate spreadsheets. Every client's visit history, no-show protection, loyalty reward, and open balance stays connected to your daily register.",
        points: [
          "Automatic booking restriction rules for repeat no-shows",
          "Service-based loyalty discounts that apply automatically on repeat visits",
          "Income, fixed expenses, and open balance tracking with one-click settlement",
        ],
        client: {
          name: "Elif Karaca",
          phone: "0533 214 88 12",
          visitsLabel: "Visits",
          visitsValue: "4",
          noShowLabel: "No-shows",
          noShowValue: "0",
          loyaltyLabel: "Loyalty",
          loyaltyProgress: "4 / 5 visits",
          loyaltyReward: "15% off next appointment",
          note: "Sensitive skin. Prefers afternoon slots.",
        },
        cash: {
          incomeLabel: "Income",
          incomeValue: "₺14,850",
          expenseLabel: "Expenses",
          expenseValue: "₺3,200",
          netLabel: "Net Cash",
          netValue: "₺11,650",
          creditLabel: "Open Balance",
          creditOpenValue: "₺900",
          creditSettledValue: "₺0",
          entryTitle: "Facial Skincare · Open Balance",
          entryClient: "Elif Karaca · Dec 25",
          settleCta: "Settle",
          settledLabel: "Settled",
        },
      },
      publicBooking: {
        id: "randevu-sayfasi",
        title: "Your own page. Booked in 15 seconds.",
        body: "Drop one link into your Instagram bio or WhatsApp profile. Clients pick a service, verify their phone with a 6-digit SMS code, and book—no app download required.",
        points: [
          "Branded with your single accent color and optional custom domain (CNAME)",
          "Busy times in Google, Apple, and Outlook calendars close automatically",
          "One-time 6-digit SMS OTP keeps bogus holds off your schedule",
        ],
        url: "rondevu.org/ayse-demir",
        businessName: "Ayşe Demir Studio",
        serviceName: "Facial Skincare · 45 min · ₺900",
        slotLabel: "Today · 15:30",
        otpLabel: "SMS Verification Code",
        otpVerified: "Phone verified · Booking confirmed",
        calendarsTitle: "Calendar Sync",
        calendars: [
          { name: "Google Calendar", status: "Connected" },
          { name: "Apple Calendar", status: "Connected" },
          { name: "Outlook", status: "Connected" },
        ],
        blockedNote: "13:00 – 14:00 is automatically hidden because your calendar is busy.",
      },
    },
    pricing: {
      title: "One plan, zero commissions.",
      subtitle: "Monthly and yearly plans include every feature; yearly billing gives you 2 months free.",
      monthlyLabel: "Monthly",
      yearlyLabel: "Yearly",
      includedTitle: "Included in full",
      included: [
        "Unlimited bookings, services, and client records",
        "Automatic WhatsApp, SMS, and email confirmations + reminders",
        "Google, Apple, and Outlook calendar sync",
        "Solo and team calendars with specialist selection",
        "Client history, no-show protection, and loyalty rewards",
        "Daily cash register, fixed expenses, and open balances",
        "Discount coupons and verified client reviews",
        "6-digit SMS phone verification",
        "Custom domain (CNAME) and your business accent color",
        "Zero per-booking commissions or per-message charges",
      ],
      cta: "Get Started",
      detailLink: "Full pricing page",
      contactPrefix: "Have a question?",
      contactOr: "or",
      planNote:
        "First 7 days free. A card is required; cancel before the trial ends to pay nothing, or cancel anytime after in one click.",
    },
    faq: {
      title: "Frequently asked questions",
      items: [
        {
          q: "Are there any per-booking commissions or SMS fees?",
          a: "No. Beyond the flat plan (₺990/mo or ₺9,900/yr), there are zero per-booking commissions and no extra bills for confirmation or reminder SMS messages.",
        },
        {
          q: "How do WhatsApp and SMS notifications work?",
          a: "Clients verify their phone number with a 6-digit SMS code when booking. Confirmations, reschedules, and upcoming reminders go out automatically—no app needed.",
        },
        {
          q: "Does it sync with my existing Google, Apple, or Outlook calendar?",
          a: "Yes. Once connected, busy slots on your calendar close automatically on your booking page so double bookings never happen.",
        },
        {
          q: "Does adding team members cost extra?",
          a: "No. Both solo and team workflows are included in the single plan. You can pick your mode during setup or switch anytime in Settings.",
        },
        {
          q: "How does the 7-day free trial work?",
          a: "Choose your billing cycle, create your account, and add a card. You pay nothing for the first 7 days—cancel before it ends and you are never charged.",
        },
        {
          q: "Can I cancel anytime?",
          a: "Yes. You can cancel in one click from Billing Settings with no lock-in or cancellation fees.",
        },
      ],
    },
    closing: {
      title: "Take your first booking through your link today.",
      body: "Add your services and hours in 60 seconds, then leave the phone tag to rOndevu.",
      primary: "Get Started",
      whatsappCta: "Ask on WhatsApp",
    },
  },
};
