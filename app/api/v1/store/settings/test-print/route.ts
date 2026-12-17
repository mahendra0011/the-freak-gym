import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreSettings } from "@/lib/os/store/core";
import { todayIST } from "@/lib/os/membership";

/**
 * POST /api/v1/store/settings/test-print { format?: "thermal_58" | "thermal_80" | "a4" }
 * Returns a sample invoice payload the UI renders in the print preview.
 */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.settings");
  if ("response" in ctx) return ctx.response;
  let format: string | undefined;
  try {
    const body = (await req.json()) as { format?: string };
    format = body?.format;
  } catch {
    format = undefined;
  }
  try {
    const s = await getStoreSettings(ctx.gymId);
    const template = format === "a4" || format === "thermal_58" || format === "thermal_80" ? format : s.invoiceTemplate;
    return okJson({
      template,
      store: { name: s.name, address: s.address, phone: s.phone, gstin: s.gstin, logoUrl: s.logoUrl, footer: s.invoiceFooter, terms: s.invoiceTerms },
      invoice: {
        invoiceNo: `${s.prefixSale}-TEST-0001`,
        date: todayIST(),
        customerName: "Test Customer",
        customerPhone: "9999999999",
        items: [
          { name: "Whey Protein 1kg", qty: 1, price: 2499, gstPercent: 18, lineTotal: 2499 },
          { name: "Shaker Bottle", qty: 2, price: 299, gstPercent: 18, lineTotal: 598 },
        ],
        subtotal: 3097,
        discount: 0,
        tax: 0,
        roundOff: 0,
        total: 3097,
        paid: 3097,
        due: 0,
        paymentMode: "upi",
      },
      note: "Ye sample print hai - koi sale record nahi hua.",
    });
  } catch (e) {
    return storeApiError(e, "Test print payload ban nahi paya");
  }
}
