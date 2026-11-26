"use strict";

const STORAGE_KEY = "tasks";
const REMINDER_STORAGE_KEY = "sentReminders";
const THEME_STORAGE_KEY = "theme";

const categoryLabels = {
  study: "Study",
  work: "Work",
  personal: "Personal",
  health: "Health",
  other: "Other"
};

const priorityLabels = {
  low: "Low",
  medium: "Medium",
  high: "High"
};

const priorityOrder = {
  high: 3,
  medium: 2,
  low: 1
};

const $ = (id) => document.getElementById(id);

const taskForm = $("taskForm");
const taskInput = $("taskInput");
const taskNotes = $("taskNotes");
const taskLink = $("taskLink");
const dueDate = $("dueDate");
const dueTime = $("dueTime");
const priority = $("priority");
const category = $("category");
const reminderEnabled = $("reminderEnabled");
const reminderMinutes = $("reminderMinutes");

const editSection = $("editSection");
const editForm = $("editForm");
const editTaskInput = $("editTaskInput");
const editTaskNotes = $("editTaskNotes");
const editTaskLink = $("editTaskLink");
const editDueDate = $("editDueDate");
const editDueTime = $("editDueTime");
const editPriority = $("editPriority");
const editCategory = $("editCategory");
const editReminderEnabled = $("editReminderEnabled");
const editReminderMinutes = $("editReminderMinutes");

const taskList = $("taskList");
const emptyMessage = $("emptyMessage");
const searchInput = $("searchInput");
const sortSelect = $("sortSelect");
const deadlineFilter = $("deadlineFilter");

let tasks = loadTasks();
let editingTaskId = null;
let currentStatusFilter = "all";
let currentCategoryFilter = "all";
let selectedDay = getDateKey(new Date());
let weekStart = getWeekStart(new Date());

