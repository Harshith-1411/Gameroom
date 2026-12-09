# 🎮 Plot Twist (Game Room) — Social Deduction Party Games

A modern, mobile-first browser-based party game application supporting both **Multi-Device** rooms (each player uses their own phone with a 5-character room code) and **Single Device (Pass & Play)** mode (friends share one device).

---

## 🕹️ Included Games

### 1. 🕵️ Word Imposter
- Normal players receive the **same secret word** within a chosen theme (e.g. *Theme: Food, Word: Pizza*).
- Imposters receive only the **theme**, not the secret word.
- Players either talk live or submit a short 1–3 word clue, discuss out loud, and vote out the suspect (or vote **No Imposter**).
- **Caught Imposter Word Guess (Optional)**: Host can toggle whether a caught imposter gets one final chance to guess the secret word and steal the round.

### 2. ❓ Question Imposter
- Normal players receive the **main question** (e.g., *"How many Oscar awards did the movie Titanic win?"*).
- The Imposter receives a **subtly different prompt** without being told they are the imposter.
- Everyone submits their answers privately, all answers are revealed first, and then the true question is revealed for group discussion and voting.
- Supports **OpenRouter AI** on the backend to generate dynamic question pairs with automatic fallback to curated banks.

---

## 📱 Play Modes & Features

- **Multi-Device Mode**:
  - Host gets a persistent 5-character room code stored temporarily on their device (3-day TTL) with a **Change code** button (`↻`) in Create Room & Lobby.
  - Guests join from `/join` with recent joined codes remembered for 24 hours.
  - **Automatic Multi-Vote**: Single-suspect voting when `0` or `1` imposter is selected; multi-suspect voting automatically enabled when `2+` or `Random` imposters are selected.
- **Single Device (Pass & Play) Mode**:
  - Add players directly in the lobby (`＋ Add player` creates `Player 2`, `Player 3`, etc.), with inline editable player names.
  - Each player takes turns flipping their secret card (and entering their answer/clue when enabled), then hides the card and passes the device to the next player.
  - Transitions to group discussion, followed by a **single shared group vote**.
- **Interactive 5-Card Guide**: Click `?` in the header to step through illustrated flashcards for both games.

---

## 🚀 Local Development

### 1. Prerequisites
- **Node.js** (v18+ or v20 recommended)
- **npm**

### 2. Start the Backend Server

```bash
cd backend
npm install
cp .env.example .env
npm start
```
*Runs on `http://localhost:3001`.*

Environment variables (`backend/.env`):
```env
OPENROUTER_API_KEY=your_openrouter_api_key_here
OPENROUTER_MODEL=openrouter/free
PORT=3001
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
```

### 3. Start the Frontend Client

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
*Runs on `http://localhost:5173`.*

### 4. Play Over Local Wi-Fi
1. Connect all phones to the same Wi-Fi network as your host computer.
2. Open `http://<your-computer-ip>:5173` on each phone (the client automatically resolves `http://<hostname>:3001` on LAN hosts).
3. Create a Multi-device room and share the 5-character code, or choose Single device to pass one phone around.

---

## 🌐 Production Deployment (Netlify + Node Backend)

### Frontend on Netlify
The root `netlify.toml` configures Netlify automatically:
- **Base directory**: `frontend`
- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **SPA Redirect**: `/* -> /index.html (200)`

In **Netlify → Site configuration → Environment variables**:
- `VITE_BACKEND_URL` = `https://your-backend-service.onrender.com` *(your deployed Node + Socket.IO server URL)*

> **Note on Netlify Functions**: Because Multi-Device rooms rely on persistent **Socket.IO WebSocket** connections and in-memory room state, the Express + Socket.IO backend (`backend/src/server.js`) cannot run as stateless Netlify Functions. Deploy `backend/` to a WebSocket-capable Node host (such as **Render**, **Railway**, or **Fly.io**) and point `VITE_BACKEND_URL` to it. (Single Device Pass & Play also works standalone offline in the browser.)

### Backend Environment Variables (Render / Railway / Fly.io)
- `OPENROUTER_API_KEY` = your OpenRouter key
- `OPENROUTER_MODEL` = `openrouter/free`
- `NODE_ENV` = `production`
- `CORS_ORIGIN` = `https://your-site.netlify.app`

---

## 📁 Project Structure

```
Game_room/
├── netlify.toml                    # Netlify build & SPA redirect config
├── backend/
│   ├── .env.example                # Backend environment template
│   └── src/
│       ├── data/                   # Curated words, questions, and themes
│       ├── games/                  # Word Imposter & Question Imposter engines
│       ├── services/openrouter.js  # AI question generator
│       ├── utils/helpers.js        # Room codes, player IDs, colors
│       └── server.js               # Express + Socket.IO server
├── frontend/
│   ├── .env.example                # Frontend environment template
│   └── src/
│       ├── components/             # Lobby, PassCards, PrivateInfo, Discussion, Voting, Results, AppShell
│       ├── pages/                  # Home, CreateRoom, JoinRoom, GameRoom
│       ├── socket/socket.js        # Socket.IO client
│       ├── utils/constants.js      # Themes, TTL storage, device room code helpers
│       └── utils/demoEngine.js     # Offline/standalone Pass & Play engine
├── description.md                  # Full product & architecture specification
└── README.md                       # Setup & deployment guide
```
