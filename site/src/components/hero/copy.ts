export const copy = {
  en: {
    nav: ["How it works", "For banks", "For insurers"],
    menu: "Menu",
    title: "When the field floods, the farmer gets paid.",
    text: "FloodShield adds flood cover to farm loans. When satellites see the field under water, the payout starts by itself.",
    demo: "See the demo",
    how: "How it works",
    dates: "Date",
    dry: "16 August",
    flood: "28 August",
    light: "Light mode",
    dark: "Dark mode",
    colour: "Colour mode",
    map: "Map of Feni stitched like a nakshi kantha quilt. Blue shows land under water on 28 August 2024.",
    plots: ["Karim's plot", "Plot 2", "Plot 3"],
    paid: "Payout started",
    notPaid: "Dry",
    credit:
      "Map © OpenStreetMap contributors. Flood: Copernicus Sentinel-1, Feni 2024, simple test. Heights, cloth and plots are examples.",
  },
  bn: {
    nav: ["কীভাবে কাজ করে", "ব্যাংকের জন্য", "বিমা কোম্পানির জন্য"],
    menu: "মেনু",
    title: "কৃষি জমি ডোবার ভয়, কৃষকের আর নয়",
    text: "ফ্লাডশিল্ড কৃষিঋণের সঙ্গে বন্যার সুরক্ষা যোগ করে। স্যাটেলাইটে মাঠ পানির নিচে দেখা গেলে টাকা দেওয়া নিজে থেকেই শুরু হয়।",
    demo: "ডেমো দেখুন",
    how: "কীভাবে কাজ করে",
    dates: "তারিখ",
    dry: "১৬ আগস্ট",
    flood: "২৮ আগস্ট",
    light: "লাইট মোড",
    dark: "ডার্ক মোড",
    colour: "রঙের মোড",
    map: "নকশি কাঁথার মতো সেলাই করা ফেনীর মানচিত্র। নীল অংশ ২৮ আগস্ট ২০২৪-এ পানির নিচে ছিল।",
    plots: ["করিমের জমি", "জমি ২", "জমি ৩"],
    paid: "টাকা দেওয়া শুরু",
    notPaid: "শুকনা",
    credit:
      "মানচিত্র © OpenStreetMap contributors. বন্যা: Copernicus Sentinel-1, ফেনী ২০২৪, সাধারণ পরীক্ষা। উচ্চতা, কাপড় ও জমি উদাহরণ।",
  },
} as const;

export type Lang = keyof typeof copy;