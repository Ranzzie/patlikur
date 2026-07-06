import { generateRoomCode, createRoom, joinRoom, leaveRoom, getRoom, getRoomByPlayer } from './room.js';
import { Game } from './game.js';
import { validateExpression } from './validator.js';

export default function initSocketHandlers(io) {
  function sanitizeRoom(room) {
    if (!room) return null;
    const { game, ...safeRoom } = room;
    return safeRoom;
  }

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on('create-room', ({ playerName }) => {
      console.log(`create-room received for player: ${playerName}`);
      const roomCode = generateRoomCode();
      const room = createRoom(roomCode, socket.id, playerName);
      console.log(`Room created: ${roomCode}`, sanitizeRoom(room));
      socket.join(roomCode);
      socket.emit('room-created', { roomCode, room: sanitizeRoom(room) });
      console.log(`Emitted room-created to ${socket.id}`);
    });

    socket.on('join-room', ({ roomCode, playerName }) => {
      roomCode = roomCode.toUpperCase();
      const result = joinRoom(roomCode, socket.id, playerName);
      if (result.error) {
        socket.emit('error', result.error);
      } else {
        socket.join(roomCode);
        socket.emit('player-joined', { room: sanitizeRoom(result.room) });
        socket.to(roomCode).emit('player-joined', { room: sanitizeRoom(result.room) });
      }
    });

    socket.on('start-game', () => {
      const room = getRoomByPlayer(socket.id);
      if (room && room.players[0].id === socket.id && !room.gameStarted) {
        room.game = new Game(room, io);
        room.game.start();
      }
    });

    socket.on('claim-answer', () => {
      const room = getRoomByPlayer(socket.id);
      if (room && room.game) {
        room.game.claim(socket.id);
      }
    });

    socket.on('submit-answer', ({ expression }) => {
      const room = getRoomByPlayer(socket.id);
      if (room && room.game) {
        if (room.game.currentClaimerId === socket.id && room.game.status === 'CLAIMED') {
          const isValid = validateExpression(expression, room.game.centerCards);
          room.game.resolveAnswer(socket.id, isValid);
        }
      }
    });

    socket.on('surrender', () => {
      const room = getRoomByPlayer(socket.id);
      if (room && room.game) {
        if (room.game.currentClaimerId === socket.id && room.game.status === 'CLAIMED') {
          room.game.resolveAnswer(socket.id, false); // surrender counts as wrong answer
        }
      }
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
      const room = getRoomByPlayer(socket.id);
      if (room) {
        const result = leaveRoom(room.id, socket.id);
        if (result && result.room) {
          io.to(room.id).emit('player-left', { room: sanitizeRoom(result.room) });
        }
      }
    });
  });
}
