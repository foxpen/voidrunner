<div align="center">

<a href="https://voidrunner1.netlify.app/"><img src="docs/screenshots/hero.webp" alt="VOID RUNNER: a glowing black hole and the game title" width="100%"></a>

# VOID RUNNER

**A cinematic roguelike space shooter that runs in your browser.**<br>
Fight through ten rounds, build an absurd arsenal, beat three cosmic monsters and jump through hyperspace, closer and closer to a black hole.

## [▶ PLAY NOW: voidrunner1.netlify.app](https://voidrunner1.netlify.app/)

Free. No download. No account. Mouse and keyboard, gamepad or touch.

</div>

---

<img src="docs/screenshots/jump.webp" alt="VOID RUNNER gameplay" width="100%">

## About the game

You pilot one small ship on the edge of a black hole. Every round pulls you closer to it, and you can see it grow. Enemies come in waves and hordes, every level gives you a choice of three cards, and no two runs end up with the same ship.

- **Every run is a new build.** 8 weapons, 31 upgrade cards and 8 hidden synergies that switch on when your cards fit together.
- **Weapons evolve.** Max a weapon out, own the right passive, and your shotgun becomes Dragon Breath.
- **Enemies hunt in squads.** From round three they surround you and strike one by one. Find the gap, flip the ship, or ram a wreck into them.
- **Rounds break the pattern.** One moment you are clearing a horde, the next you are behind the ship, weaving through an asteroid swarm.
- **Three giant bosses.** A living ship, a medusa that blinks across the map and a leviathan as long as the screen.
- **It goes on after the story.** Every new system is a different place: twin suns, giant rings, a ship graveyard, a pulsar, a living reef. A fourth boss waits out there.
- **A hangar you can walk around.** Spend crystals on permanent upgrades, change ships and look at your trophies.

## Screenshots

| | |
|:---:|:---:|
| <img src="docs/screenshots/battle.webp" alt="A battle with a horde in front of the black hole"><br>**The black hole grows every round** | <img src="docs/screenshots/asteroid-swarm.webp" alt="Flying behind the ship through asteroids and a golden ring"><br>**Asteroid swarm, seen from behind the ship** |
| <img src="docs/screenshots/boss-nemesis.webp" alt="Nemesis aiming a salvo at the player"><br>**Nemesis, the Living Ship** | <img src="docs/screenshots/boss-medusa.webp" alt="Medusa of the Void closing a ring of shots around the ship"><br>**Medusa of the Void** |
| <img src="docs/screenshots/boss-leviathan.webp" alt="The leviathan stretching across the screen"><br>**Leviathan of the Horizon** | <img src="docs/screenshots/hyperspace.webp" alt="The ship flying toward a golden ring in the hyperspace tunnel"><br>**Hyperspace** |
| <img src="docs/screenshots/solar-storm.webp" alt="A solar wave coming, with safe shadows behind big rocks"><br>**Solar storm: hide in the shadows** | <img src="docs/screenshots/hangar.webp" alt="The 3D hangar with the ship and the pilot"><br>**The hangar** |

## How a run works

1. **Shoot and collect.** Green orbs are XP, crystals are money for the hangar.
2. **Level up and pick a card.** A new weapon, a passive, an active item or a stronger ultimate.
3. **Evolve and combine.** A level 3 weapon plus its matching passive turns into something much bigger.
4. **Beat the boss.** One waits after round 4, one after round 7 and the last one at the end.
5. **Jump.** Survive the tunnel with your jump stability intact to earn a bonus.
6. **Come back stronger.** Crystals stay with you even when you lose.

<img src="docs/screenshots/upgrades.webp" alt="Choosing one of three upgrade cards" width="100%">

### Special rounds

