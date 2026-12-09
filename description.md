# Build a Real-Time Multiplayer Social Deduction Game Website

You are an expert full-stack engineer and UI/UX designer.

Build a complete, production-quality, mobile-first multiplayer party game website based on the specification below.

Do not simplify the requirements unless absolutely necessary. If a technical decision is needed, choose the simplest robust solution and document it.

The application should be designed so that more games can be added later without rewriting the architecture.

---

# 1. PRODUCT CONCEPT

We are building a browser-based multiplayer party game website.

Players are physically together in the same location, but each player uses their own phone.

The website is NOT intended to handle voice chat or video chat.

The physical discussion happens offline between the players.

The website is responsible for:

- Creating rooms
- Joining rooms
- Assigning players
- Assigning secret roles/information
- Showing private information to each player
- Receiving answers/clues
- Synchronizing game phases
- Starting/stopping voting
- Collecting votes
- Showing results
- Tracking scores
- Managing rounds
- Handling reconnections
- Generating/selecting questions
- Managing game settings

The first version contains two games.

---

# 2. TECHNOLOGY STACK

Use:

## Frontend

- React
- Vite
- JavaScript
- CSS
- React Router if routing is useful

Do NOT use TypeScript unless there is a strong reason.

Use clean, reusable React components.

The UI must be mobile-first because most players will use phones.

It should also work well on desktop.

## Backend

- Node.js
- Express
- Socket.IO

Do NOT use Python.

Node.js + Express + Socket.IO is the required backend stack.

## AI

Use OpenRouter from the backend for AI-generated questions.

The OpenRouter API key MUST remain on the server.

Never expose the OpenRouter API key to the browser.

Use an environment variable such as:

OPENROUTER_API_KEY=

The exact model should be configurable through an environment variable:

OPENROUTER_MODEL=

Do not hardcode API keys.

## Database

For the first development version, keep game state in memory if this makes development easier.

Structure the application so PostgreSQL can be added later.

Do not introduce a complicated database layer unnecessarily for V1.

---

# 3. IMPORTANT ARCHITECTURAL PRINCIPLE

The server must be authoritative.

Never trust the frontend for:

- Roles
- Imposter status
- Secret words
- Secret questions
- Scores
- Votes
- Game phase
- Timers
- Winners

The frontend must never receive information that the player is not supposed to know.

For example, if there are:

Player A = normal
Player B = imposter

The server may send:

Player A:
"You are a normal player. Secret word: PIZZA"

Player B:
"You are the imposter. Topic: FOOD"

But Player A's browser must NEVER receive:

{
  imposters: ["Player B"]
}

and Player B's browser must NEVER receive the secret word.

Do not merely hide secret data with CSS or React.

The server must only send appropriate information to each player.

---

# 4. GENERAL WEBSITE FLOW

The main flow should be:

HOME
↓
Choose Game
↓
Create Room / Join Room
↓
Lobby
↓
Host configures settings
↓
Game starts
↓
Private information is distributed
↓
Offline discussion / gameplay
↓
Players submit information on phones
↓
Voting
↓
Results
↓
Score update
↓
Next round / End game

---

# 5. ROOM SYSTEM

A player should be able to:

- Create a room
- Join a room using a short room code
- Enter a display name
- See all players in the lobby
- See their own player color
- See who the host is
- Leave the room
- Reconnect to a room after accidental disconnection

Room codes should be short and easy to type.

Example:

AB7KQ

Do not use ambiguous characters if possible, such as:

0/O
1/I/l

The host is the player who created the room.

If the host disconnects permanently, transfer host status to another connected player.

---

# 6. PLAYER COLORS

Every player must automatically receive a unique color.

Example palette:

- Blue
- Purple
- Green
- Orange
- Pink
- Cyan
- Red
- Yellow
- Teal
- Indigo

Colors should be visually pleasant and accessible.

Do not use colors as the only indication of identity.

Each player should have:

- Name
- Avatar/initial
- Unique color

Example:

🔵 Rahul
🟣 Alex
🟢 Sam
🟠 Priya

The colors should remain consistent throughout the game.

---

# 7. SCORING SYSTEM

Every player has points.

Points persist throughout the current game session.

Display scores in the lobby and results screens.

## General scoring

If the imposter(s) are successfully exposed:

Every non-imposter player gets +1 point.

If the imposter(s) successfully avoid being exposed:

