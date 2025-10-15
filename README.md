# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Environment configuration

Set the following environment variables so Kendo UI works without watermarks and with company theme:

- `EXPO_PUBLIC_KENDO_LICENSE`: URL to your Kendo UI license script. If not set, Kendo UI components may render with a watermark.
- `EXPO_PUBLIC_KENDO_THEME`: URL to the Kendo theme CSS to apply your company theme. If not set, the company theme will not be loaded (the default theme will be used).

Example `.env` file at the project root:

```bash
# Kendo UI license script URL
EXPO_PUBLIC_KENDO_LICENSE=https://your.cdn.example.com/kendo/license.js

# Company Kendo theme CSS
EXPO_PUBLIC_KENDO_THEME=https://your.cdn.example.com/kendo/themes/company-theme.css
```

Notes:
- Expo only exposes variables prefixed with `EXPO_PUBLIC_` to the app bundle.
- After changing `.env`, restart the dev server for changes to take effect.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
