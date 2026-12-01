export type Locale = "tr" | "en";

export interface Translations {
  nav: {
    login: string;
    dashboard: string;
  };
  pricing: {
    monthly: {
      name: string;
      price: string;
      period: string;
      trial: string;
    };
    yearly: {
      name: string;
      price: string;
      period: string;
      trial: string;
    };
  };
}

export const homeTranslations: Record<Locale, Translations> = {
  tr: {
    nav: {
      login: "Giriş Yap",
      dashboard: "Panele Git",
    },
    pricing: {
      monthly: {
        name: "Aylık Plan",
        price: "990 ₺",
        period: "/ ay",
        trial: "İlk 7 gün ücretsiz, sonra 990 ₺/ay",
      },
      yearly: {
        name: "Yıllık Plan",
        price: "9.900 ₺",
        period: "/ yıl",
        trial: "İlk 7 gün ücretsiz, sonra 9.900 ₺/yıl",
      },
    },
  },
  en: {
    nav: {
      login: "Sign In",
      dashboard: "Go to Dashboard",
    },
    pricing: {
      monthly: {
        name: "Monthly Plan",
        price: "990 ₺",
        period: "/ mo",
        trial: "First 7 days free, then 990 ₺/mo",
      },
      yearly: {
        name: "Yearly Plan",
        price: "9.900 ₺",
        period: "/ yr",
        trial: "First 7 days free, then 9.900 ₺/yr",
      },
    },
  },
};
