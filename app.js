(() => {
  const STORAGE_KEY = "reis-match-v2";
  const COUNTRIES = (window.DESTINATIONS || []).filter((d) => (window.PLACES || {})[d.id]);
  const PLACES = window.PLACES || {};
  const HOTELS = window.HOTELS || {};
  const COUNTRY_BY_ID = Object.fromEntries(COUNTRIES.map((d) => [d.id, d]));
  const PLACE_BY_ID = {};
  Object.values(PLACES).forEach((list) => list.forEach((p) => { PLACE_BY_ID[p.id] = p; }));
  const HOTEL_BY_ID = {};
  Object.values(HOTELS).forEach((list) => list.forEach((h) => { HOTEL_BY_ID[h.id] = h; }));

  const VOTE = { NOPE: 0, LIKE: 1, SUPER: 2 };
  const ROUND_META = {
    1: { key: "r1", label: "Ronde 1/4 · Landen", title: "Landen", intro: "Swipe alle landen. Daarna maken jullie samen een top 3." },
    2: { key: "r2", label: "Ronde 2/4 · De finale", title: "De finale", intro: "Zet de gezamenlijke top 3 op volgorde. Bij gelijke stand draait het rad." },
    3: { key: "r3", label: "Ronde 3/4 · Steden & dorpjes", title: "Steden & dorpjes", intro: "Swipe de plekken in jullie land. Daarna volgt opnieuw een top 3 en een finale." },
    4: { key: "r4", label: "Ronde 4/4 · Hotels", title: "Hotels", intro: "Swipe echte hotels in en rond jullie gekozen plek. Eerst een top 3, dan de winnaar." },
  };

  const els = {
    screens: [...document.querySelectorAll(".screen")],
    resetBtn: document.getElementById("resetBtn"),
    historyBtn: document.getElementById("historyBtn"),
    roundKicker: document.getElementById("roundKicker"),
    roundPill: document.getElementById("roundPill"),
    homeForm: document.getElementById("homeForm"),
    nameInput: document.getElementById("nameInput"),
    budgetFilter: document.getElementById("budgetFilter"),
    flightFilter: document.getElementById("flightFilter"),
    passPhoneBtn: document.getElementById("passPhoneBtn"),
    joinOpenBtn: document.getElementById("joinOpenBtn"),
    joinForm: document.getElementById("joinForm"),
    joinCodeInput: document.getElementById("joinCodeInput"),
    joinNameInput: document.getElementById("joinNameInput"),
    joinBackBtn: document.getElementById("joinBackBtn"),
    waitTitle: document.getElementById("waitTitle"),
    roomCodeLabel: document.getElementById("roomCodeLabel"),
    joinUrl: document.getElementById("joinUrl"),
    shareJoinBtn: document.getElementById("shareJoinBtn"),
    copyJoinBtn: document.getElementById("copyJoinBtn"),
    waitStatus: document.getElementById("waitStatus"),
    partnerProgress: document.getElementById("partnerProgress"),
    partnerBanner: document.getElementById("partnerBanner"),
    partnerBannerTitle: document.getElementById("partnerBannerTitle"),
    partnerBannerText: document.getElementById("partnerBannerText"),
    resumeHint: document.getElementById("resumeHint"),
    introEyebrow: document.getElementById("introEyebrow"),
    introTitle: document.getElementById("introTitle"),
    introLead: document.getElementById("introLead"),
    introStartBtn: document.getElementById("introStartBtn"),
    playerLabel: document.getElementById("playerLabel"),
    progressLabel: document.getElementById("progressLabel"),
    progressFill: document.getElementById("progressFill"),
    hotelFilters: document.getElementById("hotelFilters"),
    deck: document.getElementById("deck"),
    undoBtn: document.getElementById("undoBtn"),
    nopeBtn: document.getElementById("nopeBtn"),
    superBtn: document.getElementById("superBtn"),
    likeBtn: document.getElementById("likeBtn"),
    shareEyebrow: document.getElementById("shareEyebrow"),
    shareTitle: document.getElementById("shareTitle"),
    shareLead: document.getElementById("shareLead"),
    shareUrl: document.getElementById("shareUrl"),
    shareBtn: document.getElementById("shareBtn"),
    shareContinueBtn: document.getElementById("shareContinueBtn"),
    copyBtn: document.getElementById("copyBtn"),
    shareStatus: document.getElementById("shareStatus"),
    handoffForm: document.getElementById("handoffForm"),
    handoffTitle: document.getElementById("handoffTitle"),
    handoffLead: document.getElementById("handoffLead"),
    handoffNameLabel: document.getElementById("handoffNameLabel"),
    secondNameInput: document.getElementById("secondNameInput"),
    resultsEyebrow: document.getElementById("resultsEyebrow"),
    resultsTitle: document.getElementById("resultsTitle"),
    resultsLead: document.getElementById("resultsLead"),
    podium: document.getElementById("podium"),
    rankList: document.getElementById("rankList"),
    disagreeList: document.getElementById("disagreeList"),
    toPickBtn: document.getElementById("toPickBtn"),
    pickEyebrow: document.getElementById("pickEyebrow"),
    pickTitle: document.getElementById("pickTitle"),
    pickList: document.getElementById("pickList"),
    pickSubmitBtn: document.getElementById("pickSubmitBtn"),
    revealEyebrow: document.getElementById("revealEyebrow"),
    revealTitle: document.getElementById("revealTitle"),
    revealLead: document.getElementById("revealLead"),
    wheelWrap: document.getElementById("wheelWrap"),
    wheel: document.getElementById("wheel"),
    revealCard: document.getElementById("revealCard"),
    revealNextBtn: document.getElementById("revealNextBtn"),
    endLead: document.getElementById("endLead"),
    summaryCard: document.getElementById("summaryCard"),
    shareEndBtn: document.getElementById("shareEndBtn"),
    downloadEndBtn: document.getElementById("downloadEndBtn"),
    playAgainBtn: document.getElementById("playAgainBtn"),
    endShareStatus: document.getElementById("endShareStatus"),
    historyBody: document.getElementById("historyBody"),
    historyBackBtn: document.getElementById("historyBackBtn"),
    toast: document.getElementById("toast"),
    confetti: document.getElementById("confetti"),
  };

  function emptyPlayer(name = "") {
    return {
      name: sanitizeName(name),
      r1: { deck: [], votes: {}, history: [], done: false },
      r2: { order: [], done: false },
      r3: { deck: [], votes: {}, history: [], done: false },
      r3f: { order: [], done: false },
      r4: { deck: [], votes: {}, history: [], done: false },
      r4f: { order: [], done: false },
    };
  }

  const defaultState = () => ({
    mode: "share",
    filters: { maxBudget: 3, maxFlight: 99, hotelBudget: 0 },
    round: 1,
    phase: "home",
    me: emptyPlayer(),
    partner: null,
    winnerCountry: "",
    winnerPlace: "",
    winnerHotel: "",
    tieNote: "",
    passSeat: 1,
    secondName: "",
    awaitingFinal: false,
    passA: null,
    passB: null,
    pendingPlayers: [],
  });

  let state = loadState();
  let drag = null;
  let animating = false;
  let toastTimer = 0;
  let pickOrder = [];
  let returnScreen = "home";

  function sanitizeLoadedState(saved) {
    const clean = { ...defaultState(), ...saved };
    clean.me = clean.me && typeof clean.me === "object" ? { ...emptyPlayer(clean.me.name), ...clean.me, name: sanitizeName(clean.me.name) } : emptyPlayer();
    clean.partner = clean.partner && typeof clean.partner === "object" ? { ...clean.partner, name: sanitizeName(clean.partner.name) } : null;
    if (clean.partner && !clean.partner.name) clean.partner = null;
    clean.secondName = sanitizeName(clean.secondName);
    clean.pendingPlayers = Array.isArray(clean.pendingPlayers)
      ? clean.pendingPlayers.filter((player) => player && sanitizeName(player.name)).map((player) => ({ ...player, name: sanitizeName(player.name) }))
      : [];
    if (!knownCountry(clean.winnerCountry)) clean.winnerCountry = "";
    if (!knownPlace(clean.winnerCountry, clean.winnerPlace)) clean.winnerPlace = "";
    if (!knownHotel(clean.winnerPlace, clean.winnerHotel)) clean.winnerHotel = "";
    const round = Number(clean.round);
    clean.round = round >= 1 && round <= 4 ? round : 1;
    return clean;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return sanitizeLoadedState(JSON.parse(raw));
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2200);
  }

  function showScreen(name) {
    els.screens.forEach((screen) => screen.classList.toggle("hidden", screen.dataset.screen !== name));
    const playing = name !== "home";
    els.resetBtn.classList.toggle("hidden", !playing);
    els.historyBtn.classList.toggle("hidden", !playing || state.round < 2);
    els.roundPill.classList.toggle("hidden", !playing);
    if (playing) {
      const meta = ROUND_META[state.round] || ROUND_META[4];
      els.roundPill.textContent = state.phase === "end" ? "Klaar · Onze zomer 2027" : meta.label;
      els.roundKicker.textContent = state.me.name ? `${state.me.name} speelt` : "Jesse & Jente";
    } else {
      els.roundKicker.textContent = "Jesse & Jente";
    }
    state.phase = name;
    saveState();
  }

  function budgetLabel(budget) {
    return "€".repeat(budget || 1);
  }

  function voteScore(vote) {
    if (vote === VOTE.SUPER) return 3;
    if (vote === VOTE.LIKE) return 1;
    return 0;
  }

  function liked(vote) {
    return vote === VOTE.LIKE || vote === VOTE.SUPER;
  }

  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function currentSwipe() {
    if (state.round === 1) return state.me.r1;
    if (state.round === 3) return state.me.r3;
    return state.me.r4;
  }

  function currentPick() {
    if (state.round === 2) return state.me.r2;
    if (state.round === 3) return state.me.r3f;
    return state.me.r4f;
  }

  function partnerSwipe() {
    if (!state.partner) return null;
    if (state.round === 1) return state.partner.r1;
    if (state.round === 3) return state.partner.r3;
    return state.partner.r4;
  }

  function partnerPick() {
    if (!state.partner) return null;
    if (state.round === 2) return state.partner.r2;
    if (state.round === 3) return state.partner.r3f;
    return state.partner.r4f;
  }

  function countryDeck() {
    return COUNTRIES.filter((d) => d.budget <= state.filters.maxBudget && d.flightHours <= state.filters.maxFlight);
  }

  function placeDeck() {
    return PLACES[state.winnerCountry] || [];
  }

  function hotelDeck() {
    const all = HOTELS[state.winnerPlace] || [];
    if (!state.filters.hotelBudget) return all;
    return all.filter((h) => h.budget === state.filters.hotelBudget);
  }

  function itemById(id) {
    return COUNTRY_BY_ID[id] || PLACE_BY_ID[id] || HOTEL_BY_ID[id] || null;
  }

  function itemImage(item) {
    if (!item) return "";
    if (item.image) return safeImageSrc(item.image);
    if (COUNTRY_BY_ID[item.id]) return safeImageSrc(`images/${item.id}.jpg`);
    if (HOTEL_BY_ID[item.id]) {
      const place = PLACE_BY_ID[state.winnerPlace];
      return safeImageSrc(place?.image || "");
    }
    return "";
  }

  function encodeName(name) {
    return btoa(unescape(encodeURIComponent(name))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function decodeName(value) {
    try {
      const padded = String(value || "").replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(value || "").length + 3) % 4);
      return sanitizeName(decodeURIComponent(escape(atob(padded))));
    } catch {
      return "";
    }
  }

  function votesToString(ids, votes) {
    return ids.map((id) => String(votes[id] ?? 0)).join("");
  }

  function stringToVotes(ids, text) {
    const votes = {};
    const source = String(text || "");
    ids.forEach((id, i) => {
      const vote = Number(source[i]);
      if (vote === 0 || vote === 1 || vote === 2) votes[id] = vote;
    });
    return votes;
  }

  function cleanOrder(text, allowedIds) {
    const allowed = new Set(allowedIds);
    const seen = new Set();
    const order = [];
    String(text || "").split(",").forEach((id) => {
      if (!allowed.has(id) || seen.has(id) || order.length >= 3) return;
      seen.add(id);
      order.push(id);
    });
    return order;
  }

  function knownCountry(id) {
    return Boolean(id && (COUNTRY_BY_ID[id] || PLACES[id]));
  }

  function knownPlace(countryId, placeId) {
    return Boolean(placeId && (PLACES[countryId] || []).some((place) => place.id === placeId));
  }

  function knownHotel(placeId, hotelId) {
    return Boolean(hotelId && (HOTELS[placeId] || []).some((hotel) => hotel.id === hotelId));
  }

  function packPlayer(player) {
    const countryIds = COUNTRIES.map((c) => c.id);
    const placeIds = (PLACES[state.winnerCountry] || []).map((p) => p.id);
    const hotelIds = (HOTELS[state.winnerPlace] || []).map((h) => h.id);
    return [
      encodeName(player.name || ""),
      votesToString(countryIds, player.r1.votes || {}),
      (player.r2.order || []).join(","),
      votesToString(placeIds, player.r3.votes || {}),
      (player.r3f.order || []).join(","),
      votesToString(hotelIds, player.r4.votes || {}),
      (player.r4f.order || []).join(","),
      player.r1.done ? "1" : "0",
      player.r2.done ? "1" : "0",
      player.r3.done ? "1" : "0",
      player.r3f.done ? "1" : "0",
      player.r4.done ? "1" : "0",
      player.r4f.done ? "1" : "0",
    ].join("~");
  }

  function unpackPlayer(chunk) {
    const parts = chunk.split("~");
    if (parts.length < 13) return null;
    const player = emptyPlayer(decodeName(parts[0] || ""));
    if (!player.name) return null;
    const countryIds = COUNTRIES.map((c) => c.id);
    player.r1.votes = stringToVotes(countryIds, parts[1] || "");
    player.r1.done = parts[7] === "1";
    player.r1.deck = countryIds;
    player.r2.order = cleanOrder(parts[2] || "", countryIds);
    player.r2.done = parts[8] === "1" && player.r2.order.length === 3;
    return player;
  }

  function finishUnpack(player, chunk, countryId, placeId) {
    const parts = chunk.split("~");
    const placeIds = (PLACES[countryId] || []).map((p) => p.id);
    const hotelIds = (HOTELS[placeId] || []).map((h) => h.id);
    player.r3.votes = stringToVotes(placeIds, parts[3] || "");
    player.r3.done = parts[9] === "1" && placeIds.length > 0;
    player.r3.deck = placeIds;
    player.r3f.order = cleanOrder(parts[4] || "", placeIds);
    player.r3f.done = parts[10] === "1" && player.r3f.order.length === 3;
    player.r4.votes = stringToVotes(hotelIds, parts[5] || "");
    player.r4.done = parts[11] === "1" && hotelIds.length > 0;
    player.r4.deck = hotelIds;
    player.r4f.order = cleanOrder(parts[6] || "", hotelIds);
    player.r4f.done = parts[12] === "1" && player.r4f.order.length === 3;
    return player;
  }

  function encodeState() {
    const a = packPlayer(state.me);
    const b = state.partner ? packPlayer(state.partner) : "";
    const raw = [
      "RM2",
      String(state.round),
      state.winnerCountry || "",
      state.winnerPlace || "",
      state.winnerHotel || "",
      a,
      b,
    ].join("|");
    return btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function decodeState(payload) {
    try {
      const padded = payload.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((payload.length + 3) % 4);
      if (String(payload || "").length > 8000) return null;
      const raw = decodeURIComponent(escape(atob(padded)));
      const parts = raw.split("|");
      if (parts[0] !== "RM2") return null;
      const roundNumber = Number(parts[1] || 1);
      const round = roundNumber >= 1 && roundNumber <= 4 ? roundNumber : 1;
      let winnerCountry = knownCountry(parts[2]) ? parts[2] : "";
      let winnerPlace = knownPlace(winnerCountry, parts[3]) ? parts[3] : "";
      let winnerHotel = knownHotel(winnerPlace, parts[4]) ? parts[4] : "";
      if (!winnerCountry) {
        winnerPlace = "";
        winnerHotel = "";
      }
      if (!winnerPlace) winnerHotel = "";
      const p1 = unpackPlayer(parts[5] || "");
      const p2 = parts[6] ? unpackPlayer(parts[6]) : null;
      if (!p1) return null;
      finishUnpack(p1, parts[5], winnerCountry, winnerPlace);
      if (p2) finishUnpack(p2, parts[6], winnerCountry, winnerPlace);
      return { round, winnerCountry, winnerPlace, winnerHotel, players: [p1, p2].filter(Boolean) };
    } catch {
      return null;
    }
  }

  function shareUrl() {
    const url = new URL(location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("r", encodeState());
    return url.toString();
  }

  function readIncoming() {
    const params = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    return params.get("r") || hash.get("r") || "";
  }

  function samePlayer(a, b) {
    return a && b && a.name && b.name && a.name.toLowerCase() === b.name.toLowerCase();
  }

  function applyIncoming() {
    const payload = readIncoming();
    if (!payload) return;
    const incoming = decodeState(payload);
    if (!incoming) {
      toast("Die deellink kon ik niet lezen.");
      return;
    }
    state.winnerCountry = incoming.winnerCountry || state.winnerCountry;
    state.winnerPlace = incoming.winnerPlace || state.winnerPlace;
    state.winnerHotel = incoming.winnerHotel || state.winnerHotel;
    state.round = Math.max(state.round || 1, incoming.round || 1);

    const mine = state.me.name;
    if (!mine) {
      state.pendingPlayers = incoming.players;
      state.partner = incoming.players.length === 1 ? incoming.players[0] : null;
      saveState();
      return;
    }
    incoming.players.forEach((player) => {
      if (samePlayer(player, state.me)) state.me = mergePlayer(state.me, player);
      else if (!state.partner || !state.partner.name || samePlayer(player, state.partner)) {
        state.partner = state.partner?.name ? mergePlayer(state.partner, player) : player;
      }
    });
    state.pendingPlayers = [];
    saveState();
  }

  function mergePlayer(base, extra) {
    const out = { ...emptyPlayer(base.name || extra.name), ...base };
    ["r1", "r3", "r4"].forEach((key) => {
      out[key] = {
        deck: (extra[key].deck && extra[key].deck.length ? extra[key].deck : base[key].deck) || [],
        votes: { ...(base[key].votes || {}), ...(extra[key].done ? extra[key].votes : base[key].votes) },
        history: base[key].history || [],
        done: Boolean(base[key].done || extra[key].done),
      };
      if (extra[key].done) out[key].votes = { ...extra[key].votes };
    });
    ["r2", "r3f", "r4f"].forEach((key) => {
      out[key] = extra[key].done ? { ...extra[key] } : { ...(base[key] || { order: [], done: false }) };
    });
    out.name = base.name || extra.name;
    return out;
  }

  function renderHome() {
    showScreen("home");
    els.nameInput.value = state.me.name || "";
    els.budgetFilter.value = String(state.filters.maxBudget || 3);
    els.flightFilter.value = String(state.filters.maxFlight || 99);
    const pendingNames = (state.pendingPlayers || []).map((player) => player.name).filter(Boolean);
    if (pendingNames.length > 1) {
      els.partnerBanner.classList.remove("hidden");
      els.partnerBannerTitle.textContent = `${pendingNames.join(" en ")} hebben al gespeeld`;
      els.partnerBannerText.textContent = "Vul je eigen naam in. Dan ga je verder waar jullie gebleven waren.";
    } else if (state.partner?.name || pendingNames.length === 1) {
      const partnerName = state.partner?.name || pendingNames[0];
      els.partnerBanner.classList.remove("hidden");
      els.partnerBannerTitle.textContent = `${partnerName} heeft al gespeeld`;
      els.partnerBannerText.textContent = "Ga verder met jouw beurt. Daarna zien jullie de volgende stap.";
    } else {
      els.partnerBanner.classList.add("hidden");
    }
    els.resumeHint.textContent = state.me.name ? `Je was bezig als ${state.me.name}. Tik op start om verder te gaan.` : "";
  }

  function showIntro() {
    const meta = ROUND_META[state.round];
    els.introEyebrow.textContent = meta.label;
    els.introTitle.textContent = meta.title;
    let extra = meta.intro;
    if (state.round === 3) extra += ` Jullie land: ${COUNTRY_BY_ID[state.winnerCountry]?.name || ""}.`;
    if (state.round === 4) extra += ` Jullie plek: ${PLACE_BY_ID[state.winnerPlace]?.name || ""}.`;
    els.introLead.textContent = extra;
    showScreen("intro");
  }

  function startRoundPlay() {
    if (state.round === 2 || state.awaitingFinal) {
      renderPick();
      return;
    }
    const swipe = currentSwipe();
    if (!swipe.deck.length) {
      let source = state.round === 1 ? countryDeck() : state.round === 3 ? placeDeck() : hotelDeck();
      if (state.round === 4 && !source.length) {
        state.filters.hotelBudget = 0;
        source = hotelDeck();
        toast("In deze prijsklasse zijn er geen hotels. We tonen alles.");
      }
      swipe.deck = shuffle(source.map((item) => item.id));
      swipe.votes = {};
      swipe.history = [];
      swipe.done = false;
    }
    saveState();
    renderSwipe();
  }

  function remainingIds() {
    const swipe = currentSwipe();
    return swipe.deck.filter((id) => swipe.votes[id] === undefined);
  }

  function countryCard(item) {
    return `
      <div class="card-title"><span class="flag">${escapeHtml(item.flag)}</span><h2>${escapeHtml(item.name)}</h2></div>
      <p class="card-blurb">${escapeHtml(item.blurb)}</p>
      <div class="meta-row">
        <span class="chip">✈ ${escapeHtml(item.flightLabel)} vanaf Brussel</span>
        <span class="chip">${escapeHtml(item.weather)}</span>
        <span class="chip">${escapeHtml(budgetLabel(item.budget))}</span>
      </div>
      <div class="tag-row" style="margin-top:8px">${(item.vibes || []).map((v) => `<span class="chip">${escapeHtml(v)}</span>`).join("")}</div>
    `;
  }

  function placeCard(item) {
    return `
      <div class="card-title"><h2>${escapeHtml(item.name)}</h2></div>
      <p class="card-blurb">${escapeHtml(item.blurb)}</p>
      <p class="card-blurb">${escapeHtml(item.summer)}</p>
      <div class="tag-row">${(item.vibes || []).map((v) => `<span class="chip">${escapeHtml(v)}</span>`).join("")}</div>
    `;
  }

  function hotelCard(item) {
    const booking = `https://www.booking.com/searchresults.nl.html?ss=${encodeURIComponent(item.bookingQuery || item.name || "")}`;
    const stars = Math.max(0, Math.min(5, Math.round(safeNumber(item.stars))));
    return `
      <div class="card-title"><h2>${escapeHtml(item.name)}</h2></div>
      <p class="card-blurb">${"★".repeat(stars)} · ${escapeHtml(item.area)}</p>
      <div class="meta-row">
        <span class="chip">${escapeHtml(budgetLabel(item.budget))}</span>
        <span class="chip">indicatief</span>
      </div>
      <p class="hotel-price">€${safeNumber(item.priceMin)}–${safeNumber(item.priceMax)} per nacht voor 2, juli/augustus · indicatief</p>
      <div class="tag-row" style="margin-top:8px">${(item.highlights || []).map((v) => `<span class="chip">${escapeHtml(v)}</span>`).join("")}</div>
      <a class="booking-link" href="${escapeHtml(booking)}" target="_blank" rel="noopener">Zoek op Booking.com</a>
    `;
  }

  function cardHtml(item, depth) {
    const body = state.round === 1 ? countryCard(item) : state.round === 3 ? placeCard(item) : hotelCard(item);
    return `
      <article class="card" data-id="${escapeHtml(item.id)}" style="z-index:${10 - depth}; transform: translateY(${depth * 10}px) scale(${1 - depth * 0.04});">
        <img src="${escapeHtml(itemImage(item))}" alt="${escapeHtml(item.name)}" draggable="false" />
        <div class="card-shade"></div>
        <div class="stamp nee">NEE</div>
        <div class="stamp ja">JA</div>
        <div class="stamp super">SUPER</div>
        <div class="card-body">${body}</div>
      </article>
    `;
  }

  function renderSwipe() {
    const remaining = remainingIds();
    if (!remaining.length) {
      finishSwipe();
      return;
    }
    showScreen("swipe");
    const swipe = currentSwipe();
    const doneCount = swipe.deck.length - remaining.length;
    els.playerLabel.textContent = state.me.name;
    els.progressLabel.textContent = `${doneCount + 1} / ${swipe.deck.length}`;
    els.progressFill.style.width = `${(doneCount / swipe.deck.length) * 100}%`;
    els.undoBtn.disabled = swipe.history.length === 0;
    els.hotelFilters.classList.toggle("hidden", state.round !== 4 || state.mode === "room");
    if (state.mode === "room" && state.partner?.name) {
      const total = currentSwipe().deck.length;
      els.partnerProgress.classList.remove("hidden");
      els.partnerProgress.textContent = `${state.partner.name}: ${state.partner.progress || 0}/${total}`;
    } else {
      els.partnerProgress.classList.add("hidden");
    }
    const visible = remaining.slice(0, 3).map(itemById).filter(Boolean);
    els.deck.innerHTML = [...visible].reverse().map((item, index) => cardHtml(item, visible.length - 1 - index)).join("");
    const card = topCard();
    if (card) card.addEventListener("pointerdown", onPointerDown);
    els.deck.querySelectorAll(".booking-link").forEach((link) => {
      link.addEventListener("pointerdown", (event) => event.stopPropagation());
    });
  }

  function topCard() {
    return els.deck.querySelector(".card:last-child");
  }

  function onPointerDown(event) {
    if (animating) return;
    const card = topCard();
    if (!card) return;
    card.setPointerCapture(event.pointerId);
    drag = { card, startX: event.clientX, startY: event.clientY, x: 0, y: 0, lastX: event.clientX, lastT: performance.now(), vx: 0 };
    card.style.transition = "none";
    card.addEventListener("pointermove", onPointerMove);
    card.addEventListener("pointerup", onPointerUp);
    card.addEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(event) {
    if (!drag) return;
    const now = performance.now();
    const dt = Math.max(16, now - drag.lastT);
    drag.vx = (event.clientX - drag.lastX) / dt;
    drag.lastX = event.clientX;
    drag.lastT = now;
    drag.x = event.clientX - drag.startX;
    drag.y = event.clientY - drag.startY;
    const { card, x, y } = drag;
    card.style.transform = `translate(${x}px, ${y}px) rotate(${x * 0.06}deg)`;
    card.querySelector(".stamp.ja").style.opacity = x > 0 ? Math.min(1, x / 90) : 0;
    card.querySelector(".stamp.nee").style.opacity = x < 0 ? Math.min(1, Math.abs(x) / 90) : 0;
    card.querySelector(".stamp.super").style.opacity = y < -30 && Math.abs(x) < 80 ? Math.min(1, Math.abs(y) / 110) : 0;
  }

  function onPointerUp() {
    if (!drag) return;
    const card = drag.card;
    card.removeEventListener("pointermove", onPointerMove);
    card.removeEventListener("pointerup", onPointerUp);
    card.removeEventListener("pointercancel", onPointerUp);
    const { x, y, vx } = drag;
    drag = null;
    const swipeX = Math.abs(x) > 110 || Math.abs(vx) > 0.65;
    const swipeUp = y < -110 && Math.abs(x) < 90;
    if (swipeUp) commitVote(VOTE.SUPER, "up");
    else if (swipeX && x > 0) commitVote(VOTE.LIKE, "right");
    else if (swipeX && x < 0) commitVote(VOTE.NOPE, "left");
    else {
      card.style.transition = "transform 0.28s cubic-bezier(.2,.8,.2,1)";
      card.style.transform = "translate(0,0) rotate(0deg)";
      card.querySelectorAll(".stamp").forEach((stamp) => { stamp.style.opacity = 0; });
    }
  }

  function flyOut(card, direction) {
    const dist = Math.max(window.innerWidth, 420);
    let transform = `translate(${dist}px, -20px) rotate(22deg)`;
    if (direction === "left") transform = `translate(${-dist}px, -20px) rotate(-22deg)`;
    if (direction === "up") transform = "translate(0, -120vh) rotate(-6deg)";
    card.style.transition = "transform 0.32s ease-in, opacity 0.32s ease-in";
    card.style.transform = transform;
    card.style.opacity = "0";
  }

  function commitVote(vote, direction) {
    if (animating) return;
    const remaining = remainingIds();
    const id = remaining[0];
    const card = topCard();
    if (!id || !card) return;
    animating = true;
    if (vote === VOTE.LIKE) card.querySelector(".stamp.ja").style.opacity = 1;
    if (vote === VOTE.NOPE) card.querySelector(".stamp.nee").style.opacity = 1;
    if (vote === VOTE.SUPER) card.querySelector(".stamp.super").style.opacity = 1;
    flyOut(card, direction);
    const swipe = currentSwipe();
    swipe.votes[id] = vote;
    swipe.history.push(id);
    saveState();
    if (state.mode === "room") roomRequest("vote", { id, vote }).catch((error) => toast(error.message));
    setTimeout(() => {
      animating = false;
      renderSwipe();
    }, 280);
  }

  function undoVote() {
    if (animating) return;
    const swipe = currentSwipe();
    if (!swipe.history.length) return;
    const id = swipe.history.pop();
    delete swipe.votes[id];
    saveState();
    if (state.mode === "room") roomRequest("undo", {}).catch((error) => toast(error.message));
    renderSwipe();
  }

  function finishSwipe() {
    currentSwipe().done = true;
    saveState();
    afterLocalTurn();
  }

  function afterLocalTurn() {
    if (state.mode === "room") {
      renderShare();
      return;
    }
    if (state.mode === "pass") {
      if (state.passSeat === 1) {
        state.passA = JSON.parse(JSON.stringify(state.me));
        state.passSeat = 2;
        saveState();
        showHandoff();
        return;
      }
      state.passB = JSON.parse(JSON.stringify(state.me));
      state.partner = JSON.parse(JSON.stringify(state.passA));
      saveState();
      resolveRound();
      return;
    }
    if (bothReady()) resolveRound();
    else renderShare();
  }

  function bothReady() {
    if (!state.partner) return false;
    if (state.round === 1) return state.me.r1.done && state.partner.r1.done;
    if (state.round === 2) return state.me.r2.done && state.partner.r2.done;
    if (state.round === 3 && state.awaitingFinal) return state.me.r3f.done && state.partner.r3f.done;
    if (state.round === 3) return state.me.r3.done && state.partner.r3.done;
    if (state.round === 4 && state.awaitingFinal) return state.me.r4f.done && state.partner.r4f.done;
    if (state.round === 4) return state.me.r4.done && state.partner.r4.done;
    return false;
  }

  function showHandoff() {
    const nextName = state.passSeat === 2 ? state.secondName : state.me.name;
    els.handoffTitle.textContent = "Nu is het aan de ander";
    els.handoffLead.textContent = state.secondName
      ? `Geef het toestel door aan ${state.passSeat === 2 ? state.secondName : state.partner?.name || "de eerste speler"}.`
      : "De eerste ronde zit erop. Geef het toestel door en vul de tweede naam in.";
    els.secondNameInput.value = state.passSeat === 2 ? state.secondName : "";
    els.secondNameInput.parentElement.classList.toggle("hidden", Boolean(state.secondName) && state.passSeat === 2);
    showScreen("handoff");
  }

  function canContinueLocally() {
    if (state.winnerHotel && state.round === 4) return true;
    if (state.winnerPlace && state.round === 3) return true;
    if (state.winnerCountry && state.round <= 2) return true;
    return false;
  }

  function renderShare() {
    showScreen("share");
    if (state.mode === "room") {
      els.shareUrl.textContent = "";
      els.shareTitle.textContent = state.partner?.name ? `Wachten tot ${state.partner.name} klaar is` : "Wachten op je lief";
      els.shareLead.textContent = "Jullie scherm gaat vanzelf verder zodra jullie allebei klaar zijn.";
      els.shareBtn.classList.add("hidden");
      els.copyBtn.classList.add("hidden");
      els.shareContinueBtn.classList.add("hidden");
      return;
    }
    els.shareBtn.classList.remove("hidden");
    els.copyBtn.classList.remove("hidden");
    els.shareUrl.textContent = shareUrl();
    els.shareTitle.textContent = `${state.me.name}, jouw beurt zit erop`;
    els.shareLead.textContent = "Stuur deze link naar je lief. Als die terugstuurt, gaan jullie samen verder.";
    els.shareStatus.textContent = "";
    const canContinue = canContinueLocally();
    els.shareContinueBtn.classList.toggle("hidden", !canContinue);
    if (canContinue) {
      els.shareTitle.textContent = "Stuur de uitslag door";
      els.shareLead.textContent = "Deel deze link, zodat jullie allebei met dezelfde winnaar verdergaan. Je kunt daarna zelf al verder.";
      els.shareContinueBtn.textContent = state.winnerHotel ? "Naar onze zomer" : "Ga verder op deze gsm";
    }
  }

  function compareVotes(aVotes, bVotes, ids) {
    return ids.map((id) => {
      const item = itemById(id);
      const voteA = aVotes[id] ?? 0;
      const voteB = bVotes[id] ?? 0;
      return {
        item,
        voteA,
        voteB,
        mutual: liked(voteA) && liked(voteB),
        total: voteScore(voteA) + voteScore(voteB),
        supers: (voteA === VOTE.SUPER ? 1 : 0) + (voteB === VOTE.SUPER ? 1 : 0),
      };
    }).filter((row) => row.item && (row.voteA || row.voteB))
      .sort((left, right) => {
        if (left.mutual !== right.mutual) return left.mutual ? -1 : 1;
        if (right.total !== left.total) return right.total - left.total;
        if (right.supers !== left.supers) return right.supers - left.supers;
        return left.item.name.localeCompare(right.item.name, "nl");
      });
  }

  function voteWord(vote) {
    if (vote === VOTE.SUPER) return "superlike";
    if (vote === VOTE.LIKE) return "ja";
    return "nee";
  }

  function currentRanked() {
    if (state.round === 1) {
      return compareVotes(state.me.r1.votes, state.partner.r1.votes, COUNTRIES.map((c) => c.id));
    }
    if (state.round === 3) {
      return compareVotes(state.me.r3.votes, state.partner.r3.votes, (PLACES[state.winnerCountry] || []).map((p) => p.id));
    }
    return compareVotes(state.me.r4.votes, state.partner.r4.votes, (HOTELS[state.winnerPlace] || []).map((h) => h.id));
  }

  function topThree() {
    if (state.mode === "room" && state.roomTop3?.length) {
      return state.roomTop3.map((id) => ({ item: itemById(id) })).filter((row) => row.item);
    }
    if (state.round === 2) return topThreeFromRound1();
    const ranked = currentRanked();
    const mutuals = ranked.filter((row) => row.mutual);
    return (mutuals.length ? mutuals : ranked).slice(0, 3);
  }

  function renderResults() {
    const ranked = currentRanked();
    const top = topThree();
    showScreen("results");
    els.resultsTitle.textContent = "Het is een match!";
    els.resultsLead.textContent = `${state.me.name} en ${state.partner.name}, dit is jullie top 3.`;
    const podiumOrder = [top[1], top[0], top[2]];
    els.podium.innerHTML = podiumOrder.map((row, index) => {
      if (!row) return "<div></div>";
      const place = index === 1 ? 1 : index === 0 ? 2 : 3;
      return `<article class="podium-slot ${place === 1 ? "first" : ""}">
        <img src="${escapeHtml(itemImage(row.item))}" alt="${escapeHtml(row.item.name)}" />
        <p class="place">${place}</p>
        <h3>${escapeHtml(row.item.flag || "")} ${escapeHtml(row.item.name)}</h3>
        <p>${row.mutual ? "Match" : "Dichtbij"} · ${safeNumber(row.total)} pt</p>
      </article>`;
    }).join("");
    els.rankList.innerHTML = ranked.slice(0, 12).map((row, index) => `
      <li class="rank-item">
        <img src="${escapeHtml(itemImage(row.item))}" alt="" />
        <div>
          <strong>${index + 1}. ${escapeHtml(row.item.flag || "")} ${escapeHtml(row.item.name)}</strong>
          <span>${escapeHtml(state.me.name)}: ${escapeHtml(voteWord(row.voteA))} · ${escapeHtml(state.partner.name)}: ${escapeHtml(voteWord(row.voteB))}</span>
        </div>
        <span class="score-pill">${safeNumber(row.total)} pt</span>
      </li>`).join("");
    const disagreements = ranked.filter((row) => liked(row.voteA) !== liked(row.voteB));
    els.disagreeList.innerHTML = disagreements.length
      ? disagreements.map((row) => `<div class="disagree-item"><img src="${escapeHtml(itemImage(row.item))}" alt="" /><div><strong>${escapeHtml(row.item.name)}</strong><span>${escapeHtml(state.me.name)}: ${escapeHtml(voteWord(row.voteA))} · ${escapeHtml(state.partner.name)}: ${escapeHtml(voteWord(row.voteB))}</span></div></div>`).join("")
      : `<p class="empty-note">Mooi zo: bij de likes zaten jullie op dezelfde golflengte.</p>`;
    els.toPickBtn.textContent = state.round === 1 ? "Naar de landenfinale" : state.round === 3 ? "Naar de stedenfinale" : "Naar de hotelfinale";
    launchConfetti();
  }

  function renderPick() {
    const options = topThree().map((row) => row.item);
    pickOrder = currentPick().order.length === options.length ? [...currentPick().order] : options.map((item) => item.id);
    showScreen("pick");
    els.pickEyebrow.textContent = ROUND_META[state.round === 1 ? 2 : state.round].label;
    els.pickTitle.textContent = "Zet jullie top 3 op volgorde";
    drawPick(options);
  }

  function drawPick(options) {
    els.pickList.innerHTML = options.map((item) => {
      const rank = pickOrder.indexOf(item.id) + 1;
      return `<article class="pick-card" data-id="${escapeHtml(item.id)}">
        <img src="${escapeHtml(itemImage(item))}" alt="${escapeHtml(item.name)}" />
        <div><strong>${escapeHtml(item.flag || "")} ${escapeHtml(item.name)}</strong><div class="hint">Tik 1, 2 of 3</div></div>
        <div class="pick-rank">
          ${[1, 2, 3].map((n) => `<button type="button" data-rank="${n}" class="${rank === n ? "active" : ""}">${n}</button>`).join("")}
        </div>
      </article>`;
    }).join("");
    els.pickList.querySelectorAll("button[data-rank]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.closest(".pick-card").dataset.id;
        const rank = Number(btn.dataset.rank) - 1;
        const current = pickOrder.indexOf(id);
        const swap = pickOrder[rank];
        pickOrder[rank] = id;
        if (current >= 0) pickOrder[current] = swap;
        drawPick(options);
      });
    });
  }

  function submitPick() {
    if (new Set(pickOrder).size !== pickOrder.length) {
      toast("Geef elke optie een eigen plaats.");
      return;
    }
    const pick = currentPick();
    pick.order = [...pickOrder];
    pick.done = true;
    saveState();
    if (state.mode === "room") {
      roomRequest("pick", { order: pick.order }).then(applyRoomView).catch((error) => toast(error.message));
      renderShare();
      return;
    }
    afterLocalTurn();
  }

  function scoreOrders(orderA, orderB, ids) {
    const scores = Object.fromEntries(ids.map((id) => [id, 0]));
    [orderA, orderB].forEach((order) => {
      order.forEach((id, index) => {
        scores[id] = (scores[id] || 0) + (3 - index);
      });
    });
    return scores;
  }

  function chooseWinner(ids, orderA, orderB, salt) {
    const scores = scoreOrders(orderA, orderB, ids);
    const best = Math.max(...ids.map((id) => scores[id] || 0));
    const tied = ids.filter((id) => (scores[id] || 0) === best);
    if (tied.length === 1) return { id: tied[0], tied: false, tiedIds: tied };
    const seed = hashString([salt, state.me.name, state.partner.name, tied.join(","), orderA.join(","), orderB.join(",")].join("|"));
    return { id: tied[seed % tied.length], tied: true, tiedIds: tied };
  }

  function resolveRound() {
    if (state.round === 1) {
      renderResults();
      return;
    }
    if (state.round === 2) {
      const ids = topThreeFromRound1().map((row) => row.item.id);
      const result = chooseWinner(ids, state.me.r2.order, state.partner.r2.order, "country");
      state.winnerCountry = result.id;
      state.awaitingFinal = false;
      state.tieNote = result.tied ? "Het rad besliste tussen de gelijke stand." : "Jullie volgorde wees dezelfde kant op.";
      saveState();
      renderReveal(COUNTRY_BY_ID[result.id], result);
      return;
    }
    if (state.round === 3 && state.me.r3.done && state.partner.r3.done && !(state.me.r3f.done && state.partner.r3f.done)) {
      renderResults();
      return;
    }
    if (state.round === 3) {
      const ids = topThree().map((row) => row.item.id);
      const result = chooseWinner(ids, state.me.r3f.order, state.partner.r3f.order, "place");
      state.winnerPlace = result.id;
      state.awaitingFinal = false;
      state.tieNote = result.tied ? "Het rad besliste tussen de gelijke stand." : "Jullie kozen dezelfde richting.";
      saveState();
      renderReveal(PLACE_BY_ID[result.id], result);
      return;
    }
    if (state.round === 4 && state.me.r4.done && state.partner.r4.done && !(state.me.r4f.done && state.partner.r4f.done)) {
      renderResults();
      return;
    }
    if (state.round === 4) {
      const ids = topThree().map((row) => row.item.id);
      const result = chooseWinner(ids, state.me.r4f.order, state.partner.r4f.order, "hotel");
      state.winnerHotel = result.id;
      state.awaitingFinal = false;
      state.tieNote = result.tied ? "Het rad besliste tussen de gelijke stand." : "Jullie hotelkeuze lag dicht bij elkaar.";
      saveState();
      renderReveal(HOTEL_BY_ID[result.id], result);
    }
  }

  function topThreeFromRound1() {
    const ranked = compareVotes(state.me.r1.votes, state.partner.r1.votes, COUNTRIES.map((c) => c.id));
    const mutuals = ranked.filter((row) => row.mutual);
    return (mutuals.length ? mutuals : ranked).slice(0, 3);
  }

  function renderReveal(item, result) {
    showScreen("reveal");
    els.revealTitle.textContent = result.tied ? "Het rad draait..." : "En de winnaar is...";
    els.revealLead.textContent = state.tieNote;
    els.revealCard.classList.add("hidden");
    els.revealNextBtn.classList.add("hidden");
    if (result.tied) {
      els.wheelWrap.classList.remove("hidden");
      const labels = result.tiedIds.map((id) => itemById(id)?.name || id);
      els.wheel.style.background = `conic-gradient(${labels.map((_, i) => `${i % 2 ? "#ff5d6c" : "#f0b429"} ${(i / labels.length) * 100}% ${((i + 1) / labels.length) * 100}%`).join(",")})`;
      const index = result.tiedIds.indexOf(result.id);
      const slice = 360 / result.tiedIds.length;
      const target = 360 * 6 + (360 - (index * slice + slice / 2));
      requestAnimationFrame(() => {
        els.wheel.style.transform = `rotate(${target}deg)`;
      });
      setTimeout(() => showRevealCard(item), 3400);
    } else {
      els.wheelWrap.classList.add("hidden");
      showRevealCard(item);
    }
  }

  function showRevealCard(item) {
    els.revealTitle.textContent = "En de winnaar is...";
    els.revealCard.classList.remove("hidden");
    els.revealCard.innerHTML = `<img src="${escapeHtml(itemImage(item))}" alt="${escapeHtml(item.name)}" /><div class="body"><h3>${escapeHtml(item.flag || "")} ${escapeHtml(item.name)}</h3><p>${escapeHtml(item.blurb || item.area || "")}</p></div>`;
    if (state.mode !== "room") els.revealNextBtn.classList.remove("hidden");
    els.revealNextBtn.textContent = state.round === 4 ? "Naar onze zomer" : "Volgende ronde";
    launchConfetti();
  }

  function goNextAfterReveal() {
    if (state.mode === "share") {
      renderShare();
      els.shareTitle.textContent = "Stuur de uitslag door";
      els.shareLead.textContent = "Deel deze link, zodat jullie allebei met dezelfde winnaar verdergaan.";
      return;
    }
    advanceRound();
  }

  function advanceRound() {
    if (state.round === 2) {
      state.round = 3;
      state.awaitingFinal = false;
      if (state.passA) state.passA.r3 = { deck: [], votes: {}, history: [], done: false };
      if (state.passB) state.passB.r3 = { deck: [], votes: {}, history: [], done: false };
      state.me.r3 = { deck: [], votes: {}, history: [], done: false };
      if (state.partner) state.partner.r3 = { deck: [], votes: {}, history: [], done: false };
      beginPassRound();
      saveState();
      showIntro();
      return;
    }
    if (state.round === 3) {
      state.round = 4;
      state.awaitingFinal = false;
      if (state.passA) state.passA.r4 = { deck: [], votes: {}, history: [], done: false };
      if (state.passB) state.passB.r4 = { deck: [], votes: {}, history: [], done: false };
      state.me.r4 = { deck: [], votes: {}, history: [], done: false };
      if (state.partner) state.partner.r4 = { deck: [], votes: {}, history: [], done: false };
      beginPassRound();
      saveState();
      showIntro();
      return;
    }
    renderEnd();
  }

  function renderEnd() {
    const country = COUNTRY_BY_ID[state.winnerCountry];
    const place = PLACE_BY_ID[state.winnerPlace];
    const hotel = HOTEL_BY_ID[state.winnerHotel];
    showScreen("end");
    els.endLead.textContent = `${state.me.name} en ${state.partner?.name || "jullie twee"}, dit is jullie reis.`;
    els.summaryCard.innerHTML = `
      <img src="${escapeHtml(itemImage(country))}" alt="${escapeHtml(country?.name || "")}" />
      <div class="body">
        <h3>${escapeHtml(country?.flag || "")} ${escapeHtml(country?.name || "")}</h3>
        <div class="summary-block"><img src="${escapeHtml(itemImage(place))}" alt="" /><div><strong>${escapeHtml(place?.name || "")}</strong><p class="hint">${escapeHtml(place?.blurb || "")}</p></div></div>
        <div class="summary-block"><img src="${escapeHtml(itemImage(hotel) || itemImage(place))}" alt="" /><div><strong>${escapeHtml(hotel?.name || "")}</strong><p class="hint">${escapeHtml(budgetLabel(hotel?.budget))} · ${"★".repeat(Math.max(0, Math.min(5, Math.round(safeNumber(hotel?.stars)))))} · indicatief €${safeNumber(hotel?.priceMin)}–${safeNumber(hotel?.priceMax)}</p></div></div>
      </div>`;
    launchConfetti();
  }

  function renderHistory() {
    returnScreen = state.phase === "history" ? returnScreen : state.phase;
    const country = COUNTRY_BY_ID[state.winnerCountry];
    const place = PLACE_BY_ID[state.winnerPlace];
    const hotel = HOTEL_BY_ID[state.winnerHotel];
    els.historyBody.innerHTML = `
      <p><strong>Land:</strong> ${escapeHtml(country ? country.name : "nog niet gekozen")}</p>
      <p><strong>Plek:</strong> ${escapeHtml(place ? place.name : "nog niet gekozen")}</p>
      <p><strong>Hotel:</strong> ${escapeHtml(hotel ? hotel.name : "nog niet gekozen")}</p>
    `;
    showScreen("history");
  }

  function launchConfetti() {
    const canvas = els.confetti;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ["#ff5d6c", "#f0b429", "#2fbf71", "#fff8f2", "#ff9aa4"];
    const pieces = Array.from({ length: 90 }, () => ({
      x: Math.random() * window.innerWidth,
      y: -20 - Math.random() * window.innerHeight * 0.3,
      r: 4 + Math.random() * 5,
      c: colors[Math.floor(Math.random() * colors.length)],
      v: 2 + Math.random() * 3.5,
      a: Math.random() * Math.PI,
      s: 0.02 + Math.random() * 0.04,
    }));
    const start = performance.now();
    function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      pieces.forEach((p) => {
        p.y += p.v;
        p.a += p.s;
        p.x += Math.sin(p.a) * 1.2;
        ctx.fillStyle = p.c;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
        ctx.restore();
      });
      if (t < 2600) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
    requestAnimationFrame(frame);
  }

  async function shareText(url, text, statusEl) {
    try {
      if (navigator.share) {
        await navigator.share({ title: "Reis Match", text, url });
        if (statusEl) statusEl.textContent = "Gedeeld.";
        return;
      }
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      if (statusEl) statusEl.textContent = "Link gekopieerd. Plak hem in WhatsApp.";
      toast("Link gekopieerd");
    } catch {
      if (statusEl) statusEl.textContent = "Kopiëren lukte niet. Kopieer de link hierboven.";
    }
  }

  function downloadSummary() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1a1214";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fff8f2";
    ctx.font = "700 64px Georgia";
    ctx.fillText("Onze zomer 2027", 70, 120);
    const country = COUNTRY_BY_ID[state.winnerCountry];
    const place = PLACE_BY_ID[state.winnerPlace];
    const hotel = HOTEL_BY_ID[state.winnerHotel];
    ctx.font = "500 40px sans-serif";
    ctx.fillText(`${country?.name || ""}`, 70, 220);
    ctx.fillText(`${place?.name || ""}`, 70, 290);
    ctx.fillText(`${hotel?.name || ""}`, 70, 360);
    ctx.fillText(`${budgetLabel(hotel?.budget)} · indicatief`, 70, 430);
    const link = document.createElement("a");
    link.download = "onze-zomer-2027.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function resetAll() {
    stopPolling();
    localStorage.removeItem("reis-match-room");
    state = defaultState();
    saveState();
    history.replaceState({}, "", location.pathname);
    renderHome();
  }

  function localStepDone() {
    if (state.round === 1) return Boolean(state.me.r1.done);
    if (state.round === 2) return Boolean(state.me.r2.done);
    if (state.round === 3) return state.awaitingFinal ? Boolean(state.me.r3f.done) : Boolean(state.me.r3.done);
    if (state.round === 4) return state.awaitingFinal ? Boolean(state.me.r4f.done) : Boolean(state.me.r4.done);
    return false;
  }

  function continueFromState() {
    if (state.winnerHotel && state.me.r4f.done && state.partner?.r4f.done) {
      renderEnd();
      return;
    }
    if (!state.me.name) {
      renderHome();
      return;
    }
    if (state.mode === "pass" && state.phase === "handoff") {
      showHandoff();
      return;
    }
    if (state.partner && bothReady()) {
      resolveRound();
      return;
    }
    if (state.mode !== "pass" && localStepDone()) {
      renderShare();
      return;
    }
    if (state.phase === "results" && state.partner) {
      renderResults();
      return;
    }
    if ((state.round === 2 || state.awaitingFinal) && !localStepDone() && state.phase !== "intro") {
      renderPick();
      return;
    }
    if (state.phase === "intro") {
      showIntro();
      return;
    }
    if (currentSwipeSafe()) {
      renderSwipe();
      return;
    }
    showIntro();
  }

  function currentSwipeSafe() {
    if (state.round === 2 || state.awaitingFinal) return false;
    const swipe = currentSwipe();
    return Boolean(swipe && swipe.deck.length && !swipe.done);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeName(value) {
    return String(value ?? "")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim()
      .slice(0, 24);
  }

  function safeImageSrc(value) {
    const src = String(value || "");
    return /^images\/[a-z0-9._-]+\.jpg$/i.test(src) ? src : "";
  }

  function safeNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function syncPassPlayers() {
    if (state.mode !== "pass") return;
    if (state.passSeat === 1) state.passA = JSON.parse(JSON.stringify(state.me));
    else state.passB = JSON.parse(JSON.stringify(state.me));
  }

  function beginPassRound() {
    if (state.mode !== "pass") return;
    state.passSeat = 1;
    if (state.passA) state.me = JSON.parse(JSON.stringify(state.passA));
    if (state.passB) state.partner = JSON.parse(JSON.stringify(state.passB));
  }

  const ROOM_KEY = "reis-match-room";
  const DEVICE_KEY = "reis-match-device";
  let pollTimer = 0;
  let roomBusy = false;
  let lastRevealKey = "";
  const toastedMatches = new Set();

  function sanitizeRoomCode(value) {
    return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  }

  function deviceId() {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!/^[a-f0-9]{32}$/.test(id || "")) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      id = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  }

  async function roomFetch(path, body) {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        "x-device-id": deviceId(),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Het spel kon niet synchroniseren.");
    return data;
  }

  function roomRequest(action, body) {
    const code = localStorage.getItem(ROOM_KEY);
    return roomFetch(`/api/rooms/${code}/${action}`, body);
  }

  function joinLink(code) {
    const url = new URL(location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("room", code);
    return url.toString();
  }

  function showWait(view) {
    showScreen("wait");
    els.roomCodeLabel.textContent = view.code;
    els.joinUrl.textContent = joinLink(view.code);
    els.waitTitle.textContent = "Wachten op je lief…";
    els.waitStatus.textContent = "";
  }

  function swipeBucket() {
    if (state.round === 3) return state.me.r3;
    if (state.round === 4) return state.me.r4;
    return state.me.r1;
  }

  function applyRoomView(view) {
    if (!view || !view.code) return;
    state.mode = "room";
    state.round = view.round;
    state.winnerCountry = view.winnerCountry || "";
    state.winnerPlace = view.winnerPlace || "";
    state.winnerHotel = view.winnerHotel || "";
    state.me.name = view.me.name;
    state.partner = view.partner ? { name: view.partner.name, progress: view.partner.progress, votes: view.partner.votes || {} } : null;
    state.roomTop3 = view.top3 || [];
    localStorage.setItem(ROOM_KEY, view.code);

    if (view.phase === "lobby" || view.waitingForPartner) {
      showWait(view);
      return;
    }

    if (view.phase === "swipe") {
      state.awaitingFinal = false;
      const swipe = swipeBucket();
      const sameDeck = swipe.deck.join("|") === view.deck.join("|");
      if (!sameDeck) {
        swipe.deck = [...view.deck];
        swipe.history = Object.keys(view.me.votes);
      }
      swipe.votes = { ...view.me.votes };
      swipe.done = Boolean(view.me.done);
      maybeToastMatches(view);
      if (view.me.done) {
        renderShare();
        return;
      }
      if (!animating) renderSwipe();
      return;
    }

    if (view.phase === "results") {
      state.me.r1.votes = view.round === 1 ? { ...view.me.votes } : state.me.r1.votes;
      if (view.round === 1) {
        state.partner.r1 = { votes: { ...view.partner.votes }, done: true, deck: view.deck, history: [] };
        state.me.r1 = { votes: { ...view.me.votes }, done: true, deck: view.deck, history: [] };
      } else if (view.round === 3) {
        state.me.r3 = { votes: { ...view.me.votes }, done: true, deck: view.deck, history: [] };
        state.partner.r3 = { votes: { ...view.partner.votes }, done: true, deck: view.deck, history: [] };
      } else {
        state.me.r4 = { votes: { ...view.me.votes }, done: true, deck: view.deck, history: [] };
        state.partner.r4 = { votes: { ...view.partner.votes }, done: true, deck: view.deck, history: [] };
      }
      state.partner.name = view.partner.name;
      renderResults();
      return;
    }

    if (view.phase === "pick") {
      state.awaitingFinal = view.round !== 2;
      if (view.me.done) {
        renderShare();
        return;
      }
      renderPick();
      return;
    }

    if (view.phase === "reveal" && view.reveal) {
      const key = `${view.round}:${view.reveal.id}:${view.revealUntil}`;
      if (lastRevealKey !== key) {
        lastRevealKey = key;
        const item = itemById(view.reveal.id);
        state.tieNote = view.reveal.tied ? "Het rad besliste tussen de gelijke stand." : "Jullie keuze lag op één lijn.";
        renderReveal(item, view.reveal);
        els.revealNextBtn.classList.add("hidden");
      }
      return;
    }

    if (view.phase === "end") {
      renderEnd();
    }
  }

  function maybeToastMatches(view) {
    if (!view.partner) return;
    Object.keys(view.me.votes).forEach((id) => {
      const mine = view.me.votes[id];
      const theirs = view.partner.votes[id];
      if ((mine === 1 || mine === 2) && (theirs === 1 || theirs === 2) && !toastedMatches.has(id)) {
        toastedMatches.add(id);
        toast(`Match! ${itemById(id)?.name || "Deze kaart"}`);
      }
    });
  }

  async function pollRoom() {
    const code = localStorage.getItem(ROOM_KEY);
    if (!code || roomBusy) return;
    roomBusy = true;
    try {
      const view = await roomFetch(`/api/rooms/${code}`);
      applyRoomView(view);
    } catch (error) {
      if (String(error.message).includes("verlopen") || String(error.message).includes("bestaat niet")) {
        stopPolling();
        localStorage.removeItem(ROOM_KEY);
        toast(error.message);
        renderHome();
      }
    } finally {
      roomBusy = false;
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(pollRoom, 1500);
  }

  function stopPolling() {
    clearInterval(pollTimer);
    pollTimer = 0;
  }

  async function resumeRoom(code) {
    if (code.length !== 6) {
      renderHome();
      return;
    }
    try {
      const view = await roomFetch(`/api/rooms/${code}`);
      applyRoomView(view);
      startPolling();
    } catch {
      localStorage.setItem(ROOM_KEY, code);
      els.joinCodeInput.value = code;
      showScreen("join");
    }
  }

  function boot() {
    const roomParam = new URLSearchParams(location.search).get("room");
    const savedRoom = localStorage.getItem("reis-match-room");
    if (roomParam || savedRoom) {
      resumeRoom(sanitizeRoomCode(roomParam || savedRoom));
      return;
    }
    applyIncoming();
    if (state.winnerHotel || state.winnerPlace) {
      state.round = 4;
      state.awaitingFinal = false;
    } else if (state.winnerCountry && state.round < 3) {
      state.round = 3;
      state.awaitingFinal = false;
    }
    continueFromState();
  }

  els.homeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    createRoom();
  });

  async function createRoom() {
    const name = sanitizeName(els.nameInput.value);
    if (!name) {
      toast("Vul eerst je naam in.");
      return;
    }
    state.filters.maxBudget = Number(els.budgetFilter.value);
    state.filters.maxFlight = Number(els.flightFilter.value);
    try {
      const view = await roomFetch("/api/rooms", {
        name,
        deviceId: deviceId(),
        maxBudget: state.filters.maxBudget,
        maxFlight: state.filters.maxFlight,
      });
      localStorage.setItem("reis-match-room", view.code);
      applyRoomView(view);
      startPolling();
    } catch (error) {
      toast(error.message);
    }
  }

  els.passPhoneBtn.addEventListener("click", () => {
    const name = sanitizeName(els.nameInput.value);
    if (!name) {
      toast("Vul eerst je naam in.");
      return;
    }
    state = defaultState();
    state.mode = "pass";
    state.filters.maxBudget = Number(els.budgetFilter.value);
    state.filters.maxFlight = Number(els.flightFilter.value);
    state.me = emptyPlayer(name);
    state.passSeat = 1;
    saveState();
    showIntro();
  });

  els.introStartBtn.addEventListener("click", startRoundPlay);
  els.handoffForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (state.passSeat === 2) {
      if (!state.secondName) {
        const name = sanitizeName(els.secondNameInput.value);
        if (!name) {
          toast("Vul de tweede naam in.");
          return;
        }
        state.secondName = name;
      }
      const next = state.passB ? JSON.parse(JSON.stringify(state.passB)) : emptyPlayer(state.secondName);
      next.name = state.secondName;
      state.me = next;
    } else {
      state.me = JSON.parse(JSON.stringify(state.passA || state.me));
    }
    saveState();
    showIntro();
  });

  els.nopeBtn.addEventListener("click", () => commitVote(VOTE.NOPE, "left"));
  els.likeBtn.addEventListener("click", () => commitVote(VOTE.LIKE, "right"));
  els.superBtn.addEventListener("click", () => commitVote(VOTE.SUPER, "up"));
  els.undoBtn.addEventListener("click", undoVote);
  els.shareBtn.addEventListener("click", () => shareText(shareUrl(), `${state.me.name} speelt Reis Match. Open de link om verder te gaan.`, els.shareStatus));
  els.copyBtn.addEventListener("click", () => shareText(shareUrl(), "", els.shareStatus));
  els.shareContinueBtn.addEventListener("click", () => {
    if (state.winnerHotel) renderEnd();
    else advanceRound();
  });
  els.toPickBtn.addEventListener("click", () => {
    if (state.mode === "room") {
      roomRequest("continue", {}).then(applyRoomView).catch((error) => toast(error.message));
      return;
    }
    if (state.round === 1) state.round = 2;
    else state.awaitingFinal = true;
    if (state.mode === "pass") beginPassRound();
    saveState();
    showIntro();
  });
  els.pickSubmitBtn.addEventListener("click", submitPick);
  els.revealNextBtn.addEventListener("click", goNextAfterReveal);
  els.shareEndBtn.addEventListener("click", () => shareText(shareUrl(), "Dit is onze zomer 2027.", els.endShareStatus));
  els.downloadEndBtn.addEventListener("click", downloadSummary);
  els.playAgainBtn.addEventListener("click", resetAll);
  els.resetBtn.addEventListener("click", resetAll);
  els.historyBtn.addEventListener("click", renderHistory);
  els.historyBackBtn.addEventListener("click", () => continueFromState());
  els.hotelFilters.querySelectorAll("[data-hotel-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.hotelBudget = Number(btn.dataset.hotelFilter);
      els.hotelFilters.querySelectorAll("[data-hotel-filter]").forEach((b) => b.classList.toggle("active", b === btn));
      const swipe = state.me.r4;
      if (!swipe.done && Object.keys(swipe.votes).length === 0) {
        const nextDeck = hotelDeck();
        if (!nextDeck.length) {
          state.filters.hotelBudget = 0;
          toast("In deze prijsklasse zijn er geen hotels. We tonen alles.");
          els.hotelFilters.querySelectorAll("[data-hotel-filter]").forEach((b) => b.classList.toggle("active", b.dataset.hotelFilter === "0"));
        }
        swipe.deck = shuffle(hotelDeck().map((h) => h.id));
        saveState();
        renderSwipe();
      } else {
        toast("Filter geldt voor een nieuwe hotelronde.");
      }
    });
  });

  els.joinOpenBtn.addEventListener("click", () => {
    els.joinNameInput.value = sanitizeName(els.nameInput.value);
    showScreen("join");
  });
  els.joinBackBtn.addEventListener("click", () => renderHome());
  els.joinForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = sanitizeRoomCode(els.joinCodeInput.value);
    const name = sanitizeName(els.joinNameInput.value);
    if (code.length !== 6 || !name) {
      toast("Vul de code en je naam in.");
      return;
    }
    try {
      const view = await roomFetch("/api/rooms/join", { code, name, deviceId: deviceId() });
      localStorage.setItem(ROOM_KEY, view.code);
      applyRoomView(view);
      startPolling();
    } catch (error) {
      toast(error.message);
    }
  });
  els.shareJoinBtn.addEventListener("click", () => shareText(els.joinUrl.textContent, "Speel mee met Reis Match.", els.waitStatus));
  els.copyJoinBtn.addEventListener("click", () => shareText(els.joinUrl.textContent, "", els.waitStatus));

  boot();
})();