function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return [];

    return saved.map((task) => ({
      id: String(task.id || createId()),
      title: String(task.title || ""),
      notes: String(task.notes || ""),
      link: String(task.link || ""),
      completed: Boolean(task.completed),
      createdAt: Number(task.createdAt) || Date.now(),
      dueDate: String(task.dueDate || ""),
      dueTime: String(task.dueTime || ""),
      priority: priorityLabels[task.priority] ? task.priority : "medium",
      category: categoryLabels[task.category] ? task.category : "other",
      reminderEnabled: Boolean(task.reminderEnabled),
      reminderMinutes: Number(task.reminderMinutes) || 5
    }));
  } catch (error) {
    console.error("Could not load tasks:", error);
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTodayKey() {
  return getDateKey(new Date());
}

function parseDate(dateString) {
  if (!dateString) return null;
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(dateString) {
  const date = parseDate(dateString);
  if (!date) return "No due date";

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function formatTime(timeString) {
  if (!timeString) return "";
  const [hours, minutes] = timeString.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit"
  });
}

function getDueStatus(task) {
  if (!task.dueDate) return "none";
  if (task.completed) return "completed";

  const today = getTodayKey();
  if (task.dueDate < today) return "overdue";
  if (task.dueDate === today) return "today";
  return "upcoming";
}

function getDeadlineText(task) {
  const status = getDueStatus(task);
  if (status === "none") return "No due date";
  if (status === "completed") return `Due ${formatDate(task.dueDate)}`;
  if (status === "overdue") return `Overdue · ${formatDate(task.dueDate)}`;
  if (status === "today") return `Due today · ${formatDate(task.dueDate)}`;
  return `Due ${formatDate(task.dueDate)}`;
}

function getDeadlineClass(task) {
  const status = getDueStatus(task);
  if (status === "overdue") return "deadline-overdue";
  if (status === "today") return "deadline-today";
  if (status === "upcoming") return "deadline-upcoming";
  return "";
}

function getReminderKey(task) {
  return `${task.id}|${task.dueDate}|${task.dueTime}|${task.reminderMinutes}`;
}

function getSentReminders() {
  try {
    const value = JSON.parse(localStorage.getItem(REMINDER_STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveSentReminders(keys) {
  localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(keys));
}

function clearReminderKey(task) {
  const key = getReminderKey(task);
  saveSentReminders(getSentReminders().filter((savedKey) => savedKey !== key));
}

function getReminderDueTime(task) {
  if (!task.dueDate || !task.dueTime) return null;
  const [year, month, day] = task.dueDate.split("-").map(Number);
  const [hours, minutes] = task.dueTime.split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0).getTime();
}

function updateNotificationStatus() {
  const status = $("notificationStatus");
  const button = $("enableNotifications");

  if (!("Notification" in window)) {
    status.textContent = "This browser does not support notifications.";
    button.disabled = true;
    return;
  }

  if (Notification.permission === "granted") {
    status.textContent = "Notifications are enabled. Keep this page open for reminders.";
    button.textContent = "Notifications enabled";
    button.disabled = true;
  } else if (Notification.permission === "denied") {
    status.textContent = "Notifications are blocked. Change this site's permission in your browser settings.";
    button.textContent = "Notifications blocked";
    button.disabled = true;
  } else {
    status.textContent = "Allow notifications to receive reminders while this page is open.";
    button.textContent = "Enable notifications";
    button.disabled = false;
  }
}

$("enableNotifications").addEventListener("click", async () => {
  if (!("Notification" in window)) {
    updateNotificationStatus();
    return;
  }

  try {
    await Notification.requestPermission();
  } catch (error) {
    console.error("Notification permission request failed:", error);
  }

  updateNotificationStatus();
});

function checkReminders() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const now = Date.now();
  const sentKeys = getSentReminders();
  let changed = false;

  tasks.forEach((task) => {
    if (task.completed || !task.reminderEnabled) return;

    const dueTimestamp = getReminderDueTime(task);
    if (!dueTimestamp) return;

    const leadTime = task.reminderMinutes * 60 * 1000;
    const reminderTimestamp = dueTimestamp - leadTime;
    const key = getReminderKey(task);

    if (now >= reminderTimestamp && now < dueTimestamp && !sentKeys.includes(key)) {
      try {
        const notification = new Notification("Task reminder", {
          body: `${task.title} is due at ${formatTime(task.dueTime)}.`,
          icon: "G.K.G.Arun Ragav.png"
        });

        notification.onclick = () => {
          window.focus();
          notification.close();
        };

        sentKeys.push(key);
        changed = true;
      } catch (error) {
        console.error("Could not show notification:", error);
      }
    }
  });

  if (changed) saveSentReminders(sentKeys);
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function safeLink(value) {
  if (!value) return "";

  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.href;
    }
  } catch {
    return "";
  }

  return "";
}

function createTaskCard(task) {
  const card = createElement("article", `task-card${task.completed ? " completed" : ""}`);
  const top = createElement("div", "task-top");

  const checkbox = createElement("input", "task-check");
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.setAttribute("aria-label", `Mark ${task.title} completed`);
  checkbox.addEventListener("change", () => toggleTask(task.id));

  const main = createElement("div", "task-main");
  const title = createElement("h3", "task-title", task.title);
  main.appendChild(title);

  const meta = createElement("div", "task-meta");
  const deadline = createElement("span", getDeadlineClass(task), getDeadlineText(task));
  meta.appendChild(deadline);

  if (task.dueTime) {
    meta.appendChild(createElement("span", "", `· ${formatTime(task.dueTime)}`));
  }

  const tags = createElement("div", "task-tags");
  tags.appendChild(createElement("span", "tag", categoryLabels[task.category] || "Other"));
  tags.appendChild(createElement("span", `tag priority-${task.priority}`, `${priorityLabels[task.priority]} priority`));

  if (task.reminderEnabled && task.dueDate && task.dueTime) {
    tags.appendChild(createElement("span", "reminder-badge", `Reminder · ${task.reminderMinutes} min before`));
  }

  main.append(meta, tags);

  if (task.notes.trim()) {
    const notes = createElement("p", "task-notes", task.notes);
    main.appendChild(notes);
  }

  const validLink = safeLink(task.link);
  if (validLink) {
    const link = createElement("a", "task-link", "Open supporting link ↗");
    link.href = validLink;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    main.appendChild(link);
  }

  top.append(checkbox, main);
  card.appendChild(top);

  const actions = createElement("div", "task-actions");

  const editButton = createElement("button", "", "Edit");
  editButton.type = "button";
  editButton.addEventListener("click", () => startEdit(task.id));

  const deleteButton = createElement("button", "delete-button", "Delete");
  deleteButton.type = "button";
  deleteButton.addEventListener("click", () => deleteTask(task.id));

  actions.append(editButton, deleteButton);
  card.appendChild(actions);

  return card;
}

function renderTasks() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const sortMode = sortSelect.value;
  const deadlineMode = deadlineFilter.value;

  let visibleTasks = tasks.filter((task) => {
    const matchesStatus =
      currentStatusFilter === "all" ||
      (currentStatusFilter === "active" && !task.completed) ||
      (currentStatusFilter === "completed" && task.completed);

    const matchesCategory =
      currentCategoryFilter === "all" || task.category === currentCategoryFilter;

    const searchableText = `${task.title} ${task.notes} ${task.link}`.toLowerCase();
    const matchesSearch = searchableText.includes(searchTerm);

    const dueStatus = getDueStatus(task);
    const matchesDeadline =
      deadlineMode === "all" ||
      (deadlineMode === "overdue" && dueStatus === "overdue") ||
      (deadlineMode === "today" && dueStatus === "today") ||
      (deadlineMode === "upcoming" && dueStatus === "upcoming") ||
      (deadlineMode === "none" && dueStatus === "none");

    return matchesStatus && matchesCategory && matchesSearch && matchesDeadline;
  });

  visibleTasks.sort((a, b) => {
    if (sortMode === "oldest") return a.createdAt - b.createdAt;
    if (sortMode === "priority") {
      return priorityOrder[b.priority] - priorityOrder[a.priority] || b.createdAt - a.createdAt;
    }
    if (sortMode === "due") {
      const dateA = a.dueDate ? `${a.dueDate} ${a.dueTime || "23:59"}` : "9999-12-31";
      const dateB = b.dueDate ? `${b.dueDate} ${b.dueTime || "23:59"}` : "9999-12-31";
      return dateA.localeCompare(dateB);
    }
    return b.createdAt - a.createdAt;
  });

  taskList.replaceChildren(...visibleTasks.map(createTaskCard));
  emptyMessage.classList.toggle("hidden", visibleTasks.length > 0);
}

