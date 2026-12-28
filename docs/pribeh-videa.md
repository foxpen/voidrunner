# VOID RUNNER: příběh a zadání pro videa

Jak postupovat:

1. Vytvoř dva referenční obrázky (pilot a loď) z části 2.
2. Přikládej je jako předlohu ke každému záběru, kde pilot nebo loď jsou.
3. Zkopíruj anglický text záběru do nástroje na video. Každý text funguje samostatně.
4. Hotové soubory předej podle části 5.

## 1. Příběh

Slunce slábne a nikdo neví proč. Zima na Zemi je každý rok delší. Pak zachytíme pravidelný signál a stopa vede k černé díře, v jejímž středu je červí díra, tedy průchod jinam. Všichni, kdo se za signálem vydali, zmizeli. V hangáru zbývá poslední loď, mechanik, navigátor a jeden pilot. S každým kolem je pilot černé díře blíž a do cesty se mu staví živé bytosti: Nemesis, Medúza a Leviathan. Nejsou to stroje ani nájezdníci, průchod se jimi brání. Za posledním z nich čeká odpověď na otázku, kdo signál vysílá.

**Kdo je pilot.** Poslední, kdo ještě umí a chce letět. Nemá jméno a nikdy mu není vidět do tváře, takže jím může být každý hráč. Poznáš ho podle korálové šály.

**Co je signál (doporučené rozuzlení).** Vysílají ho piloti, kteří zmizeli. Přežili na druhé straně a ze svých lodí postavili maják, aby další našli cestu. Tam také zjistili, proč Slunce hasne: průchod mu odsává světlo a na druhé straně z něj roste mladá hvězda. Když padne poslední strážce, proud se obrátí a světlo se začne vracet domů. Pilot už se vrátit nemůže, ale není sám.

**Oč jde.** Když pilot neuspěje, Slunce zhasne a s ním i život na Zemi.

**Proč to sedí se hrou.** Rozuzlení navazuje na věty, které už pro hru existují:

| Věta | Co znamená |
|---|---|
| „Jestli tohle slyšíš... dostal ses blíž než kdokoliv před tebou.“ | Vzkaz zmizelých pilotů |
| „Tohle není jen černá díra. Ona reaguje.“ | Průchod vnímá, že se někdo blíží |
| „Tohle není objekt. Je to reakce.“ | Strážci jsou obrana průchodu |
| „Cesta zpátky neexistuje.“ | Vrátí se světlo, pilot ne |
| „Tohle není náš vesmír. Ten signál... je jiný.“ | Místo jednoho vzkazu odpovídá mnoho hlasů |

## 2. Nejdřív: referenční obrázky a společný zákaz

Vygeneruj několik verzí, vyber jednu od každého a dál používej jen ji.

### Obrázek pilota

```text
Character reference image, full body, standing relaxed, three-quarter front view, plain dark graphite background, even soft light, entire figure visible from helmet to boots, one person only. The pilot: slim adult astronaut in a matte cream-sand spacesuit with petrol teal pads on the shoulders, upper arms and knees, graphite gloves, belt and boots, a petrol teal backpack, a thick coral fabric scarf around the neck, and a rounded cream helmet with amber stripes and a wide amber-brown visor that fully hides the face. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Obrázek lodi

```text
Vehicle reference image, three-quarter front view from slightly above, entire ship visible, plain dark graphite background, even soft light, one ship only. The ship: small slender one-seat spacecraft with a long needle nose, matte petrol teal hull, cream trim panels, swept-back delta wings, two tiny fins near the nose, a dark glass canopy and two round engines side by side at the back with a soft pale cyan glow. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

Ve hře si hráč vybírá ze tří lodí. Tohle je Průzkumník, protože jeho petrolejová barva nejlíp ladí s videem. Bojovník je modrý a Pevnost zelená.

### Společný zákaz (negative prompt)

Vlož ho do pole „negative prompt“ u každého obrázku i videa. Když ho nástroj nemá, vynech ho.

```text
text, letters, subtitles, captions, logo, watermark, user interface, visible human face, extra people, extra limbs, deformed hands, changing costume, changing ship design, aggressive red, neon colors, purple, magenta, grey fog, haze, glossy surfaces, chrome, plastic look, lens flare overload, shaky camera, fast zoom, flicker, strobing, cuts, split screen, photorealistic live action, flat 2D cartoon, blurry, low quality
```