The imposter(s) get +1 point.

For multiple imposters, apply the result appropriately to each player.

Do not award points multiple times accidentally.

Score updates must be handled by the server.

Example:

Before:

Rahul: 3
Alex: 2
Sam: 4
Priya: 1

After a successful imposter exposure:

Rahul: 4
Alex: 3
Sam: 5
Priya: 1

if Priya was the imposter.

Make scoring logic modular so it can be changed later.

---

# 8. HOST SETTINGS

The host should be able to configure the game before starting.

Settings should include:

## General

- Number of rounds
- Player limit
- Discussion time
- Voting time
- Randomized settings where appropriate

## Imposters

- 0 imposters
- 1 imposter
- 2 imposters
- 3 imposters
- Random number of imposters
- More generally, allow a configurable number as long as it is valid for the number of players

Important:

Imposters DO NOT know who the other imposters are.

If there are 3 imposters, each imposter only knows their own role.

Do not reveal the number of imposters to players unless a specific game rule requires it.

## Voting

Support:

- Single suspect
- Multiple suspects
- "No Imposter" option

The host should be able to configure whether players can vote for multiple people.

---

# 9. THEMES

The host must be able to choose which themes are allowed for the game.

This is an important feature.

Example UI:

Themes:

☑ Food
☑ Movies
☐ Sports
☑ Everyday Life
☐ History
☐ Science
☑ Technology
☐ Geography
☐ Animals
☐ Gaming
☐ School
☐ College
☐ Internet / Memes
☐ Relationships
☐ Travel
☐ Weird / Random
☐ Everything

The game/question generator should only use selected themes.

If the host selects multiple themes, questions/words can come from any selected theme.

Include a "Select All" option.

Include a "Clear All" option.

At least one theme must be selected before starting.

Themes should be stored as data rather than hardcoded throughout components.

This makes adding themes later easy.

---

# 10. GAME 1 — WORD IMPOSTER

Create a complete game called:

"Word Imposter"

Basic concept:

A group of players receives the same secret word.

The imposter receives only the topic/category/hint.

Players then physically discuss the clues.

The website handles the private information and voting.

---

# 11. WORD IMPOSTER ROUND FLOW

Phase 1:

LOBBY

↓

Phase 2:

ROLE ASSIGNMENT

The server randomly assigns:

Normal player:
- Secret word
- Theme

Imposter:
- Theme/hint only
- No secret word

Important:

An imposter must NOT know who the other imposters are.

↓

Phase 3:

PRIVATE INFORMATION

Each player opens their phone and sees only their own information.

Normal example:

"You are a NORMAL PLAYER"

Theme:
FOOD

Secret word:
PIZZA

Imposter example:

"You are the IMPOSTER"

Theme:
FOOD

You do not know the secret word.

Do not reveal the number of imposters.

↓

Phase 4:

OFFLINE DISCUSSION

Players put their phones down / physically discuss.

The website does not need voice communication.

The website may show:

"Discuss now"

and optionally a server-controlled countdown.

↓

Phase 5:

CLUE SUBMISSION

Decide/configure whether each player gives:

- One word
- One short phrase

Default to one word/short phrase.

The actual secret word should NOT be allowed as a clue.

Validate the submission on the server.

Do not reveal clues until the appropriate point.

↓

Phase 6:

CLUE REVEAL

Show everyone's clues.

Depending on settings, names can be associated with clues.

Default:

Show:

Rahul → "Cheese"
Alex → "Italy"
Sam → "Round"
Priya → "Delivery"

↓

Phase 7:

OFFLINE DISCUSSION

Players physically discuss who they think the imposter is.

↓

Phase 8:

VOTING

Every player votes from their phone.

If multiple voting is enabled, allow multiple suspects.

Also provide:

"No Imposter"

option.

Important:

Do NOT reveal live vote totals.

Players should not see who other players voted for until voting has completely finished.

The server must wait until EVERY eligible player has submitted a vote.

Example:

Votes submitted:
7 / 8

Show:

"Waiting for 1 player..."

When:

8 / 8

automatically proceed to results.

↓

PHASE 9:

VOTE REVEAL

Reveal the votes.

Show a clear results table.

Example:

Rahul → Alex
Alex → Rahul
Sam → Alex
Priya → Alex

Then determine which player(s) were exposed.

---

# 12. WORD IMPOSTER — CAUGHT IMPOSTER GUESS

