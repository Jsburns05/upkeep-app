import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WorkOrder, WorkOrderStatus } from "../data/types";

const KEY = "TaskLab.workOrders.v1";

function nowIso() {
  return new Date().toISOString();
}

function makeId() {
  // good enough for local-only IDs (no crypto dependency)
  return `wo_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

async function readAll(): Promise<WorkOrder[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as WorkOrder[];
  } catch {
    return [];
  }
}

async function writeAll(items: WorkOrder[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(items));
}

export async function loadWorkOrders(): Promise<WorkOrder[]> {
  const items = await readAll();
  // newest first
  return items.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function getWorkOrderById(id: string): Promise<WorkOrder | null> {
  const items = await readAll();
  return items.find((x) => x.id === id) ?? null;
}

export async function createWorkOrder(input: {
  title: string;
  customerName?: string;
  scheduledFor?: string;
  notes?: string;
}): Promise<WorkOrder> {
  const t = nowIso();
  const wo: WorkOrder = {
    id: makeId(),
    title: input.title.trim(),
    customerName: input.customerName?.trim() || undefined,
    status: "scheduled",
    scheduledFor: input.scheduledFor,
    notes: input.notes?.trim() || undefined,
    createdAt: t,
    updatedAt: t,
  };

  const items = await readAll();
  items.push(wo);
  await writeAll(items);
  return wo;
}

export async function updateWorkOrder(
  id: string,
  patch: Partial<Pick<WorkOrder, "title" | "customerName" | "status" | "scheduledFor" | "notes">>
): Promise<WorkOrder | null> {
  const items = await readAll();
  const idx = items.findIndex((x) => x.id === id);
  if (idx === -1) return null;

  const prev = items[idx];
  const next: WorkOrder = {
    ...prev,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() : prev.title,
    customerName:
      patch.customerName !== undefined ? (patch.customerName?.trim() || undefined) : prev.customerName,
    notes: patch.notes !== undefined ? (patch.notes?.trim() || undefined) : prev.notes,
    updatedAt: nowIso(),
  };

  items[idx] = next;
  await writeAll(items);
  return next;
}

export async function deleteWorkOrder(id: string): Promise<boolean> {
  const items = await readAll();
  const next = items.filter((x) => x.id !== id);
  if (next.length === items.length) return false;
  await writeAll(next);
  return true;
}

export async function setWorkOrderStatus(id: string, status: WorkOrderStatus) {
  return updateWorkOrder(id, { status });
}

export async function seedWorkOrdersIfEmpty() {
  const items = await readAll();
  if (items.length > 0) return;

  await createWorkOrder({
    title: "Replace kitchen faucet",
    customerName: "Test Customer",
    notes: "Starter work order to verify the app is working.",
  });
}
