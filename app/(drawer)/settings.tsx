// app/(drawer)/settings.tsx
import React, { useCallback, useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import { colors } from "../../src/theme/colors";
import { ui } from "../../src/theme/ui";

import { loadSettings, updateSettings } from "../../src/storage/settings";

export default function SettingsScreen() {
  const [loading, setLoading] = useState(true);

  // Settings
  const [enableMileagePerJob, setEnableMileagePerJob] = useState(true);

  useEffect(() => {
    (async () => {
      const s = await loadSettings();
      setEnableMileagePerJob(s.enableMileagePerJob);
      setLoading(false);
    })();
  }, []);

  const toggleMileage = useCallback(async (value: boolean) => {
    setEnableMileagePerJob(value);
    await updateSettings({ enableMileagePerJob: value });
  }, []);

  return (
    <View style={[ui.screen, { gap: 16 }]}>
      <Text style={ui.h1}>Settings</Text>

      {/* Jobs */}
      <View style={[ui.card, { gap: 10 }]}>
        <Text style={{ color: colors.mutedText }}>Jobs</Text>

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "900" }}>Mileage tracking per job</Text>
            <Text style={{ color: colors.mutedText, marginTop: 4, fontSize: 12 }}>
              When enabled, each work order can store miles and your dashboard totals will include them.
            </Text>
          </View>

          <Switch value={enableMileagePerJob} onValueChange={toggleMileage} disabled={loading} />
        </View>
      </View>

      {/* Theme (placeholder for future) */}
      <View style={ui.card}>
        <Text style={{ color: colors.mutedText, marginBottom: 4 }}>App Theme</Text>
        <Text style={{ color: colors.text }}>Dark Mode (Default)</Text>
      </View>

      {/* App Info */}
      <View style={ui.card}>
        <Text style={{ color: colors.mutedText, marginBottom: 4 }}>App Info</Text>
        <Text style={{ color: colors.text }}>
          TaskLab v1.0{"\n"}JMB Solutions LLC.
        </Text>
      </View>
    </View>
  );
}