## 3. Úvod: 6 záběrů, celkem 38 s

Pustí se po kliknutí na „Nová hra“ a půjde přeskočit. Když nástroj neumí přesnou délku, zvol nejbližší delší. Přebytek se ustřihne.

### Záběr 1: Slunce hasne (6 s) → `uvod-1.mp4`

- **Co se děje:** Zamrzlé pobřežní městečko v poledne. Slunce je bledé a přes jeho okraj se pomalu šíří tmavé skvrny. V oknech se svítí.
- **Vypravěč:** „Naše Slunce hasne. Každá zima je delší než ta předchozí.“
- **Zvuk:** Tichý vítr, praskání ledu, jeden hluboký tón.

```text
A small coastal town at midday, frozen sea, snow on the rooftops, warm amber lights in the windows. Above it hangs a weak, pale amber sun; dark graphite patches slowly spread across its disk and the daylight on the snow gently dims. The camera slowly rises from the rooftops toward the sun. The mood is quiet, melancholic and hopeful. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Záběr 2: Signál (6 s) → `uvod-2.mp4`

- **Co se děje:** Navigátor stojí ve tmavé místnosti u mapy hvězd. Nad stolem se rozsvítí malá černá díra a z jejího středu vychází pravidelný pulz.
- **Vypravěč:** „Pak se z černé díry ozval signál. Někdo tam je.“
- **Zvuk:** Ticho, pak pravidelné měkké pípnutí jako tlukot srdce.

```text
A dark navigation room inside a space hangar. The navigator, an astronaut in a matte graphite suit with coral pads, a coral scarf, cream stripes and an amber visor that hides the face, leans over a round map table. Above the table floats a small projection of a black hole: a black sphere with a thin amber ring. A soft teal ring of light pulses out of its center, three calm regular beats, and lights the room each time. The navigator slowly raises their head. The camera slowly pushes in toward the table. The projection shows only simple shapes. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Záběr 3: Poslední loď (7 s) → `uvod-3.mp4`

- **Co se děje:** Hangár. Mechanik dokončí svár na lodi a ustoupí. Navigátor pokývne. Pilot s korálovou šálou jde pomalu k lodi.
- **Vypravěč:** „Kdo letěl za ním, ten zmizel. Nám zbývá poslední loď.“
- **Zvuk:** Dozvuk svářečky, kroky na kovu, vzdálený pulz signálu.

```text
A spacious hangar with graphite walls and warm amber work lamps, one small spacecraft standing on its landing gear in the middle. The mechanic finishes a weld, a few amber sparks fall, and steps back. The navigator stands nearby and gives a small nod. The pilot, seen from behind, walks calmly toward the ship. The camera follows the pilot slowly at shoulder height. The pilot: slim adult astronaut in a matte cream-sand spacesuit with petrol teal pads on the shoulders, upper arms and knees, graphite gloves, belt and boots, a petrol teal backpack, a thick coral fabric scarf around the neck, and a rounded cream helmet with amber stripes and a wide amber-brown visor that fully hides the face. The ship: small slender one-seat spacecraft with a long needle nose, matte petrol teal hull, cream trim panels, swept-back delta wings, two tiny fins near the nose, a dark glass canopy and two round engines side by side at the back with a soft pale cyan glow. The mechanic: astronaut in a matte burnt-amber suit with graphite pads and a dark visor. The navigator: astronaut in a graphite suit with coral pads, a coral scarf, cream stripes and an amber visor. No faces are visible. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Záběr 4: Start (5 s) → `uvod-4.mp4`

- **Co se děje:** Vrata hangáru jsou otevřená do vesmíru. Loď se zvedne a hladce vyletí ven, vzadu zůstanou dvě malé postavy.
- **Vypravěč:** „Jeden pilot. Jedna loď. Jediná šance.“
- **Zvuk:** Motory se rozeznějí a venku zvuk skoro zmizí.

```text
View from inside a dark hangar toward a huge open gate with stars outside. The small ship hovers just above the floor, its engines brighten, and it glides smoothly out through the gate into space, getting smaller. Two small astronaut silhouettes stand still at the edge of the gate, watching, lit by warm amber light. The camera stays almost still with a very slow push forward. The ship: small slender one-seat spacecraft with a long needle nose, matte petrol teal hull, cream trim panels, swept-back delta wings, two tiny fins near the nose, a dark glass canopy and two round engines side by side at the back with a soft pale cyan glow. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Záběr 5: Černá díra (7 s) → `uvod-5.mp4`

