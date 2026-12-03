# gaming.karnehall.com — Spelbibliotek & Fältguider

Publikt, 100 % statiskt och datadrivet spelbibliotek byggt för **GitHub Pages** och smidig delning i **Discord**.

> **Integritetsprincip:** Ingen personlig information, inga spelarnamn, inga kontonamn och ingen spårning. Eventuella avbockningar i checklistor sparas enbart lokalt i besökarens egen webbläsare (`localStorage`).

## Struktur
```text
├── CNAME                    # Kopplar GitHub Pages till gaming.karnehall.com
├── index.html               # Startsida (Spelbiblioteket)
├── app.js                   # Logik för startsidan (läser data/games.json)
├── styles.css               # Gemensamt mörkt tema för hela biblioteket
├── data/
│   ├── games.json           # Register över alla spel på startsidan
│   ├── ships.json           # Star Citizen: skepp, vapenbuilds & komponenter
│   ├── salvage.json         # Star Citizen: sökbar komponent-fusklapp
│   ├── blueprints.json      # Star Citizen: fraktioner & blueprint-tracker
│   ├── guides.json          # Star Citizen: FPS-loot, 2 SCU-låda, crafting & 5.0 PTU
│   ├── wot-maps.json        # World of Tanks: 22 kartor (10×10-zoner & 30-sek tips)
│   └── wot-guides.json      # World of Tanks: Holiday Ops 2027, vagnar & Equipment 2.0
├── star-citizen/
│   ├── index.html           # Star Citizen Fältwiki (/star-citizen/)
│   └── sc.js                # Logik för Star Citizen-wikin
└── wot/
    ├── index.html           # World of Tanks (WoT) Tvåläges Fältwiki (/wot/)
    ├── wot.css              # Tilläggsstilar för 30-sek kartväljare & minimap
    └── wot.js               # Logik för 30-sek kartguide & Holiday Ops-checklista
```

## Lägga till ett nytt spel
1. Skapa en ny mapp för spelet (t.ex. `mitt-spel/index.html`) och länka in `../styles.css`.
2. Lägg till spelet som en ny post i `data/games.json`.
3. Pusha till `main` — GitHub Pages publicerar automatiskt inom ~30 sekunder.

## Publicera på GitHub Pages (Engångsinställning)
1. **DNS (CNAME):** Skapa en CNAME-post för `gaming` som pekar på `<ditt-github-användarnamn>.github.io`.
2. **GitHub Pages:** Aktivera Pages i repots **Settings → Pages** (`Deploy from a branch` → `main` / `/ (root)`), kontrollera att Custom domain är `gaming.karnehall.com` och kryssa i **Enforce HTTPS**.
