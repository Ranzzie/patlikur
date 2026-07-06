export const rooms = new Map();

export function generateRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (rooms.has(code));
  return code;
}

export function createRoom(roomId, hostId, hostName) {
  rooms.set(roomId, {
    id: roomId,
    players: [{ id: hostId, name: hostName, isHost: true, penalty: 0, faceCard: null }],
    gameStarted: false,
    game: null,
  });
  return rooms.get(roomId);
}

export function joinRoom(roomId, playerId, playerName) {
  const room = rooms.get(roomId);
  if (!room) return { error: "Room not found" };
  if (room.gameStarted) return { error: "Game already started" };
  if (room.players.length >= 8) return { error: "Room is full" };
  if (room.players.some(p => p.name === playerName)) return { error: "Name already taken in this room" };

  const player = { id: playerId, name: playerName, isHost: false, penalty: 0, faceCard: null };
  room.players.push(player);
  return { success: true, room };
}

export function leaveRoom(roomId, playerId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  const index = room.players.findIndex(p => p.id === playerId);
  if (index !== -1) {
    const wasHost = room.players[index].isHost;
    room.players.splice(index, 1);
    if (room.players.length === 0) {
      rooms.delete(roomId);
      return { roomDeleted: true };
    } else if (wasHost) {
      room.players[0].isHost = true;
    }
    return { room };
  }
  return null;
}

export function getRoom(roomId) {
  return rooms.get(roomId);
}

export function getRoomByPlayer(playerId) {
  for (const [roomId, room] of rooms.entries()) {
    if (room.players.some(p => p.id === playerId)) {
      return room;
    }
  }
  return null;
}