If an imposter is correctly exposed, give the caught imposter a final opportunity to guess the secret word.

Display:

"You were caught!"

"You have one chance to guess the secret word."

Input:

[ __________ ]

[ SUBMIT GUESS ]

If correct:

IMPOSTER WINS

If incorrect:

NORMAL PLAYERS WIN

This is an important mechanic.

The server validates the guess.

If multiple imposters are caught, define a clean rule.

Recommended:

Each caught imposter gets their own chance to guess.

If ANY caught imposter correctly guesses the secret word, the imposter team wins.

Make this behavior configurable in game logic so it can be changed later.

---

# 13. WORD IMPOSTER — ZERO IMPOSTER MODE

Zero imposter mode is valid.

Everyone receives the secret word.

Nobody receives the imposter role.

Players still discuss and vote.

"No Imposter" is a valid vote.

If players correctly choose "No Imposter":

Normal players win.

If players wrongly accuse someone:

The normal players lose the round.

Since there is no imposter, nobody gets an imposter point.

The scoring system should handle this explicitly.

---

# 14. GAME 2 — QUESTION IMPOSTER

Create a second game:

"Question Imposter"

This game works differently.

Most players receive the same question.

The imposter receives a different question or prompt.

Everyone answers privately.

Answers are then revealed.

Only AFTER answers are revealed is the real/main question shown.

This means the imposter may not even realize they are the imposter until the real question appears.

This mechanic is intentional.

---

# 15. QUESTION IMPOSTER ROUND FLOW

LOBBY

↓

QUESTION ASSIGNMENT

The server selects a question set.

Most players receive:

MAIN QUESTION

The imposter receives:

IMPOSTER QUESTION

The imposter does not receive an explicit message saying:

"You are the imposter."

Instead, they simply receive their question.

This is important.

For example:

Normal players:

"What is the minimum age for marriage?"

Imposter:

"Pick a number between 14 and 55."

↓

ANSWER PHASE

Each player privately enters their answer on their own phone.

Answers are submitted to the server.

Players cannot see other answers before submitting.

Once a player submits:

"Answer submitted."

They cannot change it unless the host setting allows editing.

↓

ANSWER REVEAL

After everyone has answered, reveal all answers.

Example:

Rahul — 18
Alex — 25
Sam — 21
Priya — 18
John — 19

The UI should make this exciting and readable.

Do not reveal the real question yet.

↓

QUESTION REVEAL

Now reveal the actual/main question:

"What is the minimum age for marriage?"

Players immediately understand the context.

The person who answered 25 may be suspicious.

The person who received the different question has to survive the offline discussion.

Important:

There is NO special defense phase.

The imposter simply participates in the normal physical discussion.

↓

OFFLINE DISCUSSION

Players discuss.

↓

VOTING

Players vote using their phones.

Support:

- Single vote
- Multiple votes
- "No Imposter"

Wait until EVERYONE has voted.

Do not show live vote totals.

↓

RESULTS

Reveal votes.

Reveal the actual imposter(s).

If an imposter was voted out:

They lose the round.

If the imposter avoids being voted out:

Imposter wins the round.

There is NO final guessing phase in this game.

---

# 16. QUESTION TYPES

Do not design the Question Imposter system as if every question is plain text.

Create a flexible question type system.

Support at minimum:

## Text

Example:

Main:
"What is the best food to eat on a rainy day?"

Imposter:
"What is your favorite food to eat on a cold day?"

Players enter free text.

## Number

Main:
"How many hours should an adult sleep?"

Imposter:
"Enter a number between 1 and 20."

## Range

Main:
"What is the minimum legal marriage age?"

Imposter:
"Choose a number between 14 and 55."

## Rating

Main:
"Rate pineapple pizza from 1 to 10."

Imposter:
"Rate your favorite food from 1 to 10."

## Year

Main:
"In what year did the Titanic sink?"

Imposter:
"Pick a year between 1800 and 2025."

## Multiple choice

Support multiple-choice questions where appropriate.

The architecture must make it easy to add more question types later.

---

# 17. QUESTION DATABASE STRUCTURE

Questions should be structured data.

For example:

{
  "id": "q_001",
  "theme": "food",
  "type": "text",
  "difficulty": "easy",
  "mainQuestion": "What is the best food to eat on a rainy day?",
  "imposterQuestion": "What is your favorite food to eat on a cold day?"
}

