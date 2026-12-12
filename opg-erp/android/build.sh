#!/usr/bin/env bash
# Builds the APK without Android Studio or Gradle — only Debian packages.
#   sudo apt-get install -y aapt apksigner zipalign android-sdk-platform-23 \
#                           libandroid-23-java default-jdk-headless dalvik-exchange
# Then:  ./build.sh
set -e
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
# keystore/ is deliberately NOT wiped: the signing key must stay the same across builds,
# or Android refuses to install the new APK over the installed one.
mkdir -p keystore
rm -rf obj out && mkdir -p obj out

aapt package -f -m -J src -M AndroidManifest.xml -S res -I "$JAR"
javac -source 8 -target 8 -nowarn -bootclasspath "$JAR" -classpath "$JAR" -d obj $(find src -name "*.java")
dalvik-exchange --dex --min-sdk-version=21 --output=out/classes.dex obj
# -0 arsc keeps resources.arsc uncompressed: Android 11+ refuses to install otherwise
aapt package -f -0 arsc -M AndroidManifest.xml -S res -I "$JAR" -F out/app.unaligned.apk
(cd out && aapt add -k app.unaligned.apk classes.dex)

[ -f keystore/opg.keystore ] || keytool -genkeypair -keystore keystore/opg.keystore -alias opg \
  -storepass opgerp123 -keypass opgerp123 -keyalg RSA -keysize 2048 -validity 10950 \
  -dname "CN=O.P. Gupta Constructions, OU=ERP, O=OPG, L=Meerut, S=Uttar Pradesh, C=IN"

zipalign -f -p 4 out/app.unaligned.apk out/app.aligned.apk
apksigner sign --ks keystore/opg.keystore --ks-pass pass:opgerp123 --key-pass pass:opgerp123 \
  --v1-signing-enabled true --v2-signing-enabled true --out out/opg-erp-1.3.apk out/app.aligned.apk
apksigner verify out/opg-erp-1.3.apk && echo "Signed OK"
ls -l out/opg-erp-1.3.apk
