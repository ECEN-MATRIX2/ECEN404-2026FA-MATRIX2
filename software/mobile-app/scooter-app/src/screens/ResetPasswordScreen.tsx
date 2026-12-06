import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { completePasswordReset } from "../lib/auth";
import { useAuth } from "../providers/AuthProvider";
import { theme } from "../styles/theme";

export default function ResetPasswordScreen() {
  const { finishPasswordRecovery } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleUpdatePassword() {
    if (loading) return;
    if (password.length < 12) {
      Alert.alert("Weak password", "Password must be at least 12 characters.");
      return;
    }
    if (password !== confirmation) {
      Alert.alert(
        "Passwords do not match",
        "Enter the same password in both fields.",
      );
      return;
    }

    setLoading(true);
    let error: Error | null = null;
    try {
      const result = await completePasswordReset(password);
      error = result.error;
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error("Please try again.");
    } finally {
      setLoading(false);
    }

    if (error) {
      Alert.alert("Password update failed", error.message);
      return;
    }

    Alert.alert("Password updated", "Your new password is ready to use.", [
      { text: "Continue", onPress: finishPasswordRecovery },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <View style={styles.card}>
          <View style={styles.iconBadge}>
            <MaterialCommunityIcons
              name="lock-reset"
              size={30}
              color="#7A0019"
            />
          </View>
          <Text style={styles.title}>Choose a new password</Text>
          <Text style={styles.hint}>
            Use at least 12 characters. You’ll remain signed in after the
            password is updated.
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            placeholder="New password"
            placeholderTextColor="#8B6B73"
            style={styles.input}
          />
          <TextInput
            value={confirmation}
            onChangeText={setConfirmation}
            secureTextEntry
            autoCapitalize="none"
            placeholder="Confirm new password"
            placeholderTextColor="#8B6B73"
            style={styles.input}
            onSubmitEditing={handleUpdatePassword}
          />
          <Pressable
            disabled={loading}
            onPress={handleUpdatePassword}
            style={[styles.button, loading && styles.buttonDisabled]}
          >
            <Text style={styles.buttonText}>
              <MaterialCommunityIcons
                name="lock-check-outline"
                size={17}
                color="#FFFFFF"
              />{" "}
              Update Password
            </Text>
          </Pressable>
          {loading ? <ActivityIndicator color={theme.colors.primary} /> : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8F5F6" },
  container: {
    flex: 1,
    justifyContent: "center",
    padding: theme.spacing.l,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.15)",
    padding: theme.spacing.l,
    gap: theme.spacing.m,
  },
  iconBadge: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: "rgba(122, 0, 25, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: "#2B141A", fontSize: 24, fontWeight: "800" },
  hint: { color: "#6F4A54", fontSize: 13, lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.22)",
    backgroundColor: "#FFF9FB",
    color: "#2B141A",
    borderRadius: theme.radius.m,
    paddingHorizontal: theme.spacing.m,
    paddingVertical: 12,
  },
  button: {
    backgroundColor: "#7A0019",
    borderRadius: theme.radius.m,
    paddingVertical: 13,
    alignItems: "center",
  },
  buttonText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  buttonDisabled: { opacity: 0.6 },
});
