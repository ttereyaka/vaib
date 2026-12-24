// Запасные данные, если открыть index.html двойным кликом без сервера
var backupCsv = [
  "name,place,habit,streak,done",
  "Аня,Парк у Невы,Бегаем по утрам,14,1",
  "Илья,Библиотека,20 страниц в день,9,1",
  "Кира,Кофейня,Водный баланс,11,0",
  "Даня,Спортзал,10 минут тишины,6,1"
].join("\n");

// Координаты для примера на карте (около центра города)
var placesCoords = [
  [59.9386, 30.3141],
  [59.9462, 30.3380],
  [59.9295, 30.3550],
  [59.9510, 30.3020]
];

var friends = [];
var selectedIndex = 0;
var challenges = [
  { title: "Утренняя пробежка вместе", habit: "Бегаем по утрам", doneCount: 3 },
  { title: "Читаем каждый день", habit: "20 страниц в день", doneCount: 2 }
];
var progressKey = "vaibProgressV1";
var habitProgress = {};

function localDay(date) {
  return date.getFullYear() + "-" +
    String(date.getMonth() + 1).padStart(2, "0") + "-" +
    String(date.getDate()).padStart(2, "0");
}

function habitKey(friend) {
  return JSON.stringify([friend.name, friend.habit]);
}

function loadProgress() {
  try {
    var saved = JSON.parse(
      localStorage.getItem(progressKey) || "null"
    );

    if (!saved) return;

    if (saved.habits && typeof saved.habits === "object") {
      habitProgress = saved.habits;
    }

    if (Array.isArray(saved.challenges)) {
      challenges = saved.challenges.filter(function (ch) {
        return ch &&
          typeof ch.title === "string" &&
          typeof ch.habit === "string" &&
          Number.isInteger(ch.doneCount) &&
          ch.doneCount >= 0;
      });
    }
  } catch (e) {
    // При ошибке используются исходные данные.
  }
}

function saveProgress() {
  try {
    localStorage.setItem(
      progressKey,
      JSON.stringify({
        habits: habitProgress,
        challenges: challenges
      })
    );
  } catch (e) {
    showNotice("Не удалось сохранить прогресс");
  }
}

function restoreHabits() {
  var today = localDay(new Date());

  friends.forEach(function (friend) {
    var key = habitKey(friend);
    var saved = habitProgress[key];

    if (saved && Number.isInteger(saved.streak)) {
      friend.streak = saved.streak;
      friend.done = saved.lastDay === today;

      if (saved.place) {
        friend.place = saved.place;
      }
    } else {
      habitProgress[key] = {
        streak: friend.streak,
        lastDay: friend.done ? today : null,
        place: friend.place
      };
    }
  });

  saveProgress();
}
var proofs = [];
var photoData = "";
var stream = null;
var map = null;
var markers = [];
var soundContext = null;
var soundNodes = {};
var soundPlaying = false;
var soundTimerInterval = null;
var soundTimerTimeout = null;
var soundTimerEndsAt = 0;
var soundLayers = JSON.parse(localStorage.getItem("vaibSoundMix") || "null") || [
  { id: "rain", name: "Дождь", category: "Природа", on: true, volume: 42 },
  { id: "fire", name: "Камин", category: "Уют", on: false, volume: 28 },
  { id: "forest", name: "Ночной лес", category: "Природа", on: false, volume: 30 },
  { id: "vinyl", name: "Виниловый шум", category: "Фон", on: false, volume: 15 },
  { id: "piano", name: "Далёкое пианино", category: "Музыка", on: false, volume: 20 }
];

function showNotice(text) {
  var box = document.getElementById("noticeBox");
  box.textContent = text;
  box.style.display = "block";
  setTimeout(function () {
    box.style.display = "none";
  }, 2400);
}

function switchTab(tabName) {
  var tabs = ["map", "challenges", "stats", "sounds"];
  for (var i = 0; i < tabs.length; i++) {
    var t = tabs[i];
    document.getElementById("tab-" + t).classList.remove("active");
    document.getElementById("nav-" + t).classList.remove("active");
  }
  document.getElementById("tab-" + tabName).classList.add("active");
  document.getElementById("nav-" + tabName).classList.add("active");

  if (tabName === "map" && map) {
    setTimeout(function () {
      map.invalidateSize();
    }, 100);
  }
  if (tabName === "sounds") renderSoundLayers();
}

