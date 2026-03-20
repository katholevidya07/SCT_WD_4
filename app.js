
let tasks = [];
let undoStack = [];
let redoStack = [];
let currentTab = 'all';
let dragSrcIdx = null;
let editingId = null;
let toastTimer = null;
let lastDeleted = null;
let tempSubtasks = [];

const QUOTES = [
  '"Done is better than perfect." – Sheryl Sandberg',
  '"Focus on being productive instead of busy." – Tim Ferriss',
  '"The secret of getting ahead is getting started." – Mark Twain',
  '"One task at a time keeps chaos away."',
  '"Small progress is still progress."',
  '"Your future self will thank you for today\'s effort."',
  '"Make each day your masterpiece." – John Wooden',
];


const taskListEl      = document.getElementById('taskList');
const searchInput     = document.getElementById('searchInput');
const filterPriority  = document.getElementById('filterPriority');
const filterCat       = document.getElementById('filterCat');
const sortBy          = document.getElementById('sortBy');
const statTotal       = document.getElementById('statTotal');
const statDone        = document.getElementById('statDone');
const statPending     = document.getElementById('statPending');
const statHigh        = document.getElementById('statHigh');
const prodFill        = document.getElementById('prodFill');
const prodPct         = document.getElementById('prodPct');
const tabsEl          = document.getElementById('tabsEl');
const tabCountAll     = document.getElementById('tabCountAll');
const tabCountPending = document.getElementById('tabCountPending');
const tabCountDone    = document.getElementById('tabCountDone');
const taskCountLabel  = document.getElementById('taskCountLabel');
const toast           = document.getElementById('toast');
const toastMsg        = document.getElementById('toastMsg');
const toastUndo       = document.getElementById('toastUndo');
const modalOverlay    = document.getElementById('modalOverlay');
const modalTitle      = document.getElementById('modalTitle');
const fTitle          = document.getElementById('fTitle');
const fDesc           = document.getElementById('fDesc');
const fCat            = document.getElementById('fCat');
const fPriority       = document.getElementById('fPriority');
const fDate           = document.getElementById('fDate');
const fTime           = document.getElementById('fTime');
const fTags           = document.getElementById('fTags');
const fSubInput       = document.getElementById('fSubInput');
const fSubAdd         = document.getElementById('fSubAdd');
const fSubList        = document.getElementById('fSubList');
const quoteEl         = document.getElementById('quoteEl');


function init() {
  loadFromStorage();
  renderAll();
  showQuote();
  if (window.innerWidth > 700) quoteEl.style.display = 'block';
}

function saveToStorage() {
  localStorage.setItem('taskflow_tasks', JSON.stringify(tasks));
}

function loadFromStorage() {
  try {
    const saved = localStorage.getItem('taskflow_tasks');
    if (saved) tasks = JSON.parse(saved);
  } catch (e) {
    tasks = [];
  }
}

function renderAll() {
  updateStats();
  renderTasks();
}

function updateStats() {
  const total   = tasks.length;
  const done    = tasks.filter(t => t.completed).length;
  const pending = total - done;
  const high    = tasks.filter(t => t.priority === 'high' && !t.completed).length;

  statTotal.textContent   = total;
  statDone.textContent    = done;
  statPending.textContent = pending;
  statHigh.textContent    = high;

  const pct = total ? Math.round((done / total) * 100) : 0;
  prodFill.style.width = pct + '%';
  prodPct.textContent  = pct + '%';

  tabCountAll.textContent     = total;
  tabCountPending.textContent = pending;
  tabCountDone.textContent    = done;
}


function getFiltered() {
  let list = [...tasks];

  if (currentTab === 'pending')   list = list.filter(t => !t.completed);
  if (currentTab === 'completed') list = list.filter(t =>  t.completed);

 
  const q = searchInput.value.trim().toLowerCase();
  if (q) {
    list = list.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.desc  || '').toLowerCase().includes(q) ||
      (t.tags  || []).some(tag => tag.toLowerCase().includes(q))
    );
  }

  const pf = filterPriority.value;
  if (pf) list = list.filter(t => t.priority === pf);

  const cf = filterCat.value;
  if (cf) list = list.filter(t => t.category === cf);

  // Sort
  const s = sortBy.value;
  if (s === 'due') {
    list.sort((a, b) => (a.dueDate || '9999') < (b.dueDate || '9999') ? -1 : 1);
  } else if (s === 'priority') {
    const order = { high: 0, medium: 1, low: 2 };
    list.sort((a, b) => (order[a.priority] || 1) - (order[b.priority] || 1));
  } else if (s === 'alpha') {
    list.sort((a, b) => a.title.localeCompare(b.title));
  } else {
  
    list.sort((a, b) => b.createdAt - a.createdAt);
  }

  return list;
}

