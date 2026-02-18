// src/data/types.ts

export type WorkOrderStatus = "scheduled" | "in-progress" | "complete";

export type MoneyLineItem = {
  id: string;
  label: string;
  amount: number;
};

export type WorkOrderMoney = {
  taxRate: number; // e.g. 0.07
  lines: MoneyLineItem[];
  subtotal: number;
  tax: number;
  total: number;
};

export type InvoiceStatus = "draft" | "paid";

export type Invoice = {
  id: string;
  workOrderId: string;

  businessName: string; // "TaskLab Home & Office Services"
  legalName: string; // "JMB Solutions LLC"

  customerName?: string;
  customerId?: string;

  title: string; // invoice title
  description?: string; // from notes or custom

  taxRate: number;
  lines: MoneyLineItem[];

  subtotal: number;
  tax: number;
  total: number;

  status: InvoiceStatus; // draft/paid
  paidAt?: string;

  createdAt: string;
  updatedAt: string;

  /** ✅ Work-order snapshot fields (copied at invoice creation, optional) */
  disclaimer?: string;

  customerSignature?: string; // data URL
  customerSignedName?: string;
  customerSignedDate?: string;

  photos?: string[];

  scheduledFor?: string; // ISO date string
  mileage?: number;
};

export type WorkOrder = {
  id: string;
  title: string;

  customerName?: string;
  customerId?: string;

  status: WorkOrderStatus;
  scheduledFor?: string; // ISO date string
  notes?: string;

  mileage?: number;

  money?: WorkOrderMoney; // ✅ money lines + totals
  invoiceId?: string; // ✅ link to invoice

  /** ✅ Persisted extras used by your Edit Work Order screen */
  photos?: string[];

  disclaimer?: string;

  customerSignature?: string; // data URL
  customerSignedName?: string;
  customerSignedDate?: string;

  createdAt: string;
  updatedAt: string;
};
