# OPG ERP — Android app

A shell around the live ERP website. **The screens come from the server**, so any change made in
the ERP is in the app the next time it is opened. A new APK is only needed when the app's name,
icon or permissions change — not for day-to-day changes.

## The built APK

The ready-made APK (`opg-erp-<version>.apk` in this folder) is built and signed. The ERP serves it
automatically — staff install it from `/download`, and Admin → Android App has a Download button.
Publishing a rebuilt APK on that page replaces it.

## First run

The app asks for the **ERP server address** once and remembers it. Use **https** — on plain http
Android blocks the camera and GPS, so live photos and field staff location stop working silently.
To point it somewhere else later: **menu → Change server**.

## Rebuilding

No Android Studio and no Gradle needed:

```
sudo apt-get install -y aapt apksigner zipalign android-sdk-platform-23 \
                        libandroid-23-java default-jdk-headless dalvik-exchange
./build.sh
```

The APK lands in `out/`.

## What the shell handles

- Camera permission for the in-page live photo
- Location permission for field staff tracking
- File picker, when the photo policy allows uploads
- Downloads (Excel, QR, bills) handed to the phone
- Hardware back walks the ERP's own history
- Menu → Reload, menu → Change server
- A plain "no connection" screen instead of a browser error

## Why the manifest says targetSdk 34

Android 14 refuses to install an app targeting below 23, and Android 15 refuses below 24.
The code only calls APIs that exist on 23, so it still compiles against the API 23 jar, but the
manifest must declare a modern target or modern phones reject the APK outright. For the same
reason `resources.arsc` is stored uncompressed (`aapt -0 arsc`).

## Why startup looks the way it does

The first screen is a plain form built in code, not a dialog, and `onCreate` is wrapped so that
anything unexpected is printed on screen instead of closing the app. The theme keeps an action bar
on purpose — the overflow menu is the only way to reach **Reload** and **Change server**.

## Signing

`build.sh` creates a self-signed keystore the first time. That is fine for installing directly from
the website. For the Play Store, use your own keystore and keep it safe — losing it means you can
never update the app.
