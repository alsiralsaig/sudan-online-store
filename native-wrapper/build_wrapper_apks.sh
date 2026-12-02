#!/bin/bash
# بناء وتوقيع تطبيقات سند الثلاثة — كل واحد بمعرّفه ومفتاحه الخاص
set -e
cd "$(dirname "$0")"
export JAVA_HOME=/home/user/.toolchain/jdk17
export ANDROID_HOME=/home/user/.toolchain/android-sdk
export GRADLE_USER_HOME=/home/user/.gradlehome
export PATH=/home/user/.toolchain/jdk17/bin:$PATH
BT=$ANDROID_HOME/build-tools/35.0.0
OUT=/home/user/dist-apk
mkdir -p "$OUT"

if [ ! -x ./gradlew ]; then chmod +x ./gradlew; fi

build_one() { # $1=appKey $2=appId $3=appQuery $4=label $5=theme $6=uaTag
  local key=$1 id=$2 query=$3 label=$4 theme=$5 ua=$6
  local props=$PWD/app/sanad.props
  cat > "$props" <<EOF
appId=$id
appKey=$key
versionCode=6
versionName=1.5.0
host=sudan-online-store-eta.vercel.app
startUrl=https://sudan-online-store-eta.vercel.app/?app=$query
theme=$theme
uaTag=$ua
label=$label
EOF
  ./gradlew assembleRelease -PsanadProps="$props" --no-daemon --console=plain -q -Dorg.gradle.jvmargs="-Xmx760m -XX:MaxMetaspaceSize=300m"
  local src=app/build/outputs/apk/release/sanad-$key-1.5.0-vc6.apk
  [ -f "$src" ] || src=$(ls -t app/build/outputs/apk/release/*.apk | head -1)
  local dst="$OUT/sanad-$key-1.5.0-$id.apk"
  cp "$src" "$dst"
  local pass=$(grep -oP 'password:\s*\K\S+' /home/user/sanad-signing-keys/$key/signing-key-info.txt | head -1)
  $BT/zipalign -p -f 4 "$dst" "$dst.aligned"
  $BT/apksigner sign --ks /home/user/sanad-signing-keys/$key/signing.keystore --ks-pass "pass:$pass" --key-pass "pass:$pass" --ks-key-alias sanad --out "$dst" "$dst.aligned"
  rm -f "$dst.aligned"
  rm -f "$dst.idsig"
  echo "OK $dst"
}

build_one merchant sd.sanad.merchant merchant "سند كاشير"  "%23047857" SanadMerchant
build_one client   sd.sanad.client   client   "سند سوق"    "%2303694b" SanadClient
build_one admin    sd.sanad.admin    super_admin "سند إدارة" "%23111827" SanadPlatformAdmin
