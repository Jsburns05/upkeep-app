import React from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { colors } from "../theme/colors";
import { ui } from "../theme/ui";

type Props = {
  message?: string;
  /** Optional: pass a local require() logo or remote uri */
  logoSource?: any;
};

export function LoadingScreen({ message = "Loading…", logoSource }: Props) {
  return (
    <View
      style={[
        ui.screen,
        {
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
          backgroundColor: colors.bg,
        },
      ]}
    >
      {/* Logo */}
      <View
        style={{
          width: 120,
          height: 120,
          borderRadius: 24,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          overflow: "hidden",
        }}
      >
        {logoSource ? (
          <Image source={logoSource} style={{ width: 96, height: 96 }} resizeMode="contain" />
        ) : (
          <Text style={{ color: colors.text, fontWeight: "900", fontSize: 20 }}>TaskLab</Text>
        )}
      </View>

      {/* Spinner */}
      <ActivityIndicator size="large" color={colors.brand} />

      {!!message && <Text style={{ color: colors.mutedText, fontWeight: "700" }}>{message}</Text>}
    </View>
  );
}