Another:

{
  "id": "q_002",
  "theme": "general",
  "type": "range",
  "difficulty": "medium",
  "mainQuestion": "What is the minimum age for marriage?",
  "imposterQuestion": {
    "type": "range",
    "min": 14,
    "max": 55
  }
}

The actual structure may be improved if necessary.

---

# 18. IMPORTANT QUESTION QUALITY RULE

Question Imposter questions must be designed so that the imposter has a realistic chance.

Avoid questions that are obviously unrelated.

Bad:

Main:
"What is your favorite food?"

Imposter:
"What is the capital of France?"

Better:

Main:
"What is your favorite food to eat at night?"

Imposter:
"What is your favorite food to eat in the morning?"

The two prompts should have enough overlap that an imposter can reasonably defend their answer.

---

# 19. OPENROUTER AI QUESTION GENERATION

Integrate OpenRouter in the backend.

The frontend must NEVER directly call OpenRouter.

Backend flow:

Frontend
↓
Node.js API
↓
OpenRouter
↓
LLM
↓
Validation
↓
Question object
↓
Game

Use environment variables:

OPENROUTER_API_KEY=
OPENROUTER_MODEL=

Create a dedicated backend service such as:

services/questionGenerator.js

or an equivalent clean structure.

Do not hardcode secrets.

---

# 20. AI QUESTION GENERATION SHOULD NOT HAPPEN FOR EVERY ROUND

Use a hybrid architecture.

There should be:

1. Built-in question database
2. AI-generated questions

The game should be able to use built-in questions without requiring an AI API.

AI-generated questions should be cached/stored so we don't unnecessarily call OpenRouter repeatedly.

Do not make the game dependent on OpenRouter availability for normal gameplay.

If OpenRouter fails:

- Fall back to built-in questions
- Show a useful server log
- Do not crash the game

---

# 21. AI GENERATION REQUEST

The host should eventually be able to request something like:

Themes:
Food
Movies
Everyday Life

Difficulty:
Medium

Question types:
Text
Number
Range

Quantity:
20

The backend asks the LLM to generate structured questions.

Require strict JSON output.

Validate every generated question.

Validation should check:

- Valid theme
- Valid question type
- Main question exists
- Imposter question exists
- Question is not empty
- Main and imposter questions are not identical
- Appropriate fields exist for the question type
- Range values are valid
- No obviously malformed questions
- No inappropriate content
- No duplicate questions

If validation fails, discard the generated question.

Never trust raw LLM output.

---

# 22. WORD DATABASE

Game 1 also needs a structured word database.

Example:

{
  "word": "Pizza",
  "theme": "food",
  "difficulty": "easy"
}

Create initial categories such as:

- Food
- Animals
- Movies
- Sports
- Geography
- Technology
- Everyday Life
- School
- College
- Gaming
- Internet
- Travel
- Objects
- Jobs
- Entertainment

Create enough initial data to test the game properly.

The data should be separated from the game logic.

---

# 23. RANDOMIZATION

Use server-side randomization.

Randomize:

- Imposter selection
- Secret words
- Questions
- Player ordering where appropriate
- Answer display ordering if desired

Use unbiased random selection where possible.

Do not allow clients to influence role assignment.

---

# 24. GAME STATE MACHINE

Implement explicit game phases.

Do not scatter phase logic throughout random Socket.IO handlers.

For Game 1, something like:

LOBBY
↓
STARTING
↓
ROLE_ASSIGNMENT
↓
PRIVATE_INFO
↓
DISCUSSION
↓
CLUE_SUBMISSION
↓
CLUE_REVEAL
↓
DISCUSSION
↓
VOTING
↓
VOTE_RESULTS
↓
IMPOSTER_GUESS
↓
ROUND_RESULTS
↓
NEXT_ROUND / GAME_OVER

For Game 2:

LOBBY
↓
QUESTION_ASSIGNMENT
↓
ANSWER_SUBMISSION
↓
ANSWER_REVEAL
↓
QUESTION_REVEAL
↓
DISCUSSION
↓
VOTING
↓
VOTE_RESULTS
↓
ROUND_RESULTS
↓
NEXT_ROUND / GAME_OVER

Create reusable game state infrastructure.

---

# 25. SOCKET.IO

Use Socket.IO for real-time events.

Create a clean event architecture.

Potential events include:

client → server:

