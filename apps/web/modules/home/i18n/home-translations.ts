export type Locale = "tr" | "en";

export interface PlanPeriodPrice {
  price: string;
  period: string;
  trial: string;
  savingsNote?: string;
}

export interface PlanTierPricing {
  name: string;
  description: string;
  monthly: PlanPeriodPrice;
  yearly: PlanPeriodPrice;
}

export interface Translations {
  nav: {
    login: string;
    dashboard: string;
  };
  pricing: {
    full: PlanTierPricing;
  };
}

export const homeTranslations: Record<Locale, Translations> = {
  tr: {
    nav: {
      login: "Giriş Yap",
      dashboard: "Panele Git",
    },
    pricing: {
      full: {
        name: "rOndevu Tam Paket",
        description: "Bireysel uzmanlar ve ekipler için tek, eksiksiz abonelik.",
        monthly: {
          price: "₺990",
          period: "/ ay",
          trial: "İlk 7 gün ücretsiz. Kart bilgisi gerekir; deneme bitmeden iptal ederseniz ücret alınmaz.",
        },
        yearly: {
          price: "₺9.900",
          period: "/ yıl",
          savingsNote: "Yıllık ödemede 2 ay ücretsiz",
          trial: "İlk 7 gün ücretsiz. Kart bilgisi gerekir; deneme bitmeden iptal ederseniz ücret alınmaz.",
        },
      },
    },
  },
  en: {
    nav: {
      login: "Sign In",
      dashboard: "Dashboard",
    },
    pricing: {
      full: {
        name: "rOndevu Full Plan",
        description: "One complete subscription for solo professionals and teams alike.",
        monthly: {
          price: "₺990",
          period: "/ mo",
          trial: "First 7 days free. A card is required; cancel before the trial ends and you pay nothing.",
        },
        yearly: {
          price: "₺9,900",
          period: "/ yr",
          savingsNote: "2 months free on yearly billing",
          trial: "First 7 days free. A card is required; cancel before the trial ends and you pay nothing.",
        },
      },
    },
  },
};
