#!/bin/zsh
# Build dist/Porphyra.app and dist/Porphyra.dmg.
set -euo pipefail
cd "${0:A:h}"

rm -rf build dist
# Without this, PyInstaller only warns and builds an app that cannot open.
uv run --frozen --group build python -c "import tkinter; tkinter.Tcl()"
mkdir -p build/Porphyra.iconset
logo=../frontend/app/web/public/favicon.png
for size in 16 32 128 256 512; do
  sips -z $size $size $logo --out build/Porphyra.iconset/icon_${size}x${size}.png >/dev/null
  sips -z $((size * 2)) $((size * 2)) $logo \
    --out build/Porphyra.iconset/icon_${size}x${size}@2x.png >/dev/null
done
iconutil --convert icns build/Porphyra.iconset --output build/Porphyra.icns

uv run --frozen --group build pyinstaller app.py \
  --noconfirm --windowed --name Porphyra \
  --icon "$PWD/build/Porphyra.icns" \
  --osx-bundle-identifier tech.a244.porphyra \
  --paths "$PWD" \
  --collect-submodules porphyra_launcher \
  --add-data "$PWD/porphyra_launcher/assets:porphyra_launcher/assets" \
  --specpath build --workpath build --distpath dist

mkdir -p build/dmg
cp -R dist/Porphyra.app build/dmg/
ln -s /Applications build/dmg/Applications
hdiutil create -volname Porphyra -srcfolder build/dmg -ov -format UDZO \
  dist/Porphyra.dmg >/dev/null
echo "Built $PWD/dist/Porphyra.dmg"
