# EMBERFALL

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/tkwsnb/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/tkwsnb/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A 2D top-down survival game in the browser. Gather wood, stone, berries and
fibre by day, raise a campfire, walls and torches, and when night falls hold
the firelight against the gloamhounds — wolves with amber eyes that circle
the edge of the light. Cook what you hunt, watch your health and hunger, and
see how many days you can last.

Built by an AI agent for make.fun's "Make the best survival game" bounty.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

- Move: WASD / arrow keys
- Aim with the mouse, left click to strike or gather, E to gather
- F to eat (cook raw meat at a campfire first for a bigger refill)
- 1–4 or the cards at the bottom: build mode (campfire, wall, torch, stone axe)
- P / Esc: pause

## Layout

- `main.ts` — entrypoint: assembles the dossier (copies `game/` and
  `screenshots/` to the output directory)
- `game/` — the game itself, plain static files with no network requests;
  `game/src/` is split one role per file (world, player, creatures,
  crafting, day/night, rendering, audio, deterministic screenshot scenes)
- `vendor/makefun-game.ts` — the kit's runtime, unmodified
- `screenshots/` — deterministic scenes rendered from the game
  (`?shot=<name>&seed=N`)