| Round | What you do |
|---|---|
| ☄️ **Asteroid Swarm** | The camera drops behind your ship. Dodge the rocks, shoot the brittle ones and fly through the golden rings. |
| 📦 **Raid the Convoy** | Freighters are running away. Shoot down at least four before they escape. |
| 📡 **Light the Beacons** | Hold your ground inside the ring until each beacon is charged. |
| 🌀 **Zero Gravity** | Your engines are dead. Every shot pushes you the other way, and there is no up or down. Reach three gates. |
| ☀️ **Solar Storm** | Hide behind a big rock before each wave burns across the map. |

### Weapons and their evolutions

You can carry three weapons at once, so choose well.

| Weapon | Evolves into | With this passive |
|---|---|---|
| Basic Laser | 🔆 **Hyperlaser** | Rapid Fire |
| Shotgun | 🐉 **Dragon Breath** | Incendiary Rounds |
| Orbit Orbs | 🪐 **Rings of Saturn** | Faster Ship |
| Homing Missile | ☄️ **Star Hunter** | Sharper Weapons |
| Plasma Ring | 🌟 **Supernova** | Extra Lives |
| Tesla Arc | 🌩️ **Tempest** | Arc Module |
| Rocket Salvo | 🐝 **The Swarm** | Pickup Field |
| Railgun | ⚔️ **Doomsday Beam** | Crit Module |

On top of that you get one **ultimate** (Nova, Star Beam or Black Hole) and one **active item** (Emergency Shield, Shockwave or Time Warp).

### Ships

| Ship | Speed | Lives | Dashes | For |
|---|:---:|:---:|:---:|---|
| **Scout** | ★★★ | 4 | 3 | Dodging everything |
| **Fighter** | ★★ | 4 | 2 | Your first run |
| **Fortress** | ★ | 6 | 1 | Taking hits and staying in the fight |

### Game modes

**Story** has ten rounds and an ending, and then the void opens up: no more rounds, just a swarm that keeps growing. Hunt for fuel and ship parts, grow stronger, open the jump gate when you feel ready, beat what comes through and jump to a harder system. The swarm toughens up with your real firepower, bigger threats drop more XP, and optional risk beacons trade a tougher swarm for faster upgrades. **Endless** skips the story and starts that flight from zero, with a bare ship. **Hardcore** is the story on a single life: no upgrade adds another one, only armor and shields can save you.

## Controls

| Action | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Fly | `WASD` or arrows | Left stick | Drag |
| Aim | Mouse | Right stick | The way you fly |
| Ultimate | `Space` or left click | `A` | Tap |
| Dash | `Shift` or right click | `B` | Button |
| Flip and fly the other way | Dash twice, fast | `B` twice | Button twice |
| Active item | `E` | `X` | Button |
| Pause | `Esc` or `P` | `Start` | Button |

Your weapons fire on their own. You steer, aim and survive.

## Under the hood

- Written in plain JavaScript, with no game engine and no framework.
- A custom WebGL2 renderer draws the ray-marched black hole, volumetric fog, normal-mapped ships and the hyperspace tunnel.
- Enemies and bosses break into glowing pieces, and thousands of sparks run entirely on the GPU.
- The music and sound effects are synthesised live in the browser. There are five soundtracks to choose from.
- Graphics quality adapts to your device, and there is a simple 2D fallback when WebGL2 is missing.

### Run it locally

You need [Node.js](https://nodejs.org/) 18 or newer. There is nothing to install.

```bash
git clone https://github.com/foxpen/voidrunner.git
cd voidrunner
npm start
```

Then open <http://localhost:3443>.

## License

© 2026 foxpen. **All rights reserved.** You are welcome to play the game, share the link and make videos or streams of it. Copying, modifying, republishing or selling the game, its code or its art is not allowed without written permission. See [LICENSE](LICENSE).

<div align="center">

### [▶ PLAY VOID RUNNER](https://voidrunner1.netlify.app/)

If you enjoyed it, leave a ⭐. It helps other players find the game.

<sub>browser game · space shooter · roguelike · bullet heaven · survivors-like · WebGL2 · JavaScript · HTML5 game</sub>

</div>