function renderTasks() {
  const list = getFiltered();
  taskCountLabel.textContent = `${list.length} task${list.length !== 1 ? 's' : ''}`;

  if (!list.length) {
    taskListEl.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-inbox"></i>
        <p>${tasks.length ? 'No tasks match your filters.' : 'No tasks yet. Add your first task!'}</p>
      </div>`;
    return;
  }

  taskListEl.innerHTML = '';
  list.forEach(task => taskListEl.appendChild(createTaskCard(task)));
}


function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = 'task-card' + (task.completed ? ' completed' : '');
  card.dataset.id       = task.id;
  card.dataset.priority = task.priority;
  card.draggable        = true;

  const isOverdue = task.dueDate && !task.completed && task.dueDate < today();

  const dueMeta = task.dueDate
    ? `<span class="task-meta-item ${isOverdue ? 'overdue' : ''}">
         <i class="fa-solid fa-calendar${isOverdue ? '-xmark' : ''}"></i>
         ${formatDate(task.dueDate)}${task.dueTime ? ' ' + task.dueTime : ''}
       </span>`
    : '';

  const subtasksDone  = (task.subtasks || []).filter(s => s.done).length;
  const subtasksTotal = (task.subtasks || []).length;
  const subProgress   = subtasksTotal ? Math.round((subtasksDone / subtasksTotal) * 100) : 0;

  const subtasksHTML = subtasksTotal
    ? `<div class="subtasks">
        ${task.subtasks.map((st, si) => `
          <div class="subtask ${st.done ? 'done-sub' : ''}">
            <div class="subtask-check ${st.done ? 'done' : ''}"
                 onclick="toggleSubtask('${task.id}', ${si})">${st.done ? '✓' : ''}</div>
            <span>${escapeHtml(st.text)}</span>
          </div>`).join('')}
        <div class="subtask-progress">
          <div class="subtask-fill" style="width:${subProgress}%"></div>
        </div>
      </div>`
    : '';

  const tagsHTML = (task.tags || []).length
    ? `<div class="task-tags">
         ${task.tags.map(t => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}
       </div>`
    : '';

  card.innerHTML = `
    <div class="drag-handle"><i class="fa-solid fa-grip-vertical"></i></div>
    <div class="task-check ${task.completed ? 'checked' : ''}" onclick="toggleTask('${task.id}')"></div>
    <div class="task-body">
      <div class="task-header">
        <div class="task-title">${escapeHtml(task.title)}</div>
      </div>
      <div class="task-badges">
        <span class="badge priority-${task.priority}">${task.priority}</span>
        <span class="badge cat cat-${task.category}">${task.category}</span>
      </div>
      ${task.desc ? `<div class="task-desc">${escapeHtml(task.desc)}</div>` : ''}
      <div class="task-meta">
        ${dueMeta}
        ${subtasksTotal
          ? `<span class="task-meta-item">
               <i class="fa-solid fa-check-double"></i>${subtasksDone}/${subtasksTotal} subtasks
             </span>`
          : ''}
      </div>
      ${subtasksHTML}
      ${tagsHTML}
    </div>
    <div class="task-actions">
      <button class="task-action edit"   onclick="openEdit('${task.id}')"   title="Edit"><i class="fa-solid fa-pen"></i></button>
      <button class="task-action delete" onclick="deleteTask('${task.id}')" title="Delete"><i class="fa-solid fa-trash"></i></button>
    </div>`;

  card.addEventListener('dragstart', () => {
    dragSrcIdx = tasks.findIndex(t => t.id === task.id);
    card.classList.add('dragging');
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));
  card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('drag-over'); });
  card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
  card.addEventListener('drop', e => {
    e.preventDefault();
    card.classList.remove('drag-over');
    const destIdx = tasks.findIndex(t => t.id === task.id);
    if (dragSrcIdx !== null && dragSrcIdx !== destIdx) {
      pushUndo();
      const [moved] = tasks.splice(dragSrcIdx, 1);
      tasks.splice(destIdx, 0, moved);
      saveToStorage();
      renderAll();
    }
  });

  return card;
}


function toggleTask(id) {
  pushUndo();
  const t = tasks.find(t => t.id === id);
  if (t) { t.completed = !t.completed; saveToStorage(); renderAll(); }
}


function toggleSubtask(taskId, subIdx) {
  pushUndo();
  const t = tasks.find(t => t.id === taskId);
  if (t && t.subtasks[subIdx]) {
    t.subtasks[subIdx].done = !t.subtasks[subIdx].done;
    saveToStorage();
    renderAll();
  }
}

function deleteTask(id) {
  pushUndo();
  const idx = tasks.findIndex(t => t.id === id);
  if (idx !== -1) {
    lastDeleted = {
      task: { ...tasks[idx], subtasks: [...(tasks[idx].subtasks || [])] },
      idx
    };
    tasks.splice(idx, 1);
    saveToStorage();
    renderAll();
    showToast('Task deleted.', true);
  }
}

function openAdd() {
  editingId    = null;
  tempSubtasks = [];
  modalTitle.textContent = 'New Task';
  fTitle.value    = '';
  fDesc.value     = '';
  fCat.value      = 'Work';
  fPriority.value = 'medium';
  fDate.value     = '';
  fTime.value     = '';
  fTags.value     = '';
  renderSubListEdit();
  modalOverlay.classList.add('open');
  setTimeout(() => fTitle.focus(), 100);
}

function openEdit(id) {
  const t = tasks.find(t => t.id === id);
  if (!t) return;
  editingId    = id;
  tempSubtasks = (t.subtasks || []).map(s => ({ ...s }));
  modalTitle.textContent = 'Edit Task';
  fTitle.value    = t.title;
  fDesc.value     = t.desc || '';
  fCat.value      = t.category || 'Work';
  fPriority.value = t.priority  || 'medium';
  fDate.value     = t.dueDate   || '';
  fTime.value     = t.dueTime   || '';
  fTags.value     = (t.tags || []).join(', ');
  renderSubListEdit();
  modalOverlay.classList.add('open');
  setTimeout(() => fTitle.focus(), 100);
}


function closeModal() {
  modalOverlay.classList.remove('open');
  editingId = null;
}


function saveTask() {
  const title = fTitle.value.trim();
  if (!title) {
    fTitle.focus();
    fTitle.style.borderColor = 'var(--high)';
    return;
  }
  fTitle.style.borderColor = '';

  const tags = fTags.value.split(',').map(t => t.trim()).filter(Boolean);
  pushUndo();

  if (editingId) {
    
    const t = tasks.find(t => t.id === editingId);
    if (t) {
      t.title    = title;
      t.desc     = fDesc.value.trim();
      t.category = fCat.value;
      t.priority = fPriority.value;
      t.dueDate  = fDate.value;
      t.dueTime  = fTime.value;
      t.tags     = tags;
      t.subtasks = [...tempSubtasks];
    }
  } else {
    
    tasks.unshift({
      id:        uid(),
      title,
      desc:      fDesc.value.trim(),
      category:  fCat.value,
      priority:  fPriority.value,
      dueDate:   fDate.value,
      dueTime:   fTime.value,
      tags,
      subtasks:  [...tempSubtasks],
      completed: false,
      createdAt: Date.now(),
    });
  }

  saveToStorage();
  renderAll();
  closeModal();
  showToast(editingId ? 'Task updated!' : 'Task added!', false);
}


function addSubtask() {
  const v = fSubInput.value.trim();
  if (!v) return;
  tempSubtasks.push({ text: v, done: false });
  fSubInput.value = '';
  renderSubListEdit();
}

function renderSubListEdit() {
  fSubList.innerHTML = tempSubtasks.map((s, i) => `
    <div class="subtask-edit-item">
      <span>${escapeHtml(s.text)}</span>
      <span class="subtask-remove" onclick="removeSubEdit(${i})">
        <i class="fa-solid fa-xmark"></i>
      </span>
    </div>`).join('');
}

function removeSubEdit(i) {
  tempSubtasks.splice(i, 1);
  renderSubListEdit();
}

function pushUndo() {
  undoStack.push(JSON.stringify(tasks));
  if (undoStack.length > 50) undoStack.shift(); 
  redoStack = [];
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(tasks));
  tasks = JSON.parse(undoStack.pop());
  saveToStorage();
  renderAll();
  showToast('Undone!', false);
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(tasks));
  tasks = JSON.parse(redoStack.pop());
  saveToStorage();
  renderAll();
  showToast('Redone!', false);
}


function showToast(msg, showUndoBtn) {
  toastMsg.textContent      = msg;
  toastUndo.style.display   = showUndoBtn ? 'inline' : 'none';
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

toastUndo.addEventListener('click', () => {
  if (lastDeleted) {
    pushUndo();
    tasks.splice(lastDeleted.idx, 0, lastDeleted.task);
    lastDeleted = null;
    saveToStorage();
    renderAll();
    toast.classList.remove('show');
    showToast('Task restored!', false);
  }
});


document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
  const a    = document.createElement('a');
  a.href     = URL.createObjectURL(blob);
  a.download = 'taskflow-export.json';
  a.click();
  showToast('Tasks exported!', false);
});

document.getElementById('importInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const imported = JSON.parse(evt.target.result);
      if (Array.isArray(imported)) {
        pushUndo();
        tasks = imported;
        saveToStorage();
        renderAll();
        showToast(`Imported ${imported.length} tasks!`, false);
      }
    } catch {
      showToast('Invalid JSON file.', false);
    }
  };
  reader.readAsText(file);
  e.target.value = ''; 
});

const themeBtn = document.getElementById('themeBtn');
let isDark = true;

themeBtn.addEventListener('click', () => {
  isDark = !isDark;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  themeBtn.querySelector('i').className = isDark ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
});

tabsEl.addEventListener('click', e => {
  const btn = e.target.closest('.tab');
  if (!btn) return;
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  currentTab = btn.dataset.status;
  renderAll();
});

[searchInput, filterPriority, filterCat, sortBy].forEach(el =>
  el.addEventListener('input', () => renderAll())
);

document.getElementById('addBtn').addEventListener('click', openAdd);
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalCancel').addEventListener('click', closeModal);
document.getElementById('modalSave').addEventListener('click', saveTask);
modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });
fSubAdd.addEventListener('click', addSubtask);
fSubInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); addSubtask(); }
});
document.getElementById('undoBtn').addEventListener('click', undo);
document.getElementById('redoBtn').addEventListener('click', redo);


document.addEventListener('keydown', e => {
  
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'n' || e.key === 'N') openAdd();
  if (e.key === '/') { e.preventDefault(); searchInput.focus(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); redo(); }
});

function showQuote() {
  quoteEl.textContent = QUOTES[Math.floor(Math.random() * QUOTES.length)];
}

function checkReminders() {
  if (!('Notification' in window)) return;
  const now      = new Date();
  const h        = now.getHours().toString().padStart(2, '0');
  const m        = now.getMinutes().toString().padStart(2, '0');
  const todayStr = today();

  tasks.forEach(t => {
    if (!t.completed && t.dueDate === todayStr && t.dueTime) {
      const [th, tm] = t.dueTime.split(':');
      if (th === h && tm === m && Notification.permission === 'granted') {
        new Notification('TaskFlow Reminder', {
          body: `⏰ "${t.title}" is due now!`,
        });
      }
    }
  });
}

document.addEventListener('click', function reqNotif() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
  document.removeEventListener('click', reqNotif);
}, { once: true });

setInterval(checkReminders, 60000);


function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function today() {
  return new Date().toISOString().split('T')[0];
}

function formatDate(d) {
  if (!d) return '';
  const [, mo, day] = d.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[parseInt(mo) - 1]} ${parseInt(day)}`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function seedIfEmpty() {
  if (tasks.length) return;
  tasks = [
    {
      id: uid(), title: 'Design new landing page',
      desc: 'Revamp homepage with updated brand colors and copy',
      category: 'Work', priority: 'high',
      dueDate: today(), dueTime: '18:00',
      tags: ['design', 'client'],
      subtasks: [
        { text: 'Wireframes',    done: true  },
        { text: 'Hi-fi mockup',  done: false },
        { text: 'Dev handoff',   done: false },
      ],
      completed: false, createdAt: Date.now() - 1000,
    },
    {
      id: uid(), title: 'Morning workout routine',
      desc: '30 min cardio + core',
      category: 'Health', priority: 'medium',
      dueDate: today(), dueTime: '07:00',
      tags: ['fitness'], subtasks: [],
      completed: true, createdAt: Date.now() - 2000,
    },
    {
      id: uid(), title: 'Read "Deep Work" — Chapter 4',
      desc: '', category: 'Study', priority: 'low',
      dueDate: '', dueTime: '',
      tags: ['reading', 'books'], subtasks: [],
      completed: false, createdAt: Date.now() - 3000,
    },
    {
      id: uid(), title: 'Pay electricity bill',
      desc: 'Due by end of month',
      category: 'Personal', priority: 'high',
      dueDate: '', dueTime: '',
      tags: [], subtasks: [],
      completed: false, createdAt: Date.now() - 4000,
    },
    {
      id: uid(), title: 'API integration for dashboard',
      desc: 'Connect REST endpoints to the analytics panel',
      category: 'Work', priority: 'medium',
      dueDate: '', dueTime: '',
      tags: ['dev', 'api'],
      subtasks: [
        { text: 'Auth flow',             done: true  },
        { text: 'GET /metrics endpoint', done: true  },
        { text: 'Error handling',        done: false },
      ],
      completed: false, createdAt: Date.now() - 5000,
    },
  ];
  saveToStorage();
}


seedIfEmpty();
init();
