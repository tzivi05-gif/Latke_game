# Chanukah Arcade

Five Chanukah mini-games with a home screen, plus a small Node backend for a shared leaderboard.

## Run it

```bash
npm start
```

Then open http://localhost:3000. (Needs Node 18+, no packages to install.) You can still open `index.html` straight in a browser; everything works except the shared leaderboard.

## Games

- **Donut Factory** – a donut shop. Fry a donut, then as it rolls down the conveyor belt pick its icing, topping and filling at each station. Copy the customer's order exactly and tap them to serve it. Hit each night's coin goal to light the next menorah candle, all 8 nights. Faster service = bigger tips; a streak of correct orders adds a bonus.
- **Latke Catch** – slide the pan to catch falling latkes. Golden = 3 pts, burnt = lose a life, combos multiply your score.
- **Gelt Tower** – drop sliding gold coins onto a stack. Overhang falls off; 3 perfect drops grow the coin back.
- **Maccabee Run** – a 3D endless runner. The Yevanim are chasing you: switch lanes, jump and slide past fallen columns, Greek banners, soldiers and charging war elephants. Collect gelt and sufganiyot; an oil jar gives 8 seconds of double points and a gelt magnet. Every 500 m lights another menorah candle. Stumble twice in a row and the Yevanim catch you.
- **Menorah Memory** – watch the candles light up, then repeat the order. One more each round.

Mouse, touch and keyboard. Best scores are saved in the browser.

## Backend

`server.js` serves the pages and a leaderboard API. Scores are stored in `data/scores.json`.

- `GET /api/scores?game=sufganiyah&limit=10` – top scores
- `POST /api/scores` with `{"game":"sufganiyah","name":"Noa","score":120,"night":3}` – save a score; returns your rank and the new top 10

Run the tests with `npm test`.

## Deploy to Render

The repo includes `render.yaml`. In Render: **New → Blueprint**, pick this repo, and click **Apply**. Or create a **Web Service** by hand with build command `npm install` and start command `npm start`.

On Render's free plan the disk is wiped on every restart and redeploy, so the leaderboard resets. To keep scores, use a paid instance, add a **Disk** (for example mounted at `/var/data`) and set the environment variable `DATA_FILE=/var/data/scores.json`.