create_room
join_room
leave_room
start_game
submit_clue
submit_answer
submit_vote
submit_imposter_guess
next_round
change_settings
request_reconnect

server → client:

room_created
player_joined
player_left
room_state
game_started
private_role
private_question
private_word
phase_changed
clue_submitted
all_clues_ready
answers_revealed
question_revealed
voting_started
vote_submitted
all_votes_ready
vote_results
imposter_guess_started
round_results
score_updated
game_over
error

Do not blindly use these names if a better architecture is appropriate.

The important requirement is to create a clear, documented Socket.IO event protocol.

---

# 26. RECONNECTION

This is important.

Players will accidentally:

- Refresh
- Close the browser
- Lose Wi-Fi
- Switch apps

Support reconnection.

Give each player a persistent client/session identifier.

If they reconnect to the same room:

- Restore their identity
- Restore their color
- Restore their score
- Restore their role
- Restore their current private information if appropriate
- Restore the current game phase

Do not expose secrets belonging to other players.

---

# 27. SECURITY

Implement basic server-side protections.

Do not trust client-provided:

- Player role
- Score
- Vote validity
- Current phase
- Room ownership
- Game results

Validate everything server-side.

Prevent players from:

- Voting twice
- Submitting answers twice
- Submitting after the phase ends
- Joining a game after the round has reached an invalid phase
- Starting a game if they are not host
- Changing settings if they are not host
- Guessing the secret word without being eligible

Rate-limit sensitive endpoints where appropriate.

---

# 28. TIMERS

Timers must be server-controlled.

Do not rely only on:

setTimeout()

inside React.

The server should know:

phaseStartTime
phaseEndTime

Clients display the remaining time based on server state.

This keeps all phones synchronized.

If a player joins/reconnects during a timed phase, the server tells them how much time remains.

---

# 29. OFFLINE DISCUSSION

Do not implement voice chat.

The players are physically together.

During discussion phases, show a simple screen:

"Discuss with your friends."

Optional countdown:

02:31

When the timer reaches zero, automatically move to the next phase.

If the host selects "No Limit", allow manual progression.

---

# 30. UI/UX DESIGN

Use a LIGHT theme.

The website should feel like a polished modern party game.

Avoid an overly corporate dashboard appearance.

Design should feel:

- Friendly
- Fun
- Clean
- Playful
- Modern
- Easy to understand
- Fast
- Mobile-first

Use:

- White / off-white backgrounds
- Soft shadows
- Rounded cards
- Colorful player accents
- Large touch-friendly buttons
- Clear typography
- Subtle animations
- Good spacing

Do NOT make the entire site dark.

---

# 31. RESPONSIVE DESIGN

Mobile is the primary platform.

Design for:

360px width
375px
390px
412px
768px
Desktop

Buttons must be easy to tap.

Avoid tiny text.

Avoid requiring horizontal scrolling.

The most important game information should always fit comfortably on a phone screen.

---

# 32. MAIN SCREENS

Build at least these screens:

## Home

Buttons:

Create Game
Join Game

Show the two games with attractive cards.

## Game Selection

Word Imposter
Question Imposter

Each card explains the game briefly.

## Create Room

Select:

Game
Themes
Imposters
Rounds
Voting settings
Discussion timer
Other relevant settings

## Join Room

Room code
Player name

## Lobby

Show:

Room code
Players
Colors
Host
Scores if applicable
Game settings

Host:

Start Game

Players:

Waiting for host...

## Private Role/Information Screen

Extremely clear.

For Game 1:

Your role
Your word OR topic

For Game 2:

Your question

Do not accidentally show secret information.

## Discussion Screen

Simple.

"Discuss with your friends."

Timer if enabled.

## Clue/Answer Submission Screen

Input + submit button.

## Reveal Screen

Show answers/clues with nice animations.

## Voting Screen

Show all eligible players.

Support single/multiple selection.

"No Imposter"

Submit vote.

Show:

"Waiting for other players..."

## Results Screen

Show:

Votes
Caught imposters
Correct/incorrect result
Points earned
Current leaderboard

## Game Over

Final leaderboard.

Winner.

Option:

Play Again

Return to Lobby

---

# 33. PLAYER SCORE UI

Always make scores easy to understand.

Example:

┌────────────────────────┐
│ SCORES                 │
│                        │
│ 🔵 Rahul        5      │
│ 🟣 Alex         4      │
│ 🟢 Sam          3      │
│ 🟠 Priya        2      │
└────────────────────────┘