- **Co se děje:** Loď je jen drobná tečka před obrovskou černou dírou. Světlo se kolem ní ohýbá a z jejího středu projde slabý pulz.
- **Vypravěč:** „Je tam průchod. A něco v něm ví, že letíme.“
- **Zvuk:** Hluboký, pomalu sílící tón. Pulz signálu je blíž.

```text
Deep space, enormous scale. The tiny ship flies away from the camera toward a gigantic black hole that fills most of the frame. Starlight bends around it. A faint teal ring of light pulses once from the exact center of the darkness and passes over the ship. The camera drifts slowly forward behind the ship. The ship: small slender one-seat spacecraft with a long needle nose, matte petrol teal hull, cream trim panels, swept-back delta wings, two tiny fins near the nose, a dark glass canopy and two round engines side by side at the back with a soft pale cyan glow. The black hole: a perfectly black sphere with a thin bright amber ring and a wide tilted disk of glowing amber and cream dust. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Záběr 6: Vzkaz (7 s) → `uvod-6.mp4`

- **Co se děje:** Kabina zboku. Pilot letí v tichu, na přilbě se třikrát měkce rozsvítí odraz signálu. Pilot pomalu zvedne hlavu a záběr potemní.
- **Vypravěč:** „Jestli tohle slyšíš... dostal ses blíž než kdokoliv před tebou.“
- **Zvuk:** Šum rádia, pak cizí klidný hlas. Nakonec úplné ticho.
- **Pozor:** tuhle větu neříká vypravěč, ale hlas ze signálu. Namluvená je v záloze na Ploše, `Voidrunner-zaloha/audio/narration/1.mp3`, takže ji nemusíš nahrávat znovu.

```text
Inside a small one-seat cockpit, side view of the pilot from the chest up, hands resting on the controls. Warm amber light from outside falls on the helmet. A soft teal light pulses three times across the visor and the cockpit. The pilot slowly lifts their head and looks ahead. The camera moves in very slowly, and in the last second the light gently fades to darkness. The pilot: slim adult astronaut in a matte cream-sand spacesuit with petrol teal pads on the shoulders, upper arms and knees, graphite gloves, belt and boots, a petrol teal backpack, a thick coral fabric scarf around the neck, and a rounded cream helmet with amber stripes and a wide amber-brown visor that fully hides the face. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

## 4. Tři krátká videa během hry, celkem 21 s

Po každém bossovi hra sama ukáže detail pilotovy přilby a hyperprostorový skok. Tahle videa proto přilbu zblízka ani skok neobsahují. První dvě patří hned po výhře, ještě před přilbu. Poslední patří až za závěrečný skok.

### Po bossovi ve 4. kole: Nemesis, živá loď (6 s) → `po-bossovi-4.mp4`

- **Co se děje:** Obří rejnok přestane bojovat, složí křídla a rozpadne se na jantarové jiskry. Všechny odplují k černé díře.
- **Vypravěč:** „Nebyla to jen loď. Byla živá. A něco hlídala.“
- **Zvuk:** Dlouhý hluboký zpěv podobný velrybímu, který se vzdaluje.

