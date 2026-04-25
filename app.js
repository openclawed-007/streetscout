const LOCATIONS = [
  { name: "Shibuya Crossing", country: "Japan", lat: 35.6595, lng: 139.7005, heading: 35 },
  { name: "Colosseum", country: "Italy", lat: 41.8902, lng: 12.4922, heading: 210 },
  { name: "Times Square", country: "United States", lat: 40.758, lng: -73.9855, heading: 18 },
  { name: "Sydney Opera House", country: "Australia", lat: -33.8568, lng: 151.2153, heading: 315 },
  { name: "Eiffel Tower", country: "France", lat: 48.8584, lng: 2.2945, heading: 120 },
  { name: "Table Mountain", country: "South Africa", lat: -33.9628, lng: 18.4098, heading: 290 },
  { name: "Gamla Stan", country: "Sweden", lat: 59.3251, lng: 18.0711, heading: 95 },
  { name: "Brooklyn Bridge", country: "United States", lat: 40.7061, lng: -73.9969, heading: 250 },
  { name: "Plaza Mayor", country: "Spain", lat: 40.4155, lng: -3.7074, heading: 180 },
  { name: "Singapore Marina Bay", country: "Singapore", lat: 1.2839, lng: 103.8607, heading: 35 },
  { name: "Reykjavik Harbor", country: "Iceland", lat: 64.1502, lng: -21.9406, heading: 120 },
  { name: "Queenstown Lakefront", country: "New Zealand", lat: -45.0312, lng: 168.6626, heading: 20 },
];

const ROUNDS_PER_GAME = 5;
const state = {
  apiKey: new URLSearchParams(location.search).get("key") || localStorage.getItem("streetscout.googleMapsKey") || "",
  roundIndex: 0,
  totalScore: 0,
  rounds: [],
  current: null,
  guessed: false,
  guessLatLng: null,
  markers: [],
  line: null,
};

const els = {
  streetView: document.querySelector("#street-view"),
  emptyState: document.querySelector("#empty-state"),
  keyForm: document.querySelector("#key-form"),
  apiKey: document.querySelector("#api-key"),
  roundNumber: document.querySelector("#round-number"),
  panelRound: document.querySelector("#panel-round"),
  scoreTotal: document.querySelector("#score-total"),
  roundTitle: document.querySelector("#round-title"),
  guessMap: document.querySelector("#guess-map"),
  guessButton: document.querySelector("#guess-button"),
  nextButton: document.querySelector("#next-button"),
  newGame: document.querySelector("#new-game"),
  resultCard: document.querySelector("#result-card"),
  resultScore: document.querySelector("#result-score"),
  resultCopy: document.querySelector("#result-copy"),
  guessPanel: document.querySelector("#guess-panel"),
  mapToggle: document.querySelector("#map-toggle"),
  summaryTemplate: document.querySelector("#summary-template"),
};

let panorama;
let map;
let streetViewService;