Use the player's assigned color consistently.

---

# 34. ANIMATIONS

Use subtle animations.

Examples:

- Player joins
- Role reveal
- Question reveal
- Answer reveal
- Vote results
- Score changes
- Winner screen

Do not overdo animations.

Performance matters on mobile.

---

# 35. ERROR HANDLING

Every important action should have a clear error state.

Examples:

Room not found
Room full
Game already started
Invalid room code
Name already taken
Already voted
Voting closed
Not host
OpenRouter unavailable
Question generation failed
Disconnected
Session expired

Do not expose stack traces to users.

---

# 36. DEVELOPMENT MODE

Create useful development/test functionality.

For example, allow a developer to run several browser tabs as different players.

Make it easy to test:

- 4 players
- 5 players
- 8 players
- Multiple imposters
- Zero imposters
- Voting
- Reconnection
- Host disconnect
- Round transitions

Add server logging that is useful during development but does NOT expose secrets in production logs.

Never log secret words/questions/roles unnecessarily.

---

# 37. PROJECT STRUCTURE

Create a clean structure similar to:

frontend/
  src/
    components/
    pages/
    games/
      wordImposter/
      questionImposter/
    hooks/
    services/
    socket/
    styles/
    utils/
    App.jsx
    main.jsx

backend/
  src/
    games/
      wordImposter/
      questionImposter/
    rooms/
    sockets/
    services/
      questionGenerator.js
      openrouter.js
    data/
      words/
      questions/
    utils/
    server.js

The exact structure can be improved if you have a better architectural solution.

The important thing is separation of:

- UI
- Socket communication
- Room management
- Game rules
- Data
- AI services

---

# 38. REUSABLE GAME ENGINE

Do not duplicate room/voting/timer/player logic separately for both games.

Create reusable infrastructure for:

- Players
- Rooms
- Game sessions
- Phases
- Voting
- Scores
- Timers
- Reconnection

Each game should primarily implement its own rules.

This will allow us to add Game 3 later.

---

# 39. FUTURE EXTENSIBILITY

Design for future features without necessarily implementing them now:

- User accounts
- Profiles
- Leaderboards
- Persistent statistics
- Custom question packs
- Custom word packs
- AI-generated question packs
- Public rooms
- Private rooms
- Invite links
- Spectator mode
- More games
- Achievements
- Avatars
- Themes
- Sound effects
- Music
- Localization

Do not build all of these now.

Build V1 cleanly so they can be added later.

---

# 40. IMPORTANT V1 SCOPE

Do NOT over-engineer V1.

The priority is:

1. Create room
2. Join room
3. Lobby
4. Player colors
5. Host settings
6. Word Imposter
7. Question Imposter
8. Real-time synchronization
9. Private information
10. Voting
11. Multiple/zero imposters
12. Scoring
13. Reconnection
14. Built-in question/word data
15. OpenRouter integration with fallback

Everything else can come later.

---

# 41. NO AUTHENTICATION FOR V1

Do not require:

- Email
- Password
- Google login
- Account creation

Players simply enter a display name.

The game should be extremely fast to start.

---

# 42. GAME RESTART

After a game finishes, allow:

"Play Again"

The same room should be reusable.

Players should remain in the room.

The host can modify settings before starting the next game.

Scores should either:

- Continue for the session
- Or be reset when the host chooses "New Game"

Provide a clear setting/button for this.

---

# 43. ACCESSIBILITY

Ensure:

- Good contrast
- Keyboard support where relevant
- Buttons have clear labels
- Don't rely only on color
- Large touch targets
- Screen-reader-friendly labels where practical

---

# 44. CODE QUALITY

Write maintainable code.

Avoid giant components.

Avoid duplicated logic.

Use descriptive names.

Add comments where the game logic is non-obvious.

Do not create unnecessary abstractions.

Do not install libraries unless they provide meaningful value.

Keep dependencies reasonable.

---

# 45. ENVIRONMENT VARIABLES

Create an example environment file such as:

.env.example

Include:

OPENROUTER_API_KEY=
OPENROUTER_MODEL=
PORT=

If frontend environment variables are needed, clearly distinguish them from backend secrets.

Never put OPENROUTER_API_KEY in frontend code.

---

# 46. README

Create a detailed README containing:

- Project overview
- Architecture
- Tech stack
- How to install
- How to run frontend
- How to run backend
- Environment variables
- How OpenRouter works
- How to add questions
- How to add words
- How to add themes
- How to add another game
- Socket.IO architecture
- Game state architecture
- Development/testing instructions

---

# 47. IMPLEMENTATION STRATEGY

Do not attempt to create a huge amount of code without verifying each stage.

Work in phases.

## Phase 1

Set up:

- React/Vite frontend
- Node/Express backend
- Socket.IO
- Basic styling
- Project structure
- Environment configuration

Make sure frontend and backend communicate.

## Phase 2

Implement:

- Create room
- Join room
- Lobby
- Player names
- Player colors
- Host
- Reconnection

Test with multiple browser tabs.

## Phase 3

Implement Word Imposter completely.

Test:

- 4 players
- 8 players
- 1 imposter
- Multiple imposters
- Zero imposters
- Voting
- Imposter word guess
- Scoring
- Reconnection

## Phase 4

Implement Question Imposter completely.

Test:

- Normal questions
- Imposter questions
- Numerical/range questions
- Answer reveal
- Question reveal
- Voting
- Multiple imposters
- Zero imposters
- Scoring

## Phase 5

Add:

- Built-in themes
- Word database
- Question database
- Host theme selection

## Phase 6

Integrate OpenRouter.

Implement:

- Question generation service
- Structured output
- Validation
- Caching
- Fallback

## Phase 7

Polish:

- Animations
- Responsive design
- Loading states
- Error handling
- Reconnection UI
- Results animations
- Final leaderboard

---

# 48. IMPORTANT: DO NOT FAKE FUNCTIONALITY

Do not create UI buttons that appear to work but don't have backend functionality.

For example:

If the UI has:

"Start Game"

it must actually start the game through the server.

If the UI has:

"Vote"

the vote must actually reach the server.

If the UI has:

"Generate Questions"

it must actually call the backend OpenRouter service when configured.

If OpenRouter is not configured, show an appropriate fallback state.

---

# 49. IMPORTANT: BUILD THE ACTUAL GAME, NOT A MOCKUP

The result should be a functioning multiplayer application.

Multiple browser windows/tabs should be able to join the same room and play together.

The game must work without manually changing code between players.

---

# 50. BEFORE IMPLEMENTATION

First inspect the project directory.

If a project already exists:

- Understand the existing code
- Do not unnecessarily delete working code
- Adapt the architecture where reasonable

If it is empty:

- Create the complete project structure

Before writing large amounts of code, provide a concise implementation plan and identify any genuinely blocking ambiguity.

Do NOT stop for minor questions that can reasonably be decided using the specification above.

---

# 51. DESIGN PHILOSOPHY

The most important qualities are:

1. Fun
2. Fast
3. Simple
4. Mobile-friendly
5. Reliable
6. Real-time
7. Private information must remain private
8. Easy to understand
9. Easy to add more games later

The website should feel like a polished party game that a group of friends can open on their phones, enter a room code, and start playing within a minute.

Begin implementation now, following the architecture and requirements above.

---

# 52. IMPLEMENTED V1.1 EXTENSIONS

In addition to the core multi-device specification above, V1.1 includes:

- **Single Device (Pass & Play) Mode**: Host can select `Single device` or `Multi-device` when creating a room. Single Device mode removes remote room-joining, lets the host add auto-named players (`Player 2`, `Player 3`, ...) with inline-editable names, runs sequential `pass_cards` card-flip turns before moving to group discussion, and uses a single shared group vote.
- **Caught Imposter Word Guess Toggle (`allowImposterGuess`)**: Configurable in Create Room and Lobby for Word Imposter so hosts can choose whether caught imposters get one final guess or lose immediately.
- **Automatic Multi-Vote**: Derived automatically from imposter settings in Multi-device mode (`0`/`1` imposter = single suspect; `2+` or `Random` imposters = multiple suspects allowed).
- **Temporary Device Storage & TTLs**: Device room codes persist for 3 days (with manual regeneration via `change_room_code`), Create Room preferences and recent joined room codes expire after 24 hours, player display names persist in `localStorage`, and active tab session IDs live in `sessionStorage`.
- **Interactive 5-Card Guide & Netlify Config**: Flashcard-style `?` guide modal in `AppShell`, SVG home/lobby icons, and `netlify.toml` for deploying the Vite frontend.
