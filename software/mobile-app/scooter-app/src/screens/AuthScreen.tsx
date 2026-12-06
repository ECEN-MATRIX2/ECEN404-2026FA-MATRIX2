import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  requestPasswordReset,
  resendConfirmationEmail,
  signIn,
  signInWithGoogle,
  signUp,
} from "../lib/auth";
import { normalizeEmail, validateNewPassword } from "../lib/authValidation";
import { theme } from "../styles/theme";
import { openPrivacyPolicy, privacyPolicyUrl } from "../lib/releaseLinks";

export default function AuthScreen() {
  const { height } = useWindowDimensions();
  const compact = height < 740;
  const [identifier, setIdentifier] = useState("");
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  async function runAuthAction(title: string, action: () => Promise<void>) {
    if (loading) return;
    setLoading(true);
    try {
      await action();
    } catch (error) {
      Alert.alert(title, error instanceof Error ? error.message : "Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignIn() {
    await runAuthAction("Sign in failed", async () => {
      if (!password) throw new Error("Enter your password.");
      const { error } = await signIn(identifier, password);
      if (error) throw error;
    });
  }

  async function handleSignUp() {
    await runAuthAction("Sign up failed", async () => {
      normalizeEmail(identifier);
      validateNewPassword(password);
      if (password !== confirmation) throw new Error("Enter the same password in both fields.");
      const { data, error } = await signUp(identifier, password);
      if (error) throw error;
      setPassword("");
      setConfirmation("");
      if (!data.session) Alert.alert("Check your email", "If this address is eligible for signup, you will receive an email to confirm your account. Confirm your email, then return to MATRIX2 to sign in.");
    });
  }

  async function handleResendConfirmation() {
    await runAuthAction("Verification email failed", async () => {
      const { error } = await resendConfirmationEmail(identifier);
      if (error) throw error;
      Alert.alert("Check your email", "If your account is awaiting verification, a new confirmation link has been sent. Confirm your email, then return to MATRIX2 to sign in.");
    });
  }

  async function handleGoogleSignIn() {
    await runAuthAction("Google sign in failed", async () => {
      const { error } = await signInWithGoogle();
      if (error) throw error;
    });
  }

  async function handleForgotPassword() {
    await runAuthAction("Reset request failed", async () => {
      const { error } = await requestPasswordReset(resetEmail);
      if (error) throw error;
      Alert.alert("Check your email", "If an account exists for this email, you will receive a reset link. Open the email on any device and choose your new password on the secure MATRIX2 page.");
      setForgotPassword(false);
    });
  }


  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.backdrop}>
        <View style={[styles.glowOrb, styles.glowOrbPrimary]} />
        <View style={[styles.glowOrb, styles.glowOrbAccent]} />
      </View>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, compact && styles.scrollContentCompact]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.heroCard, compact && styles.heroCardCompact]}>
            <View style={styles.brandRow}>
              <View style={styles.logoBadge}>
                <MaterialCommunityIcons
                  name="scooter-electric"
                  size={32}
                  color="#7A0019"
                />
              </View>
              <Text style={styles.brandEyebrow}>MATRIX2</Text>
            </View>
            <Text style={[styles.title, compact && styles.titleCompact]}>Every ride. A little smarter.</Text>
            <Text style={styles.subtitle}>
              Your city is waiting. Connect your scooter and make the most of
              every mile.
            </Text>
            <View style={styles.featureRow}>
              <View style={styles.featureChip}>
                <MaterialCommunityIcons
                  name="speedometer"
                  size={14}
                  color="#7A0019"
                />
                <Text style={styles.featureText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Live stats</Text>
              </View>
              <View style={styles.featureChip}>
                <MaterialCommunityIcons
                  name="map-marker-path"
                  size={14}
                  color="#7A0019"
                />
                <Text style={styles.featureText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Find your way</Text>
              </View>
              <View style={styles.featureChip}>
                <MaterialCommunityIcons
                  name="battery-charging"
                  size={14}
                  color="#7A0019"
                />
                <Text style={styles.featureText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Stay charged</Text>
              </View>
            </View>
          </View>

          <View style={[styles.card, compact && styles.cardCompact]}>
            <Text style={styles.formTitle}>
              {forgotPassword ? "Reset your password" : creatingAccount ? "Create your account" : "Welcome back"}
            </Text>
            <Text style={styles.formHint}>
              {forgotPassword
                ? "Enter your account email and we’ll send you a secure reset link."
                : creatingAccount ? "A real email is required for account recovery. Use at least 12 characters for your password." : "Sign in with your account email."}
            </Text>

            {forgotPassword ? (
              <>
                <View style={styles.inputRow}>
                  <MaterialCommunityIcons
                    name="email-outline"
                    size={20}
                    color="#8B6B73"
                  />
                  <TextInput
                    accessibilityLabel="Account email"
                    value={resetEmail}
                    onChangeText={setResetEmail}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    placeholder="Email address"
                    placeholderTextColor="#8B6B73"
                    style={styles.input}
                    onSubmitEditing={handleForgotPassword}
                  />
                </View>
                <Pressable
                  disabled={loading}
                  onPress={handleForgotPassword}
                  style={[
                    styles.primaryButton,
                    loading && styles.buttonDisabled,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="email-fast-outline"
                    size={19}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryButtonText}>Send Reset Link</Text>
                </Pressable>
                <Pressable
                  disabled={loading}
                  onPress={() => setForgotPassword(false)}
                  style={styles.linkButton}
                >
                  <MaterialCommunityIcons
                    name="arrow-left"
                    size={16}
                    color="#7A0019"
                  />
                  <Text style={styles.linkText}>Back to sign in</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.inputRow}>
                  <MaterialCommunityIcons
                    name="account-outline"
                    size={20}
                    color="#8B6B73"
                  />
                  <TextInput
                    accessibilityLabel="Email address"
                    keyboardType="email-address"
                    autoComplete="email"
                    autoCorrect={false}
                    editable={!loading}
                    value={identifier}
                    onChangeText={setIdentifier}
                    autoCapitalize="none"
                    placeholder="Email address"
                    placeholderTextColor="#8B6B73"
                    style={styles.input}
                  />
                </View>
                <View style={styles.inputRow}>
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={20}
                    color="#8B6B73"
                  />
                  <TextInput
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    onSubmitEditing={() => {
                      if (!loading) void (creatingAccount ? handleSignUp() : handleSignIn());
                    }}
                    returnKeyType="go"
                    placeholder="Password"
                    placeholderTextColor="#8B6B73"
                    style={styles.input}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? "Hide password" : "Show password"
                    }
                    onPress={() => setShowPassword((value) => !value)}
                    style={styles.eyeButton}
                  >
                    <MaterialCommunityIcons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={20}
                      color="#8B6B73"
                    />
                  </Pressable>
                </View>
                {creatingAccount && (
                  <View style={styles.inputRow}>
                    <TextInput
                      accessibilityLabel="Confirm password"
                      value={confirmation}
                      onChangeText={setConfirmation}
                      secureTextEntry={!showConfirmation}
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!loading}
                      placeholder="Confirm password"
                      style={styles.input}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={showConfirmation ? "Hide confirm password" : "Show confirm password"}
                      onPress={() => setShowConfirmation((value) => !value)}
                      style={styles.eyeButton}
                    >
                      <MaterialCommunityIcons
                        name={showConfirmation ? "eye-off-outline" : "eye-outline"}
                        size={20}
                        color="#8B6B73"
                      />
                    </Pressable>
                  </View>
                )}
                <Pressable
                  disabled={loading}
                  onPress={() => {
                    setResetEmail(identifier.includes("@") ? identifier : "");
                    setForgotPassword(true);
                  }}
                  style={styles.forgotButton}
                >
                  <MaterialCommunityIcons
                    name="key-outline"
                    size={14}
                    color="#7A0019"
                  />
                  <Text style={styles.linkText}>Forgot password?</Text>
                </Pressable>

                <Pressable
                  disabled={loading}
                  onPress={creatingAccount ? handleSignUp : handleSignIn}
                  style={[
                    styles.primaryButton,
                    loading ? styles.buttonDisabled : undefined,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>
                    {loading ? "Please wait…" : creatingAccount ? "Create Account" : "Sign In"}
                  </Text>
                  <MaterialCommunityIcons
                    name="arrow-right"
                    size={19}
                    color="#FFFFFF"
                  />
                </Pressable>

                <Pressable
                  disabled={loading}
                  onPress={handleResendConfirmation}
                  accessibilityRole="button"
                  accessibilityHint="Send a new verification link to the email address entered above"
                  style={styles.linkButton}
                >
                  <Text style={styles.linkText}>Resend verification email</Text>
                </Pressable>

                <Pressable
                  disabled={loading}
                  onPress={handleGoogleSignIn}
                  style={[
                    styles.googleButton,
                    loading ? styles.buttonDisabled : undefined,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="google"
                    size={18}
                    color="#7A0019"
                    style={styles.googleIcon}
                  />
                  <Text style={styles.googleButtonText}>
                    Continue with Google
                  </Text>
                </Pressable>

                <Pressable
                  disabled={loading}
                  onPress={() => { setCreatingAccount(!creatingAccount); setPassword(""); setConfirmation(""); setShowConfirmation(false); }}
                  style={[
                    styles.secondaryButton,
                    loading ? styles.buttonDisabled : undefined,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="account-plus-outline"
                    size={19}
                    color="#7A0019"
                  />
                  <Text style={styles.secondaryButtonText}>{creatingAccount ? "Back to Sign In" : "Create Account"}</Text>
                </Pressable>
              </>
            )}

            {loading ? (
              <ActivityIndicator color={theme.colors.primary} />
            ) : null}
          </View>
          <View style={styles.privacy}>
            <MaterialCommunityIcons
              name="shield-lock-outline"
              size={14}
              color="#8B6B73"
            />
            <Text style={styles.privacyText}>
              Connected to your ride. Designed around you.
            </Text>
          </View>
          {privacyPolicyUrl && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Privacy policy"
              onPress={() => void openPrivacyPolicy()}
              style={styles.privacy}
            >
              <Text style={styles.privacyText}>Privacy policy</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F8F5F6",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  glowOrb: {
    position: "absolute",
    borderRadius: 999,
  },
  glowOrbPrimary: {
    width: 280,
    height: 280,
    backgroundColor: "#7A0019",
    opacity: 0.14,
    top: -40,
    right: -60,
  },
  glowOrbAccent: {
    width: 220,
    height: 220,
    backgroundColor: "#C88996",
    opacity: 0.2,
    bottom: 40,
    left: -70,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 16,
    gap: 12,
    width: "100%",
    maxWidth: 510,
    alignSelf: "center",
  },
  scrollContentCompact: {
    paddingVertical: 8,
    gap: 8,
  },
  heroCardCompact: {
    padding: 12,
    gap: 6,
  },
  cardCompact: {
    padding: 12,
    gap: 6,
  },
  titleCompact: {
    fontSize: 20,
    lineHeight: 24,
  },
  heroCard: {
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.18)",
    padding: 16,
    gap: 8,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  logoBadge: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "rgba(122, 0, 25, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandEyebrow: {
    color: "#7A0019",
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  card: {
    backgroundColor: "rgba(255, 255, 255, 0.97)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.15)",
    padding: 16,
    gap: 8,
  },
  title: {
    color: "#2B141A",
    fontSize: 22,
    fontWeight: "700",
    lineHeight: 27,
    letterSpacing: -0.5,
    textAlign: "center",
  },
  subtitle: {
    color: "#6F4A54",
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  featureRow: {
    flexDirection: "row",
    flexWrap: "nowrap",
    justifyContent: "center",
    gap: 6,
  },
  featureChip: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.25)",
    backgroundColor: "rgba(122, 0, 25, 0.08)",
  },
  formTitle: {
    color: "#2B141A",
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  formHint: {
    color: "#6F4A54",
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: "#2B141A",
    paddingVertical: 11,
    fontSize: 14,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.22)",
    backgroundColor: "#FFF9FB",
    borderRadius: theme.radius.m,
    paddingHorizontal: theme.spacing.m,
  },
  primaryButton: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    minHeight: 44,
    backgroundColor: "#7A0019",
    borderRadius: theme.radius.m,
    paddingVertical: 10,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  secondaryButton: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.28)",
    borderRadius: theme.radius.m,
    backgroundColor: "#FFF3F6",
    minHeight: 44,
    paddingVertical: 10,
    alignItems: "center",
  },
  googleButton: {
    borderWidth: 1,
    borderColor: "rgba(122, 0, 25, 0.24)",
    borderRadius: theme.radius.m,
    backgroundColor: "#FFFFFF",
    minHeight: 44,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  googleIcon: {
    marginRight: 8,
  },
  googleButtonText: {
    color: "#7A0019",
    fontWeight: "700",
    fontSize: 14,
  },
  secondaryButtonText: {
    color: "#7A0019",
    fontWeight: "700",
    fontSize: 14,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  forgotButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 32,
    alignSelf: "flex-end",
    paddingVertical: 2,
  },
  linkButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "center",
    padding: 6,
  },
  linkText: {
    color: "#7A0019",
    fontSize: 13,
    fontWeight: "700",
  },
  featureText: { color: "#7A0019", fontSize: 10, fontWeight: "600", flexShrink: 1 },
  eyeButton: { paddingVertical: 10, paddingLeft: 6 },
  privacy: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  privacyText: { fontSize: 10, color: "#8B6B73" },
});
