const googleMapsAndroidApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;

module.exports = ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    // Android Google Maps aborts natively without a key, so the app must know before rendering MapView.
    hasGoogleMapsAndroidKey: !!googleMapsAndroidApiKey,
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      "react-native-maps",
      {
        androidGoogleMapsApiKey: googleMapsAndroidApiKey,
      },
    ],
  ],
});
