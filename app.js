(() => {
  const STORAGE_KEY = "reis-match-v1";
  const DESTINATIONS = window.DESTINATIONS || [];
  const DEST_BY_ID = Object.fromEntries(DESTINATIONS.map((d) => [d.id, d]));
  const VOTE = { NOPE: 0, LIKE: 1, SUPER: 2 };

  const els = {
    screens: [...document.querySelectorAll(".screen")],
    resetBtn: document.getElementById("resetBtn"),
    homeForm: document.getElementById("homeForm"),
    nameInput: document.getElementById("nameInput"),
    budgetFilter: document.getElementById("budgetFilter"),
    flightFilter: document.getElementById("flightFilter"),
    passPhoneBtn: document.getElementById("passPhoneBtn"),
    partnerBanner: document.getElementById("partnerBanner"),
    partnerBannerTitle: document.getElementById("partnerBannerTitle"),
    partnerBannerText: document.getElementById("partnerBannerText"),
    resumeHint: document.getElementById("resumeHint"),
    playerLabel: document.getElementById("playerLabel"),
    progressLabel: document.getElementById("progressLabel"),
    progressFill: document.getElementById("progressFill"),
    deck: document.getElementById("deck"),
    undoBtn: document.getElementById("undoBtn"),
    nopeBtn: document.getElementById("nopeBtn"),
    superBtn: document.getElementById("superBtn"),
    likeBtn: document.getElementById("likeBtn"),
    shareTitle: document.getElementById("shareTitle"),
    shareLead: document.getElementById("shareLead"),
    shareUrl: document.getElementById("shareUrl"),
    shareBtn: document.getElementById("shareBtn"),
    copyBtn: document.getElementById("copyBtn"),
    shareStatus: document.getElementById("shareStatus"),
    handoffForm: document.getElementById("handoffForm"),
    secondNameInput: document.getElementById("secondNameInput"),
    matchLead: document.getElementById("matchLead"),
    podium: document.getElementById("podium"),
    rankList: document.getElementById("rankList"),
    disagreeList: document.getElementById("disagreeList"),
    playAgainBtn: document.getElementById("playAgainBtn"),
    shareMatchBtn: document.getElementById("shareMatchBtn"),
    matchShareStatus: document.getElementById("matchShareStatus"),
    toast: document.getElementById("toast"),
    confetti: document.getElementById("confetti"),
  };

  const defaultState = () => ({
    mode: "share",
    filters: { maxBudget: 3, maxFlight: 99 },
    me: emptyPlayer(),
    partner: null,
    incoming: null,
    pass: { first: null, secondName: "" },
  });

  function emptyPlayer() {
    return {
      name: "",
      deck: [],
      votes: {},
      history: [],
      done: false,
    };
  }

  let state = loadState();
  let drag = null;
  let animating = false;
  let toastTimer = 0;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function showScreen(name) {
    els.screens.forEach((screen) => {
      screen.classList.toggle("hidden", screen.dataset.screen !== name);
    });
    els.resetBtn.classList.toggle("hidden", name === "home");
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2200);
  }

  function budgetLabel(budget) {
    return "€".repeat(budget);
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

  function filteredDestinations(filters) {
    return DESTINATIONS.filter(
      (dest) => dest.budget <= filters.maxBudget && dest.flightHours <= filters.maxFlight
    );
  }

  function currentDeckIds() {
    return state.me.deck.length ? state.me.deck : shuffle(filteredDestinations(state.filters).map((d) => d.id));
  }

  function remainingIds() {
    return state.me.deck.filter((id) => state.me.votes[id] === undefined);
  }

  function encodeName(name) {
    return btoa(unescape(encodeURIComponent(name))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function decodeName(value) {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
    return decodeURIComponent(escape(atob(padded)));
  }

  function bytesToB64(bytes) {
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function b64ToBytes(value) {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  }

  function encodeResults(player) {
    const ids = DESTINATIONS.map((d) => d.id);
    const bytes = [];
    for (let i = 0; i < ids.length; i += 4) {
      let packed = 0;
      for (let j = 0; j < 4; j += 1) {
        const id = ids[i + j];
        const vote = id ? player.votes[id] ?? 0 : 0;
        packed |= (vote & 3) << (j * 2);
      }
      bytes.push(packed);
    }
    return `RM1.${encodeName(player.name)}.${bytesToB64(bytes)}`;
  }

  function decodeResults(payload) {
    if (!payload || typeof payload !== "string") return null;
    const parts = payload.split(".");
    if (parts.length !== 3 || parts[0] !== "RM1") return null;
    try {
      const name = decodeName(parts[1]).trim();
      const bytes = b64ToBytes(parts[2]);
      const ids = DESTINATIONS.map((d) => d.id);
      const votes = {};
      ids.forEach((id, index) => {
        const packed = bytes[Math.floor(index / 4)] || 0;
        votes[id] = (packed >> ((index % 4) * 2)) & 3;
      });
      if (!name) return null;
      return { name, votes, done: true, deck: ids, history: [] };
    } catch {
      return null;
    }
  }

  function readIncomingPayload() {
    const params = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    return params.get("r") || hash.get("r") || "";
  }

  function shareUrlFor(player) {
    const url = new URL(location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("r", encodeResults(player));
    return url.toString();
  }

  function applyIncomingLink() {
    const payload = readIncomingPayload();
    if (!payload) return;
    const incoming = decodeResults(payload);
    if (!incoming) {
      toast("Die deellink kon ik niet lezen.");
      return;
    }
    if (state.me.done && state.me.name && incoming.name === state.me.name && encodeResults(state.me) === payload) {
      return;
    }
    state.incoming = incoming;
    if (!state.partner || state.partner.name !== incoming.name) {
      state.partner = incoming;
    }
    saveState();
  }

  function startGame({ name, mode }) {
    const filters = {
      maxBudget: Number(els.budgetFilter.value),
      maxFlight: Number(els.flightFilter.value),
    };
    const deckSource = filteredDestinations(filters);
    if (!deckSource.length) {
      toast("Met deze filters blijft er niets over. Kies iets ruimer.");
      return;
    }

    const resumeSamePlayer =
      state.me.name === name &&
      !state.me.done &&
      state.me.deck.length &&
      state.filters.maxBudget === filters.maxBudget &&
      state.filters.maxFlight === filters.maxFlight;

    state.mode = mode;
    state.filters = filters;
    if (!resumeSamePlayer) {
      state.me = {
        name,
        deck: shuffle(deckSource.map((d) => d.id)),
        votes: {},
        history: [],
        done: false,
      };
    } else {
      state.me.name = name;
    }
    saveState();
    renderSwipe();
  }

  function renderHome() {
    showScreen("home");
    els.nameInput.value = state.me.name || "";
    els.budgetFilter.value = String(state.filters.maxBudget || 3);
    els.flightFilter.value = String(state.filters.maxFlight || 99);

    if (state.partner) {
      els.partnerBanner.classList.remove("hidden");
      els.partnerBannerTitle.textContent = `${state.partner.name} heeft al geswipet`;
      els.partnerBannerText.textContent = "Swipe zelf, daarna zien jullie meteen de matches en jullie top 3.";
    } else {
      els.partnerBanner.classList.add("hidden");
    }

    if (state.me.name && !state.me.done && Object.keys(state.me.votes).length) {
      els.resumeHint.textContent = `Je was bezig als ${state.me.name}. Start opnieuw om verder te swipen.`;
    } else if (state.me.done && state.partner) {
      els.resumeHint.textContent = "Jullie resultaten staan klaar. Open de match of speel opnieuw.";
    } else {
      els.resumeHint.textContent = "";
    }
  }

  function cardHtml(dest, depth) {
    return `
      <article class="card" data-id="${dest.id}" style="z-index:${10 - depth}; transform: translateY(${depth * 10}px) scale(${1 - depth * 0.04});">
        <img src="images/${dest.id}.jpg" alt="${dest.name}" draggable="false" />
        <div class="card-shade"></div>
        <div class="stamp nee">NEE</div>
        <div class="stamp ja">JA</div>
        <div class="stamp super">SUPER</div>
        <div class="card-body">
          <div class="card-title">
            <span class="flag">${dest.flag}</span>
            <h2>${dest.name}</h2>
          </div>
          <p class="card-blurb">${dest.blurb}</p>
          <div class="meta-row">
            <span class="chip">✈ ${dest.flightLabel} vanaf Brussel</span>
            <span class="chip">${dest.weather}</span>
            <span class="chip">${budgetLabel(dest.budget)}</span>
          </div>
          <div class="tag-row" style="margin-top:8px">
            ${dest.vibes.map((vibe) => `<span class="chip">${vibe}</span>`).join("")}
          </div>
        </div>
      </article>
    `;
  }

  function renderSwipe() {
    const remaining = remainingIds();
    if (!remaining.length) {
      finishPlayer();
      return;
    }
    showScreen("swipe");
    const doneCount = state.me.deck.length - remaining.length;
    els.playerLabel.textContent = state.me.name;
    els.progressLabel.textContent = `${doneCount + 1} / ${state.me.deck.length}`;
    els.progressFill.style.width = `${(doneCount / state.me.deck.length) * 100}%`;
    els.undoBtn.disabled = state.me.history.length === 0;

    const visible = remaining.slice(0, 3).map((id) => DEST_BY_ID[id]).filter(Boolean);
    els.deck.innerHTML = [...visible]
      .reverse()
      .map((dest, index) => cardHtml(dest, visible.length - 1 - index))
      .join("");
    bindTopCard();
    preloadNext(remaining[3]);
  }

  function preloadNext(id) {
    if (!id) return;
    const img = new Image();
    img.src = `images/${id}.jpg`;
  }

  function topCard() {
    return els.deck.querySelector(".card:last-child");
  }

  function bindTopCard() {
    const card = topCard();
    if (!card) return;
    card.addEventListener("pointerdown", onPointerDown);
  }

  function onPointerDown(event) {
    if (animating) return;
    const card = topCard();
    if (!card) return;
    card.setPointerCapture(event.pointerId);
    drag = {
      card,
      startX: event.clientX,
      startY: event.clientY,
      x: 0,
      y: 0,
      lastX: event.clientX,
      lastT: performance.now(),
      vx: 0,
    };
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
    paintDrag();
  }

  function paintDrag() {
    const { card, x, y } = drag;
    const rotate = x * 0.06;
    card.style.transform = `translate(${x}px, ${y}px) rotate(${rotate}deg)`;
    const ja = card.querySelector(".stamp.ja");
    const nee = card.querySelector(".stamp.nee");
    const superStamp = card.querySelector(".stamp.super");
    const absX = Math.abs(x);
    ja.style.opacity = x > 0 ? Math.min(1, x / 90) : 0;
    nee.style.opacity = x < 0 ? Math.min(1, absX / 90) : 0;
    superStamp.style.opacity = y < -30 && absX < 80 ? Math.min(1, Math.abs(y) / 110) : 0;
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
    if (swipeUp) {
      commitVote(VOTE.SUPER, "up");
    } else if (swipeX && x > 0) {
      commitVote(VOTE.LIKE, "right");
    } else if (swipeX && x < 0) {
      commitVote(VOTE.NOPE, "left");
    } else {
      card.style.transition = "transform 0.28s cubic-bezier(.2,.8,.2,1)";
      card.style.transform = "translate(0,0) rotate(0deg)";
      card.querySelectorAll(".stamp").forEach((stamp) => {
        stamp.style.opacity = 0;
      });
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
    const dir = direction || (vote === VOTE.SUPER ? "up" : vote === VOTE.LIKE ? "right" : "left");
    if (vote === VOTE.LIKE) card.querySelector(".stamp.ja").style.opacity = 1;
    if (vote === VOTE.NOPE) card.querySelector(".stamp.nee").style.opacity = 1;
    if (vote === VOTE.SUPER) card.querySelector(".stamp.super").style.opacity = 1;
    flyOut(card, dir);
    state.me.votes[id] = vote;
    state.me.history.push(id);
    saveState();
    setTimeout(() => {
      animating = false;
      renderSwipe();
    }, 280);
  }

  function undoVote() {
    if (animating || !state.me.history.length) return;
    const id = state.me.history.pop();
    delete state.me.votes[id];
    saveState();
    renderSwipe();
  }

  function finishPlayer() {
    state.me.done = true;
    saveState();
    if (state.mode === "pass" && !state.pass.first) {
      state.pass.first = {
        name: state.me.name,
        votes: { ...state.me.votes },
        done: true,
      };
      saveState();
      showScreen("handoff");
      els.secondNameInput.value = state.pass.secondName || "";
      return;
    }
    if (state.mode === "pass" && state.pass.first) {
      state.partner = {
        name: state.pass.first.name,
        votes: state.pass.first.votes,
        done: true,
      };
      saveState();
      renderMatch();
      return;
    }
    if (state.partner && state.partner.done) {
      renderMatch();
      return;
    }
    renderShare();
  }

  function renderShare() {
    showScreen("share");
    const url = shareUrlFor(state.me);
    els.shareUrl.textContent = url;
    els.shareTitle.textContent = `${state.me.name}, je bent rond`;
    els.shareLead.textContent =
      "Stuur deze link naar je lief via WhatsApp. Zodra die ook geswipet heeft, zien jullie de matches.";
    els.shareStatus.textContent = "";
  }

  function comparePlayers(a, b) {
    return DESTINATIONS.map((dest) => {
      const voteA = a.votes[dest.id] ?? 0;
      const voteB = b.votes[dest.id] ?? 0;
      const mutual = liked(voteA) && liked(voteB);
      const total = voteScore(voteA) + voteScore(voteB);
      const supers = (voteA === VOTE.SUPER ? 1 : 0) + (voteB === VOTE.SUPER ? 1 : 0);
      return { dest, voteA, voteB, mutual, total, supers };
    })
      .filter((row) => row.voteA || row.voteB || row.mutual)
      .sort((left, right) => {
        if (left.mutual !== right.mutual) return left.mutual ? -1 : 1;
        if (right.total !== left.total) return right.total - left.total;
        if (right.supers !== left.supers) return right.supers - left.supers;
        return left.dest.name.localeCompare(right.dest.name, "nl");
      });
  }

  function voteWord(vote) {
    if (vote === VOTE.SUPER) return "superlike";
    if (vote === VOTE.LIKE) return "ja";
    return "nee";
  }

  function renderMatch() {
    const me = state.me;
    const partner = state.partner;
    if (!me?.done || !partner?.done) {
      renderShare();
      return;
    }
    showScreen("match");
    const ranked = comparePlayers(me, partner);
    const mutuals = ranked.filter((row) => row.mutual);
    const top = (mutuals.length ? mutuals : ranked).slice(0, 3);
    els.matchLead.textContent = mutuals.length
      ? `${me.name} en ${partner.name}, dit is jullie gedeelde top 3.`
      : `${me.name} en ${partner.name}, jullie hebben geen gedeelde likes. Dit komt het dichtst in de buurt.`;

    const podiumOrder = [top[1], top[0], top[2]];
    els.podium.innerHTML = podiumOrder
      .map((row, index) => {
        if (!row) return `<div></div>`;
        const place = index === 1 ? 1 : index === 0 ? 2 : 3;
        return `
          <article class="podium-slot ${place === 1 ? "first" : ""}">
            <img src="images/${row.dest.id}.jpg" alt="${row.dest.name}" />
            <p class="place">${place === 1 ? "1" : place}</p>
            <h3>${row.dest.flag} ${row.dest.name}</h3>
            <p>${row.mutual ? "Match" : "Dichtbij"} · ${row.total} pt</p>
          </article>
        `;
      })
      .join("");

    els.rankList.innerHTML = ranked
      .slice(0, 12)
      .map(
        (row, index) => `
        <li class="rank-item">
          <img src="images/${row.dest.id}.jpg" alt="" />
          <div>
            <strong>${index + 1}. ${row.dest.flag} ${row.dest.name}</strong>
            <span>${me.name}: ${voteWord(row.voteA)} · ${partner.name}: ${voteWord(row.voteB)}</span>
          </div>
          <span class="score-pill">${row.total} pt</span>
        </li>`
      )
      .join("");

    const disagreements = DESTINATIONS.map((dest) => {
      const voteA = me.votes[dest.id] ?? 0;
      const voteB = partner.votes[dest.id] ?? 0;
      return { dest, voteA, voteB };
    }).filter((row) => liked(row.voteA) !== liked(row.voteB));

    if (!disagreements.length) {
      els.disagreeList.innerHTML = `<p class="empty-note">Mooi zo: bij de likes zaten jullie op dezelfde golflengte.</p>`;
    } else {
      els.disagreeList.innerHTML = disagreements
        .map(
          (row) => `
          <div class="disagree-item">
            <img src="images/${row.dest.id}.jpg" alt="" />
            <div>
              <strong>${row.dest.flag} ${row.dest.name}</strong>
              <span>${me.name}: ${voteWord(row.voteA)} · ${partner.name}: ${voteWord(row.voteB)}</span>
            </div>
          </div>`
        )
        .join("");
    }

    launchConfetti();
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

  async function shareUrl(url, text, statusEl) {
    try {
      if (navigator.share) {
        await navigator.share({ title: "Reis Match", text, url });
        if (statusEl) statusEl.textContent = "Gedeeld. Als de link opent, kan het matchen beginnen.";
        return;
      }
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
    await copyText(url, statusEl);
  }

  async function copyText(url, statusEl) {
    try {
      await navigator.clipboard.writeText(url);
      if (statusEl) statusEl.textContent = "Link gekopieerd. Plak hem in WhatsApp.";
      toast("Link gekopieerd");
    } catch {
      if (statusEl) statusEl.textContent = "Kopiëren lukte niet. Kopieer de link zelf uit de adresbalk of het vak hierboven.";
    }
  }

  async function shareLink() {
    const url = shareUrlFor(state.me);
    const text = `${state.me.name} heeft Reis Match gespeeld. Open de link, swipe zelf, en we zien onze top 3.`;
    await shareUrl(url, text, els.shareStatus);
  }

  async function copyLink() {
    await copyText(shareUrlFor(state.me), els.shareStatus);
  }

  async function shareMatch() {
    const url = shareUrlFor(state.me);
    const partnerName = state.partner?.name || "je lief";
    const text = `${state.me.name} en ${partnerName} hebben Reis Match gespeeld. Open de link om jullie matches en top 3 te zien.`;
    await shareUrl(url, text, els.matchShareStatus);
  }

  function resetAll() {
    const keepIncoming = state.incoming;
    state = defaultState();
    if (keepIncoming) {
      state.incoming = keepIncoming;
      state.partner = keepIncoming;
    }
    saveState();
    history.replaceState({}, "", location.pathname);
    renderHome();
  }

  function boot() {
    applyIncomingLink();

    if (state.me.done && state.partner?.done) {
      renderMatch();
    } else if (
      state.mode === "pass" &&
      state.pass.first &&
      state.me.done &&
      state.me.name === state.pass.first.name
    ) {
      showScreen("handoff");
    } else if (state.me.done && state.mode !== "pass") {
      renderShare();
    } else if (state.me.name && !state.me.done && state.me.deck.length) {
      renderSwipe();
    } else {
      renderHome();
    }
  }

  els.homeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = els.nameInput.value.trim();
    if (!name) return;
    startGame({ name, mode: "share" });
  });

  els.passPhoneBtn.addEventListener("click", () => {
    const name = els.nameInput.value.trim();
    if (!name) {
      toast("Vul eerst je naam in.");
      els.nameInput.focus();
      return;
    }
    state.pass = { first: null, secondName: "" };
    startGame({ name, mode: "pass" });
  });

  els.handoffForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = els.secondNameInput.value.trim();
    if (!name) return;
    state.pass.secondName = name;
    state.me = {
      name,
      deck: shuffle(filteredDestinations(state.filters).map((d) => d.id)),
      votes: {},
      history: [],
      done: false,
    };
    saveState();
    renderSwipe();
  });

  els.nopeBtn.addEventListener("click", () => commitVote(VOTE.NOPE, "left"));
  els.likeBtn.addEventListener("click", () => commitVote(VOTE.LIKE, "right"));
  els.superBtn.addEventListener("click", () => commitVote(VOTE.SUPER, "up"));
  els.undoBtn.addEventListener("click", undoVote);
  els.shareBtn.addEventListener("click", shareLink);
  els.copyBtn.addEventListener("click", copyLink);
  els.shareMatchBtn.addEventListener("click", shareMatch);
  els.playAgainBtn.addEventListener("click", resetAll);
  els.resetBtn.addEventListener("click", resetAll);

  boot();
})();
