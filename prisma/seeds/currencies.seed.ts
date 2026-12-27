import type { PrismaClient } from "@/generated/prisma/client";

export interface CurrencySeedInput {
  code: string;
  name: string;
  symbol: string;
  minorUnits: number;
}

export const ISO_4217_CURRENCIES: readonly CurrencySeedInput[] = [
  { code: "BDT", name: "Bangladeshi Taka", symbol: "৳", minorUnits: 2 },
  { code: "USD", name: "US Dollar", symbol: "$", minorUnits: 2 },
  { code: "EUR", name: "Euro", symbol: "€", minorUnits: 2 },
  { code: "GBP", name: "British Pound Sterling", symbol: "£", minorUnits: 2 },
  { code: "INR", name: "Indian Rupee", symbol: "₹", minorUnits: 2 },
  { code: "PKR", name: "Pakistani Rupee", symbol: "₨", minorUnits: 2 },
  { code: "JPY", name: "Japanese Yen", symbol: "¥", minorUnits: 0 },
  { code: "CNY", name: "Chinese Yuan Renminbi", symbol: "¥", minorUnits: 2 },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$", minorUnits: 2 },
  { code: "MYR", name: "Malaysian Ringgit", symbol: "RM", minorUnits: 2 },
  { code: "THB", name: "Thai Baht", symbol: "฿", minorUnits: 2 },
  { code: "AED", name: "UAE Dirham", symbol: "د.إ", minorUnits: 2 },
  { code: "SAR", name: "Saudi Riyal", symbol: "﷼", minorUnits: 2 },
  { code: "QAR", name: "Qatari Riyal", symbol: "QR", minorUnits: 2 },
  { code: "KWD", name: "Kuwaiti Dinar", symbol: "KD", minorUnits: 3 },
  { code: "BHD", name: "Bahraini Dinar", symbol: "BD", minorUnits: 3 },
  { code: "OMR", name: "Omani Rial", symbol: "OMR", minorUnits: 3 },
  { code: "CAD", name: "Canadian Dollar", symbol: "C$", minorUnits: 2 },
  { code: "AUD", name: "Australian Dollar", symbol: "A$", minorUnits: 2 },
  { code: "CHF", name: "Swiss Franc", symbol: "CHF", minorUnits: 2 },
  { code: "KRW", name: "South Korean Won", symbol: "₩", minorUnits: 0 },
  { code: "HKD", name: "Hong Kong Dollar", symbol: "HK$", minorUnits: 2 },
  { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$", minorUnits: 2 },
  { code: "TRY", name: "Turkish Lira", symbol: "₺", minorUnits: 2 },
];

export async function seedCurrencies(prisma: PrismaClient): Promise<number> {
  let count = 0;
  for (const currency of ISO_4217_CURRENCIES) {
    await prisma.currency.upsert({
      where: { code: currency.code },
      update: {
        name: currency.name,
        symbol: currency.symbol,
        minorUnits: currency.minorUnits,
        isActive: true,
      },
      create: {
        code: currency.code,
        name: currency.name,
        symbol: currency.symbol,
        minorUnits: currency.minorUnits,
        isActive: true,
      },
    });
    count += 1;
  }
  return count;
}