function updateDashboard() {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const active = total - completed;
  const overdue = tasks.filter((task) => getDueStatus(task) === "overdue").length;
  const percent = total ? Math.round((completed / total) * 100) : 0;

  $("totalCount").textContent = total;
  $("activeCount").textContent = active;
  $("completedCount").textContent = completed;
  $("overdueCount").textContent = overdue;
  $("progressText").textContent = `${percent}%`;
  $("progressBar").style.width = `${percent}%`;

  const dueToday = tasks.filter((task) => getDueStatus(task) === "today").length;
  const upcoming = tasks.filter((task) => getDueStatus(task) === "upcoming").length;

  if (total === 0) {
    $("deadlineSummary").textContent = "No deadlines yet.";
  } else {
    $("deadlineSummary").textContent =
      `${dueToday} due today · ${upcoming} upcoming · ${overdue} overdue`;
  }
}

function getWeekStart(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = start.getDay();
  start.setDate(start.getDate() - day);
  return start;
}

function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function formatWeekRange(start) {
  const end = addDays(start, 6);
  const options = { month: "short", day: "numeric" };
  return `${start.toLocaleDateString(undefined, options)} – ${end.toLocaleDateString(undefined, options)}`;
}

function renderCalendar() {
  const grid = $("weekGrid");
  grid.replaceChildren();

  $("weekRange").textContent = formatWeekRange(weekStart);

  for (let index = 0; index < 7; index++) {
    const date = addDays(weekStart, index);
    const dateKey = getDateKey(date);
    const count = tasks.filter((task) => task.dueDate === dateKey).length;
    const button = createElement(
      "button",
      `week-day${dateKey === selectedDay ? " selected" : ""}${dateKey === getTodayKey() ? " today" : ""}`
    );

    button.type = "button";
    button.innerHTML = "";

    const dayName = createElement("span", "week-day-name", date.toLocaleDateString(undefined, { weekday: "short" }));
    const dayNumber = createElement("span", "week-day-date", date.getDate());
    const taskCount = createElement("span", "week-day-count", `${count} task${count === 1 ? "" : "s"}`);

    button.append(dayName, dayNumber, taskCount);
    button.addEventListener("click", () => {
      selectedDay = dateKey;
      renderCalendar();
    });

    grid.appendChild(button);
  }

  const selectedDate = parseDate(selectedDay);
  $("selectedDayTitle").textContent = selectedDate
    ? `Tasks for ${selectedDate.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}`
    : "Tasks for selected day";

  const dayTasks = tasks
    .filter((task) => task.dueDate === selectedDay)
    .sort((a, b) => (a.dueTime || "").localeCompare(b.dueTime || ""));

  $("dailyTaskCount").textContent = `${dayTasks.length} task${dayTasks.length === 1 ? "" : "s"}`;

  const dailyList = $("weeklyTaskList");
  dailyList.replaceChildren();

  if (dayTasks.length === 0) {
    dailyList.appendChild(createElement("p", "muted", "No tasks scheduled for this day."));
    return;
  }

  dayTasks.forEach((task) => {
    const item = createElement("div", "daily-task");
    const title = createElement("strong", "", task.title);
    const time = createElement("small", "", task.dueTime ? formatTime(task.dueTime) : "No time set");
    item.append(title, time);
    dailyList.appendChild(item);
  });
}

function renderAll() {
  renderTasks();
  updateDashboard();
  renderCalendar();
}