function renderSoundLayers() {
  var root = document.getElementById("soundLayers");
  if (!root) return;
  root.innerHTML = "";
  soundLayers.forEach(function (layer) {
    var row = document.createElement("div");
    row.className = "sound-layer";
    var text = document.createElement("div");
    text.className = "sound-layer-title";
    text.innerHTML = "<b>" + layer.name + "</b><span class='small'>" + layer.category + "</span>";
    var toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = layer.on;
    toggle.setAttribute("aria-label", "Включить " + layer.name);
    toggle.onchange = function () { layer.on = toggle.checked; saveSoundMix(); renderSoundLayers(); if (soundPlaying) syncSoundNodes(); };
    var range = document.createElement("input");
    range.type = "range"; range.min = "0"; range.max = "100"; range.value = layer.volume;
    range.setAttribute("aria-label", "Громкость: " + layer.name);
    var value = document.createElement("span"); value.className = "sound-volume"; value.textContent = layer.volume + "%";
    range.oninput = function () { layer.volume = Number(range.value); value.textContent = layer.volume + "%"; saveSoundMix(); if (soundNodes[layer.id]) soundNodes[layer.id].gain.gain.setTargetAtTime(layer.volume / 600, soundContext.currentTime, .12); };
    row.appendChild(text); row.appendChild(toggle); row.appendChild(range); row.appendChild(value); root.appendChild(row);
  });
}

function saveSoundMix() { localStorage.setItem("vaibSoundMix", JSON.stringify(soundLayers)); }

function createSoundNode(layer) {
  var ctx = soundContext;
  var gain = ctx.createGain(); gain.gain.value = Math.max(.001, layer.volume / 600); gain.connect(ctx.destination);
  var size = ctx.sampleRate * 4;
  var buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  var data = buffer.getChannelData(0);
  for (var i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (layer.id === "vinyl" ? .22 : .65);
  var source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
  var filter = ctx.createBiquadFilter(); filter.type = "lowpass";
  filter.frequency.value = layer.id === "fire" ? 650 : layer.id === "forest" ? 1100 : layer.id === "vinyl" ? 6000 : 2600;
  source.connect(filter); filter.connect(gain); source.start();
  soundNodes[layer.id] = { gain: gain, source: source };
}

function syncSoundNodes() {
  soundLayers.forEach(function (layer) {
    if (layer.on && !soundNodes[layer.id]) createSoundNode(layer);
    if (!layer.on && soundNodes[layer.id]) stopSoundNode(layer.id);
    if (layer.on && soundNodes[layer.id]) soundNodes[layer.id].gain.gain.setTargetAtTime(layer.volume / 600, soundContext.currentTime, .12);
  });
}

function stopSoundNode(id) {
  var node = soundNodes[id];
  if (!node) return;
  node.gain.gain.setTargetAtTime(0, soundContext.currentTime, .18);
  setTimeout(function () { try { node.source.stop(); } catch (e) {} if (soundNodes[id] === node) delete soundNodes[id]; }, 800);
}

function toggleSoundPlayback() {
  if (!soundLayers.some(function (layer) { return layer.on; })) { showNotice("Включи хотя бы один звуковой слой"); return; }
  if (!soundContext) soundContext = new (window.AudioContext || window.webkitAudioContext)();
  if (soundPlaying) {
    Object.keys(soundNodes).forEach(stopSoundNode);
    soundPlaying = false;
    document.getElementById("soundPlay").textContent = "▶ Включить микс";
    document.getElementById("soundStatus").textContent = "На паузе";
  } else {
    soundContext.resume().then(function () { syncSoundNodes(); soundPlaying = true; });
    document.getElementById("soundPlay").textContent = "Ⅱ Пауза";
    document.getElementById("soundStatus").textContent = "Звучит у вас";
  }
}

function startSoundTimer() {
  if (!soundPlaying) { showNotice("Сначала включи звуковой микс"); return; }
  var minutes = Number(document.getElementById("soundTimerDuration").value);
  cancelSoundTimer(true);
  soundTimerEndsAt = Date.now() + minutes * 60 * 1000;
  document.getElementById("soundTimerCancel").hidden = false;
  updateSoundTimerStatus();
  soundTimerInterval = setInterval(updateSoundTimerStatus, 1000);
  soundTimerTimeout = setTimeout(function () {
    cancelSoundTimer(true);
    if (soundPlaying) toggleSoundPlayback();
    document.getElementById("soundTimerStatus").textContent = "Микс остановлен по таймеру";
    showNotice("Таймер завершён, микс остановлен");
  }, minutes * 60 * 1000);
  showNotice("Таймер запущен");
}

function updateSoundTimerStatus() {
  var remaining = Math.max(0, Math.ceil((soundTimerEndsAt - Date.now()) / 1000));
  var minutes = Math.floor(remaining / 60);
  var seconds = String(remaining % 60).padStart(2, "0");
  document.getElementById("soundTimerStatus").textContent = "Микс остановится через " + minutes + ":" + seconds;
}

function cancelSoundTimer(silent) {
  if (soundTimerInterval !== null) clearInterval(soundTimerInterval);
  if (soundTimerTimeout !== null) clearTimeout(soundTimerTimeout);
  soundTimerInterval = null;
  soundTimerTimeout = null;
  soundTimerEndsAt = 0;
  var status = document.getElementById("soundTimerStatus");
  var cancelButton = document.getElementById("soundTimerCancel");
  if (status) status.textContent = "Таймер не запущен";
  if (cancelButton) cancelButton.hidden = true;
  if (!silent) showNotice("Таймер остановки звука отменён");
}

function loadSoundPreset(name) {
  var sets = {
    focus: { rain: 44, vinyl: 13 },
    cozy: { rain: 28, fire: 50, piano: 18 },
    night: { forest: 42, vinyl: 9 }
  };
  var selected = sets[name] || {};
  soundLayers.forEach(function (layer) { layer.on = Object.prototype.hasOwnProperty.call(selected, layer.id); if (layer.on) layer.volume = selected[layer.id]; });
  saveSoundMix(); renderSoundLayers(); if (soundPlaying) syncSoundNodes();
  showNotice("Микс загружен — нажми воспроизведение");
}

function shareSoundMix() {
  var payload = btoa(unescape(encodeURIComponent(JSON.stringify(soundLayers))));
  var url = location.href.split("#")[0] + "#vaib-mix=" + payload;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(function () { showNotice("Ссылка на микс скопирована"); }).catch(function () { prompt("Скопируй ссылку на микс:", url); });
  } else prompt("Скопируй ссылку на микс:", url);
}