```text
Deep space. A gigantic manta-like creature calmly folds its wings and dissolves from the wingtips inward into thousands of warm amber sparks. The sparks drift in one long stream toward a distant black hole with an amber ring. The tiny ship floats in the foreground, still and small. The scene is peaceful and sad, without any explosion. The camera slowly pulls back. The creature: a gigantic living space manta ray, dark petrol skin, wide curved wings with amber edges, overlapping cream bone plates on its back, small round amber glowing spots and a very long thin tail. The ship: small slender one-seat spacecraft with a long needle nose, matte petrol teal hull, cream trim panels, swept-back delta wings, two tiny fins near the nose, a dark glass canopy and two round engines side by side at the back with a soft pale cyan glow. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Po bossovi v 7. kole: Medúza z prázdnoty (7 s) → `po-bossovi-7.mp4`

- **Co se děje:** Medúza se rozplyne ve světelná vlákna. Za nimi se objeví řada opuštěných lodí, které míří k průchodu, a na každé bliká světlo ve stejném rytmu jako signál.
- **Vypravěč:** „Ty lodě znám. Letěly před námi. A pořád vysílají.“
- **Zvuk:** Skleněné cinkání, pak pulz signálu, ke kterému se přidávají další.

```text
Deep space. A gigantic jellyfish creature gently comes apart into long thin threads of pale teal light that drift aside like a curtain. Behind them a line of several old, empty, weathered cream and graphite spacecraft becomes visible, leading into the distance toward a black hole with an amber ring. On each old ship one small amber lamp blinks, all in the same calm rhythm. The tiny ship floats in the foreground. The camera glides slowly forward. The creature: a gigantic space jellyfish with a ribbed dark petrol bell, pale teal translucent bands, small glowing teal dots along its rim, lace-like arms and long thin tentacles. The ship: small slender one-seat spacecraft with a long needle nose, matte petrol teal hull, cream trim panels, swept-back delta wings, two tiny fins near the nose, a dark glass canopy and two round engines side by side at the back with a soft pale cyan glow. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

### Konec po 10. kole: Za hranicí (8 s) → `konec.mp4`

- **Co se děje:** Loď vyletí z průchodu k mladé jantarové hvězdě. Před ní je maják postavený ze starých lodí a jeho světla se jedno po druhém rozsvěcejí. Proud zlatého světla teče zpátky průchodem k našemu Slunci.
- **Vypravěč:** „Tohle není náš vesmír. Ten signál je jiný. Vítá nás.“
- **Zvuk:** Ticho, pak se ozve mnoho hlasů a teplá, klidná hudba.

```text
The tiny ship glides out of a round dark passage into a new, warm star system with a bright young amber star. Ahead floats a large ring-shaped lighthouse station built from many old cream and graphite spacecraft joined together. Its small amber lamps light up one after another, as if greeting the ship. A wide calm river of golden light flows from the star past the ship and back into the passage. The camera slowly rises behind the ship and reveals the whole view. The mood is relief, wonder and warmth. The ship: small slender one-seat spacecraft with a long needle nose, matte petrol teal hull, cream trim panels, swept-back delta wings, two tiny fins near the nose, a dark glass canopy and two round engines side by side at the back with a soft pale cyan glow. Cinematic stylized 3D animation, hand-painted textures with visible brush strokes, strong dark ink-like contours, matte surfaces, dramatic cinematic light with deep clean shadows, color palette of petrol teal, coral, graphite, cream and amber, crisp clear air, wide 16:9 frame, slow and steady camera.
```

## 5. Jak soubory předat

| Co | Jak |
|---|---|
| Poměr stran | 16:9 na šířku |
| Rozlišení | 1920 × 1080 |
| Snímky | 24 nebo 30 za sekundu, u všech videí stejně |
| Formát | MP4, kodek H.264 |
| Velikost | každý soubor do 8 MB |
| Text v obraze | žádný, ani titulky nebo logo. Titulky přidá hra. |
| Názvy | `uvod-1.mp4` až `uvod-6.mp4`, `po-bossovi-4.mp4`, `po-bossovi-7.mp4`, `konec.mp4` |

**Vypravěč:** pošli ho zvlášť jako MP3 se stejným názvem, třeba `uvod-1.mp3`, nebo vůbec. Ve videu hlas být nesmí, jinak by nešel vypnout ani opravit. Hudba a ruchy ve videu být můžou.

**Důležité místo v obraze:** loď a pilota drž spíš uprostřed. Na mobilu se okraje můžou oříznout a dole budou titulky.

**Než soubory pošleš, zkontroluj:**

- Pilot má v každém záběru krémový oblek, korálovou šálu a jantarové hledí.
- Loď má pořád stejný tvar a barvu.
- Nikde není písmo, cizí logo ani lidská tvář.
- Kamera se netřese a obraz nebliká.

Když se některý záběr nepovede, vygeneruj znovu jen ten jeden. Začni záběrem 3. Je v něm pilot, loď i posádka, takže hned uvidíš, jestli nástroj drží jednotný vzhled.