function addTask(event) {
  event.preventDefault();

  const title = taskInput.value.trim();
  if (!title) return;

  const task = {
    id: createId(),
    title,
    notes: taskNotes.value.trim(),
    link: safeLink(taskLink.value.trim()),
    completed: false,
    createdAt: Date.now(),
    dueDate: dueDate.value,
    dueTime: dueTime.value,
    priority: priority.value,
    category: category.value,
    reminderEnabled: reminderEnabled.checked,
    reminderMinutes: Number(reminderMinutes.value)
  };

  tasks.unshift(task);
  saveTasks();
  taskForm.reset();
  priority.value = "medium";
  category.value = "study";
  reminderMinutes.value = "5";

  if (task.dueDate) {
    selectedDay = task.dueDate;
    weekStart = getWeekStart(parseDate(task.dueDate));
  }

  renderAll();
  taskInput.focus();
}

function toggleTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;

  task.completed = !task.completed;
  saveTasks();
  renderAll();
}

function deleteTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;

  if (!window.confirm(`Delete "${task.title}"?`)) return;

  tasks = tasks.filter((item) => item.id !== id);
  saveTasks();
  renderAll();

  if (editingTaskId === id) cancelEdit();
}

function startEdit(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;

  editingTaskId = id;
  editTaskInput.value = task.title;
  editTaskNotes.value = task.notes;
  editTaskLink.value = task.link;
  editDueDate.value = task.dueDate;
  editDueTime.value = task.dueTime;
  editPriority.value = task.priority;
  editCategory.value = task.category;
  editReminderEnabled.checked = task.reminderEnabled;
  editReminderMinutes.value = String(task.reminderMinutes);

  editSection.classList.remove("hidden");
  editSection.scrollIntoView({ behavior: "smooth", block: "start" });
  editTaskInput.focus();
}

function cancelEdit() {
  editingTaskId = null;
  editForm.reset();
  editSection.classList.add("hidden");
}

function saveEdit(event) {
  event.preventDefault();

  const task = tasks.find((item) => item.id === editingTaskId);
  if (!task) return;

  const oldReminderKey = getReminderKey(task);

  task.title = editTaskInput.value.trim();
  task.notes = editTaskNotes.value.trim();
  task.link = safeLink(editTaskLink.value.trim());
  task.dueDate = editDueDate.value;
  task.dueTime = editDueTime.value;
  task.priority = editPriority.value;
  task.category = editCategory.value;
  task.reminderEnabled = editReminderEnabled.checked;
  task.reminderMinutes = Number(editReminderMinutes.value);

  const newReminderKey = getReminderKey(task);
  if (oldReminderKey !== newReminderKey) {
    saveSentReminders(getSentReminders().filter((key) => key !== oldReminderKey));
  }

  saveTasks();
  cancelEdit();

  if (task.dueDate) {
    selectedDay = task.dueDate;
    weekStart = getWeekStart(parseDate(task.dueDate));
  }

  renderAll();
}

function setStatusFilter(status) {
  currentStatusFilter = status;
  document.querySelectorAll("[data-status]").forEach((button) => {
    button.classList.toggle("active", button.dataset.status === status);
  });
  renderTasks();
}

function setCategoryFilter(value) {
  currentCategoryFilter = value;
  document.querySelectorAll("[data-category]").forEach((button) => {
    button.classList.toggle("active", button.dataset.category === value);
  });
  renderTasks();
}

taskForm.addEventListener("submit", addTask);
editForm.addEventListener("submit", saveEdit);
$("cancelEdit").addEventListener("click", cancelEdit);

searchInput.addEventListener("input", renderTasks);
sortSelect.addEventListener("change", renderTasks);
deadlineFilter.addEventListener("change", renderTasks);

document.querySelectorAll("[data-status]").forEach((button) => {
  button.addEventListener("click", () => setStatusFilter(button.dataset.status));
});

document.querySelectorAll("[data-category]").forEach((button) => {
  button.addEventListener("click", () => setCategoryFilter(button.dataset.category));
});

$("prevWeek").addEventListener("click", () => {
  weekStart = addDays(weekStart, -7);
  selectedDay = getDateKey(weekStart);
  renderCalendar();
});

$("nextWeek").addEventListener("click", () => {
  weekStart = addDays(weekStart, 7);
  selectedDay = getDateKey(weekStart);
  renderCalendar();
});

$("thisWeek").addEventListener("click", () => {
  weekStart = getWeekStart(new Date());
  selectedDay = getTodayKey();
  renderCalendar();
});

$("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark-mode");
  const isDark = document.body.classList.contains("dark-mode");
  localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
  $("themeToggle").textContent = isDark ? "☀️ Light mode" : "🌙 Dark mode";
});

function loadTheme() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  const useDark = savedTheme === "dark";
  document.body.classList.toggle("dark-mode", useDark);
  $("themeToggle").textContent = useDark ? "☀️ Light mode" : "🌙 Dark mode";
}

loadTheme();
updateNotificationStatus();
renderAll();
checkReminders();

setInterval(checkReminders, 30000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) checkReminders();
});