function loadSharedSoundMix() {
  var value = location.hash.match(/#vaib-mix=(.+)/);
  if (!value) return;
  try {
    var shared = JSON.parse(decodeURIComponent(escape(atob(value[1]))));
    if (Array.isArray(shared)) soundLayers = shared.filter(function (item) { return soundLayers.some(function (known) { return known.id === item.id; }); });
    saveSoundMix(); renderSoundLayers(); showNotice("Микс друга загружен");
  } catch (e) { showNotice("Не удалось загрузить ссылку на микс"); }
}

// Простой разбор CSV-строк
function parseCsv(text) {
  var lines = text.trim().split(/\r?\n/);
  var list = [];
  for (var i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    var parts = lines[i].split(",");
    var coords = placesCoords[(i - 1) % placesCoords.length];
    list.push({
      name: (parts[0] || "Друг").trim(),
      place: (parts[1] || "Город").trim(),
      habit: (parts[2] || "Привычка").trim(),
      streak: parseInt(parts[3], 10) || 1,
      done: (parts[4] || "0").trim() === "1",
      lat: coords[0],
      lng: coords[1]
    });
  }
  return list;
}

function loadCsv() {
  fetch("habits.csv")
    .then(function (res) {
      if (!res.ok) throw new Error("no server");
      return res.text();
    })
    .then(function (text) {
      friends = parseCsv(text);
      startApp();
    })
    .catch(function () {
      friends = parseCsv(backupCsv);
      startApp();
    });
}

function reloadFromCsv() {
  loadCsv();
  showNotice("Данные обновлены из habits.csv");
}

function startApp() {
  restoreHabits();
  if (!map) {
    map = L.map("map").setView([59.9386, 30.3141], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap"
    }).addTo(map);
  }
  renderAll();
}

function renderMarkers() {
  for (var i = 0; i < markers.length; i++) {
    map.removeLayer(markers[i]);
  }
  markers = [];

  for (var j = 0; j < friends.length; j++) {
    (function (idx) {
      var f = friends[idx];
      var marker = L.marker([f.lat, f.lng]).addTo(map);
      marker.bindPopup("<b>" + f.name + "</b><br>" + f.habit + " (" + f.place + ")<br>Серия: " + f.streak + " дн.");
      marker.on("click", function () {
        selectedIndex = idx;
        renderFriends();
        renderSelected();
      });
      markers.push(marker);
    })(j);
  }
}

