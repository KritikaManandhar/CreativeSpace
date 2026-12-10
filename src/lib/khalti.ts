/**
 * Server-side Khalti ePayment v2 (KPG-2) client for CreativeSpace Promotions.
 * Secret keys stay strictly on the server and must never be imported into client bundles.
 */

const DEFAULT_KHALTI_BASE_URL = "https://dev.khalti.com/api/v2";

function getKhaltiBaseUrl(): string {
  const configured = process.env.KHALTI_API_BASE_URL?.trim();
  return (configured || DEFAULT_KHALTI_BASE_URL).replace(/\/+$/, "");
}

function getKhaltiSecretKey(): string {
  const secretKey = process.env.KHALTI_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("KHALTI_SECRET_KEY is not configured on the server.");
  }
  return secretKey;
}

export function getKhaltiPublicKey(): string {
  return process.env.NEXT_PUBLIC_KHALTI_PUBLIC_KEY?.trim() || "";
}

export interface KhaltiInitiatePayload {
  returnUrl: string;
  websiteUrl: string;
  amountPaisa: number;
  purchaseOrderId: string;
  purchaseOrderName: string;
  customerInfo?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}

export interface KhaltiInitiateResult {
  pidx: string;
  payment_url: string;
  expires_at?: string;
  expires_in?: number;
  raw: Record<string, unknown>;
}

export interface KhaltiLookupResult {
  pidx: string;
  total_amount: number;
  status:
    | "Completed"
    | "Pending"
    | "Initiated"
    | "Refunded"
    | "Expired"
    | "User canceled"
    | "Partially Refunded"
    | string;
  transaction_id?: string | null;
  fee?: number;
  refunded?: boolean;
  raw: Record<string, unknown>;
}

export async function initiateKhaltiPayment(
  payload: KhaltiInitiatePayload
): Promise<KhaltiInitiateResult> {
  const secretKey = getKhaltiSecretKey();
  const baseUrl = getKhaltiBaseUrl();

  const customerInfo = payload.customerInfo
    ? {
        ...(payload.customerInfo.name ? { name: payload.customerInfo.name } : {}),
        ...(payload.customerInfo.email ? { email: payload.customerInfo.email } : {}),
        ...(payload.customerInfo.phone ? { phone: payload.customerInfo.phone } : {}),
      }
    : undefined;

  const body = {
    return_url: payload.returnUrl,
    website_url: payload.websiteUrl,
    amount: Math.round(payload.amountPaisa),
    purchase_order_id: payload.purchaseOrderId,
    purchase_order_name: payload.purchaseOrderName,
    ...(customerInfo && Object.keys(customerInfo).length > 0
      ? { customer_info: customerInfo }
      : {}),
  };

  const res = await fetch(`${baseUrl}/epayment/initiate/`, {
    method: "POST",
    headers: {
      Authorization: `Key ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok || typeof raw.pidx !== "string" || typeof raw.payment_url !== "string") {
    const detail =
      typeof raw.detail === "string"
        ? raw.detail
        : typeof raw.error_key === "string"
        ? `${raw.error_key}: ${JSON.stringify(raw)}`
        : JSON.stringify(raw);
    throw new Error(`Khalti initiate failed (${res.status}): ${detail}`);
  }

  return {
    pidx: raw.pidx,
    payment_url: raw.payment_url,
    expires_at: typeof raw.expires_at === "string" ? raw.expires_at : undefined,
    expires_in: typeof raw.expires_in === "number" ? raw.expires_in : undefined,
    raw,
  };
}

export async function lookupKhaltiPayment(pidx: string): Promise<KhaltiLookupResult> {
  const secretKey = getKhaltiSecretKey();
  const baseUrl = getKhaltiBaseUrl();

  const res = await fetch(`${baseUrl}/epayment/lookup/`, {
    method: "POST",
    headers: {
      Authorization: `Key ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ pidx }),
    cache: "no-store",
  });

  const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok || typeof raw.status !== "string") {
    const detail =
      typeof raw.detail === "string" ? raw.detail : JSON.stringify(raw);
    throw new Error(`Khalti lookup failed (${res.status}): ${detail}`);
  }

  return {
    pidx: typeof raw.pidx === "string" ? raw.pidx : pidx,
    total_amount: typeof raw.total_amount === "number" ? raw.total_amount : 0,
    status: raw.status,
    transaction_id:
      typeof raw.transaction_id === "string" ? raw.transaction_id : null,
    fee: typeof raw.fee === "number" ? raw.fee : 0,
    refunded: Boolean(raw.refunded),
    raw,
  };
}
