# Verpackung als iOS- und Android-App (spätere Etappe)

Flutlicht ist als Web-App gebaut und kann mit Capacitor ohne Umbau als App verpackt werden. Die Datei `capacitor.config.json` ist vorbereitet.

Voraussetzungen: für Android Android Studio, für iOS ein Mac mit Xcode und ein Apple-Entwicklerkonto (99 US-Dollar pro Jahr). Für Google Play fallen einmalig 25 US-Dollar an.

```
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npm run build
npx cap add android
npx cap add ios
npx cap sync
npx cap open android   (oder ios)
```

In der App gibt es keine eigene Serveradresse. Für Cloud und Online-Ligen tragen Sie unter Einstellungen die Adresse Ihres öffentlich erreichbaren Servers ein (mit HTTPS).
