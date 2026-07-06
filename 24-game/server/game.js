const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'];
const NUMBER_VALUES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const CLAIM_VALUES = ['J', 'Q', 'K'];

function generateNumberDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const value of NUMBER_VALUES) {
      deck.push({ suit, value, id: `${suit}_${value}` });
    }
  }
  return shuffle(deck);
}

function generateClaimDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const value of CLAIM_VALUES) {
      deck.push({ suit, value, id: `${suit}_${value}` });
    }
  }
  return shuffle(deck);
}

function shuffle(array) {
  let currentIndex = array.length, randomIndex;
  while (currentIndex > 0) {
    randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;
    [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
  }
  return array;
}

export class Game {
  constructor(room, io) {
    this.room = room;
    this.io = io;
    this.numberDeck = [];
    this.claimDeck = [];
    this.centerCards = [];
    this.currentClaimerId = null;
    this.status = 'WAITING'; // WAITING, PLAYING, CLAIMED, ENDED
  }

  start() {
    this.room.gameStarted = true;
    this.numberDeck = generateNumberDeck();
    this.claimDeck = generateClaimDeck();
    this.status = 'PLAYING';

    // Assign one random claim card to each player
    for (const player of this.room.players) {
      player.faceCard = this.claimDeck.pop();
      player.penalty = 0;
    }

    this.io.to(this.room.id).emit('game-started', {
      players: this.room.players,
    });

    this.nextRound();
  }

  nextRound() {
    this.currentClaimerId = null;
    
    // Check if we can deal 4 distinct cards
    const newCenterCards = [];
    const drawnIndices = [];
    
    // We need to pick 4 cards with distinct values from the deck.
    const usedValues = new Set();
    
    for (let i = 0; i < this.numberDeck.length; i++) {
      const card = this.numberDeck[i];
      if (!usedValues.has(card.value)) {
        newCenterCards.push(card);
        usedValues.add(card.value);
        drawnIndices.push(i);
        if (newCenterCards.length === 4) break;
      }
    }

    // If we can't find 4 distinct cards, we stop the game.
    if (newCenterCards.length < 4) {
      this.endGame();
      return;
    }

    // Remove the drawn cards from deck
    // Remove in reverse order so indices don't shift
    drawnIndices.sort((a, b) => b - a);
    for (const idx of drawnIndices) {
      this.numberDeck.splice(idx, 1);
    }

    this.centerCards = newCenterCards;
    this.status = 'PLAYING';

    this.io.to(this.room.id).emit('round-started', {
      centerCards: this.centerCards,
      numberCardsRemaining: this.numberDeck.length,
      players: this.room.players
    });
  }

  claim(playerId) {
    if (this.status !== 'PLAYING') return false;
    
    this.status = 'CLAIMED';
    this.currentClaimerId = playerId;
    
    this.io.to(this.room.id).emit('claim-accepted', {
      playerId: playerId
    });
    
    return true;
  }

  resolveAnswer(playerId, isCorrect) {
    if (this.status !== 'CLAIMED' || this.currentClaimerId !== playerId) return;

    if (isCorrect) {
      this.io.to(this.room.id).emit('answer-correct', { playerId });
    } else {
      // Penalty
      const player = this.room.players.find(p => p.id === playerId);
      if (player) {
        player.penalty += 4;
      }
      this.io.to(this.room.id).emit('answer-wrong', { playerId, penaltyAmount: 4 });
    }

    // Wait 3 seconds before next round so players can see the result
    setTimeout(() => {
      this.io.to(this.room.id).emit('next-round', {});
      this.nextRound();
    }, 3000);
  }

  endGame() {
    this.status = 'ENDED';
    this.room.gameStarted = false;
    
    const sortedPlayers = [...this.room.players].sort((a, b) => a.penalty - b.penalty);
    
    this.io.to(this.room.id).emit('game-over', {
      rankings: sortedPlayers,
      winner: sortedPlayers[0]
    });
  }
}
