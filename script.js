function initIntegratedApp() {
  
  const STORAGE_KEY = "gamified_study_v1";
  const DEFAULT_DATA = {
    tickets: 1, 
    tasks: [
      { id: 1, text: "完成 CodePen 期末作業整合", category: "project", completed: false, rewarded: false },
      { id: 2, text: "複習公司理財講義重點", category: "required", completed: false, rewarded: false },
      { id: 3, text: "準備人際關係報告案例", category: "general", completed: false, rewarded: false }
    ]
  };

  let appState = JSON.parse(localStorage.getItem(STORAGE_KEY)) || JSON.parse(JSON.stringify(DEFAULT_DATA));
  let currentFilter = "all";

  const CATEGORY_LABELS = { required: "必修", general: "通識", project: "專案" };
  const ICONS = ["🥐", "🧁", "🍓", "🍩", "🍮", "🥞", "🍵", "🍪"];

  const ticketCountEl = document.getElementById("ticketCount");
  const ticketBadgeEl = document.querySelector(".ticket-badge");
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");

  const taskForm = document.getElementById("taskForm");
  const taskInput = document.getElementById("taskInput");
  const categorySelect = document.getElementById("categorySelect");
  const taskList = document.getElementById("taskList");
  const emptyState = document.getElementById("emptyState");
  const filterBar = document.getElementById("filterBar");
  const progressText = document.getElementById("progressText");
  const progressFill = document.getElementById("progressFill");
  const resetDemoBtn = document.getElementById("resetDemoBtn");

  const startGameBtn = document.getElementById("startGameBtn");
  const gameLockOverlay = document.getElementById("gameLockOverlay");
  const lockMessage = document.getElementById("lockMessage");
  const cardGrid = document.getElementById("cardGrid");
  const movesCountEl = document.getElementById("movesCount");
  const timerTextEl = document.getElementById("timerText");
  const winModal = document.getElementById("winModal");
  const finalSummaryEl = document.getElementById("finalSummary");
  const closeModalBtn = document.getElementById("closeModalBtn");

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    ticketCountEl.textContent = appState.tickets;
  }

  function bumpTicketAnimation() {
    ticketBadgeEl.classList.add("bump");
    setTimeout(() => ticketBadgeEl.classList.remove("bump"), 250);
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.tab;
      tabBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      tabPanels.forEach((panel) => {
        panel.hidden = panel.id !== targetId;
      });
    });
  });

  function renderPlanner() {
    const filtered = appState.tasks.filter((t) => {
      if (currentFilter === "active") return !t.completed;
      if (currentFilter === "completed") return t.completed;
      return true;
    });

    taskList.innerHTML = "";
    emptyState.hidden = filtered.length > 0;

    filtered.forEach((task) => {
      const li = document.createElement("li");
      li.className = `task-item ${task.completed ? "completed" : ""}`;
      li.dataset.id = task.id;
      li.innerHTML = `
        <div class="task-left">
          <input type="checkbox" class="task-checkbox" ${task.completed ? "checked" : ""} />
          <span class="task-text"></span>
        </div>
        <div class="task-right">
          <span class="badge badge-${task.category}">${CATEGORY_LABELS[task.category]}</span>
          <button type="button" class="delete-btn" title="刪除">✕</button>
        </div>
      `;
      li.querySelector(".task-text").textContent = task.text;
      taskList.appendChild(li);
    });

    const total = appState.tasks.length;
    const done = appState.tasks.filter((t) => t.completed).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    progressText.textContent = `${pct}% (${done}/${total})`;
    progressFill.style.width = `${pct}%`;
  }

  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = taskInput.value.trim();
    if (!text) return;

    appState.tasks.unshift({
      id: Date.now(),
      text,
      category: categorySelect.value,
      completed: false,
      rewarded: false
    });
    taskInput.value = "";
    saveState();
    renderPlanner();
  });

  taskList.addEventListener("click", (e) => {
    const item = e.target.closest(".task-item");
    if (!item) return;
    const id = Number(item.dataset.id);

    if (e.target.classList.contains("delete-btn")) {
      appState.tasks = appState.tasks.filter((t) => t.id !== id);
      saveState();
      renderPlanner();
      return;
    }

    if (e.target.classList.contains("task-checkbox")) {
      appState.tasks = appState.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextCompleted = !t.completed;
        // 首次完成此任務時，發放 1 張翻牌券（避免反覆勾選洗券）
        if (nextCompleted && !t.rewarded) {
          appState.tickets += 1;
          bumpTicketAnimation();
          return { ...t, completed: true, rewarded: true };
        }
        return { ...t, completed: nextCompleted };
      });
      saveState();
      renderPlanner();
    }
  });

  filterBar.addEventListener("click", (e) => {
    if (!e.target.classList.contains("filter-btn")) return;
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    e.target.classList.add("active");
    currentFilter = e.target.dataset.filter;
    renderPlanner();
  });

  resetDemoBtn.addEventListener("click", () => {
    appState = JSON.parse(JSON.stringify(DEFAULT_DATA));
    currentFilter = "all";
    document.querySelectorAll(".filter-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.filter === "all");
    });
    saveState();
    renderPlanner();
  });

  let flippedCards = [];
  let matchedPairs = 0;
  let moves = 0;
  let seconds = 0;
  let timerInterval = null;
  let isLocked = false;

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
  }

  function startNewGame() {
    if (appState.tickets <= 0) {
      lockMessage.textContent = "🎟️ 翻牌券不足！請先回到「讀書進度清單」勾選完成一項任務來賺取遊戲券。";
      gameLockOverlay.hidden = false;
      cardGrid.hidden = true;
      return;
    }

    appState.tickets -= 1;
    saveState();

    stopTimer();
    flippedCards = [];
    matchedPairs = 0;
    moves = 0;
    seconds = 0;
    isLocked = false;

    movesCountEl.textContent = "0";
    timerTextEl.textContent = "00:00";
    gameLockOverlay.hidden = true;
    cardGrid.hidden = false;
    cardGrid.innerHTML = "";

    const deck = shuffle([...ICONS, ...ICONS]);
    deck.forEach((icon) => {
      const card = document.createElement("div");
      card.className = "memory-card";
      card.dataset.icon = icon;
      card.innerHTML = `
        <div class="card-face card-back"></div>
        <div class="card-face card-front">${icon}</div>
      `;
      card.addEventListener("click", () => handleCardClick(card));
      cardGrid.appendChild(card);
    });
  }

  function handleCardClick(card) {
    if (isLocked || card.classList.contains("flipped") || card.classList.contains("matched")) return;

    if (!timerInterval) {
      timerInterval = setInterval(() => {
        seconds++;
        timerTextEl.textContent = formatTime(seconds);
      }, 1000);
    }

    card.classList.add("flipped");
    flippedCards.push(card);

    if (flippedCards.length === 2) {
      moves++;
      movesCountEl.textContent = String(moves);
      const [c1, c2] = flippedCards;

      if (c1.dataset.icon === c2.dataset.icon) {
        c1.classList.add("matched");
        c2.classList.add("matched");
        flippedCards = [];
        matchedPairs++;

        if (matchedPairs === ICONS.length) {
          stopTimer();
          setTimeout(() => {
            finalSummaryEl.textContent = `你總共花了 ${moves} 步，耗時 ${formatTime(seconds)} 完成挑戰！`;
            winModal.hidden = false;
          }, 400);
        }
      } else {
        isLocked = true;
        setTimeout(() => {
          c1.classList.remove("flipped");
          c2.classList.remove("flipped");
          flippedCards = [];
          isLocked = false;
        }, 750);
      }
    }
  }

  startGameBtn.addEventListener("click", startNewGame);
  closeModalBtn.addEventListener("click", () => {
    winModal.hidden = true;
    cardGrid.hidden = true;
    lockMessage.textContent = "本局已完成！點擊「花 1 張券開始」再挑戰一局，或回去完成更多讀書任務。";
    gameLockOverlay.hidden = false;
  });

  cardGrid.hidden = true;
  saveState();
  renderPlanner();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initIntegratedApp);
} else {
  initIntegratedApp();
}
