import type { Locale } from "./i18n/home-translations";

export interface FeatureCardCopy {
  badge?: string;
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
    customerCrm: FeatureCardCopy;
    loyalty: FeatureCardCopy;
    coupons: FeatureCardCopy;
    financeLedger: FeatureCardCopy;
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
      product: "Özellikler",
      how: "Nasıl çalışır",
      pricing: "Fiyat",
      faq: "Sık sorulanlar",
      theme: "Temayı değiştir",
    },
    hero: {
      title: "Telefon ve mesaj trafiğini azaltın, randevularınız düzenli aksın.",
      subtitle:
        "Müşteriniz bağlantınızdan boş saati seçer; hatırlatma zamanında gider, tüm takviminiz tek ekranda toplanır.",
      primary: "Hemen Başla",
      secondary: "Nasıl çalışır",
    },
    features: {
      title: "Kağıt defter, Excel ve dağınık mesajlar yerine tek düzen.",
      subtitle:
        "Randevuyu almaktan müşteriyi elde tutmaya ve günlük kasayı kapatmaya kadar her adım birbirine bağlı.",
      cards: {
        calendarSync: {
          title: "Takvim eşitleme",
          description:
            "Google, Apple ve Outlook takviminizdeki dolu saatler rOndevu sayfanızda kendiliğinden kapanır.",
        },
        reminders: {
          title: "Otomatik hatırlatma mesajları",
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
        customerCrm: {
          badge: "Yeni · Müşteri Geçmişi",
          title: "Tek kartta müşteri geçmişi",
          description:
            "Her müşterinin geçmiş randevularını, tercihlerini, özel notlarını ve gelmeme sayısını tek ekranda görün; her görüşmeye eksiksiz hazırlanın.",
        },
        loyalty: {
          badge: "Yeni · Müşteri Tutma",
          title: "Hizmete özel sadakat programı",
          description:
            "Düzenli gelen müşterilerinizi seçtiğiniz hizmetlerde yüzde veya TL indirimiyle ödüllendirin. Her gelişte otomatik işleyen puanlarla tek seferlik ziyaretçileri sürekli müşteriye dönüştürün.",
        },
        coupons: {
          badge: "Yeni · Kampanya",
          title: "Esnek indirim kuponları",
          description:
            "Boş kalan saatleri doldurmak veya sezon kampanyaları açmak için özel kupon kodları oluşturun. Müşteriniz randevu alırken kodu girsin, indirim tutarı hesaba doğrudan yansısın.",
        },
        financeLedger: {
          badge: "Yeni · Kasa & Finans",
          title: "Kasa, gider ve net kâr takibi",
          description:
            "Günlük kasa girişlerini, kira ve malzeme gibi sabit giderleri ve bekleyen alacakları aynı yerden izleyin. Ay sonunda yalnız ciroyu değil, elinizde kalan net kârı görün.",
        },
        groupRecurring: {
          title: "Grup ve tekrarlanan randevular",
          description:
            "Kontenjanlı grup seansı açın ya da düzenli danışanlarınız için tek seferde tekrarlanan randevu serisi oluşturun.",
        },
        phoneOtp: {
          title: "Sahte randevuya karşı tek adımlı onay",
          description:
            "E-posta istemeden, tek kullanımlık SMS koduyla yanlış numaraları ve boş yere tutulan saatleri baştan eler.",
        },
      },
    },
    how: {
      title: "Bağlantı paylaşımından hatırlatmaya kadar her adım düzenli.",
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
      subtitle: "Aylık ve yıllık planda tüm özellikler açık; yıllıkta 2 ay ücretsiz.",
      monthlyLabel: "Aylık",
      yearlyLabel: "Yıllık",
      yearlyNote: "2 ay ücretsiz",
      includedTitle: "Her iki planda eksiksiz dahil",
      included: [
        "Sınırsız randevu, hizmet türü ve danışan",
        "Otomatik SMS ve e-posta onay + hatırlatma",
        "Google, Apple ve Outlook takvim eşitleme",
        "Ekip takvimi ve uzman seçimi",
        "Müşteri geçmişi (CRM), sadakat programı ve indirim kuponları",
        "Günlük kasa, sabit gider ve net kâr takibi",
        "Onaylı randevu, tampon süre ve günlük sınır kuralları",
        "Grup ve tekrarlanan randevular, 6 haneli SMS doğrulama",
        "İstatistik ve yoğunluk haritası",
        "Randevu başı komisyon veya gizli kesinti yok",
      ],
      cta: "Planı Seç",
      founderCta: "Satış ve destekle görüşün",
      contactPrefix: "Sorularınız için bize ulaşın:",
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
          q: "SMS doğrulama ve hatırlatmalar için ekstra ücret öder miyim?",
          a: "Hayır. Randevu onayı, hatırlatma ve 6 haneli telefon doğrulama mesajları paket ücretinize dahildir; mesaj başı ek fatura çıkmaz.",
        },
        {
          q: "Mevcut takvimimi ve müşteri kayıtlarımı aktarabilir miyim?",
          a: "Evet. Google, Apple veya Outlook takviminizi birkaç tıkla bağlayıp dolu saatlerinizi anında çekebilirsiniz. Mevcut müşteri listeniz için de kurulum sırasında ekibimiz destek olur.",
        },
        {
          q: "Verilerim nasıl işleniyor?",
          a: "Ayrıntılar gizlilik politikası ve kullanım koşullarında yer alır. Sorularınız için destek hattımıza yazabilirsiniz.",
        },
      ],
    },
    cta: {
      title: "Telefon trafiğini bugün azaltın, ilk randevunuzu bağlantınızdan alın.",
      body: "Dakikalar içinde randevu sayfanızı açın, bağlantınızı paylaşın ve ilk randevunuzu alın.",
      button: "Hemen Başla",
      secondary: "Fiyatları gör",
    },
  },
  en: {
    nav: { product: "Features", how: "How it works", pricing: "Pricing", faq: "FAQ", theme: "Toggle theme" },
    hero: {
      title: "Cut the phone tag and messages. Keep your calendar running smoothly.",
      subtitle:
        "Clients pick an open slot from your link; reminders go out on time, and your entire calendar stays in one place.",
      primary: "Get Started",
      secondary: "How it works",
    },
    features: {
      title: "One clean system instead of paper notebooks, spreadsheets, and scattered DMs.",
      subtitle:
        "From taking the booking to keeping clients coming back and closing your daily register, every step connects.",
      cards: {
        calendarSync: {
          title: "Calendar sync",
          description:
            "Busy slots in your Google, Apple, and Outlook calendars close automatically on your rOndevu page.",
        },
        reminders: {
          title: "Automated reminders",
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
        customerCrm: {
          badge: "New · Client CRM",
          title: "Full client history in one card",
          description:
            "See every client's past appointments, preferences, notes, and no-show history in one place so every visit starts prepared.",
        },
        loyalty: {
          badge: "New · Retention",
          title: "Service-based loyalty program",
          description:
            "Reward repeat clients with percentage or fixed-amount discounts on the services you choose. Automatic perks on every visit turn one-time guests into regulars.",
        },
        coupons: {
          badge: "New · Promotions",
          title: "Flexible promo & discount codes",
          description:
            "Create custom promo codes to fill quiet hours or launch seasonal offers. Clients enter the code while booking and see the discount applied right away.",
        },
        financeLedger: {
          badge: "New · Cash Flow",
          title: "Register, expenses, and net profit",
          description:
            "Track daily register intake, fixed costs like rent and supplies, and pending balances in one place. See your real net profit at the end of the month, not just your top-line revenue.",
        },
        groupRecurring: {
          title: "Group and recurring bookings",
          description:
            "Open capacity-limited group sessions or let regular clients book a recurring series in one step.",
        },
        phoneOtp: {
          title: "One-step protection against fake bookings",
          description:
            "No email needed. A quick SMS code filters out wrong numbers and bogus holds before they hit your calendar.",
        },
      },
    },
    how: {
      title: "From sharing your link to sending reminders, every step stays organized.",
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
      subtitle: "Monthly and yearly plans include every feature; yearly gives you 2 months free.",
      monthlyLabel: "Monthly",
      yearlyLabel: "Yearly",
      yearlyNote: "2 months free",
      includedTitle: "Included in both plans",
      included: [
        "Unlimited bookings, services, and clients",
        "Automatic SMS and email confirmations + reminders",
        "Google, Apple, and Outlook calendar sync",
        "Team calendar and specialist selection",
        "Client history (CRM), loyalty program, and discount coupons",
        "Daily cash register, fixed expenses, and net profit tracking",
        "Manual approval, buffer times, and daily limits",
        "Group and recurring bookings, 6-digit SMS verification",
        "Analytics and occupancy overview",
        "Zero per-booking commissions or hidden fees",
      ],
      cta: "Choose Plan",
      founderCta: "Talk to our team",
      contactPrefix: "Questions? Reach us at:",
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
          q: "Do I pay extra for SMS verification and reminders?",
          a: "No. Booking confirmations, reminders, and 6-digit phone verification messages are included in your plan—there are no per-message charges.",
        },
        {
          q: "Can I bring over my existing calendar and client list?",
          a: "Yes. Connect Google, Apple, or Outlook Calendar in a few clicks to sync busy times right away. Our team also helps you bring over your existing client records during setup.",
        },
        {
          q: "How is my data handled?",
          a: "Details are in the privacy policy and terms of use. You can write to our support line with any question.",
        },
      ],
    },
    cta: {
      title: "Cut phone traffic today and take your first booking through your link.",
      body: "Launch your booking page in minutes, share your link, and take your first appointment.",
      button: "Get Started",
      secondary: "See pricing",
    },
  },
};
