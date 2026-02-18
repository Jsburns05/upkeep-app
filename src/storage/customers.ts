// src/storage/customers.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Customer } from "../data/customers";

const KEY = "TaskLab_customers_v1";

function nowIso() {
  return new Date().toISOString();
}
function clean(v: any) {
  return String(v ?? "").trim();
}
function makeId() {
  return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readAll(): Promise<Customer[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Customer[]) : [];
  } catch {
    return [];
  }
}

async function writeAll(items: Customer[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(items));
}

export async function loadCustomers(): Promise<Customer[]> {
  const all = await readAll();
  return [...all].sort((a, b) =>
    (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
  );
}

export async function getCustomerById(id: string): Promise<Customer | null> {
  const all = await readAll();
  return all.find((c) => c.id === id) ?? null;
}

export async function createCustomer(input: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}): Promise<Customer> {
  const all = await readAll();
  const t = nowIso();

  const c: Customer = {
    id: makeId(),
    name: clean(input.name),
    phone: clean(input.phone) || undefined,
    email: clean(input.email) || undefined,
    address: clean(input.address) || undefined,
    notes: clean(input.notes) || undefined,
    createdAt: t,
    updatedAt: t,
  };

  all.push(c);
  await writeAll(all);
  return c;
}

export async function updateCustomer(
  id: string,
  patch: Partial<Omit<Customer, "id" | "createdAt">>
): Promise<Customer | null> {
  const all = await readAll();
  const i = all.findIndex((c) => c.id === id);
  if (i === -1) return null;

  const next: Customer = {
    ...all[i],
    ...patch,
    name: patch.name !== undefined ? clean(patch.name) : all[i].name,
    phone: patch.phone !== undefined ? clean(patch.phone) || undefined : all[i].phone,
    email: patch.email !== undefined ? clean(patch.email) || undefined : all[i].email,
    address: patch.address !== undefined ? clean(patch.address) || undefined : all[i].address,
    notes: patch.notes !== undefined ? clean(patch.notes) || undefined : all[i].notes,
    updatedAt: nowIso(),
  };

  all[i] = next;
  await writeAll(all);
  return next;
}

export async function deleteCustomer(id: string): Promise<void> {
  const all = await readAll();
  await writeAll(all.filter((c) => c.id !== id));
}