function renderSelected() {
  var f = friends[selectedIndex];
  if (!f) return;
  document.getElementById("selectedName").textContent = f.name + " — " + f.habit;
  document.getElementById("selectedInfo").textContent =
    "Место: " + f.place + " | Серия: " + f.streak + " дн. | " + (f.done ? "Выполнено сегодня" : "Ещё не отмечено");
}

function renderFriends() {
  var container = document.getElementById("friendsContainer");
  container.innerHTML = "";

  for (var i = 0; i < friends.length; i++) {
    (function (idx) {
      var f = friends[idx];
      var div = document.createElement("div");
      div.className = "friend-item" + (idx === selectedIndex ? " active" : "");
      div.innerHTML =
        "<div>" +
          "<div><b>" + f.name + "</b> • " + f.streak + " дн.</div>" +
          "<div class='small'>" + f.habit + " (" + f.place + ")</div>" +
        "</div>" +
        "<span class='badge'>" + (f.done ? "Готово" : "Ждёт") + "</span>";

      div.onclick = function () {
        selectedIndex = idx;
        map.setView([f.lat, f.lng], 13);
        renderFriends();
        renderSelected();
      };
      container.appendChild(div);
    })(i);
  }
}

function renderChallenges() {
  var list = document.getElementById("challengesList");
  list.innerHTML = "";
  var total = friends.length || 1;

  for (var i = 0; i < challenges.length; i++) {
    (function (idx) {
      var ch = challenges[idx];
      var percent = Math.min(100, Math.round((ch.doneCount / total) * 100));
      var div = document.createElement("div");
      div.className = "friend-item";
      div.style.display = "block";
      div.innerHTML =
        "<b>" + ch.title + "</b>" +
        "<div class='small'>Привычка: " + ch.habit + " (" + ch.doneCount + " из " + total + ")</div>" +
        "<div class='bar-bg'><div class='bar-fill' style='width:" + percent + "%'></div></div>" +
        "<button onclick='markChallenge(" + idx + ")'>Отметиться</button>";
      list.appendChild(div);
    })(i);
  }
}

function markChallenge(idx) {
  var total = friends.length || 1;

  if (challenges[idx].doneCount < total) {
    challenges[idx].doneCount += 1;
    saveProgress();
  }

  renderChallenges();
  showNotice("Прогресс по челленджу обновлён");
}

function createChallenge() {
  var title = document.getElementById("challengeName").value.trim();
  var habit = document.getElementById("challengeHabit").value.trim();
  if (!title) {
    showNotice("Напиши название челленджа");
    return;
  }
  challenges.push({
    title: title,
    habit: habit || "Общая привычка",
    doneCount: 1
  });
  saveProgress();
  document.getElementById("challengeName").value = "";
  document.getElementById("challengeHabit").value = "";
  renderChallenges();
  showNotice("Челлендж добавлен");
}

function renderStats() {
  var total = friends.length;
  var doneCount = 0;
  var streakSum = 0;

  for (var i = 0; i < total; i++) {
    if (friends[i].done) doneCount++;
    streakSum += friends[i].streak;
  }

  var percent = total ? Math.round((doneCount / total) * 100) : 0;
  var avgStreak = total ? (streakSum / total).toFixed(1) : 0;

  document.getElementById("topSummary").textContent = doneCount + "/" + total + " выполнено";
  document.getElementById("statsBar").style.width = percent + "%";
  document.getElementById("statsText").innerHTML =
    "Выполнено сегодня: <b>" + doneCount + " из " + total + " (" + percent + "%)</b><br>" +
    "Средняя серия дней: <b>" + avgStreak + " дн.</b><br>" +
    "Всего дней серий у друзей: <b>" + streakSum + "</b>";
}

function renderProofs() {
  var box = document.getElementById("proofsFeedBox");
  var feed = document.getElementById("proofsFeed");
  if (proofs.length === 0) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  feed.innerHTML = "";
  for (var i = 0; i < proofs.length; i++) {
    var p = proofs[i];
    var div = document.createElement("div");
    div.className = "friend-item";
    div.style.display = "block";
    div.innerHTML =
      "<b>" + p.name + "</b> — " + p.habit +
      "<div class='small'>" + p.text + "</div>" +
      "<img class='proof-photo' src='" + p.img + "' alt='Фото-пруф' />";
    feed.appendChild(div);
  }
}

function renderAll() {
  renderMarkers();
  renderFriends();
  renderSelected();
  renderChallenges();
  renderStats();
  renderProofs();
}

