export default ({ config }) => ({
  ...config,
  name: process.env.APP_VARIANT === "preview" ? "MATRIX2 Preview" : config.name,
  scheme: process.env.APP_VARIANT === "preview" ? "matrix2-preview" : config.scheme,
  plugins: Array.from(new Set([...(config.plugins ?? []), "expo-web-browser", "expo-font"])),
  ios: {
    ...config.ios,
    config: {
      ...config.ios?.config,
      googleMapsApiKey:
        process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY ||
        process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
    },
  },
  android: {
    ...config.android,
    package: process.env.APP_VARIANT === "preview"
      ? `${config.android.package}.preview`
      : config.android.package,
    config: {
      ...config.android?.config,
      googleMaps: {
        apiKey:
          process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY ||
          process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
      },
    },
  },
});
