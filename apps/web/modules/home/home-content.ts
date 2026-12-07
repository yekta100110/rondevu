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

export interface FeatureCardCopy {
  title: string;
  description: string;
}

export interface FeatureTour {
  title: string;
  subtitle: string;
  cards: {
    calendarSync: FeatureCardCopy;
    reminders: FeatureCardCopy;
    teamRoster: FeatureCardCopy;
    approvalRules: FeatureCardCopy;
    groupRecurring: FeatureCardCopy;
    phoneOtp: FeatureCardCopy;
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
    includedTitle: string;
    included: string[];
    cta: string;
    founderCta: string;
    contactPrefix: string;
    contactOr: string;
    detailLink: string;
    planNote: string;
  };
  faq: { title: string; items: { q: string; a: string }[] };
  cta: { title: string; body: string; button: string; secondary: string };
}

export const homeContent: Record<Locale, HomeContent> = {
  tr: {
    nav: {
      product: "Ürün",
      how: "Nasıl çalışır",
      pricing: "Fiyat",
      faq: "Sık sorulanlar",
      theme: "Temayı değiştir",
    },
    hero: {
      title: "Randevularınız SMS doğrulamayla dolsun, çakışmasın.",
      subtitle:
        "Müsait saatlerinizi tek bağlantıyla paylaşın. Müşteriniz uygulama indirmeden saatini seçsin; onay ve hatırlatma SMS ve e-postayla gitsin.",
      primary: "7 gün ücretsiz dene",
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
        {
          id: "a1",
          start: 540,
          end: 570,
          client: "Elif Karaca",
          service: "Cilt bakımı",
          status: "done",
          note: "Hassas cilt. Bir sonraki bakım üç hafta sonra.",
        },
        {
          id: "a2",
          start: 630,
          end: 675,
          client: "Mert Aydın",
          service: "İlk muayene",
          status: "done",
          note: "Bir önceki seansı SMS'teki linkten kendisi erteledi.",
        },
        {
          id: "b1",
          start: 720,
          end: 780,
          client: "Öğle arası",
          service: "",
          status: "confirmed",
          note: "",
          block: true,
        },
        {
          id: "a3",
          start: 870,
          end: 915,
          client: "Zeynep Arslan",
          service: "Saç boyama",
          status: "confirmed",
          note: "Yeni müşteri. Numarasını SMS koduyla doğruladı.",
        },
        {
          id: "a4",
          start: 960,
          end: 1020,
          client: "Burak Şahin",
          service: "Diyet görüşmesi",
          status: "pending",
          note: "Saati onaylamanız bekleniyor.",
        },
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
      title: "Randevu yönetiminiz için gereken her şey, tek yerde.",
      subtitle: "Karmaşık kurumsal menüler olmadan, işletmenizin her gün gerçekten kullandığı araçlar.",
      cards: {
        calendarSync: {
          title: "Takvim eşitleme",
          description:
            "Google, Apple ve Outlook takviminizdeki dolu saatler rOndevu sayfanızda kendiliğinden kapanır.",
        },
        reminders: {
          title: "SMS ve e-posta hatırlatma",
          description:
            "Onay, erteleme ve yaklaşan saat bildirimleri müşterinize zamanında gider; gelmeyen randevular azalır.",
        },
        teamRoster: {
          title: "Ekip ve uzman takvimi",
          description:
            "Birden fazla uzmanı tek sayfada toplayın. Müşteriniz dilediği kişiyi ya da en erken uygun saati seçsin.",
        },
        approvalRules: {
          title: "Onaylı randevu ve tampon süreler",
          description:
            "İstediğiniz hizmetleri onayınıza bağlayın; seanslar arasına tampon süre, günlük sınır ve izin günü ekleyin.",
        },
        groupRecurring: {
          title: "Grup ve tekrarlanan randevular",
          description:
            "Kontenjanlı grup seansı açın ya da düzenli danışanlarınız için tek seferde tekrarlanan randevu serisi oluşturun.",
        },
        phoneOtp: {
          title: "Telefon doğrulamalı randevu",
          description:
            "E-posta istemeden, 6 haneli SMS koduyla hatalı ve sahte rezervasyonları daha oluşmadan önleyin.",
        },
      },
    },
    how: {
      title: "Bağlantıdan hatırlatmaya, siz uğraşmadan.",
      waiting: "bekliyor",
      steps: [
        {
          title: "Saatlerinizi belirleyin",
          body: "Çalışma günlerinizi, randevu sürelerini ve araları girin.",
          meta: "Pzt–Cmt · 09:00–19:00",
        },
        {
          title: "Bağlantınızı paylaşın",
          body: "Instagram profilinize, sitenize ya da mesajlarınıza ekleyin.",
          meta: "rondevu.org/salonunuz",
        },
        {
          title: "Müşteri saatini seçer",
          body: "Yalnız gerçekten boş saatler görünür. Numara SMS koduyla doğrulanır.",
          meta: "14:30 · 45 dk",
        },
        {
          title: "Mesajlar kendiliğinden gider",
          body: "Onay ve hatırlatma SMS ve e-postayla gönderilir.",
          meta: "12:30 · gönderildi",
        },
      ],
    },
    pricing: {
      title: "Tek paket, komisyonsuz.",
      subtitle: "7 gün ücretsiz deneyin. Aylık ve yıllık planda tüm özellikler açık; yıllıkta 2 ay ücretsiz.",
      monthlyLabel: "Aylık",
      yearlyLabel: "Yıllık",
      yearlyNote: "2 ay ücretsiz",
      includedTitle: "Her iki planda eksiksiz dahil",
      included: [
        "Sınırsız randevu, hizmet türü ve danışan",
        "Otomatik SMS ve e-posta onay + hatırlatma",
        "Google, Apple ve Outlook takvim eşitleme",
        "Ekip takvimi ve uzman seçimi",
        "Onaylı randevu, tampon süre ve günlük sınır kuralları",
        "Grup ve tekrarlanan randevular, 6 haneli SMS doğrulama",
        "İstatistik ve yoğunluk haritası",
        "Randevu başı komisyon veya gizli kesinti yok",
      ],
      cta: "7 günlük denemeyi başlat",
      founderCta: "Kurucuyla görüş",
      contactPrefix: "Sorularınız için doğrudan ulaşın:",
      contactOr: "veya",
      detailLink: "Fiyat sayfası",
      planNote:
        "İlk 7 gün ücretsiz. Kart bilgisi gerekir; deneme bitmeden çıkarsanız ücret alınmaz, sonrasında dilediğiniz an iptal edebilirsiniz.",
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
          q: "Bireysel ve ekip kullanımı arasında fiyat farkı var mı?",
          a: "Hayır. Tek paketle hem bireysel hem ekip olarak çalışabilirsiniz (aylık ₺990 veya yıllık ₺9.900). Hesap türünüzü kurulumda seçer, dilediğiniz zaman Ayarlar'dan değiştirebilirsiniz.",
        },
        {
          q: "Verilerim nasıl işleniyor?",
          a: "Ayrıntılar gizlilik politikası ve kullanım koşullarında yer alır. Sorularınız için destek hattımıza yazabilirsiniz.",
        },
      ],
    },
    cta: {
      title: "İlk randevunuz bugün gelsin.",
      body: "7 gün ücretsiz deneyin, dilediğiniz an tek tıkla iptal edin.",
      button: "Hemen başla",
      secondary: "Fiyatları gör",
    },
  },
  en: {
    nav: { product: "Product", how: "How it works", pricing: "Pricing", faq: "FAQ", theme: "Toggle theme" },
    hero: {
      title: "Fill your calendar with verified bookings, zero conflicts.",
      subtitle:
        "Share your open hours with one link. Clients pick a slot without installing an app, and confirmations plus reminders go out by SMS and email.",
      primary: "Start 7-day free trial",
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
        {
          id: "a1",
          start: 540,
          end: 570,
          client: "Elif Karaca",
          service: "Facial care",
          status: "done",
          note: "Sensitive skin. Next treatment in three weeks.",
        },
        {
          id: "a2",
          start: 630,
          end: 675,
          client: "Mert Aydın",
          service: "First consultation",
          status: "done",
          note: "Moved the previous session himself from the SMS link.",
        },
        {
          id: "b1",
          start: 720,
          end: 780,
          client: "Lunch break",
          service: "",
          status: "confirmed",
          note: "",
          block: true,
        },
        {
          id: "a3",
          start: 870,
          end: 915,
          client: "Zeynep Arslan",
          service: "Hair coloring",
          status: "confirmed",
          note: "New client. Verified the number with an SMS code.",
        },
        {
          id: "a4",
          start: 960,
          end: 1020,
          client: "Burak Şahin",
          service: "Diet session",
          status: "pending",
          note: "Waiting for you to approve the time.",
        },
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
      title: "Everything your booking flow needs, in one place.",
      subtitle: "No bloated enterprise menus, just the tools local businesses rely on every day.",
      cards: {
        calendarSync: {
          title: "Calendar sync",
          description:
            "Busy slots in your Google, Apple, and Outlook calendars close automatically on your rOndevu page.",
        },
        reminders: {
          title: "SMS and email reminders",
          description:
            "Confirmations, reschedules, and upcoming reminders reach clients on time, cutting no-shows.",
        },
        teamRoster: {
          title: "Team and specialist calendars",
          description:
            "Bring multiple specialists onto one booking page. Clients pick who they prefer or the earliest open slot.",
        },
        approvalRules: {
          title: "Booking approval and buffer rules",
          description:
            "Require manual approval when needed, and set buffers between sessions, daily limits, and time off.",
        },
        groupRecurring: {
          title: "Group and recurring bookings",
          description:
            "Open capacity-limited group sessions or let regular clients book a recurring series in one step.",
        },
        phoneOtp: {
          title: "Phone-verified bookings",
          description:
            "No email required. Stop fake or mistyped bookings before they land with a 6-digit SMS code.",
        },
      },
    },
    how: {
      title: "From link to reminder, without lifting a finger.",
      waiting: "waiting",
      steps: [
        {
          title: "Set your hours",
          body: "Enter your working days, appointment lengths and breaks.",
          meta: "Mon–Sat · 09:00–19:00",
        },
        {
          title: "Share your link",
          body: "Add it to your Instagram profile, your site or your messages.",
          meta: "rondevu.org/your-salon",
        },
        {
          title: "Clients pick a time",
          body: "Only truly free slots show. The number is verified with an SMS code.",
          meta: "14:30 · 45 min",
        },
        {
          title: "Messages go out on their own",
          body: "Confirmations and reminders are sent by SMS and email.",
          meta: "12:30 · sent",
        },
      ],
    },
    pricing: {
      title: "One plan, zero commissions.",
      subtitle:
        "Try free for 7 days. Monthly and yearly plans include every feature; yearly gives you 2 months free.",
      monthlyLabel: "Monthly",
      yearlyLabel: "Yearly",
      yearlyNote: "2 months free",
      includedTitle: "Included in both plans",
      included: [
        "Unlimited bookings, services, and clients",
        "Automatic SMS and email confirmations + reminders",
        "Google, Apple, and Outlook calendar sync",
        "Team calendar and specialist selection",
        "Manual approval, buffer times, and daily limits",
        "Group and recurring bookings, 6-digit SMS verification",
        "Analytics and occupancy overview",
        "Zero per-booking commissions or hidden fees",
      ],
      cta: "Start 7-day free trial",
      founderCta: "Talk to the founder",
      contactPrefix: "Reach us directly with questions:",
      contactOr: "or",
      detailLink: "Pricing page",
      planNote:
        "First 7 days free. A card is required; cancel before the trial ends to pay nothing, or cancel anytime after.",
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
          q: "Is there a price difference between individual and team use?",
          a: "No. One plan covers both solo and team workflows (₺990/mo or ₺9,900/yr). You pick your account type during setup and can switch anytime in Settings.",
        },
        {
          q: "How is my data handled?",
          a: "Details are in the privacy policy and terms of use. You can write to our support line with any question.",
        },
      ],
    },
    cta: {
      title: "Let your first booking come in today.",
      body: "Try it free for 7 days. Cancel anytime in one click.",
      button: "Get started",
      secondary: "See pricing",
    },
  },
};