// Звуковой пинок через AudioContext
function sendPing() {
  var f = friends[selectedIndex];
  try {
    var ctx = new (window.AudioContext || window.webkitAudioContext)();
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 660;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(function () {
      osc.stop();
      ctx.close();
    }, 180);
  } catch (e) {}
  showNotice("Звуковой пинок отправлен для " + (f ? f.name : "друга"));
}

function sendReaction(emoji) {
  var f = friends[selectedIndex];
  showNotice(emoji + " отправлен для " + (f ? f.name : "друга"));
}

function openCheckin() {
  var select = document.getElementById("checkinSelect");
  select.innerHTML = "";
  for (var i = 0; i < friends.length; i++) {
    var opt = document.createElement("option");
    opt.value = i;
    opt.textContent = friends[i].name + " (" + friends[i].habit + ")";
    select.appendChild(opt);
  }
  select.value = selectedIndex;
  document.getElementById("checkinPlace").value = friends[selectedIndex].place;
  document.getElementById("checkinBox").style.display = "block";
}

function closeCheckin() {
  document.getElementById("checkinBox").style.display = "none";
}

function saveCheckin() {
  var idx = parseInt(
    document.getElementById("checkinSelect").value,
    10
  ) || 0;

  var place = document.getElementById(
    "checkinPlace"
  ).value.trim();

  if (!friends[idx]) return;

  var friend = friends[idx];
  var key = habitKey(friend);

  var saved = habitProgress[key] || {
    streak: friend.streak,
    lastDay: null
  };

  var now = new Date();
  var today = localDay(now);

  var yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1
  );

  if (saved.lastDay !== today) {
    friend.streak =
      saved.lastDay &&
      saved.lastDay !== localDay(yesterday)
        ? 1
        : saved.streak + 1;
  }

  friend.done = true;

  if (place) {
    friend.place = place;
  }

  habitProgress[key] = {
    streak: friend.streak,
    lastDay: today,
    place: friend.place
  };

  saveProgress();

  selectedIndex = idx;
  closeCheckin();
  renderAll();

  showNotice(
    "Привычка отмечена для " + friend.name
  );
}

function openProofModal() {
  photoData = "";
  document.getElementById("canvas").style.display = "none";
  document.getElementById("video").style.display = "block";
  document.getElementById("proofModalBox").style.display = "block";

  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({ video: true })
      .then(function (s) {
        stream = s;
        document.getElementById("video").srcObject = s;
      })
      .catch(function () {});
  }
}

function closeProofModal() {
  if (stream) {
    var tracks = stream.getTracks();
    for (var i = 0; i < tracks.length; i++) {
      tracks[i].stop();
    }
    stream = null;
  }
  document.getElementById("proofModalBox").style.display = "none";
}

function takePhoto() {
  var video = document.getElementById("video");
  var canvas = document.getElementById("canvas");
  if (!video.videoWidth) {
    showNotice("Камера не запущена — выбери файл");
    return;
  }
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);
  photoData = canvas.toDataURL("image/jpeg");
  video.style.display = "none";
  canvas.style.display = "block";
}

function loadPhotoFile(event) {
  var file = event.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function (e) {
    photoData = e.target.result;
    var img = new Image();
    img.onload = function () {
      var canvas = document.getElementById("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext("2d").drawImage(img, 0, 0);
      document.getElementById("video").style.display = "none";
      canvas.style.display = "block";
    };
    img.src = photoData;
  };
  reader.readAsDataURL(file);
}

function addProof() {
  if (!photoData) {
    showNotice("Сначала сделай фото или выбери картинку");
    return;
  }
  var f = friends[selectedIndex];
  var text = document.getElementById("proofText").value.trim() || "Отметка привычки";
  proofs.unshift({
    name: f ? f.name : "Друг",
    habit: f ? f.habit : "Привычка",
    text: text,
    img: photoData
  });
  document.getElementById("proofText").value = "";
  closeProofModal();
  renderProofs();
  showNotice("Фото-пруф добавлен");
}

function downloadCsv() {
  var lines = ["name,place,habit,streak,done"];
  for (var i = 0; i < friends.length; i++) {
    var f = friends[i];
    lines.push([f.name, f.place, f.habit, f.streak, f.done ? "1" : "0"].join(","));
  }
  var blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "habits.csv";
  a.click();
  URL.revokeObjectURL(url);
}
loadProgress();
renderSoundLayers();
loadSharedSoundMix();
loadCsv();
renderSoundLayers();
loadSharedSoundMix();
loadCsv();
