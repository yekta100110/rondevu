export type Locale = "tr" | "en";

export interface PlanPeriodPrice {
  price: string;
  period: string;
  trial: string;
  monthlyEquivalent?: string;
}

export interface PlanTierPricing {
  name: string;
  badge: string;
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
        badge: "7 gün ücretsiz deneme",
        description: "Bireysel uzmanlar ve ekipler için tek, eksiksiz abonelik.",
        monthly: {
          price: "₺990",
          period: "/ ay",
          trial:
            "Kartlı 7 günlük deneme sonunda aylık dönem başlar. İstediğiniz zaman tek tıkla iptal edebilirsiniz.",
        },
        yearly: {
          price: "₺9.900",
          period: "/ yıl",
          monthlyEquivalent: "(ayda ₺825 · 2 ay ücretsiz)",
          trial:
            "Kartlı 7 günlük deneme sonunda yıllık dönem başlar. İstediğiniz zaman tek tıkla iptal edebilirsiniz.",
        },
      },
    },
  },
  en: {
    nav: {
      login: "Sign In",
      dashboard: "Go to Dashboard",
    },
    pricing: {
      full: {
        name: "rOndevu Full Plan",
        badge: "7-day free trial",
        description: "One complete subscription for solo professionals and teams alike.",
        monthly: {
          price: "₺990",
          period: "/ mo",
          trial: "Your monthly plan starts after the 7-day card trial. Cancel anytime in one click.",
        },
        yearly: {
          price: "₺9,900",
          period: "/ yr",
          monthlyEquivalent: "(₺825/mo · 2 months free)",
          trial: "Your yearly plan starts after the 7-day card trial. Cancel anytime in one click.",
        },
      },
    },
  },
};
