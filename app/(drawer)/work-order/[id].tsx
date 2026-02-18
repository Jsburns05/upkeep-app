// app/(drawer)/work-order/[id].tsx
import { useFocusEffect } from "@react-navigation/native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
    Alert,
    Image,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    useWindowDimensions,
    View,
} from "react-native";

import DateTimePicker from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";

import type { Customer } from "../../../src/data/customers";
import { loadCustomers } from "../../../src/storage/customers";

import type { Invoice, MoneyLineItem, WorkOrder, WorkOrderStatus } from "../../../src/data/types";
import {
    deleteWorkOrder,
    getWorkOrderById,
    setWorkOrderStatus,
    updateWorkOrder,
} from "../../../src/storage/workOrders";

import { createInvoice, findInvoiceByWorkOrderId } from "../../../src/storage/invoices";

import { MoneySection } from "../../../src/components/MoneySection";
import { computeTotals, DEFAULT_TAX_RATE } from "../../../src/utils/money";

import { colors } from "../../../src/theme/colors";
import { gridStyles, gridStylesWithCols, PAGE_PAD, ui } from "../../../src/theme/ui";

/** ---------------- helpers ---------------- */
function clean(v: any) {
  return String(v ?? "").trim();
}
function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function ymdFromIso(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function isoFromYYYYMMDD(s: string): string | undefined {
  const v = clean(s);
  if (!v) return undefined;

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return undefined;

  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return undefined;

  const dt = new Date(y, mo - 1, d, 0, 0, 0, 0);
  if (Number.isNaN(dt.getTime())) return undefined;
  return dt.toISOString();
}
function numFromText(v: string): number | undefined {
  const s = clean(v).replace(/[^0-9.]/g, "");
  if (!s) return undefined;
  const n = Number(s);
  if (!Number.isFinite(n)) return undefined;
  return n;
}
function statusLabel(s: WorkOrderStatus) {
  if (s === "scheduled") return "Scheduled";
  if (s === "in-progress") return "In Progress";
  return "Complete";
}
function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const STATUS: WorkOrderStatus[] = ["scheduled", "in-progress", "complete"];

const DEFAULT_DISCLAIMER =
  "By signing below, customer acknowledges the work described was completed as agreed. Any materials installed are subject to manufacturer warranty. Labor warranty is limited to 30 days unless otherwise stated. Customer agrees to pay the total shown on the work order/invoice.";

function Card({
  title,
  children,
  right,
}: {
  title?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 14,
        gap: 10,
      }}
    >
      {(!!title || !!right) && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {!!title && <Text style={{ color: colors.text, fontSize: 16, fontWeight: "900" }}>{title}</Text>}
          {!!right && <View style={{ flexDirection: "row", gap: 12 }}>{right}</View>}
        </View>
      )}
      {children}
    </View>
  );
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      {children}
      {!!hint && <Text style={{ color: colors.mutedText, fontSize: 12 }}>{hint}</Text>}
    </View>
  );
}

