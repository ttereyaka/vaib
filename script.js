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
var proofs = [];
var photoData = "";
var stream = null;
var map = null;
var markers = [];

function showNotice(text) {
  var box = document.getElementById("noticeBox");
  box.textContent = text;
  box.style.display = "block";
  setTimeout(function () {
    box.style.display = "none";
  }, 2400);
}

function switchTab(tabName) {
  var tabs = ["map", "challenges", "stats"];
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
  var idx = parseInt(document.getElementById("checkinSelect").value, 10) || 0;
  var place = document.getElementById("checkinPlace").value.trim();
  friends[idx].done = true;
  friends[idx].streak += 1;
  if (place) friends[idx].place = place;
  selectedIndex = idx;
  closeCheckin();
  renderAll();
  showNotice("Привычка отмечена для " + friends[idx].name);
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

loadCsv();
