import AsyncStorage from "@react-native-async-storage/async-storage";

export type AppSettings = {
  enableMileagePerJob: boolean;
};

const KEY = "TaskLab.settings.v1";

const DEFAULTS: AppSettings = {
  enableMileagePerJob: true,
};

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);

    return {
      enableMileagePerJob:
        typeof parsed?.enableMileagePerJob === "boolean"
          ? parsed.enableMileagePerJob
          : DEFAULTS.enableMileagePerJob,
    };
  } catch {
    return DEFAULTS;
  }
}

export async function saveSettings(next: AppSettings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await loadSettings();
  const merged: AppSettings = { ...current, ...patch };
  await saveSettings(merged);
  return merged;
}
