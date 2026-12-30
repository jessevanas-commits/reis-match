import { COUNTRY_IDS, countryDeck, hotelDeck, placeDeck } from "./game-data.js";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function sanitizeName(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 24);
}

export function sanitizeCode(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

export function validDeviceId(value) {
  return typeof value === "string" && /^[a-f0-9]{32,64}$/.test(value);
}

export function makeCode(randomInt) {
  let code = "";
  for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

export function shuffle(list, randomInt) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function liked(vote) {
  return vote === 1 || vote === 2;
}

function voteScore(vote) {
  if (vote === 2) return 3;
  if (vote === 1) return 1;
  return 0;
}

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function rankIds(votesA, votesB, ids) {
  return ids
    .map((id) => {
      const voteA = votesA[id] ?? 0;
      const voteB = votesB[id] ?? 0;
      return {
        id,
        voteA,
        voteB,
        mutual: liked(voteA) && liked(voteB),
        total: voteScore(voteA) + voteScore(voteB),
        supers: (voteA === 2 ? 1 : 0) + (voteB === 2 ? 1 : 0),
      };
    })
    .filter((row) => row.voteA || row.voteB)
    .sort((left, right) => {
      if (left.mutual !== right.mutual) return left.mutual ? -1 : 1;
      if (right.total !== left.total) return right.total - left.total;
      if (right.supers !== left.supers) return right.supers - left.supers;
      return left.id.localeCompare(right.id);
    });
}

export function topThreeIds(votesA, votesB, ids) {
  const ranked = rankIds(votesA, votesB, ids);
  const mutuals = ranked.filter((row) => row.mutual);
  return (mutuals.length ? mutuals : ranked).slice(0, 3).map((row) => row.id);
}

export function chooseWinner(ids, orderA, orderB, salt) {
  const scores = Object.fromEntries(ids.map((id) => [id, 0]));
  [orderA, orderB].forEach((order) => {
    order.forEach((id, index) => {
      scores[id] = (scores[id] || 0) + (3 - index);
    });
  });
  const best = Math.max(...ids.map((id) => scores[id] || 0));
  const tiedIds = ids.filter((id) => (scores[id] || 0) === best);
  if (tiedIds.length === 1) return { id: tiedIds[0], tied: false, tiedIds };
  const seed = hashString([salt, tiedIds.join(","), orderA.join(","), orderB.join(",")].join("|"));
  return { id: tiedIds[seed % tiedIds.length], tied: true, tiedIds };
}

function emptyPlayer(deviceHash, name) {
  return { deviceHash, name, votes: {}, order: [], done: false };
}

export function createRoomState({ code, deviceHash, name, filters, deck, now }) {
  return {
    code,
    phase: "lobby",
    round: 1,
    stage: "swipe",
    filters,
    deck,
    players: [emptyPlayer(deviceHash, name)],
    winnerCountry: "",
    winnerPlace: "",
    winnerHotel: "",
    top3: [],
    reveal: null,
    revealUntil: 0,
    createdAt: now,
    expiresAt: now + 3 * 24 * 60 * 60 * 1000,
  };
}

export function playerIndex(room, deviceHash) {
  return room.players.findIndex((player) => player.deviceHash === deviceHash);
}

function bothDone(room) {
  return room.players.length === 2 && room.players.every((player) => player.done);
}

function resetPlayers(room) {
  room.players.forEach((player) => {
    player.votes = {};
    player.order = [];
    player.done = false;
  });
}

function startSwipe(room, deck, randomInt) {
  room.phase = "swipe";
  room.stage = "swipe";
  room.deck = shuffle(deck, randomInt);
  room.top3 = [];
  room.reveal = null;
  room.revealUntil = 0;
  resetPlayers(room);
}

function startPick(room, ids) {
  room.phase = "pick";
  room.stage = "final";
  room.top3 = ids;
  room.reveal = null;
  room.revealUntil = 0;
  resetPlayers(room);
}

export function advanceIfReady(room, randomInt, now) {
  if (room.phase === "reveal" && room.revealUntil && now >= room.revealUntil) {
    if (room.round === 2) {
      room.round = 3;
      startSwipe(room, placeDeck(room.winnerCountry), randomInt);
    } else if (room.round === 3) {
      room.round = 4;
      startSwipe(room, hotelDeck(room.winnerPlace), randomInt);
    } else if (room.round === 4) {
      room.phase = "end";
      room.revealUntil = 0;
    }
  }
  if (!bothDone(room)) return room;

  if (room.phase === "swipe" && room.round === 1) {
    room.phase = "results";
    room.top3 = topThreeIds(room.players[0].votes, room.players[1].votes, room.deck);
    return room;
  }
  if (room.phase === "swipe" && (room.round === 3 || room.round === 4)) {
    room.phase = "results";
    room.top3 = topThreeIds(room.players[0].votes, room.players[1].votes, room.deck);
    return room;
  }
  if (room.phase === "pick" && room.round === 2) {
    const result = chooseWinner(room.top3, room.players[0].order, room.players[1].order, room.code + ":country");
    room.winnerCountry = result.id;
    room.reveal = result;
    room.phase = "reveal";
    room.revealUntil = now + 7000;
    return room;
  }
  if (room.phase === "pick" && room.round === 3) {
    const result = chooseWinner(room.top3, room.players[0].order, room.players[1].order, room.code + ":place");
    room.winnerPlace = result.id;
    room.reveal = result;
    room.phase = "reveal";
    room.revealUntil = now + 7000;
    return room;
  }
  if (room.phase === "pick" && room.round === 4) {
    const result = chooseWinner(room.top3, room.players[0].order, room.players[1].order, room.code + ":hotel");
    room.winnerHotel = result.id;
    room.reveal = result;
    room.phase = "reveal";
    room.revealUntil = now + 7000;
  }
  return room;
}

export function applyVote(room, index, id, vote) {
  if (room.phase !== "swipe") throw new Error("Nu niet swipen.");
  const player = room.players[index];
  if (player.done) throw new Error("Jij bent al klaar met deze ronde.");
  if (!room.deck.includes(id)) throw new Error("Onbekende kaart.");
  if (vote !== 0 && vote !== 1 && vote !== 2) throw new Error("Ongeldige stem.");
  const nextId = room.deck.find((cardId) => player.votes[cardId] === undefined);
  if (nextId !== id) throw new Error("Die kaart is niet aan de beurt.");
  player.votes[id] = vote;
  if (room.deck.every((cardId) => player.votes[cardId] !== undefined)) player.done = true;
}

export function applyUndo(room, index) {
  if (room.phase !== "swipe") throw new Error("Nu niet ongedaan maken.");
  const player = room.players[index];
  const voted = room.deck.filter((id) => player.votes[id] !== undefined);
  const last = voted[voted.length - 1];
  if (!last) throw new Error("Niets om terug te draaien.");
  delete player.votes[last];
  player.done = false;
}

export function applyPick(room, index, order) {
  if (room.phase !== "pick") throw new Error("Nu geen finale.");
  const player = room.players[index];
  if (player.done) throw new Error("Jouw volgorde staat al vast.");
  if (!Array.isArray(order) || order.length !== room.top3.length) throw new Error("Ongeldige volgorde.");
  const unique = new Set(order);
  if (unique.size !== order.length || order.some((id) => !room.top3.includes(id))) {
    throw new Error("Ongeldige volgorde.");
  }
  player.order = order;
  player.done = true;
}

export function openPick(room) {
  if (room.phase !== "results") throw new Error("De top 3 is er nog niet.");
  if (room.round === 1) room.round = 2;
  startPick(room, room.top3);
}

export function publicRoom(room, index, now) {
  const me = room.players[index];
  const partner = room.players[index === 0 ? 1 : 0] || null;
  const partnerVotes = {};
  if (partner && room.phase === "swipe") {
    Object.keys(me.votes).forEach((id) => {
      if (partner.votes[id] !== undefined) partnerVotes[id] = partner.votes[id];
    });
  }
  const showAll = room.phase === "results" || room.phase === "pick" || room.phase === "reveal" || room.phase === "end";
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    stage: room.stage,
    deck: room.deck,
    top3: room.top3,
    winnerCountry: room.winnerCountry,
    winnerPlace: room.winnerPlace,
    winnerHotel: room.winnerHotel,
    reveal: room.reveal,
    revealUntil: room.revealUntil,
    serverNow: now,
    me: {
      name: me.name,
      votes: me.votes,
      order: me.order,
      done: me.done,
      progress: Object.keys(me.votes).length,
    },
    partner: partner
      ? {
          name: partner.name,
          progress: Object.keys(partner.votes).length,
          done: partner.done,
          votes: showAll ? partner.votes : partnerVotes,
          order: room.phase === "reveal" || room.phase === "end" ? partner.order : [],
        }
      : null,
    waitingForPartner: room.players.length < 2,
  };
}

export function filtersFrom(body) {
  const maxBudget = Number(body?.maxBudget);
  const maxFlight = Number(body?.maxFlight);
  return {
    maxBudget: maxBudget === 1 || maxBudget === 2 || maxBudget === 3 ? maxBudget : 3,
    maxFlight: [4, 8, 12, 99].includes(maxFlight) ? maxFlight : 99,
  };
}

export function deckForNewRoom(filters) {
  const deck = countryDeck(filters);
  if (!deck.length) throw new Error("Met deze filters blijft er niets over.");
  return deck;
}

export { COUNTRY_IDS };
