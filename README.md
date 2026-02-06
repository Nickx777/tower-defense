# Cartoon Tower Defense (Web)

A BTD6-inspired (lightweight) tower defense game:
- Cartoony UI
- Place troops anywhere (not on the enemy path)
- 3 maps
- Endless waves
- Troops gain XP per kill → unlock upgrades for that troop
- HP / Wave / Money / Hotbar / Pause+Settings / Sound toggle

## Run
Because this uses `type=module`, you should run it from a local web server (not by double-clicking the HTML).

### Option A: Python
```bash
cd tower-defense
python -m http.server 5173
```
Open: http://localhost:5173

### Option B: Node (npx)
```bash
cd tower-defense
npx serve
```

## Controls
- Click a troop card in the Build panel → click on grass to place
- Click a placed troop to open upgrades
- Start Wave to begin

## Notes
- Selling refunds 70% of spent money.
- Quality setting reduces particles/outlines for smoother performance.
