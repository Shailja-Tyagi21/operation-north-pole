# 🎄 Operation North Pole

A **cooperative Christmas party game** for a team of about 10 people in the same room. Everyone plays on their own phone,
and the action happens on one big screen (a laptop plugged into a TV or projector).

> The Grinch has drained the Christmas Spirit from Santa's sleigh. Over 7 challenges, the whole team works
> **together** to refill it. There are no teams and no losers: you win or lose as one group of elves.

About **1 hour** with the default settings. It works with 3–24 players and is designed for around 10.

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing to install: the game has zero dependencies.

```bash
npm start            # or: node server.js
```

1. On the laptop connected to the TV, open **http://localhost:3000/host** and go full screen (press **F**).
2. Players scan the **QR code** on the big screen, or type the address shown under it, on their phones.
   Phones must be on the **same Wi-Fi** as the laptop.
3. Each player picks a name and avatar and answers two quick "North Pole Profile" questions.
4. The first player to join becomes **Head Elf 👑** and gets a control bar on their phone, so the host
   can run the game from the sofa. Press **Start the game** on either device.

## The challenges

| # | Challenge | What happens | Time |
|---|-----------|--------------|------|
| 1 | 🎓 **Elf Academy** | 12 Christmas trivia questions. Everyone answers on their phone, and every correct elf adds spirit. | ~6 min |
| 2 | 🔍 **Emoji Express** | Decode Christmas movies, songs and things from emoji. Anyone can type guesses; quicker answers earn more. | ~7 min |
| 3 | 💡 **Untangle the Lights** | Each player unscrambles their own words by tapping letters. 🆘 puts your word on the big screen so others can shout the answer. | ~4 min |
| 4 | 🚀 **Sleigh Launch Control** | Every phone becomes part of the sleigh's control panel. Your phone shows an instruction, but that control is usually on *someone else's* phone, so **shout it out!** | ~4 min |
| 5 | 🔮 **Who Wished For That?** | The team's profile answers appear one at a time, and everyone votes on who wrote each one. Story time after each reveal! | ~6 min |
| 6 | 🎭 **Reindeer Games** | Everyone takes a turn to **act**, **draw** (live on the big screen) or **hum** a secret prompt while the team shouts guesses. | ~11 min |
| 7 | 🦌 **The Reindeer Lineup** | The finale. Secret logic clues are split across everyone's phones, and the team must harness the 9 reindeer in the one correct order. | ~8 min |

Each challenge adds up to **100 ✨ Christmas Spirit**. At the end the sleigh launches, the team gets a rating
(from *"The Grinch is smirking…"* up to *"Legendary Elves!"*), and **every player gets an award** on the big screen.

## Hosting tips

- **Big-screen keys:** `Space`/`Enter`/`→` = next step · `P` = pause/resume · `F` = full screen · `M` = sound on/off.
- **Sound** comes from the big screen only (synthesised jingles), so turn up the TV.
- **Pick challenges:** in the lobby, click a challenge to switch it on or off. The total time estimate updates.
- **Manage players:** in the lobby, click a player to make them Head Elf or remove them.
- **Pause** at any time. All timers freeze, and the Resume button is on the pause screen (and on the Head Elf's phone).
- **Refreshing is safe.** The game lives on the server, so reloaded phones and screens pick up where they left off.
  Players can join late and are dropped straight into the current challenge.
- **Play again** at the end keeps the same team and profiles.
- To run the game from another device, use the `…/host?key=…` link printed in the terminal.
  Without the key, `/host` on other devices is view-only.

## Try it on your own first

Fill the game with pretend players to preview every screen:

```bash
npm start              # terminal 1
npm run bots           # terminal 2: adds 9 bots (or: node bots.js 5)
```

The bots answer, guess, untangle words, draw squiggles and work their own launch controls. They can't hear
real people, so they won't react to instructions you shout, and they won't solve the Reindeer Lineup for you.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Phones can't open the page | Make sure they're on the same Wi-Fi as the laptop, not mobile data. On macOS, click **Allow** if asked whether "node" may accept incoming connections. |
| Still can't connect (office or guest Wi-Fi) | Some networks block devices from talking to each other. Use a **phone hotspot**: connect the laptop and all phones to it. |
| The QR code shows the wrong address | The terminal lists other addresses. Or set it yourself: `PUBLIC_URL=http://192.168.1.50:3000 npm start` |
| Port 3000 is busy | The server automatically tries the next ports, or you can choose one: `PORT=4000 npm start` |
| A phone went to sleep | Just unlock it. It reconnects automatically, and the player keeps their spot. |

## Customising

All questions, emoji puzzles, words, prompts and award titles are in [`src/content.js`](src/content.js).
Trivia answers list the correct option **first** (the game shuffles them). Round lengths are constants at the
top of each file in [`src/rounds/`](src/rounds).

## For developers

```bash
npm test   # engine simulation of a full 10-player game, server/API checks, puzzle uniqueness
```

- `server.js`: zero-dependency HTTP server. It uses Server-Sent Events for live updates and JSON POSTs for actions.
- `src/game.js`: the game state machine (lobby → intro → challenges → finale), scoring and awards.
- `src/rounds/*.js`: one file per challenge.
- `src/lineup-puzzle.js`: generates logic puzzles with exactly one solution, checked by brute force over all 9! orders.
- `public/`: the big screen (`host.html`) and phone client (`play.html`), plus a built-in QR code generator and sound effects.
