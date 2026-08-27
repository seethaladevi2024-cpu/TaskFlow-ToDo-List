/* =========================================================
   TaskFlow — script.js
   Vanilla JS to-do list with:
     - localStorage-based authentication (demo only, see README)
     - per-user task storage
     - light/dark theme with system detection + persistence
   Architecture: small single-purpose functions grouped into
   sections, with one shared `state` object instead of scattered
   globals.
   ========================================================= */

(function () {
  'use strict';

  /* =========================================================
     Storage keys — centralized so nothing is hardcoded twice.
     ========================================================= */
  const USERS_KEY = 'taskflow_users';
  const CURRENT_USER_KEY = 'taskflow_current_user';
  const THEME_KEY = 'taskflow_theme';

  function getTaskStorageKey(userId) {
    return `taskflow_tasks_${userId}`;
  }

  const MONTH_NAMES = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  /* ---------- App state ---------- */
  const state = {
    currentUser: null,   // the logged-in user object, or null
    tasks: [],           // current user's tasks, newest first
    currentFilter: 'all' // 'all' | 'active' | 'completed'
  };

  /* ---------- DOM references ---------- */
  const dom = {
    // Auth screens
    authScreen: document.getElementById('authScreen'),
    loginPanel: document.getElementById('loginPanel'),
    registerPanel: document.getElementById('registerPanel'),
    forgotPanel: document.getElementById('forgotPanel'),

    loginForm: document.getElementById('loginForm'),
    loginEmail: document.getElementById('loginEmail'),
    loginPassword: document.getElementById('loginPassword'),
    loginEmailError: document.getElementById('loginEmailError'),
    loginPasswordError: document.getElementById('loginPasswordError'),
    loginFormError: document.getElementById('loginFormError'),
    loginBanner: document.getElementById('loginBanner'),

    registerForm: document.getElementById('registerForm'),
    registerName: document.getElementById('registerName'),
    registerEmail: document.getElementById('registerEmail'),
    registerPassword: document.getElementById('registerPassword'),
    registerConfirmPassword: document.getElementById('registerConfirmPassword'),
    registerNameError: document.getElementById('registerNameError'),
    registerEmailError: document.getElementById('registerEmailError'),
    registerPasswordError: document.getElementById('registerPasswordError'),
    registerConfirmPasswordError: document.getElementById('registerConfirmPasswordError'),
    registerFormError: document.getElementById('registerFormError'),
    registerBanner: document.getElementById('registerBanner'),

    showRegisterBtn: document.getElementById('showRegisterBtn'),
    showLoginFromRegisterBtn: document.getElementById('showLoginFromRegisterBtn'),
    showForgotBtn: document.getElementById('showForgotBtn'),
    backToLoginBtn: document.getElementById('backToLoginBtn'),

    // App shell
    appShell: document.getElementById('appShell'),
    taglineText: document.getElementById('taglineText'),

    form: document.getElementById('taskForm'),
    input: document.getElementById('taskInput'),
    prioritySelect: document.getElementById('prioritySelect'),
    dueDateInput: document.getElementById('dueDateInput'),
    formError: document.getElementById('formError'),

    taskList: document.getElementById('taskList'),
    emptyState: document.getElementById('emptyState'),
    emptyTitle: document.getElementById('emptyTitle'),
    emptyMessage: document.getElementById('emptyMessage'),

    filterTabs: Array.from(document.querySelectorAll('.filter-tab')),
    countAll: document.getElementById('countAll'),
    countActive: document.getElementById('countActive'),
    countCompleted: document.getElementById('countCompleted'),

    clearCompletedBtn: document.getElementById('clearCompletedBtn'),
    printBtn: document.getElementById('printBtn'),

    momentumProgress: document.getElementById('momentumProgress'),
    momentumPercent: document.getElementById('momentumPercent'),

    // Header: theme + user menu
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    userMenuTrigger: document.getElementById('userMenuTrigger'),
    userDropdown: document.getElementById('userDropdown'),
    userAvatar: document.getElementById('userAvatar'),
    userNameDisplay: document.getElementById('userNameDisplay'),
    logoutBtn: document.getElementById('logoutBtn')
  };

  const MOMENTUM_CIRCUMFERENCE = 169.6; // 2 * PI * r(27), matches CSS

  /* =========================================================
     Small shared utilities
     ========================================================= */

  function createId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function isValidEmail(value) {
    // Simple, permissive format check — good enough for client-side UX,
    // not meant to be a full RFC 5322 validator.
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function getInitials(fullName) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getFirstName(fullName) {
    return fullName.trim().split(/\s+/)[0] || fullName;
  }

  /* =========================================================
     THEME SYSTEM
     ========================================================= */

  function getSystemTheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  /**
   * Determine which theme to use on boot: a saved preference wins,
   * otherwise fall back to the system preference. The inline
   * <head> script already applied this once to avoid a flash —
   * this just brings the JS-side state in sync with it.
   */
  function loadTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (err) {
      saved = null;
    }
    return saved === 'light' || saved === 'dark' ? saved : getSystemTheme();
  }

  /**
   * Apply a theme to the document and update the toggle button's
   * icon/label/aria-pressed state to match.
   */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);

    const isDark = theme === 'dark';
    const sunIcon = dom.themeToggleBtn.querySelector('.icon-sun');
    const moonIcon = dom.themeToggleBtn.querySelector('.icon-moon');

    // Dark mode shows a sun (click to go light); light mode shows a moon.
    sunIcon.hidden = !isDark;
    moonIcon.hidden = isDark;

    const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
    dom.themeToggleBtn.setAttribute('aria-label', label);
    dom.themeToggleBtn.setAttribute('title', label);
    dom.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (err) {
      console.warn('TaskFlow: could not persist theme preference.', err);
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    saveTheme(next);
  }

  /* =========================================================
     USER ACCOUNTS (frontend-only demo authentication)
     ========================================================= */

  function loadUsers() {
    let raw;
    try {
      raw = localStorage.getItem(USERS_KEY);
    } catch (err) {
      console.warn('TaskFlow: localStorage unavailable, no accounts loaded.', err);
      return [];
    }
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((u) => u && typeof u.email === 'string' && typeof u.id === 'string');
    } catch (err) {
      console.warn('TaskFlow: corrupted user data in localStorage, resetting.', err);
      return [];
    }
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (err) {
      console.warn('TaskFlow: could not save accounts to localStorage.', err);
    }
  }

  function findUserByEmail(email) {
    const normalized = email.trim().toLowerCase();
    return loadUsers().find((u) => u.email.toLowerCase() === normalized) || null;
  }

  function findUserById(id) {
    return loadUsers().find((u) => u.id === id) || null;
  }

  /**
   * Create a new account. Returns { ok: true, user } on success or
   * { ok: false, message } when the email is already registered.
   */
  function registerUser(name, email, password) {
    if (findUserByEmail(email)) {
      return { ok: false, message: 'An account with this email already exists.' };
    }

    const user = {
      id: createId('user'),
      name: name.trim(),
      email: email.trim(),
      // NOTE: stored as plain text purely for this frontend demo.
      // See README's Security Notice — never do this in production.
      password,
      createdAt: new Date().toISOString()
    };

    const users = loadUsers();
    users.push(user);
    saveUsers(users);

    return { ok: true, user };
  }

  /**
   * Attempt to log in. Returns { ok: true, user } or
   * { ok: false, message } with a deliberately generic message so
   * we don't reveal whether the email exists.
   */
  function loginUser(email, password) {
    const user = findUserByEmail(email);
    if (!user || user.password !== password) {
      return { ok: false, message: 'Incorrect email or password.' };
    }
    return { ok: true, user };
  }

  function getCurrentUserId() {
    try {
      return localStorage.getItem(CURRENT_USER_KEY);
    } catch (err) {
      return null;
    }
  }

  function setCurrentUserId(id) {
    try {
      localStorage.setItem(CURRENT_USER_KEY, id);
    } catch (err) {
      console.warn('TaskFlow: could not persist session.', err);
    }
  }

  function clearCurrentUserId() {
    try {
      localStorage.removeItem(CURRENT_USER_KEY);
    } catch (err) {
      console.warn('TaskFlow: could not clear session.', err);
    }
  }

  function getCurrentUser() {
    const id = getCurrentUserId();
    if (!id) return null;
    return findUserById(id);
  }

  function logoutUser() {
    // Only clears the session pointer — the account and its tasks
    // (stored under taskflow_tasks_<id>) are left untouched.
    clearCurrentUserId();
    state.currentUser = null;
    state.tasks = [];
    state.currentFilter = 'all';
    showLogin();
  }

  /* =========================================================
     VIEW SWITCHING (auth screens <-> dashboard)
     ========================================================= */

  function hideAllAuthPanels() {
    dom.loginPanel.hidden = true;
    dom.registerPanel.hidden = true;
    dom.forgotPanel.hidden = true;
  }

  function resetLoginForm() {
    dom.loginForm.reset();
    clearFieldError(dom.loginEmailError);
    clearFieldError(dom.loginPasswordError);
    clearFieldError(dom.loginFormError);
    hideBanner(dom.loginBanner);
  }

  function resetRegisterForm() {
    dom.registerForm.reset();
    [
      dom.registerNameError, dom.registerEmailError,
      dom.registerPasswordError, dom.registerConfirmPasswordError,
      dom.registerFormError
    ].forEach(clearFieldError);
    hideBanner(dom.registerBanner);
  }

  function showLogin(bannerMessage) {
    // Always close the profile menu when returning to authentication.
    closeUserMenu();
    dom.authScreen.hidden = false;
    dom.appShell.hidden = true;
    hideAllAuthPanels();
    dom.loginPanel.hidden = false;

    if (bannerMessage) {
      showBanner(dom.loginBanner, bannerMessage, false);
    }
    dom.loginEmail.focus();
  }

  function showRegister() {
    // Keep the profile menu closed while authentication screens are shown.
    closeUserMenu();
    dom.authScreen.hidden = false;
    dom.appShell.hidden = true;
    hideAllAuthPanels();
    dom.registerPanel.hidden = false;
    resetRegisterForm();
    dom.registerName.focus();
  }

  function showForgotPassword() {
    // Keep the profile menu closed while authentication screens are shown.
    closeUserMenu();
    dom.authScreen.hidden = false;
    dom.appShell.hidden = true;
    hideAllAuthPanels();
    dom.forgotPanel.hidden = false;
  }

  function showDashboard(user) {
    state.currentUser = user;
    state.tasks = loadUserTasks(user.id);
    state.currentFilter = 'all';

    // Make the dashboard the only visible view and reset the profile menu.
    dom.authScreen.hidden = true;
    dom.appShell.hidden = false;
    closeUserMenu();

    // Personalize the header.
    const firstName = getFirstName(user.name);
    dom.taglineText.textContent = `Welcome back, ${firstName} 👋`;
    dom.userAvatar.textContent = getInitials(user.name);
    dom.userNameDisplay.textContent = firstName;

    // Reset filter tabs to "All" for a clean entry point each session.
    dom.filterTabs.forEach((tab) => {
      const isAll = tab.dataset.filter === 'all';
      tab.classList.toggle('is-active', isAll);
      tab.setAttribute('aria-selected', String(isAll));
    });

    renderTasks();
  }

  function showBanner(el, message, isSuccess) {
    el.textContent = message;
    el.hidden = false;
    el.classList.toggle('is-error', !isSuccess);
  }

  function hideBanner(el) {
    el.hidden = true;
    el.textContent = '';
    el.classList.remove('is-error');
  }

  /* =========================================================
     FORM VALIDATION HELPERS
     ========================================================= */

  function setFieldError(el, message) {
    el.textContent = message;
  }

  function clearFieldError(el) {
    el.textContent = '';
  }

  function handleLoginSubmit(event) {
    event.preventDefault();
    hideBanner(dom.loginBanner);
    clearFieldError(dom.loginFormError);

    const email = dom.loginEmail.value.trim();
    const password = dom.loginPassword.value;
    let valid = true;

    if (!email) {
      setFieldError(dom.loginEmailError, 'Please enter your email.');
      valid = false;
    } else if (!isValidEmail(email)) {
      setFieldError(dom.loginEmailError, 'Please enter a valid email address.');
      valid = false;
    } else {
      clearFieldError(dom.loginEmailError);
    }

    if (!password) {
      setFieldError(dom.loginPasswordError, 'Please enter your password.');
      valid = false;
    } else {
      clearFieldError(dom.loginPasswordError);
    }

    if (!valid) return;

    const result = loginUser(email, password);
    if (!result.ok) {
      setFieldError(dom.loginFormError, result.message);
      return;
    }

    setCurrentUserId(result.user.id);
    resetLoginForm();
    showDashboard(result.user);
  }

  function handleRegisterSubmit(event) {
    event.preventDefault();
    hideBanner(dom.registerBanner);
    clearFieldError(dom.registerFormError);

    const name = dom.registerName.value.trim();
    const email = dom.registerEmail.value.trim();
    const password = dom.registerPassword.value;
    const confirmPassword = dom.registerConfirmPassword.value;
    let valid = true;

    if (!name) {
      setFieldError(dom.registerNameError, 'Please enter your full name.');
      valid = false;
    } else if (name.length < 2) {
      setFieldError(dom.registerNameError, 'Name must be at least 2 characters.');
      valid = false;
    } else {
      clearFieldError(dom.registerNameError);
    }

    if (!email) {
      setFieldError(dom.registerEmailError, 'Please enter your email.');
      valid = false;
    } else if (!isValidEmail(email)) {
      setFieldError(dom.registerEmailError, 'Please enter a valid email address.');
      valid = false;
    } else {
      clearFieldError(dom.registerEmailError);
    }

    if (!password) {
      setFieldError(dom.registerPasswordError, 'Please enter a password.');
      valid = false;
    } else if (password.length < 6) {
      setFieldError(dom.registerPasswordError, 'Password must contain at least 6 characters.');
      valid = false;
    } else {
      clearFieldError(dom.registerPasswordError);
    }

    if (!confirmPassword) {
      setFieldError(dom.registerConfirmPasswordError, 'Please confirm your password.');
      valid = false;
    } else if (confirmPassword !== password) {
      setFieldError(dom.registerConfirmPasswordError, 'Passwords do not match.');
      valid = false;
    } else {
      clearFieldError(dom.registerConfirmPasswordError);
    }

    if (!valid) return;

    const result = registerUser(name, email, password);
    if (!result.ok) {
      setFieldError(dom.registerFormError, result.message);
      return;
    }

    // Smoother UX: log the new user straight in rather than bouncing
    // them back to a second form.
    setCurrentUserId(result.user.id);
    resetRegisterForm();
    showDashboard(result.user);
  }

  /**
   * Wires a show/hide eye icon button to its associated password input.
   */
  function attachPasswordToggle(button) {
    const targetId = button.dataset.target;
    const input = document.getElementById(targetId);
    const openIcon = button.querySelector('.eye-open');
    const closedIcon = button.querySelector('.eye-closed');

    button.addEventListener('click', () => {
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      openIcon.hidden = isPassword;
      closedIcon.hidden = !isPassword;
      button.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
    });
  }

  /* =========================================================
     PER-USER TASK STORAGE
     ========================================================= */

  function loadUserTasks(userId) {
    let raw;
    try {
      raw = localStorage.getItem(getTaskStorageKey(userId));
    } catch (err) {
      console.warn('TaskFlow: localStorage unavailable, starting fresh.', err);
      return [];
    }

    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      // Defensive normalization in case of partially corrupted records.
      return parsed
        .filter((t) => t && typeof t === 'object' && typeof t.title === 'string')
        .map((t) => ({
          id: typeof t.id === 'string' ? t.id : createId('task'),
          title: t.title,
          priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
          dueDate: typeof t.dueDate === 'string' && t.dueDate ? t.dueDate : '',
          completed: Boolean(t.completed),
          createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString()
        }));
    } catch (err) {
      console.warn('TaskFlow: corrupted task data in localStorage, resetting.', err);
      return [];
    }
  }

  function saveUserTasks() {
    if (!state.currentUser) return;
    try {
      localStorage.setItem(getTaskStorageKey(state.currentUser.id), JSON.stringify(state.tasks));
    } catch (err) {
      console.warn('TaskFlow: could not save tasks to localStorage.', err);
    }
  }

  /* =========================================================
     TASK OPERATIONS
     ========================================================= */

  function addTask(rawTitle, priority, dueDate) {
    const title = rawTitle.trim();

    if (!title) {
      showFormError('Please enter a task — empty tasks can\u2019t be added.');
      return false;
    }

    const task = {
      id: createId('task'),
      title,
      priority: priority || 'medium',
      dueDate: dueDate || '',
      completed: false,
      createdAt: new Date().toISOString()
    };

    // Newest tasks appear at the top.
    state.tasks.unshift(task);
    saveUserTasks();
    renderTasks();
    clearFormError();
    return true;
  }

  function toggleTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    saveUserTasks();
    renderTasks();
  }

  function deleteTask(id) {
    const cardEl = dom.taskList.querySelector(`[data-id="${CSS.escape(id)}"]`);

    const removeFromState = () => {
      state.tasks = state.tasks.filter((t) => t.id !== id);
      saveUserTasks();
      renderTasks();
    };

    if (cardEl && !prefersReducedMotion()) {
      cardEl.classList.add('is-removing');
      cardEl.addEventListener('animationend', removeFromState, { once: true });
    } else {
      removeFromState();
    }
  }

  function clearCompleted() {
    const hasCompleted = state.tasks.some((t) => t.completed);
    if (!hasCompleted) return;

    state.tasks = state.tasks.filter((t) => !t.completed);
    saveUserTasks();
    renderTasks();
  }

  /* =========================================================
     FILTERING
     ========================================================= */

  function filterTasks(tasks, filter) {
    if (filter === 'active') return tasks.filter((t) => !t.completed);
    if (filter === 'completed') return tasks.filter((t) => t.completed);
    return tasks;
  }

  /* =========================================================
     DATE HANDLING
     ========================================================= */

  function parseLocalDate(dateStr) {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  function formatDueDate(dateStr) {
    if (!dateStr) return '';
    const d = parseLocalDate(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
  }

  function isOverdue(task) {
    if (!task.dueDate || task.completed) return false;
    const due = parseLocalDate(task.dueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return due.getTime() < today.getTime();
  }

  /* =========================================================
     RENDERING
     ========================================================= */

  function buildTaskElement(task) {
    const li = document.createElement('li');
    li.className = 'task-card' + (task.completed ? ' is-completed' : '');
    li.dataset.id = task.id;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'task-checkbox';
    checkbox.checked = task.completed;
    checkbox.setAttribute('aria-label', task.completed
      ? `Mark "${task.title}" as not completed`
      : `Mark "${task.title}" as completed`);
    checkbox.addEventListener('change', () => toggleTask(task.id));

    const body = document.createElement('div');
    body.className = 'task-body';

    const title = document.createElement('span');
    title.className = 'task-title';
    title.textContent = task.title; // textContent keeps this safe from HTML injection

    const meta = document.createElement('div');
    meta.className = 'task-meta';

    const badge = document.createElement('span');
    badge.className = `badge badge-${task.priority}`;
    badge.textContent = task.priority;
    meta.appendChild(badge);

    if (task.dueDate) {
      const due = document.createElement('span');
      const overdue = isOverdue(task);
      due.className = 'due-date' + (overdue ? ' is-overdue' : '');
      due.textContent = `Due ${formatDueDate(task.dueDate)}`;
      meta.appendChild(due);

      if (overdue) {
        const tag = document.createElement('span');
        tag.className = 'overdue-tag';
        tag.textContent = 'Overdue';
        meta.appendChild(tag);
      }
    }

    body.appendChild(title);
    body.appendChild(meta);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'delete-btn';
    deleteBtn.setAttribute('aria-label', 'Delete task');
    deleteBtn.textContent = '\u00D7'; // ×
    deleteBtn.addEventListener('click', () => deleteTask(task.id));

    li.appendChild(checkbox);
    li.appendChild(body);
    li.appendChild(deleteBtn);

    return li;
  }

  function updateEmptyStateCopy(filter) {
    if (filter === 'active') {
      dom.emptyTitle.textContent = 'No active tasks';
      dom.emptyMessage.textContent = 'Everything is done — nice work!';
    } else if (filter === 'completed') {
      dom.emptyTitle.textContent = 'No completed tasks';
      dom.emptyMessage.textContent = 'Complete a task and it will show up here.';
    } else {
      dom.emptyTitle.textContent = 'No tasks yet';
      dom.emptyMessage.textContent = 'Add your first task and start getting things done!';
    }
  }

  function renderTasks() {
    const visible = filterTasks(state.tasks, state.currentFilter);

    dom.taskList.innerHTML = '';

    if (visible.length === 0) {
      dom.emptyState.hidden = false;
      updateEmptyStateCopy(state.currentFilter);
    } else {
      dom.emptyState.hidden = true;
      const fragment = document.createDocumentFragment();
      visible.forEach((task) => fragment.appendChild(buildTaskElement(task)));
      dom.taskList.appendChild(fragment);
    }

    updateCounts();
    updateMomentum();
  }

  function updateCounts() {
    const total = state.tasks.length;
    const activeCount = state.tasks.filter((t) => !t.completed).length;
    const completedCount = total - activeCount;

    dom.countAll.textContent = String(total);
    dom.countActive.textContent = String(activeCount);
    dom.countCompleted.textContent = String(completedCount);

    dom.clearCompletedBtn.disabled = completedCount === 0;
  }

  function updateMomentum() {
    const total = state.tasks.length;
    const completedCount = state.tasks.filter((t) => t.completed).length;
    const percent = total === 0 ? 0 : Math.round((completedCount / total) * 100);

    const offset = MOMENTUM_CIRCUMFERENCE - (MOMENTUM_CIRCUMFERENCE * percent) / 100;
    dom.momentumProgress.style.strokeDashoffset = String(offset);
    dom.momentumPercent.textContent = `${percent}%`;
  }

  /* =========================================================
     TASK FORM HANDLING
     ========================================================= */

  function showFormError(message) {
    dom.formError.textContent = message;
    dom.input.setAttribute('aria-invalid', 'true');
  }

  function clearFormError() {
    dom.formError.textContent = '';
    dom.input.removeAttribute('aria-invalid');
  }

  function handleTaskFormSubmit(event) {
    event.preventDefault();

    const added = addTask(
      dom.input.value,
      dom.prioritySelect.value,
      dom.dueDateInput.value
    );

    if (added) {
      dom.form.reset();
      dom.prioritySelect.value = 'medium';
      dom.input.focus();
    }
  }

  function handleFilterClick(event) {
    const btn = event.currentTarget;
    const filter = btn.dataset.filter;
    if (filter === state.currentFilter) return;

    state.currentFilter = filter;

    dom.filterTabs.forEach((tab) => {
      const isActive = tab === btn;
      tab.classList.toggle('is-active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    renderTasks();
  }

  /* =========================================================
     USER MENU (dropdown)
     ========================================================= */

  function openUserMenu() {
    dom.userDropdown.hidden = false;
    dom.userMenuTrigger.setAttribute('aria-expanded', 'true');
  }

  function closeUserMenu() {
    dom.userDropdown.hidden = true;
    dom.userMenuTrigger.setAttribute('aria-expanded', 'false');
  }

  function toggleUserMenu() {
    const isOpen = dom.userMenuTrigger.getAttribute('aria-expanded') === 'true';
    if (isOpen) {
      closeUserMenu();
    } else {
      openUserMenu();
    }
  }

  function handleDocumentClick(event) {
    if (dom.userDropdown.hidden) return;
    const withinMenu = event.target.closest('.user-menu');
    if (!withinMenu) closeUserMenu();
  }

  function handleDocumentKeydown(event) {
    if (event.key === 'Escape' && !dom.userDropdown.hidden) {
      closeUserMenu();
      dom.userMenuTrigger.focus();
    }
  }

  /* =========================================================
     WIRE UP EVENTS & BOOT
     ========================================================= */

  function init() {
    // Theme: sync JS state/icon with whatever the inline head
    // script already applied, then wire up the toggle.
    applyTheme(loadTheme());
    dom.themeToggleBtn.addEventListener('click', toggleTheme);

    // Auth form submissions.
    dom.loginForm.addEventListener('submit', handleLoginSubmit);
    dom.registerForm.addEventListener('submit', handleRegisterSubmit);

    // Auth navigation links.
    dom.showRegisterBtn.addEventListener('click', showRegister);
    dom.showLoginFromRegisterBtn.addEventListener('click', () => showLogin());
    dom.showForgotBtn.addEventListener('click', showForgotPassword);
    dom.backToLoginBtn.addEventListener('click', () => showLogin());

    // Password visibility toggles (login + register + confirm).
    document.querySelectorAll('.eye-toggle').forEach(attachPasswordToggle);

    // Clear inline field errors as the user edits.
    dom.loginEmail.addEventListener('input', () => clearFieldError(dom.loginEmailError));
    dom.loginPassword.addEventListener('input', () => clearFieldError(dom.loginPasswordError));
    dom.registerName.addEventListener('input', () => clearFieldError(dom.registerNameError));
    dom.registerEmail.addEventListener('input', () => clearFieldError(dom.registerEmailError));
    dom.registerPassword.addEventListener('input', () => clearFieldError(dom.registerPasswordError));
    dom.registerConfirmPassword.addEventListener('input', () => clearFieldError(dom.registerConfirmPasswordError));

    // Task management (unchanged behavior, now scoped per user).
    dom.form.addEventListener('submit', handleTaskFormSubmit);
    dom.input.addEventListener('input', clearFormError);
    dom.filterTabs.forEach((tab) => tab.addEventListener('click', handleFilterClick));
    dom.clearCompletedBtn.addEventListener('click', clearCompleted);
    dom.printBtn.addEventListener('click', () => window.print());

    // User menu.
    dom.userMenuTrigger.addEventListener('click', toggleUserMenu);
    dom.logoutBtn.addEventListener('click', logoutUser);
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleDocumentKeydown);

    // Restore session, if any.
    const existingUser = getCurrentUser();
    if (existingUser) {
      showDashboard(existingUser);
    } else {
      showLogin();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();