function shuffle(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function loadGoogleMaps(apiKey) {
  return new Promise((resolve, reject) => {
    if (window.google?.maps) {
      resolve();
      return;
    }

    window.__initStreetScout = () => resolve();
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&callback=__initStreetScout`;
    script.async = true;
    script.defer = true;
    script.onerror = () => reject(new Error("Google Maps failed to load."));
    document.head.append(script);
  });
}

async function initGoogle() {
  await loadGoogleMaps(state.apiKey);
  const { Map } = await google.maps.importLibrary("maps");
  const { StreetViewPanorama, StreetViewService } = await google.maps.importLibrary("streetView");

  streetViewService = new StreetViewService();
  panorama = new StreetViewPanorama(els.streetView, {
    addressControl: false,
    clickToGo: true,
    disableDefaultUI: false,
    fullscreenControl: false,
    linksControl: true,
    motionTracking: false,
    panControl: true,
    panControlOptions: {
      position: google.maps.ControlPosition.RIGHT_TOP,
    },
    showRoadLabels: false,
    zoomControl: true,
    zoomControlOptions: {
      position: google.maps.ControlPosition.RIGHT_TOP,
    },
  });

  map = new Map(els.guessMap, {
    center: { lat: 18, lng: 0 },
    zoom: 2,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    zoomControl: true,
    zoomControlOptions: {
      position: google.maps.ControlPosition.RIGHT_TOP,
    },
    clickableIcons: false,
    gestureHandling: "greedy",
    restriction: {
      latLngBounds: { north: 85, south: -85, east: 180, west: -180 },
      strictBounds: true,
    },
  });

  map.addListener("click", (event) => {
    if (state.guessed) return;
    setGuess(event.latLng);
  });
}

function showEmpty(message) {
  els.emptyState.hidden = false;
  if (message) {
    els.emptyState.querySelector("p:not(.eyebrow)")?.replaceChildren(document.createTextNode(message));
  }
}

async function ensurePanorama(location) {
  const request = {
    location: { lat: location.lat, lng: location.lng },
    radius: 120,
    preference: google.maps.StreetViewPreference.BEST,
    source: google.maps.StreetViewSource.OUTDOOR,
  };

  const response = await streetViewService.getPanorama(request);
  const panoLocation = response.data.location?.latLng;
  if (!panoLocation) throw new Error(`No Street View panorama found for ${location.name}.`);

  panorama.setPano(response.data.location.pano);
  panorama.setPov({ heading: location.heading, pitch: 0 });
  panorama.setZoom(1);
}

function startGame() {
  state.rounds = shuffle(LOCATIONS).slice(0, ROUNDS_PER_GAME);
  state.roundIndex = 0;
  state.totalScore = 0;
  state.current = null;
  renderScore();
  startRound();
}

async function startRound() {
  restoreResultCard();
  clearMap();
  state.current = state.rounds[state.roundIndex];
  state.guessed = false;
  state.guessLatLng = null;
  els.guessButton.disabled = true;
  els.guessButton.hidden = false;
  els.nextButton.hidden = true;
  els.resultCard.hidden = true;
  els.roundTitle.textContent = "Drop your pin";
  renderScore();
  map.setCenter({ lat: 18, lng: 0 });
  map.setZoom(2);
  await ensurePanorama(state.current);
}

function setGuess(latLng) {
  state.guessLatLng = latLng;
  state.markers.forEach((marker) => marker.setMap(null));
  state.markers = [
    new google.maps.Marker({
      position: latLng,
      map,
      title: "Your guess",
      label: "G",
    }),
  ];
  els.guessButton.disabled = false;
}

function submitGuess() {
  if (!state.guessLatLng || state.guessed) return;
  state.guessed = true;

  const actual = new google.maps.LatLng(state.current.lat, state.current.lng);
  const distanceKm = distanceBetween(state.guessLatLng, actual);
  const score = calculateScore(distanceKm);
  state.totalScore += score;

  state.markers.push(
    new google.maps.Marker({
      position: actual,
      map,
      title: state.current.name,
      label: "A",
    }),
  );

  state.line = new google.maps.Polyline({
    path: [state.guessLatLng, actual],
    geodesic: true,
    strokeColor: "#36d399",
    strokeOpacity: 0.95,
    strokeWeight: 3,
    map,
  });

  const bounds = new google.maps.LatLngBounds();
  bounds.extend(state.guessLatLng);
  bounds.extend(actual);
  map.fitBounds(bounds, 58);

  els.resultScore.textContent = `${score.toLocaleString()} points`;
  els.resultCopy.textContent = `${state.current.name}, ${state.current.country}. You were ${formatDistance(distanceKm)} away.`;
  els.resultCard.hidden = false;
  els.guessButton.hidden = true;
  els.nextButton.hidden = false;
  els.nextButton.textContent = state.roundIndex === ROUNDS_PER_GAME - 1 ? "Finish game" : "Next round";
  els.roundTitle.textContent = "Location revealed";
  renderScore();
  openMapPanel();
}

function nextRound() {
  if (state.roundIndex === ROUNDS_PER_GAME - 1) {
    showSummary();
    return;
  }
  state.roundIndex += 1;
  startRound();
}

function showSummary() {
  clearMap();
  const summary = els.summaryTemplate.content.cloneNode(true);
  summary.querySelector("#summary-score").textContent = `${state.totalScore.toLocaleString()} / ${(ROUNDS_PER_GAME * 5000).toLocaleString()} points`;
  summary.querySelector("#summary-copy").textContent =
    state.totalScore > 18000
      ? "Strong run. You found the visual clues quickly."
      : "Use road markings, signage, landscape, and driving side to narrow down the next game.";
  summary.querySelector("#summary-new-game").addEventListener("click", startGame);
  els.resultCard.replaceChildren(summary);
  els.resultCard.hidden = false;
  els.roundTitle.textContent = "Final score";
  els.guessButton.hidden = true;
  els.nextButton.hidden = true;
}

function restoreResultCard() {
  els.resultCard.innerHTML = `
    <div>
      <p class="eyebrow">Result</p>
      <h3 id="result-score">0 points</h3>
    </div>
    <p id="result-copy"></p>
  `;
  els.resultScore = document.querySelector("#result-score");
  els.resultCopy = document.querySelector("#result-copy");
}

function calculateScore(distanceKm) {
  return Math.round(5000 * Math.exp(-distanceKm / 1750));
}

function distanceBetween(a, b) {
  const earthKm = 6371;
  const lat1 = toRadians(typeof a.lat === "function" ? a.lat() : a.lat);
  const lat2 = toRadians(typeof b.lat === "function" ? b.lat() : b.lat);
  const dLat = lat2 - lat1;
  const dLng = toRadians((typeof b.lng === "function" ? b.lng() : b.lng) - (typeof a.lng === "function" ? a.lng() : a.lng));
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return earthKm * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 100) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString()} km`;
}

function clearMap() {
  state.markers.forEach((marker) => marker.setMap(null));
  state.markers = [];
  if (state.line) {
    state.line.setMap(null);
    state.line = null;
  }
}

function renderScore() {
  const round = state.roundIndex + 1;
  els.roundNumber.textContent = String(round);
  els.panelRound.textContent = String(round);
  els.scoreTotal.textContent = state.totalScore.toLocaleString();
}

function openMapPanel() {
  setMapPanelOpen(true);
}

function toggleMapPanel() {
  setMapPanelOpen(!els.guessPanel.classList.contains("open"));
}

function closeMapPanel() {
  setMapPanelOpen(false);
}

function setMapPanelOpen(open) {
  els.guessPanel.classList.toggle("open", open);
  els.guessPanel.style.removeProperty("--sheet-offset");
  els.mapToggle.setAttribute("aria-expanded", String(open));
  els.mapToggle.textContent = open ? "Hide map" : "Guess map";
  if (open) resizeGuessMap();
}

function resizeGuessMap() {
  if (map) {
    setTimeout(() => google.maps.event.trigger(map, "resize"), 190);
  }
}

els.keyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const key = els.apiKey.value.trim();
  if (!key) return;
  localStorage.setItem("streetscout.googleMapsKey", key);
  state.apiKey = key;
  els.emptyState.hidden = true;
  try {
    await initGoogle();
    startGame();
  } catch (error) {
    showEmpty(error.message);
  }
});

els.guessButton.addEventListener("click", submitGuess);
els.nextButton.addEventListener("click", nextRound);
els.newGame.addEventListener("click", startGame);
els.mapToggle.addEventListener("click", toggleMapPanel);

let sheetDrag = null;

function getCollapsedSheetOffset() {
  return Math.max(0, els.guessPanel.offsetHeight - 96);
}

function getCurrentSheetOffset() {
  if (els.guessPanel.classList.contains("open")) return 0;
  return getCollapsedSheetOffset();
}

function beginSheetDrag(event) {
  if (!event.target.closest(".panel-header, .panel-grip") || event.target.closest("button")) return;
  sheetDrag = {
    pointerId: event.pointerId,
    startY: event.clientY,
    startOffset: getCurrentSheetOffset(),
    offset: getCurrentSheetOffset(),
    moved: false,
  };
  els.guessPanel.classList.add("dragging");
  els.guessPanel.setPointerCapture(event.pointerId);
}

function moveSheetDrag(event) {
  if (!sheetDrag || event.pointerId !== sheetDrag.pointerId) return;
  const maxOffset = getCollapsedSheetOffset();
  const deltaY = event.clientY - sheetDrag.startY;
  const offset = Math.min(maxOffset, Math.max(0, sheetDrag.startOffset + deltaY));
  sheetDrag.offset = offset;
  sheetDrag.moved = sheetDrag.moved || Math.abs(deltaY) > 6;
  els.guessPanel.style.setProperty("--sheet-offset", `${offset}px`);
  event.preventDefault();
}

function endSheetDrag(event) {
  if (!sheetDrag || event.pointerId !== sheetDrag.pointerId) return;
  const maxOffset = getCollapsedSheetOffset();
  const shouldOpen = sheetDrag.moved ? sheetDrag.offset < maxOffset * 0.58 : !els.guessPanel.classList.contains("open");
  sheetDrag = null;
  els.guessPanel.classList.remove("dragging");
  setMapPanelOpen(shouldOpen);
}

els.guessPanel.addEventListener("pointerdown", beginSheetDrag);
els.guessPanel.addEventListener("pointermove", moveSheetDrag);
els.guessPanel.addEventListener("pointerup", endSheetDrag);
els.guessPanel.addEventListener("pointercancel", endSheetDrag);

(async function boot() {
  if (!state.apiKey) {
    showEmpty();
    return;
  }

  try {
    els.emptyState.hidden = true;
    await initGoogle();
    startGame();
  } catch (error) {
    showEmpty(error.message);
  }
})();
