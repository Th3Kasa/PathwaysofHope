# Favicon Implementation Notes

## Files to Create in /public/

### 1. favicon.ico
Base ICO format (32x32)

### 2. favicon-16x16.png (16x16)
Favicon for browser tabs

### 3. favicon-32x32.png (32x32)
Desktop shortcut icon

### 4. apple-touch-icon.png (180x180)
iOS home screen icon

### 5. android-chrome-192x192.png
Android manifest icon (medium)

### 6. android-chrome-512x512.png
Android manifest icon (large)

## Generation Command (PowerShell with ImageMagick)
```powershell
cd public
magick.exe logo.png -resize 16x16 favicon-16x16.png
magick.exe logo.png -resize 32x32 favicon-32x32.png
magick.exe logo.png -resize 180x180 apple-touch-icon.png
magick.exe logo.png -resize 192x192 android-chrome-192x192.png
magick.exe logo.png -resize 512x512 android-chrome-512x512.png
magick.exe favicon-32x32.png favicon.ico
```

## Update src/app/layout.tsx metadata
Add icons array:
```typescript
icons: [
  { rel: "icon", url: "/favicon.ico" },
  { rel: "apple-touch-icon", url: "/apple-touch-icon.png" },
  { rel: "manifest", url: "/manifest.webmanifest" }
]
```