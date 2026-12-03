export type Locale = "tr" | "en";

export interface PlanPeriodPrice {
  price: string;
  period: string;
  trial: string;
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
    plus: PlanTierPricing;
    pro: PlanTierPricing;
  };
}

export const homeTranslations: Record<Locale, Translations> = {
  tr: {
    nav: {
      login: "Giriş Yap",
      dashboard: "Panele Git",
    },
    pricing: {
      plus: {
        name: "Plus",
        badge: "Bireysel",
        description: "Tek başına çalışan uzmanlar, danışmanlar ve bağımsız profesyoneller için.",
        monthly: {
          price: "990 ₺",
          period: "/ ay",
          trial: "İlk 7 gün ücretsiz, sonra 990 ₺/ay",
        },
        yearly: {
          price: "9.900 ₺",
          period: "/ yıl",
          trial: "İlk 7 gün ücretsiz, sonra 9.900 ₺/yıl",
        },
      },
      pro: {
        name: "Pro",
        badge: "Ekip / İşletme",
        description: "Birden fazla personelle çalışan salon, klinik ve ofisler için.",
        monthly: {
          price: "1.990 ₺",
          period: "/ ay",
          trial: "İlk 7 gün ücretsiz, sonra 1.990 ₺/ay",
        },
        yearly: {
          price: "19.900 ₺",
          period: "/ yıl",
          trial: "İlk 7 gün ücretsiz, sonra 19.900 ₺/yıl",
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
      plus: {
        name: "Plus",
        badge: "Individual",
        description: "For solo specialists, consultants and independent professionals.",
        monthly: {
          price: "990 ₺",
          period: "/ mo",
          trial: "First 7 days free, then 990 ₺/mo",
        },
        yearly: {
          price: "9.900 ₺",
          period: "/ yr",
          trial: "First 7 days free, then 9.900 ₺/yr",
        },
      },
      pro: {
        name: "Pro",
        badge: "Team / Business",
        description: "For salons, clinics and offices with multiple staff members.",
        monthly: {
          price: "1.990 ₺",
          period: "/ mo",
          trial: "First 7 days free, then 1.990 ₺/mo",
        },
        yearly: {
          price: "19.900 ₺",
          period: "/ yr",
          trial: "First 7 days free, then 19.900 ₺/yr",
        },
      },
    },
  },
};