export default function EditWorkOrderScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();

  const [loaded, setLoaded] = useState<WorkOrder | null>(null);

  // editable fields
  const [title, setTitle] = useState("");

  // customer selection
  const [customerId, setCustomerId] = useState<string | undefined>(undefined);
  const [customerName, setCustomerName] = useState("");

  // scheduling
  const [scheduled, setScheduled] = useState(""); // YYYY-MM-DD
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  // ✅ signature date picker
  const [signedDatePickerOpen, setSignedDatePickerOpen] = useState(false);

  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<WorkOrderStatus>("scheduled");

  // miles
  const [mileageText, setMileageText] = useState("");

  // money line items
  const [moneyLines, setMoneyLines] = useState<MoneyLineItem[]>([]);

  // photos (URIs)
  const [photos, setPhotos] = useState<string[]>([]);

  // ✅ disclaimer + customer signature
  const [disclaimer, setDisclaimer] = useState<string>(DEFAULT_DISCLAIMER);
  const [customerSignedName, setCustomerSignedName] = useState<string>("");
  const [customerSignedDate, setCustomerSignedDate] = useState<string>("");
  const [customerSignature, setCustomerSignature] = useState<string>(""); // data URL

  const [saving, setSaving] = useState(false);

  // Customer picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  /** ---------- responsive layout ---------- */
  const isWide = width >= 768; // tablet+
  const fieldGrid = useMemo(() => gridStylesWithCols(isWide ? 2 : 1, 12), [isWide]);
  const photoGrid = useMemo(() => gridStyles(width, 10), [width]);

  const headerTitle = useMemo(() => {
    const t = clean(title);
    return t ? "Edit Work Order" : "Work Order";
  }, [title]);

  const canSave = useMemo(() => clean(title).length > 0 && !saving, [title, saving]);

  const goJobs = useCallback(() => {
    // ✅ Always go to Jobs list (never “back” to dashboard)
    router.replace("/(drawer)/jobs");
  }, [router]);

  const refresh = useCallback(async () => {
    if (!id) return;

    let wo = await getWorkOrderById(String(id));
    if (!wo) {
      setLoaded(null);
      return;
    }

    // auto-bump on open (scheduled -> in-progress)
    if ((wo as any).status === "scheduled") {
      const bumped = await setWorkOrderStatus((wo as any).id ?? String(id), "in-progress");
      if (bumped) wo = bumped;
    }

    setLoaded(wo);

    setTitle((wo as any).title ?? "");
    setCustomerName((wo as any).customerName ?? "");
    setCustomerId((wo as any).customerId ?? undefined);

    setScheduled(ymdFromIso((wo as any).scheduledFor));
    setNotes((wo as any).notes ?? "");
    setStatus((wo as any).status ?? "scheduled");

    const m = (wo as any).mileage ?? (wo as any).miles ?? (wo as any).tripMiles;
    setMileageText(Number.isFinite(Number(m)) ? String(Number(m)) : "");

    const p = (wo as any).photos ?? (wo as any).images ?? (wo as any).photoUris ?? [];
    setPhotos(Array.isArray(p) ? p.filter(Boolean).map(String) : []);

    const existingLines = (wo as any)?.money?.lines;
    if (Array.isArray(existingLines) && existingLines.length) {
      setMoneyLines(
        existingLines.map((l: any) => ({
          id: String(l?.id ?? uid()),
          label: String(l?.label ?? ""),
          amount: Number.isFinite(Number(l?.amount)) ? Number(l.amount) : 0,
        }))
      );
    } else {
      setMoneyLines([{ id: uid(), label: "Labor", amount: 0 }]);
    }

    setDisclaimer((wo as any)?.disclaimer ?? DEFAULT_DISCLAIMER);
    setCustomerSignature((wo as any)?.customerSignature ?? "");
    setCustomerSignedName((wo as any)?.customerSignedName ?? "");
    setCustomerSignedDate((wo as any)?.customerSignedDate ?? "");
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const openPicker = useCallback(async () => {
    setPickerOpen(true);
    setPickerQuery("");
    setLoadingCustomers(true);
    try {
      const all = await loadCustomers();
      setCustomers(all);
    } finally {
      setLoadingCustomers(false);
    }
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = clean(pickerQuery).toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      const name = (c.name ?? "").toLowerCase();
      const phone = (c.phone ?? "").toLowerCase();
      const email = (c.email ?? "").toLowerCase();
      return name.includes(q) || phone.includes(q) || email.includes(q);
    });
  }, [customers, pickerQuery]);

  const clearCustomer = useCallback(() => {
    setCustomerId(undefined);
    setCustomerName("");
  }, []);

  /** ---------------- photos ---------------- */
  async function ensureCameraPerm(): Promise<boolean> {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Camera permission", "Please allow camera access to take photos.");
      return false;
    }
    return true;
  }

  async function ensureLibraryPerm(): Promise<boolean> {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Photos permission", "Please allow photo library access to add photos.");
      return false;
    }
    return true;
  }

  const addPhotoUris = useCallback((uris: string[]) => {
    setPhotos((prev) => {
      const next = [...prev];
      for (const u of uris) {
        const uri = String(u || "").trim();
        if (!uri) continue;
        if (!next.includes(uri)) next.push(uri);
      }
      return next;
    });
  }, []);

  const takePhoto = useCallback(async () => {
    const ok = await ensureCameraPerm();
    if (!ok) return;

    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: false,
    });

    if (res.canceled) return;
    const uris = (res.assets ?? []).map((a) => a.uri).filter(Boolean) as string[];
    if (uris.length) addPhotoUris(uris);
  }, [addPhotoUris]);

  const pickFromLibrary = useCallback(async () => {
    const ok = await ensureLibraryPerm();
    if (!ok) return;

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: false,
      allowsMultipleSelection: true as any,
      selectionLimit: 0 as any,
    });

    if (res.canceled) return;
    const uris = (res.assets ?? []).map((a) => a.uri).filter(Boolean) as string[];
    if (uris.length) addPhotoUris(uris);
  }, [addPhotoUris]);

  const removePhoto = useCallback((uri: string) => {
    Alert.alert("Remove photo?", "This will remove it from this work order.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => setPhotos((prev) => prev.filter((p) => p !== uri)),
      },
    ]);
  }, []);

  /** ---------------- invoice ---------------- */
  const onCreateOrOpenInvoice = useCallback(async () => {
    if (!id) return;

    try {
      const existingInvoiceId = (loaded as any)?.invoiceId;
      if (existingInvoiceId) {
        router.push(`/(drawer)/invoice/${String(existingInvoiceId)}` as any);
        return;
      }

      const existing = await findInvoiceByWorkOrderId(String(id));
      if (existing?.id) {
        await updateWorkOrder(String(id), { invoiceId: existing.id } as any);
        setLoaded((prev) => (prev ? ({ ...(prev as any), invoiceId: existing.id } as any) : prev));
        router.push(`/(drawer)/invoice/${String(existing.id)}` as any);
        return;
      }

      const t = clean(title);
      if (!t) {
        Alert.alert("Title required", "Add a title before creating an invoice.");
        return;
      }

      const lines = (moneyLines ?? []).map((l) => ({
        id: String(l.id ?? uid()),
        label: clean((l as any).label),
        amount: Number.isFinite(Number((l as any).amount)) ? Number((l as any).amount) : 0,
      }));
      const totals = computeTotals(lines, DEFAULT_TAX_RATE);

      const nowIso = new Date().toISOString();
      const invId = uid();

      const invoice: Invoice = {
        id: invId,
        workOrderId: String(id),

        businessName: "TaskLab Home & Office Services",
        legalName: "JMB Solutions LLC",

        customerId,
        customerName: clean(customerName) || undefined,

        title: t,
        description: clean(notes) || undefined,

        taxRate: DEFAULT_TAX_RATE,
        lines,

        subtotal: totals.subtotal,
        tax: totals.tax,
        total: totals.total,

        status: "draft",

        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await createInvoice(invoice);
      await updateWorkOrder(String(id), { invoiceId: invoice.id } as any);
      setLoaded((prev) => (prev ? ({ ...(prev as any), invoiceId: invoice.id } as any) : prev));

      router.push(`/(drawer)/invoice/${invoice.id}` as any);
    } catch (e: any) {
      Alert.alert("Invoice failed", e?.message ?? "Unknown error");
    }
  }, [id, loaded, title, moneyLines, customerId, customerName, notes, router]);

  /** ---------------- signature capture ---------------- */
  const openSignature = useCallback(() => {
    if (!id) return;
    router.push(`/(drawer)/work-order/${String(id)}/signature` as any);
  }, [id, router]);

  const clearSignature = useCallback(() => {
    Alert.alert("Clear signature?", "This will remove the saved customer signature.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: () => {
          setCustomerSignature("");
          // also clear saved signature fields if you want
          // setCustomerSignedName("");
          // setCustomerSignedDate("");
        },
      },
    ]);
  }, []);

  /** ---------------- save/delete ---------------- */
  const onSave = useCallback(async () => {
    const t = clean(title);
    if (!t) {
      Alert.alert("Title required", "Please enter a work order title.");
      return;
    }

    const schedIso = isoFromYYYYMMDD(scheduled);
    if (clean(scheduled) && !schedIso) {
      Alert.alert("Date format", "Use the picker (or YYYY-MM-DD).");
      return;
    }

    const signIso = isoFromYYYYMMDD(customerSignedDate);
    if (clean(customerSignedDate) && !signIso) {
      Alert.alert("Signed date format", "Use the picker (or YYYY-MM-DD).");
      return;
    }

    const mileage = numFromText(mileageText);
    if (clean(mileageText) && mileage === undefined) {
      Alert.alert("Miles format", "Enter a number (example: 12.5).");
      return;
    }

    const normalizedLines = (moneyLines ?? []).map((l) => ({
      id: String(l.id ?? uid()),
      label: clean((l as any).label),
      amount: Number.isFinite(Number((l as any).amount)) ? Number((l as any).amount) : 0,
    }));
    const totals = computeTotals(normalizedLines, DEFAULT_TAX_RATE);

    try {
      setSaving(true);

      const updated = await updateWorkOrder(String(id), {
        title: t,
        customerId,
        customerName: clean(customerName) || undefined,
        scheduledFor: schedIso,
        notes: clean(notes) || undefined,
        status,
        mileage,
        photos: photos.length ? photos : [],
        money: {
          taxRate: DEFAULT_TAX_RATE,
          lines: normalizedLines,
          subtotal: totals.subtotal,
          tax: totals.tax,
          total: totals.total,
        },

        disclaimer: clean(disclaimer) || DEFAULT_DISCLAIMER,
        customerSignature: customerSignature || undefined,
        customerSignedName: clean(customerSignedName) || undefined,
        customerSignedDate: clean(customerSignedDate) || undefined,
      } as any);

      if (!updated) {
        Alert.alert("Not found", "This work order no longer exists.");
        goJobs();
        return;
      }

      // ✅ after save, always go to Jobs list
      goJobs();
    } catch (e: any) {
      Alert.alert("Save failed", e?.message ?? "Unknown error");
    } finally {
      setSaving(false);
    }
  }, [
    title,
    customerId,
    customerName,
    scheduled,
    notes,
    status,
    mileageText,
    photos,
    moneyLines,
    disclaimer,
    customerSignature,
    customerSignedName,
    customerSignedDate,
    id,
    goJobs,
  ]);

  const confirmDelete = useCallback(() => {
    Alert.alert("Delete work order?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const ok = await deleteWorkOrder(String(id));
          if (!ok) Alert.alert("Not found", "It may have already been deleted.");
          goJobs();
        },
      },
    ]);
  }, [id, goJobs]);

  /** ---------------- render: not found ---------------- */
  if (!loaded) {
    return (
      <View style={[ui.screen, { gap: 10 }]}>
        <Stack.Screen options={{ title: "Edit Work Order" }} />
        <Text style={[ui.h1, { fontSize: 18 }]}>Work Order not found</Text>
        <Text style={{ color: colors.mutedText }}>
          This Work Order ID doesn't exist (it may have been deleted).
        </Text>
        <Pressable onPress={goJobs} style={ui.buttonGhost}>
          <Text style={ui.buttonGhostText}>Back to Jobs</Text>
        </Pressable>
      </View>
    );
  }

  const hasSignature = !!customerSignature;

  /** ---------------- render: main ---------------- */
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={[ui.page, ui.pageWeb, { gap: 12, paddingBottom: PAGE_PAD + 40 }]}
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={{ title: headerTitle }} />

      {/* Top: Title + Invoice button as card */}
      <Card title="Work Order">
        <Field label="Title *">
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Work order title"
            placeholderTextColor={colors.mutedText}
            style={ui.input}
          />
        </Field>

        <Pressable
          onPress={onCreateOrOpenInvoice}
          style={({ pressed }) => ({
            paddingVertical: 12,
            borderRadius: 12,
            alignItems: "center",
            backgroundColor: pressed ? colors.cardPressed : colors.card2,
            borderWidth: 1,
            borderColor: colors.border,
          })}
        >
          <Text style={{ color: colors.text, fontWeight: "900" }}>
            {(loaded as any)?.invoiceId ? "Open Invoice" : "Create Invoice"}
          </Text>
        </Pressable>
      </Card>

      {/* Details: Customer + Date, Miles + Status */}
      <Card title="Details">
        <View style={fieldGrid.container}>
          <View style={fieldGrid.item}>
            <Field label="Customer">
              <Pressable
                onPress={openPicker}
                style={({ pressed }) => ({
                  padding: 12,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.cardPressed : colors.card,
                })}
              >
                <Text
                  style={{
                    color: customerName ? colors.text : colors.mutedText,
                    fontWeight: "800",
                  }}
                  numberOfLines={1}
                >
                  {customerName ? customerName : "Select a saved customer (optional)"}
                </Text>
              </Pressable>

              <View style={{ flexDirection: "row", gap: 14, marginTop: 8 }}>
                {!!customerName && (
                  <Pressable onPress={clearCustomer} hitSlop={10}>
                    <Text style={{ color: colors.danger, fontWeight: "800" }}>Clear</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => router.push("/(drawer)/add-customer")} hitSlop={10}>
                  <Text style={{ color: colors.brand, fontWeight: "800" }}>
                    {customerName ? "Add new customer" : "+ Add new customer"}
                  </Text>
                </Pressable>
              </View>
            </Field>
          </View>

          <View style={fieldGrid.item}>
            <Field label="Scheduled Date">
              <Pressable
                onPress={() => setDatePickerOpen(true)}
                style={({ pressed }) => ({
                  padding: 12,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.cardPressed : colors.card,
                })}
              >
                <Text style={{ color: scheduled ? colors.text : colors.mutedText, fontWeight: "800" }}>
                  {scheduled ? scheduled : "Pick a date"}
                </Text>
              </Pressable>

              {datePickerOpen && (
                <View style={{ marginTop: 8 }}>
                  <DateTimePicker
                    value={scheduled ? new Date(isoFromYYYYMMDD(scheduled) ?? Date.now()) : new Date()}
                    mode="date"
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    onChange={(event, date) => {
                      if (Platform.OS !== "ios") setDatePickerOpen(false);
                      if (!date) return;
                      setScheduled(ymdFromIso(date.toISOString()));
                    }}
                  />

                  {Platform.OS === "ios" && (
                    <Pressable
                      onPress={() => setDatePickerOpen(false)}
                      style={[ui.buttonGhost, { alignSelf: "flex-start", marginTop: 8 }]}
                    >
                      <Text style={ui.buttonGhostText}>Done</Text>
                    </Pressable>
                  )}

                  {!!scheduled && (
                    <Pressable onPress={() => setScheduled("")} hitSlop={10} style={{ marginTop: 8 }}>
                      <Text style={{ color: colors.danger, fontWeight: "800" }}>Clear date</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </Field>
          </View>

          <View style={fieldGrid.item}>
            <Field label="Miles" hint="Used for dashboard mileage totals.">
              <TextInput
                value={mileageText}
                onChangeText={setMileageText}
                placeholder="e.g., 12.5"
                placeholderTextColor={colors.mutedText}
                keyboardType="decimal-pad"
                style={ui.input}
              />
            </Field>
          </View>

          <View style={fieldGrid.item}>
            <Field label="Status">
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {STATUS.map((s) => {
                  const active = status === s;
                  const activeBorder =
                    s === "in-progress" ? colors.brand : s === "complete" ? colors.success : colors.border;
                  const activeText =
                    s === "in-progress" ? colors.brand : s === "complete" ? colors.success : colors.text;

                  return (
                    <Pressable
                      key={s}
                      onPress={() => setStatus(s)}
                      style={[
                        ui.badge,
                        {
                          borderColor: active ? activeBorder : colors.border,
                          backgroundColor: colors.card,
                        },
                      ]}
                    >
                      <Text style={[ui.badgeText, { color: active ? activeText : colors.mutedText }]}>
                        {statusLabel(s)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Field>
          </View>
        </View>
      </Card>

      {/* Money */}
      <MoneySection lines={moneyLines} onChange={setMoneyLines} taxRate={DEFAULT_TAX_RATE} />

      {/* Photos */}
      <Card title="Photos">
        <View style={fieldGrid.container}>
          <View style={fieldGrid.item}>
            <Pressable
              onPress={takePhoto}
              style={({ pressed }) => ({
                width: "100%",
                paddingVertical: 12,
                borderRadius: 12,
                alignItems: "center",
                backgroundColor: pressed ? colors.brandPressed : colors.brand,
              })}
            >
              <Text style={{ color: colors.onBrand, fontWeight: "900" }}>Take Photo</Text>
            </Pressable>
          </View>

          <View style={fieldGrid.item}>
            <Pressable
              onPress={pickFromLibrary}
              style={({ pressed }) => ({
                width: "100%",
                paddingVertical: 12,
                borderRadius: 12,
                alignItems: "center",
                backgroundColor: pressed ? colors.cardPressed : colors.card,
                borderWidth: 1,
                borderColor: colors.border,
              })}
            >
              <Text style={{ color: colors.text, fontWeight: "900" }}>Add From Library</Text>
            </Pressable>
          </View>
        </View>

        {photos.length === 0 ? (
          <Text style={{ color: colors.mutedText, fontSize: 12 }}>
            No photos yet. Add before/after shots for this work order.
          </Text>
        ) : (
          <View style={photoGrid.container}>
            {photos.map((uri) => (
              <View key={uri} style={photoGrid.item}>
                <Pressable
                  onPress={() => removePhoto(uri)}
                  style={({ pressed }) => ({
                    width: "100%",
                    aspectRatio: 1,
                    borderRadius: 14,
                    overflow: "hidden",
                    borderWidth: 1,
                    borderColor: colors.border,
                    opacity: pressed ? 0.75 : 1,
                    backgroundColor: colors.card,
                  })}
                >
                  <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                </Pressable>
              </View>
            ))}
          </View>
        )}

        <Text style={{ color: colors.mutedText, fontSize: 12 }}>Tip: Tap a photo to remove it.</Text>
      </Card>

      {/* Notes */}
      <Card title="Notes">
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Optional"
          placeholderTextColor={colors.mutedText}
          multiline
          style={[ui.input, { minHeight: 110, textAlignVertical: "top" }]}
        />
      </Card>

      {/* Disclaimer */}
      <Card title="Disclaimer">
        <TextInput
          value={disclaimer}
          onChangeText={setDisclaimer}
          placeholder="Disclaimer text…"
          placeholderTextColor={colors.mutedText}
          multiline
          style={[ui.input, { minHeight: 90, textAlignVertical: "top" }]}
        />
        <Text style={{ color: colors.mutedText, fontSize: 12 }}>
          Shows on invoice/work order for customer acknowledgment.
        </Text>
      </Card>

      {/* Customer Signature */}
      <Card title="Customer Signature">
        <View style={fieldGrid.container}>
          <View style={fieldGrid.item}>
            <Field label="Name">
              <TextInput
                value={customerSignedName}
                onChangeText={setCustomerSignedName}
                placeholder="Customer name"
                placeholderTextColor={colors.mutedText}
                style={ui.input}
              />
            </Field>
          </View>

          <View style={fieldGrid.item}>
            <Field label="Date">
              <Pressable
                onPress={() => setSignedDatePickerOpen(true)}
                style={({ pressed }) => ({
                  padding: 12,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.cardPressed : colors.card,
                })}
              >
                <Text style={{ color: customerSignedDate ? colors.text : colors.mutedText, fontWeight: "800" }}>
                  {customerSignedDate ? customerSignedDate : "Pick a date"}
                </Text>
              </Pressable>

              {signedDatePickerOpen && (
                <View style={{ marginTop: 8 }}>
                  <DateTimePicker
                    value={
                      customerSignedDate
                        ? new Date(isoFromYYYYMMDD(customerSignedDate) ?? Date.now())
                        : new Date()
                    }
                    mode="date"
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    onChange={(event, date) => {
                      if (Platform.OS !== "ios") setSignedDatePickerOpen(false);
                      if (!date) return;
                      setCustomerSignedDate(ymdFromIso(date.toISOString()));
                    }}
                  />

                  {Platform.OS === "ios" && (
                    <Pressable
                      onPress={() => setSignedDatePickerOpen(false)}
                      style={[ui.buttonGhost, { alignSelf: "flex-start", marginTop: 8 }]}
                    >
                      <Text style={ui.buttonGhostText}>Done</Text>
                    </Pressable>
                  )}

                  {!!customerSignedDate && (
                    <Pressable onPress={() => setCustomerSignedDate("")} hitSlop={10} style={{ marginTop: 8 }}>
                      <Text style={{ color: colors.danger, fontWeight: "800" }}>Clear date</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </Field>
          </View>
        </View>

        <View
          style={{
            height: 160,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
            overflow: "hidden",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {hasSignature ? (
            <Image source={{ uri: customerSignature }} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
          ) : (
            <Text style={{ color: colors.mutedText, fontWeight: "800" }}>No signature captured</Text>
          )}
        </View>

        <View style={fieldGrid.container}>
          <View style={fieldGrid.item}>
            <Pressable
              onPress={openSignature}
              style={({ pressed }) => ({
                width: "100%",
                paddingVertical: 12,
                borderRadius: 12,
                alignItems: "center",
                backgroundColor: pressed ? colors.brandPressed : colors.brand,
              })}
            >
              <Text style={{ color: colors.onBrand, fontWeight: "900" }}>
                {hasSignature ? "Re-sign" : "Capture Signature"}
              </Text>
            </Pressable>
          </View>

          {hasSignature && (
            <View style={fieldGrid.item}>
              <Pressable
                onPress={clearSignature}
                style={({ pressed }) => ({
                  width: "100%",
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: "center",
                  backgroundColor: pressed ? colors.cardPressed : colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                })}
              >
                <Text style={{ color: colors.danger, fontWeight: "900" }}>Clear</Text>
              </Pressable>
            </View>
          )}
        </View>

        <Text style={{ color: colors.mutedText, fontSize: 12 }}>Tip: capture signature at the end of the job.</Text>
      </Card>

      {/* Bottom actions */}
      <View style={fieldGrid.container}>
        <View style={fieldGrid.item}>
          {/* ✅ Cancel goes to Jobs list, not “back” (dashboard) */}
          <Pressable onPress={goJobs} style={[ui.buttonGhost, { width: "100%" }]}>
            <Text style={ui.buttonGhostText}>Cancel</Text>
          </Pressable>
        </View>

        <View style={fieldGrid.item}>
          <Pressable
            onPress={onSave}
            disabled={!canSave}
            style={[ui.buttonPrimary, { width: "100%", opacity: canSave ? 1 : 0.55 }]}
          >
            <Text style={ui.buttonPrimaryText}>{saving ? "Saving..." : "Save"}</Text>
          </Pressable>
        </View>
      </View>

      <Pressable onPress={confirmDelete} style={ui.buttonDanger}>
        <Text style={ui.buttonDangerText}>Delete Work Order</Text>
      </Pressable>

      <Text style={{ opacity: 0.65, fontSize: 12, color: colors.mutedText, marginTop: 4 }}>
        Created: {(loaded as any).createdAt}
        {"\n"}
        Updated: {(loaded as any).updatedAt}
      </Text>

      {/* -------- Customer Picker Modal -------- */}
      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={[ui.page, { paddingTop: 16, gap: 12 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: "900" }}>Select Customer</Text>
              <Pressable onPress={() => setPickerOpen(false)} hitSlop={10}>
                <Text style={{ color: colors.brand, fontWeight: "900" }}>Done</Text>
              </Pressable>
            </View>

            <TextInput
              value={pickerQuery}
              onChangeText={setPickerQuery}
              placeholder="Search name, phone, email…"
              placeholderTextColor={colors.mutedText}
              style={ui.input}
            />

            <Pressable
              onPress={() => {
                setPickerOpen(false);
                router.push("/(drawer)/add-customer");
              }}
              style={({ pressed }) => ({
                paddingVertical: 12,
                borderRadius: 12,
                alignItems: "center",
                backgroundColor: pressed ? colors.brandPressed : colors.brand,
              })}
            >
              <Text style={{ color: colors.onBrand, fontWeight: "900" }}>+ Add Customer</Text>
            </Pressable>

            <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
              {loadingCustomers ? (
                <Text style={{ color: colors.mutedText }}>Loading customers…</Text>
              ) : filteredCustomers.length === 0 ? (
                <Text style={{ color: colors.mutedText }}>No customers found.</Text>
              ) : (
                filteredCustomers.map((c) => {
                  const subtitle = [c.phone, c.email].filter(Boolean).join(" • ");
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => {
                        setCustomerId(c.id);
                        setCustomerName(c.name);
                        setPickerOpen(false);
                      }}
                      style={({ pressed }) => ({
                        padding: 12,
                        borderRadius: 14,
                        backgroundColor: pressed ? colors.cardPressed : colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        gap: 4,
                      })}
                    >
                      <Text style={{ color: colors.text, fontWeight: "900" }} numberOfLines={1}>
                        {c.name}
                      </Text>
                      {!!subtitle && <Text style={{ color: colors.mutedText }}>{subtitle}</Text>}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>

            {!!customerName && (
              <Pressable
                onPress={() => {
                  clearCustomer();
                  setPickerOpen(false);
                }}
                style={({ pressed }) => ({
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: "center",
                  backgroundColor: pressed ? colors.cardPressed : colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                })}
              >
                <Text style={{ color: colors.danger, fontWeight: "900" }}>Clear Customer</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
