# 24 Game Multiplayer

A real-time multiplayer web application for the "24 Game", built with Node.js, Express, Socket.IO, and Vanilla JavaScript.

## Prerequisites
- Node.js & npm (for local development)
- Docker & Docker Compose (for production deployment)

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the server:
   ```bash
   npm start
   ```
3. Open `http://localhost:3000` in your browser.

## Running with Docker

You can run the application fully containerized using Docker Compose:

```bash
docker compose up
```

Then visit `http://localhost:3000`.

## Game Rules
- 2-8 players can join a room.
- Each player receives a random face card (J, Q, or K) which acts as their claim buzzer.
- In each round, 4 number cards (A-10) are dealt to the center.
- The goal is to build an equation using all 4 cards exactly once, that evaluates to exactly 24.
- `A` can be used as 1 or 11.
- The first player to click their face card claims the round.
- If their equation is correct, the round ends.
- If incorrect or they surrender, they receive the 4 cards as a penalty (+4).
- The game ends when there are not enough unique cards in the deck to start a new round.
- The player with the lowest penalty wins!
