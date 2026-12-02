/* ============================================================
   个人工作台 · 本地数据与交互
   纯前端原型：localStorage 持久化，无后端依赖。
   ============================================================ */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const KEY = 'workbench.v2.data';
  const THEME_KEY = 'workbench.v2.theme';
  const DAY = 86400000;

  const STATUS = {
    todo: { label: '待办', rank: 0 },
    doing: { label: '进行中', rank: 1 },
    blocked: { label: '已阻塞', rank: 2 },
    done: { label: '已完成', rank: 3 },
    cancelled: { label: '已取消', rank: 4 },
  };
  const STATUS_ORDER = ['todo', 'doing', 'blocked', 'done', 'cancelled'];
  const PRIORITY = {
    p0: { label: 'P0', hint: '紧急' },
    p1: { label: 'P1', hint: '重要' },
    p2: { label: 'P2', hint: '普通' },
    p3: { label: 'P3', hint: '较低' },
  };
  const PRIORITY_ORDER = ['p0', 'p1', 'p2', 'p3'];
  const WEEK = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const WEEK_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const VIEW_META = {
    today: { eyebrow: 'TODAY', title: '今日' },
    calendar: { eyebrow: 'CALENDAR', title: '日历' },
    tasks: { eyebrow: 'PERSONAL DESK', title: '任务' },
    knowledge: { eyebrow: 'LIBRARY', title: '知识库' },
    ideas: { eyebrow: 'IDEAS', title: '点子' },
  };

  /* ---------- 基础工具 ---------- */

  function pad(n) { return String(n).padStart(2, '0'); }
  function uid(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function dateNum(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  function isoOf(ms) {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function addDays(iso, n) { return isoOf(dateNum(iso) + n * DAY); }
  function dayDiff(a, b) { return Math.round((dateNum(a) - dateNum(b)) / DAY); }
  function weekdayOf(iso) { return new Date(dateNum(iso)).getUTCDay(); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }
  function icon(name, cls = '') {
    return `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }
  function fmtShort(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return `${m}月${d}日`;
  }
  function fmtLong(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return `${m}月${d}日 ${WEEK[weekdayOf(iso)]}`;
  }
  function relTime(ts) {
    const diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < DAY) return `${Math.floor(diff / 3600000)} 小时前`;
    if (diff < 2 * DAY) return '昨天';
    const d = new Date(ts);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function projectName(id) {
    if (!id) return '收集箱';
    return state.projects.find((p) => p.id === id)?.name || '收集箱';
  }

  /* ---------- 种子数据 ---------- */

  function seedState() {
    const today = todayISO();
    const now = Date.now();
    const ago = (n) => now - n * DAY;
    return {
      version: 2,
      projects: [
        { id: 'p1', name: '结算清单' },
        { id: 'p2', name: '新引擎' },
        { id: 'p3', name: '路径' },
      ],
      tags: ['数据', '对账', '会议', '指标', '复盘', '验收', '文档', '结算', '纪要', '灵感', '遗留', '等财务'],
      tasks: [
        {
          id: 't1', title: '结算单数据清洗', status: 'doing', priority: 'p1',
          due: today, projectId: 'p1', tags: ['数据', '对账'],
          desc: '按 settlement_id 去重，清理空值与重复行；输出一版可对账的明细表，完成后同步给财务，并在群里留一句口径说明。',
          subtasks: [
            { id: 's1', text: '拉取 11 月原始结算数据', done: true },
            { id: 's2', text: '去重与空值处理', done: true },
            { id: 's3', text: '输出对账明细并复核', done: false },
          ],
          createdAt: ago(5), updatedAt: ago(0.08), archived: false,
        },
        {
          id: 't2', title: '对齐新引擎 Q4 指标口径', status: 'todo', priority: 'p2',
          due: addDays(today, 1), projectId: 'p2', tags: ['会议', '指标'],
          desc: '确认留存、转化、ARPU 三个口径的取数范围，和产品、数据各对一次，把结论写进指标文档。',
          subtasks: [], createdAt: ago(4), updatedAt: ago(1), archived: false,
        },
        {
          id: 't3', title: '复盘 11 月结算差异', status: 'todo', priority: 'p2',
          due: addDays(today, 2), projectId: 'p1', tags: ['复盘'],
          desc: '把差异按渠道、币种、时间三类归因，输出一页结论，周五前发出来。',
          subtasks: [], createdAt: ago(3), updatedAt: ago(1.2), archived: false,
        },
        {
          id: 't4', title: '补全路径项目验收清单', status: 'done', priority: 'p2',
          due: addDays(today, -3), projectId: 'p3', tags: ['验收'],
          desc: '把验收项、负责人、证据链接补齐，周会前发出。',
          subtasks: [], createdAt: ago(8), updatedAt: ago(2), archived: false,
        },
        {
          id: 't5', title: '补充结算字段映射文档', status: 'todo', priority: 'p1',
          due: addDays(today, 3), projectId: 'p1', tags: ['文档', '结算'],
          desc: '把新旧字段的映射关系写进文档，标出仍未确认的字段，避免导出时反复确认。',
          subtasks: [], createdAt: ago(2), updatedAt: ago(0.5), archived: false,
        },
        {
          id: 't6', title: '路径项目周会', status: 'todo', priority: 'p2',
          due: addDays(today, 4), projectId: 'p3', tags: ['会议'],
          desc: '过一遍延期项和下周计划，确认验收清单的负责人。',
          subtasks: [], createdAt: ago(2), updatedAt: ago(0.6), archived: false,
        },
        {
          id: 't7', title: '补 Q4 指标看板说明', status: 'todo', priority: 'p1',
          due: addDays(today, 3), projectId: 'p2', tags: ['指标', '文档'],
          desc: '每个指标写清口径、数据源和负责人，放到看板右侧，减少口头解释。',
          subtasks: [], createdAt: ago(2), updatedAt: ago(0.9), archived: false,
        },
        {
          id: 't8', title: '导出 11 月对账包', status: 'todo', priority: 'p2',
          due: addDays(today, 5), projectId: 'p1', tags: ['对账'],
          desc: '包含明细、汇总和差异说明，命名按财务约定，导出后抽查两行。',
          subtasks: [], createdAt: ago(1), updatedAt: ago(0.4), archived: false,
        },
        {
          id: 't9', title: '整理本周会议纪要', status: 'todo', priority: 'p3',
          due: null, projectId: null, tags: ['纪要'],
          desc: '按决策、待办、风险三段整理，待办直接进任务，不留在文档里。',
          subtasks: [], createdAt: ago(1), updatedAt: ago(0.3), archived: false,
        },
        {
          id: 't10', title: '整理产品灵感收件箱', status: 'todo', priority: 'p3',
          due: null, projectId: null, tags: ['灵感'],
          desc: '把散落的点子归并成 3 个主题，能落地的转任务，其余归档。',
          subtasks: [], createdAt: ago(3), updatedAt: ago(2.2), archived: false,
        },
        {
          id: 't11', title: '路径遗留问题归零', status: 'todo', priority: 'p2',
          due: addDays(today, 7), projectId: 'p3', tags: ['遗留'],
          desc: '逐条确认负责人和关闭时间，不能关闭的写明原因和下一步。',
          subtasks: [], createdAt: ago(6), updatedAt: ago(1.5), archived: false,
        },
        {
          id: 't12', title: '等财务确认结算单导出格式', status: 'blocked', priority: 'p0',
          due: addDays(today, -2), projectId: 'p1', tags: ['等财务', '结算'],
          desc: '确认列顺序、金额精度和空值处理，再批量导出。等财务回复。',
          subtasks: [], createdAt: ago(4), updatedAt: ago(0.2), archived: false,
        },
        {
          id: 't13', title: '旧版任务整理', status: 'cancelled', priority: 'p3',
          due: null, projectId: null, tags: [],
          desc: '已被新看板取代，保留作记录。',
          subtasks: [], createdAt: ago(12), updatedAt: ago(7), archived: false,
        },
      ],
      notes: [
        {
          id: 'n1', title: '结算单导出的三个坑',
          body: '1. 金额精度：先按分转字符串，再格式化，避免浮点误差。\n2. 空值：财务要求空值留空，不要写 0。\n3. 列顺序：以财务模板为准，不要按数据库字段顺序导出。',
          createdAt: ago(9), updatedAt: ago(2),
        },
        {
          id: 'n2', title: '周会纪要的有效结构',
          body: '决策、待办、风险三段足够。待办必须有负责人和截止日，否则下一周还会再讨论一次。',
          createdAt: ago(16), updatedAt: ago(6),
        },
        {
          id: 'n3', title: '为什么我不再给任务设三级分类',
          body: '分类在录入时增加决策成本，在浏览时又很少真的用来筛选。标签更轻，允许一个任务同时属于多个语义。',
          createdAt: ago(21), updatedAt: ago(11),
        },
      ],
      ideas: [
        { id: 'i1', text: '把每日计划做成时间块，而不是一串清单', createdAt: ago(6), taskId: null },
        { id: 'i2', text: '任务结束后自动生成复盘草稿，只留三个问题', createdAt: ago(4), taskId: null },
        { id: 'i3', text: '知识库按项目自动收拢，减少手动归档', createdAt: ago(2), taskId: null },
      ],
    };
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!Array.isArray(raw.tasks) || !Array.isArray(raw.projects)) return null;
    const tasks = raw.tasks.filter((t) => t && t.id && typeof t.title === 'string').map((t) => ({
      id: t.id,
      title: t.title,
      status: STATUS[t.status] ? t.status : 'todo',
      priority: PRIORITY[t.priority] ? t.priority : 'p2',
      due: typeof t.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? t.due : null,
      projectId: t.projectId || null,
      tags: Array.isArray(t.tags) ? t.tags.filter((x) => typeof x === 'string') : [],
      desc: typeof t.desc === 'string' ? t.desc : '',
      subtasks: Array.isArray(t.subtasks) ? t.subtasks.filter((s) => s && s.id).map((s) => ({
        id: s.id, text: String(s.text || ''), done: !!s.done,
      })) : [],
      createdAt: Number(t.createdAt) || Date.now(),
      updatedAt: Number(t.updatedAt) || Date.now(),
      archived: !!t.archived,
    }));
    const projects = raw.projects.filter((p) => p && p.id && p.name).map((p) => ({ id: p.id, name: String(p.name) }));
    const notes = Array.isArray(raw.notes) ? raw.notes.filter((n) => n && n.id).map((n) => ({
      id: n.id, title: String(n.title || '未命名笔记'), body: String(n.body || ''),
      createdAt: Number(n.createdAt) || Date.now(), updatedAt: Number(n.updatedAt) || Date.now(),
    })) : [];
    const ideas = Array.isArray(raw.ideas) ? raw.ideas.filter((i) => i && i.id).map((i) => ({
      id: i.id, text: String(i.text || ''), createdAt: Number(i.createdAt) || Date.now(),
      taskId: i.taskId || null,
    })) : [];
    const tags = Array.isArray(raw.tags) ? raw.tags.filter((x) => typeof x === 'string') : [];
    tasks.forEach((t) => t.tags.forEach((tag) => { if (!tags.includes(tag)) tags.push(tag); }));
    return { version: 2, tasks, projects, notes, ideas, tags };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const data = normalizeData(JSON.parse(raw));
        if (data) return data;
      }
    } catch (err) {
      console.warn('读取本地数据失败，使用初始数据', err);
    }
    return seedState();
  }

  const state = loadState();
  const ui = {
    view: 'tasks',
    status: 'all',
    project: 'all',
    query: '',
    sort: 'due',
    dir: 1,
    archived: false,
    selectedTaskId: null,
    selectedNoteId: null,
    selectedIdeaId: null,
    calMonth: todayISO().slice(0, 7),
    tagOpen: false,
    subAdding: false,
    subEditId: null,
    descEditing: false,
    editingTaskId: null,
    detailOpen: false,
    focusSel: null,
    theme: localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light',
  };
  document.documentElement.dataset.theme = ui.theme;

  let toastTimer = null;
  let noteSaveTimer = null;
  let promptSubmit = null;
  let confirmAction = null;

  /* ---------- 数据操作 ---------- */

  let allowSave = true;

  function save() {
    if (!allowSave) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({
        version: 2, tasks: state.tasks, projects: state.projects,
        notes: state.notes, ideas: state.ideas, tags: state.tags,
      }));
    } catch (err) {
      console.warn('保存失败', err);
      toast('保存失败：浏览器存储不可用');
    }
  }

  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }

  function currentTask() {
    return state.tasks.find((t) => t.id === ui.selectedTaskId) || null;
  }
  function currentNote() {
    return state.notes.find((n) => n.id === ui.selectedNoteId) || null;
  }
  function currentIdea() {
    return state.ideas.find((i) => i.id === ui.selectedIdeaId) || null;
  }
  function countTag(tag) {
    return state.tasks.reduce((sum, t) => sum + (t.tags.includes(tag) ? 1 : 0), 0);
  }
  function addTagLibrary(tag) {
    if (tag && !state.tags.includes(tag)) state.tags.push(tag);
  }
  function parseTags(value) {
    return [...new Set(String(value || '')
      .split(/[,，、;；]/)
      .map((s) => s.trim().replace(/^#+/, '').slice(0, 20))
      .filter(Boolean))].slice(0, 8);
  }

  /* ---------- 筛选与分组 ---------- */

  function nonArchived() { return state.tasks.filter((t) => !t.archived); }

  function projectScoped(tasks) {
    if (ui.project === 'all') return tasks;
    if (ui.project === 'inbox') return tasks.filter((t) => !t.projectId);
    return tasks.filter((t) => t.projectId === ui.project);
  }

  function queryScoped(tasks) {
    const q = ui.query.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => (
      t.title.toLowerCase().includes(q)
      || t.desc.toLowerCase().includes(q)
      || t.tags.some((tag) => tag.toLowerCase().includes(q))
    ));
  }

  function statusBase() {
    let tasks = nonArchived();
    if (ui.view === 'today') tasks = tasks.filter((t) => t.due && dayDiff(t.due, todayISO()) <= 0);
    return queryScoped(projectScoped(tasks));
  }

  function getVisibleTasks() {
    if (ui.archived) {
      return state.tasks.filter((t) => t.archived).sort((a, b) => b.updatedAt - a.updatedAt);
    }
    let tasks = statusBase();
    if (ui.status !== 'all') tasks = tasks.filter((t) => t.status === ui.status);
    return tasks;
  }

  function ensureTaskSelection() {
    const list = getVisibleTasks();
    if (!ui.selectedTaskId || !list.some((t) => t.id === ui.selectedTaskId)) {
      ui.selectedTaskId = list[0]?.id || null;
    }
  }

  function ensureNoteSelection() {
    if (!ui.selectedNoteId || !state.notes.some((n) => n.id === ui.selectedNoteId)) {
      ui.selectedNoteId = state.notes[0]?.id || null;
    }
  }
  function ensureIdeaSelection() {
    if (!ui.selectedIdeaId || !state.ideas.some((i) => i.id === ui.selectedIdeaId)) {
      ui.selectedIdeaId = state.ideas[0]?.id || null;
    }
  }

  function cmpTasks(a, b) {
    const pa = PRIORITY_ORDER.indexOf(a.priority);
    const pb = PRIORITY_ORDER.indexOf(b.priority);
    const dueA = a.due ? dayDiff(a.due, todayISO()) : 99999;
    const dueB = b.due ? dayDiff(b.due, todayISO()) : 99999;
    let result;
    if (ui.sort === 'priority') {
      result = pa - pb || dueA - dueB;
    } else {
      result = dueA - dueB || pa - pb;
    }
    return result * ui.dir;
  }

  function groupOf(task) {
    if (task.status === 'done') return 'done';
    if (task.status === 'cancelled') return 'cancelled';
    if (!task.due) return 'none';
    const diff = dayDiff(task.due, todayISO());
    if (diff < 0) return 'overdue';
    if (diff === 0) return 'today';
    if (diff <= 7) return 'week';
    return 'later';
  }
  const GROUPS = [
    { key: 'overdue', label: '已逾期' },
    { key: 'today', label: '今天' },
    { key: 'week', label: '本周' },
    { key: 'later', label: '稍后' },
    { key: 'none', label: '无截止' },
    { key: 'done', label: '已完成' },
    { key: 'cancelled', label: '已取消' },
  ];

  function dueMeta(task) {
    if (!task.due) return { text: '无截止', cls: 'none' };
    const diff = dayDiff(task.due, todayISO());
    const done = task.status === 'done' || task.status === 'cancelled';
    if (done) return { text: fmtShort(task.due), cls: 'muted' };
    if (diff < 0) return { text: `逾期 ${-diff} 天`, cls: 'over' };
    if (diff === 0) return { text: '今天', cls: 'today' };
    if (diff === 1) return { text: '明天', cls: 'soon' };
    if (diff < 7) return { text: WEEK_SHORT[weekdayOf(task.due)], cls: 'soon' };
    return { text: fmtShort(task.due), cls: 'muted' };
  }
  function dueLabel(task) {
    if (!task.due) return '无截止';
    const diff = dayDiff(task.due, todayISO());
    if (task.status !== 'done' && task.status !== 'cancelled') {
      if (diff < 0) return `逾期 ${-diff} 天`;
      if (diff === 0) return '今天';
      if (diff === 1) return '明天';
    }
    return fmtShort(task.due);
  }

  function projectCount(id) {
    const list = nonArchived();
    if (id === 'all') return list.length;
    if (id === 'inbox') return list.filter((t) => !t.projectId).length;
    return list.filter((t) => t.projectId === id).length;
  }

  function statsInfo() {
    let list = nonArchived();
    if (ui.project !== 'all') list = projectScoped(list);
    if (ui.view === 'today') list = list.filter((t) => t.due && dayDiff(t.due, todayISO()) <= 0);
    const overdue = list.filter((t) => t.due
      && dayDiff(t.due, todayISO()) < 0
      && t.status !== 'done' && t.status !== 'cancelled').length;
    return { total: list.length, overdue };
  }

  /* ============================================================
     渲染
     ============================================================ */

  function render() {
    ensureTaskSelection();
    ensureNoteSelection();
    ensureIdeaSelection();

    const oldView = $('#view');
    const oldDetail = $('.detail');
    const viewTop = oldView ? oldView.scrollTop : 0;
    const detailTop = oldDetail ? oldDetail.scrollTop : 0;

    const app = $('#app');
    app.innerHTML = railHTML() + `<main class="main">${mainHTML()}</main>` + detailHTML();

    const newView = $('#view');
    if (newView) newView.scrollTop = viewTop;
    const newDetail = $('.detail');
    if (newDetail) newDetail.scrollTop = detailTop;

    bindDynamic();
    updateDrawer();
    applyFocus();
  }

  function applyFocus() {
    if (!ui.focusSel) return;
    const sel = ui.focusSel;
    ui.focusSel = null;
    const el = $(sel);
    if (!el) return;
    el.focus();
    if (typeof el.setSelectionRange === 'function' && typeof el.value === 'string') {
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  function updateDrawer() {
    const mobile = window.matchMedia('(max-width: 900px)').matches;
    const hasDetail = (ui.view === 'knowledge' && !!currentNote())
      || (ui.view === 'ideas' && !!currentIdea())
      || (['tasks', 'today', 'calendar'].includes(ui.view) && !!currentTask());
    const open = mobile && ui.detailOpen && hasDetail;
    $('#app').classList.toggle('show-detail', open);
    const scrim = $('#drawerScrim');
    if (scrim) scrim.hidden = !open;
    const close = $('.detail-close');
    if (close) close.hidden = !open;
  }

  function railHTML() {
    const navItems = [
      { id: 'today', label: '今日', icon: 'sun' },
      { id: 'calendar', label: '日历', icon: 'calendar' },
      { id: 'tasks', label: '任务', icon: 'list' },
      { id: 'knowledge', label: '知识库', icon: 'book' },
      { id: 'ideas', label: '点子', icon: 'bulb' },
    ];
    const activeProject = ['tasks', 'today'].includes(ui.view);
    return `
      <aside class="rail">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></div>
          <div>
            <div class="brand-name">工作台</div>
            <div class="brand-sub">PERSONAL DESK</div>
          </div>
        </div>

        <nav class="nav" aria-label="主导航">
          ${navItems.map((item) => `
            <button class="nav-item ${ui.view === item.id ? 'active' : ''}" data-act="view" data-id="${item.id}" title="${item.label}">
              ${icon(item.icon)}<span>${item.label}</span>
            </button>`).join('')}
        </nav>

        <div class="rail-projects">
          <div class="rail-label">
            <span>项目</span>
            <span class="rail-tools">
              <button class="icon-btn" data-act="project:new" title="新建项目">${icon('plus')}</button>
            </span>
          </div>
          <div class="projects">
            <div class="project-row">
              <button class="project ${activeProject && ui.project === 'all' ? 'active' : ''}" data-act="project:select" data-id="all" title="全部项目">
                ${icon('inbox')}<span class="p-name">全部项目</span><span class="p-count">${projectCount('all')}</span>
              </button>
            </div>
            <div class="project-row">
              <button class="project ${activeProject && ui.project === 'inbox' ? 'active' : ''}" data-act="project:select" data-id="inbox" title="收集箱">
                ${icon('inbox')}<span class="p-name">收集箱</span><span class="p-count">${projectCount('inbox')}</span>
              </button>
            </div>
            ${state.projects.map((p) => `
              <div class="project-row">
                <button class="project ${activeProject && ui.project === p.id ? 'active' : ''}" data-act="project:select" data-id="${p.id}" title="${esc(p.name)}">
                  ${icon('folder')}<span class="p-name">${esc(p.name)}</span><span class="p-count">${projectCount(p.id)}</span>
                </button>
                <button class="project-more" data-act="project:menu" data-id="${p.id}" title="项目设置">${icon('more')}</button>
              </div>`).join('')}
          </div>
          <button class="rail-newtask" data-act="task:new" title="新建任务">
            ${icon('plus')}<span>新建任务</span>
          </button>
        </div>

        <div class="rail-foot">
          <button class="nav-item ${$('#settingsOverlay') && !$('#settingsOverlay').hidden ? 'active' : ''}" data-act="settings:open" title="设置">
            ${icon('settings')}<span>设置</span>
          </button>
          <div class="theme-row">
            <span>深色模式</span>
            <button class="switch" id="themeSwitch" role="switch" aria-label="深色模式"
              aria-checked="${ui.theme === 'dark'}" data-act="theme:toggle"></button>
          </div>
        </div>
      </aside>`;
  }

  function mainHTML() {
    if (ui.view === 'calendar') {
      return pageHeadHTML() + calBarHTML() + `<div class="view" id="view">${calHTML()}</div>`;
    }
    if (ui.view === 'knowledge') {
      return pageHeadHTML() + knowledgeBarHTML() + `<div class="view" id="view">${notesHTML()}</div>`;
    }
    if (ui.view === 'ideas') {
      return pageHeadHTML() + ideaComposeHTML() + `<div class="view" id="view">${ideasHTML()}</div>`;
    }
    return pageHeadHTML()
      + (ui.archived ? archiveBarHTML() : tabsHTML())
      + toolbarHTML()
      + listMetaHTML()
      + `<div class="view" id="view">${listHTML()}</div>`;
  }

  function pageHeadHTML() {
    const meta = VIEW_META[ui.view];
    const stats = statsInfo();
    let sub = '';
    if (ui.view === 'tasks' || ui.view === 'today') {
      sub = `${fmtLong(todayISO())} · ${stats.total} 项任务${stats.overdue ? ` · ${stats.overdue} 项逾期` : ''}`;
    } else if (ui.view === 'calendar') {
      const [y, m] = ui.calMonth.split('-').map(Number);
      const monthTasks = nonArchived().filter((t) => t.due && t.due.startsWith(ui.calMonth)).length;
      sub = `${y} 年 ${m} 月 · ${monthTasks} 项任务排期`;
    } else if (ui.view === 'knowledge') {
      sub = `${state.notes.length} 条笔记 · 本地自动保存`;
    } else if (ui.view === 'ideas') {
      sub = `${state.ideas.length} 个点子 · ${state.ideas.filter((i) => i.taskId).length} 个已落地`;
    }

    let actions = '';
    if (ui.view === 'tasks' || ui.view === 'today') {
      actions = `
        <button class="btn-quiet" data-act="quick:open">${icon('pen')}快速录入<kbd>⌘K</kbd></button>
        <button class="btn-solid" data-act="task:new">${icon('plus')}新建</button>`;
    } else if (ui.view === 'knowledge') {
      actions = `<button class="btn-solid" data-act="note:new">${icon('plus')}新建笔记</button>`;
    } else if (ui.view === 'ideas') {
      actions = `<button class="btn-quiet" data-act="idea:focus">${icon('pen')}记录点子</button>`;
    }

    return `
      <header class="page-head">
        <div>
          <div class="eyebrow">${meta.eyebrow}</div>
          <h1>${meta.title}</h1>
          <p class="stats">${sub}</p>
        </div>
        ${actions ? `<div class="head-actions">${actions}</div>` : ''}
      </header>`;
  }

  function tabsHTML() {
    const base = statusBase();
    const counts = { all: base.length };
    STATUS_ORDER.forEach((s) => { counts[s] = base.filter((t) => t.status === s).length; });
    const items = [{ key: 'all', label: '全部' }, ...STATUS_ORDER.map((s) => ({ key: s, label: STATUS[s].label }))];
    return `<div class="tabs" id="tabsWrap" role="tablist">
      ${items.map((item) => `
        <button class="tab ${ui.status === item.key ? 'active' : ''}" role="tab" aria-selected="${ui.status === item.key}"
          data-act="status" data-id="${item.key}">${item.label}<span class="num">${counts[item.key]}</span></button>`).join('')}
    </div>`;
  }

  function archiveBarHTML() {
    const total = state.tasks.filter((t) => t.archived).length;
    return `<div class="module-bar">
      <span class="module-hint">已归档 · ${total} 项</span>
      <button class="btn-text" data-act="archive:toggle">返回任务</button>
    </div>`;
  }

  function toolbarHTML() {
    if (ui.archived) return '';
    return `<div class="toolbar">
      <button class="project-switch" data-act="menu:project" title="切换项目">
        ${icon('folder')}<span>${ui.project === 'all' ? '全部项目' : ui.project === 'inbox' ? '收集箱' : esc(projectName(ui.project))}</span>
        ${icon('chevron-down', 'chev')}
      </button>
      <div class="search">
        ${icon('search')}
        <input id="searchInput" value="${esc(ui.query)}" placeholder="搜索任务或标签" autocomplete="off" spellcheck="false" aria-label="搜索任务或标签">
        <button class="search-clear" id="searchClear" data-act="search:clear" title="清除搜索" ${ui.query ? '' : 'hidden'}>${icon('x')}</button>
      </div>
    </div>`;
  }

  function listMetaHTML() {
    if (ui.archived) return '';
    const visible = getVisibleTasks();
    const filtered = ui.query || ui.status !== 'all' || ui.project !== 'all';
    return `<div class="list-meta">
      <button class="sort-btn" data-act="sort:menu">${ui.sort === 'due' ? '截止时间' : '优先级'}${icon('chevron-down')}</button>
      <button class="sort-btn" data-act="sort:dir" title="${ui.dir === 1 ? '升序' : '降序'}">${icon(ui.dir === 1 ? 'arrow-up' : 'arrow-down')}</button>
      <span id="countLabel">共 ${visible.length} 条</span>
      <div class="list-meta-right">
        ${filtered ? `<button class="btn-text" data-act="filters:clear">清空筛选</button>` : ''}
        <button class="btn-text" data-act="archive:toggle">查看归档</button>
      </div>
    </div>`;
  }

  function listHTML() {
    const tasks = getVisibleTasks();
    if (!tasks.length) return emptyListHTML();

    if (ui.archived) {
      return tasks.map((t) => taskRowHTML(t)).join('');
    }

    const buckets = new Map(GROUPS.map((g) => [g.key, []]));
    tasks.forEach((t) => { buckets.get(groupOf(t)).push(t); });
    let html = '';
    GROUPS.forEach((group) => {
      const items = buckets.get(group.key);
      if (!items.length) return;
      items.sort(cmpTasks);
      const over = group.key === 'overdue';
      html += `<div class="group-head ${over ? 'over' : ''}">${group.label}<span class="num">${items.length}</span></div>`;
      html += items.map((t) => taskRowHTML(t)).join('');
    });
    return html;
  }

  function emptyListHTML() {
    const filtered = ui.query || ui.status !== 'all' || ui.project !== 'all';
    if (ui.archived) {
      return `<div class="empty">${icon('archive')}<p>没有归档任务</p><span>归档的任务会出现在这里</span></div>`;
    }
    return `<div class="empty">
      ${icon('circle')}
      <p>${filtered ? '没有符合条件的任务' : '还没有任务'}</p>
      <span>${filtered ? '换个状态或关键词试试' : '按 ⌘K 快速录入第一条'}</span>
      ${filtered ? `<button class="btn-text" data-act="filters:clear">清除筛选</button>` : ''}
    </div>`;
  }

  function taskRowHTML(task) {
    const due = dueMeta(task);
    const selected = task.id === ui.selectedTaskId ? 'selected' : '';
    const isDone = task.status === 'done' ? 'is-done' : '';
    const isCancel = task.status === 'cancelled' ? 'is-cancel' : '';
    const tags = task.tags.slice(0, 2);
    const extra = task.tags.length > 2 ? `+${task.tags.length - 2}` : '';
    return `<div class="task-row ${selected} ${isDone} ${isCancel}" data-act="task:select" data-id="${task.id}" role="button" tabindex="0">
      <button class="status-ic ${task.status}" data-act="task:toggle" data-id="${task.id}" title="${task.status === 'done' ? '标记为待办' : '标记为已完成'}" aria-label="切换完成状态">
        ${statusIcon(task.status)}
      </button>
      <div class="row-body">
        <span class="row-title">${esc(task.title)}</span>
        ${tags.length ? `<span class="row-tags">${tags.map((tag) => `<span>${esc(tag)}</span>`).join('')}${extra ? `<span>${extra}</span>` : ''}</span>` : ''}
      </div>
      <span class="row-due ${due.cls}">${due.text}</span>
      <span class="prio-bar ${task.priority}" title="${PRIORITY[task.priority].label} · ${PRIORITY[task.priority].hint}"></span>
    </div>`;
  }

  function statusIcon(status) {
    const map = {
      todo: 'circle', doing: 'clock', blocked: 'ban', done: 'check-circle', cancelled: 'x-circle',
    };
    return icon(map[status] || 'circle');
  }

  function detailHTML() {
    if (ui.view === 'knowledge') return noteDetailHTML();
    if (ui.view === 'ideas') return ideaDetailHTML();
    return taskDetailHTML();
  }

  function detailWrap(inner) {
    return `<aside class="detail" aria-label="详情">
      ${inner}
    </aside>`;
  }

  function taskDetailHTML() {
    const task = currentTask();
    if (!task) {
      return detailWrap(`
        <div class="detail-head">
          <span class="detail-eyebrow">任务详情</span>
          <button class="detail-close" data-act="detail:close" title="关闭">${icon('x')}</button>
        </div>
        <div class="detail-empty">
          ${icon('list')}
          <p>选择一个任务</p>
          <span>详情、标签与子任务会显示在这里</span>
        </div>`);
    }

    const due = dueLabel(task);
    const doneCount = task.subtasks.filter((s) => s.done).length;
    const tagCount = task.tags.length;
    const archived = task.archived;

    return detailWrap(`
      <div class="detail-head">
        <span class="detail-eyebrow">${esc(projectName(task.projectId))} / 任务</span>
        <div class="detail-actions">
          <button class="icon-btn" data-act="task:edit" title="编辑任务">${icon('pen')}</button>
          <button class="icon-btn" data-act="menu:task" title="更多操作">${icon('more')}</button>
          <button class="detail-close" data-act="detail:close" title="关闭">${icon('x')}</button>
        </div>
      </div>

      <h2>${esc(task.title)}</h2>

      <div class="meta">
        <button class="meta-btn" data-act="menu:status">
          <span class="dot ${task.status}"></span>${STATUS[task.status].label}
        </button>
        <span class="meta-sep"></span>
        <button class="meta-btn" data-act="menu:due">
          ${icon('calendar')}${due}
        </button>
        <span class="meta-sep"></span>
        <button class="meta-btn prio ${task.priority}" data-act="menu:priority" title="修改优先级">${PRIORITY[task.priority].label}</button>
        <span class="meta-sep"></span>
        <button class="meta-btn" data-act="menu:project">
          ${icon('folder')}${esc(projectName(task.projectId))}
        </button>
      </div>

      <div class="rule"></div>

      <section class="d-section">
        <div class="d-label">标签<span class="num">${tagCount}</span></div>
        <div class="tags tag-wrap">
          ${task.tags.map((tag) => `
            <span class="chip">${esc(tag)}
              <button class="x" data-act="tag:remove" data-id="${esc(tag)}" title="移除标签">${icon('x')}</button>
            </span>`).join('')}
          <button class="chip-add" data-act="tag:open" title="添加标签">${icon('plus')}</button>
          ${ui.tagOpen ? tagPopHTML(task) : ''}
        </div>
      </section>

      <section class="d-section">
        <div class="d-label">描述
          ${ui.descEditing ? '' : `<button class="section-action" data-act="desc:edit">编辑</button>`}
        </div>
        ${ui.descEditing
          ? `<textarea class="desc-edit-area" id="descInput" placeholder="补充背景、验收标准或链接…">${esc(task.desc)}</textarea>`
          : `<p class="desc desc-edit ${task.desc ? '' : 'empty-desc'}" data-act="desc:edit">${task.desc ? esc(task.desc) : '暂无描述，点击添加'}</p>`}
      </section>

      <section class="d-section">
        <div class="d-label">子任务<span class="num">${doneCount}/${task.subtasks.length}</span></div>
        ${task.subtasks.map((sub) => {
          if (ui.subEditId === sub.id) {
            return `<div class="subtask">
              <button class="st-toggle" data-act="sub:toggle" data-id="${sub.id}">${sub.done ? icon('check-circle') : icon('circle')}</button>
              <input data-sub-input="${sub.id}" value="${esc(sub.text)}" aria-label="编辑子任务">
            </div>`;
          }
          return `<div class="subtask ${sub.done ? 'done' : ''}">
            <button class="st-toggle" data-act="sub:toggle" data-id="${sub.id}" title="${sub.done ? '标记未完成' : '标记完成'}">
              ${sub.done ? icon('check-circle') : icon('circle')}
            </button>
            <button class="st-txt" data-act="sub:edit" data-id="${sub.id}" title="编辑子任务">${esc(sub.text)}</button>
            <span class="sub-actions">
              <button data-act="sub:edit" data-id="${sub.id}" title="编辑">${icon('pen')}</button>
              <button class="danger" data-act="sub:delete" data-id="${sub.id}" title="删除">${icon('trash')}</button>
            </span>
          </div>`;
        }).join('')}
        ${ui.subAdding
          ? `<div class="sub-add-row">
              <input id="subAddInput" placeholder="子任务内容，回车添加" aria-label="新增子任务">
              <button class="btn-text" data-act="sub:add-save">添加</button>
              <button class="btn-text" data-act="sub:add-cancel">取消</button>
            </div>`
          : `<button class="sub-add" data-act="sub:add">${icon('plus')}添加子任务</button>`}
      </section>

      <div class="detail-foot">
        <span>创建于 ${fmtShort(isoOf(task.createdAt))} · 更新于 ${relTime(task.updatedAt)}</span>
        <span class="foot-actions">
          ${archived
            ? `<button data-act="task:restore">恢复</button>`
            : `<button data-act="task:archive">归档</button>`}
          <button class="danger" data-act="task:delete">删除</button>
        </span>
      </div>`);
  }

  function tagPopHTML(task) {
    const used = new Set(task.tags);
    const items = state.tags
      .filter((tag) => !used.has(tag))
      .map((tag) => ({ tag, count: countTag(tag) }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh'))
      .slice(0, 6);
    return `<div class="tag-pop" id="tagPop">
      <div class="pop-label">已有标签</div>
      ${items.length
        ? items.map((item) => `<button class="pop-item" data-act="tag:pick" data-id="${esc(item.tag)}">
            <span>${esc(item.tag)}</span><span class="n">${item.count}</span>
          </button>`).join('')
        : '<div class="pop-empty">还没有历史标签，输入一个试试</div>'}
      <div class="pop-label" style="padding-top:8px">新标签</div>
      <input class="tag-input" id="tagInput" placeholder="输入新标签，回车添加" autocomplete="off" aria-label="新标签">
    </div>`;
  }

  function noteDetailHTML() {
    const note = currentNote();
    if (!note) {
      return detailWrap(`
        <div class="detail-head">
          <span class="detail-eyebrow">笔记</span>
          <button class="detail-close" data-act="detail:close">${icon('x')}</button>
        </div>
        <div class="detail-empty">${icon('book')}<p>还没有笔记</p><span>新建一条，沉淀可复用的经验</span></div>`);
    }
    return detailWrap(`
      <div class="detail-head">
        <span class="detail-eyebrow">笔记 · ${relTime(note.updatedAt)}</span>
        <div class="detail-actions">
          <button class="icon-btn" data-act="note:delete" title="删除笔记">${icon('trash')}</button>
          <button class="detail-close" data-act="detail:close" title="关闭">${icon('x')}</button>
        </div>
      </div>
      <div class="note-editor">
        <input class="note-title-input" id="noteTitle" value="${esc(note.title)}" placeholder="笔记标题" aria-label="笔记标题">
        <textarea class="note-body-input" id="noteBody" placeholder="写点什么…">${esc(note.body)}</textarea>
        <div class="note-status" id="noteStatus">自动保存到本地 · 更新于 ${relTime(note.updatedAt)}</div>
      </div>
      <div class="detail-foot">
        <span>创建于 ${fmtShort(isoOf(note.createdAt))}</span>
        <span class="foot-actions"><button data-act="note:delete">删除笔记</button></span>
      </div>`);
  }

  function ideaDetailHTML() {
    const idea = currentIdea();
    if (!idea) {
      return detailWrap(`
        <div class="detail-head">
          <span class="detail-eyebrow">点子</span>
          <button class="detail-close" data-act="detail:close">${icon('x')}</button>
        </div>
        <div class="detail-empty">${icon('bulb')}<p>选择一个点子</p><span>把零散想法整理成可执行的任务</span></div>`);
    }
    const task = idea.taskId ? state.tasks.find((t) => t.id === idea.taskId) : null;
    return detailWrap(`
      <div class="detail-head">
        <span class="detail-eyebrow">点子 · 收件箱</span>
        <div class="detail-actions">
          <button class="icon-btn" data-act="idea:delete" title="删除点子">${icon('trash')}</button>
          <button class="detail-close" data-act="detail:close" title="关闭">${icon('x')}</button>
        </div>
      </div>
      <p class="idea-detail-text">${esc(idea.text)}</p>
      <div class="idea-meta">记于 ${fmtShort(isoOf(idea.createdAt))} · ${task ? `已转为任务「${esc(task.title)}」` : '尚未落地'}</div>
      <div class="idea-actions">
        ${task
          ? `<button class="btn-quiet" data-act="idea:open-task">${icon('external')}打开任务</button>`
          : `<button class="btn-solid" data-act="idea:convert">${icon('corner-down-right')}转为任务</button>`}
        <button class="btn-text danger" data-act="idea:delete">删除点子</button>
      </div>`);
  }

  /* ---------- 日历 ---------- */

  function calBarHTML() {
    const [y, m] = ui.calMonth.split('-').map(Number);
    return `<div class="cal-bar">
      <span class="cal-title">${y} 年 ${m} 月</span>
      <div class="cal-actions">
        <button class="icon-btn" data-act="cal:prev" title="上个月">${icon('chevron-left')}</button>
        <button class="btn-quiet" data-act="cal:today">今天</button>
        <button class="icon-btn" data-act="cal:next" title="下个月">${icon('chevron-right')}</button>
      </div>
    </div>`;
  }

  function calHTML() {
    const [y, m] = ui.calMonth.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const start = new Date(Date.UTC(y, m - 1, 1 - offset));
    const cells = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(start.getTime() + i * DAY);
      const iso = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      const inMonth = d.getUTCMonth() === m - 1;
      const tasks = inMonth
        ? nonArchived().filter((t) => t.due === iso).sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority))
        : [];
      const shown = tasks.slice(0, 3);
      cells.push(`<div class="cal-cell ${inMonth ? '' : 'outside'} ${iso === todayISO() ? 'today' : ''}">
        <div class="cal-day">${d.getUTCDate()}</div>
        ${inMonth ? `
          <div class="cal-tasks">
            ${shown.map((t) => `<button class="cal-task ${t.status === 'done' ? 'done' : ''}" data-act="task:select" data-id="${t.id}" title="${esc(t.title)}">
              <span class="cal-dot ${t.status}"></span><span>${esc(t.title)}</span>
            </button>`).join('')}
          </div>
          ${tasks.length > 3 ? `<button class="cal-more" data-act="cal:more" data-id="${iso}">+${tasks.length - 3} 项</button>` : ''}
          <div class="cal-dot-row">${tasks.slice(0, 5).map((t) => `<span class="cal-dot-mini ${t.status}"></span>`).join('')}</div>
        ` : ''}
      </div>`);
    }
    return `<div class="cal-week">${['一', '二', '三', '四', '五', '六', '日'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>`;
  }

  function knowledgeBarHTML() {
    return `<div class="module-bar">
      <span class="module-hint">按更新时间排序 · 自动保存</span>
      <span class="module-hint">${state.notes.length} 条</span>
    </div>`;
  }

  function notesHTML() {
    if (!state.notes.length) {
      return `<div class="empty">${icon('book')}<p>还没有笔记</p><span>把踩过的坑和决策记下来</span></div>`;
    }
    const notes = [...state.notes].sort((a, b) => b.updatedAt - a.updatedAt);
    return `<div class="note-list">
      ${notes.map((n) => `
        <button class="note-row ${n.id === ui.selectedNoteId ? 'selected' : ''}" data-act="note:select" data-id="${n.id}">
          <span class="note-row-body">
            <span class="note-title">${esc(n.title || '未命名笔记')}</span>
            <span class="note-snippet">${esc(n.body.replace(/\s+/g, ' ').slice(0, 80) || '空笔记')}</span>
          </span>
          <span class="note-date">${fmtShort(isoOf(n.updatedAt))}</span>
        </button>`).join('')}
    </div>`;
  }

  function ideaComposeHTML() {
    return `<div class="idea-compose">
      <input id="ideaInput" placeholder="记下一个点子，回车添加" autocomplete="off" aria-label="新点子">
      <button class="btn-quiet" data-act="idea:add">${icon('plus')}添加</button>
    </div>`;
  }

  function ideasHTML() {
    if (!state.ideas.length) {
      return `<div class="empty">${icon('bulb')}<p>还没有点子</p><span>先把想法扔进来，再决定做不做</span></div>`;
    }
    const ideas = [...state.ideas].sort((a, b) => b.createdAt - a.createdAt);
    return `<div class="idea-list">
      ${ideas.map((i) => {
        const task = i.taskId ? state.tasks.find((t) => t.id === i.taskId) : null;
        return `<button class="idea-row ${i.id === ui.selectedIdeaId ? 'selected' : ''}" data-act="idea:select" data-id="${i.id}">
          <span class="idea-row-body">
            <span class="idea-title">${esc(i.text)}</span>
            <span class="idea-snippet">${task ? `已转为任务 · ${esc(task.title)}` : '尚未落地'}</span>
          </span>
          ${task ? `<span class="idea-converted">已落地</span>` : ''}
          <span class="idea-date">${fmtShort(isoOf(i.createdAt))}</span>
        </button>`;
      }).join('')}
    </div>`;
  }

  /* ============================================================
     菜单
     ============================================================ */

  function closeMenu() {
    const layer = $('#menuLayer');
    if (!layer) return;
    layer.hidden = true;
    layer.innerHTML = '';
  }

  function openMenu(anchor, html, width) {
    const layer = $('#menuLayer');
    if (!layer) return;
    layer.hidden = false;
    layer.innerHTML = `<div class="menu ${width === 'date' ? 'date-menu' : ''}" id="activeMenu">${html}</div>`;
    const menu = $('#activeMenu');
    const rect = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let left = rect.left;
    let top = rect.bottom + 6;
    if (left + mw > window.innerWidth - 12) left = window.innerWidth - mw - 12;
    if (top + mh > window.innerHeight - 12) top = Math.max(12, rect.top - mh - 6);
    menu.style.left = `${Math.max(12, left)}px`;
    menu.style.top = `${Math.max(12, top)}px`;
    menu.dataset.anchor = '1';
  }

  function menuItemsHTML(items) {
    return items.map((item, index) => {
      if (item.sep) return '<div class="menu-sep"></div>';
      if (item.label) return `<div class="menu-label">${esc(item.label)}</div>`;
      return `<button class="menu-item ${item.danger ? 'danger' : ''}" data-mi="${index}">
        ${item.dot ? `<span class="menu-dot ${item.dot}"></span>` : item.icon ? icon(item.icon) : ''}
        <span>${esc(item.text)}</span>
        ${item.hint ? `<span class="menu-hint">${esc(item.hint)}</span>` : ''}
        ${item.checked ? `<span class="check">${icon('check')}</span>` : ''}
      </button>`;
    }).join('');
  }

  function bindMenuItems(items) {
    const layer = $('#menuLayer');
    layer.onclick = (event) => {
      const itemEl = event.target.closest('[data-mi]');
      if (itemEl) {
        const item = items[Number(itemEl.dataset.mi)];
        closeMenu();
        item?.onClick?.();
        return;
      }
      if (!event.target.closest('.menu')) closeMenu();
    };
  }

  function openStatusMenu(anchor) {
    const task = currentTask();
    if (!task) return;
    const items = STATUS_ORDER.map((s) => ({
      text: STATUS[s].label,
      dot: s,
      checked: task.status === s,
      onClick: () => {
        task.status = s;
        task.updatedAt = Date.now();
        save();
        render();
        toast(`状态已改为「${STATUS[s].label}」`);
      },
    }));
    openMenu(anchor, menuItemsHTML(items));
    bindMenuItems(items);
  }

  function openPriorityMenu(anchor) {
    const task = currentTask();
    if (!task) return;
    const items = PRIORITY_ORDER.map((p) => ({
      text: `${PRIORITY[p].label} · ${PRIORITY[p].hint}`,
      dot: p,
      checked: task.priority === p,
      onClick: () => {
        task.priority = p;
        task.updatedAt = Date.now();
        save();
        render();
      },
    }));
    openMenu(anchor, menuItemsHTML(items));
    bindMenuItems(items);
  }

  function openDueMenu(anchor) {
    const task = currentTask();
    if (!task) return;
    const html = `<div class="pop-label" style="padding:6px 7px 4px">截止日期</div>
      <div class="date-quick">
        <button data-due="${todayISO()}">今天</button>
        <button data-due="${addDays(todayISO(), 1)}">明天</button>
        <button data-due="${addDays(todayISO(), 7)}">下周</button>
        <button data-due="">无截止</button>
      </div>
      <label><span>具体日期</span><input type="date" id="dueInput" value="${task.due || ''}"></label>`;
    openMenu(anchor, html, 'date');
    const layer = $('#menuLayer');
    layer.onclick = (event) => {
      const quick = event.target.closest('[data-due]');
      if (quick && $('#dueInput')) {
        setTaskDue(quick.dataset.due || null);
        return;
      }
      if (!event.target.closest('.menu')) closeMenu();
    };
    const input = $('#dueInput');
    if (input) {
      input.addEventListener('change', () => setTaskDue(input.value || null));
    }
  }

  function setTaskDue(due) {
    const task = currentTask();
    if (!task) return;
    task.due = due;
    task.updatedAt = Date.now();
    save();
    closeMenu();
    render();
    toast(due ? `截止日期：${fmtShort(due)}` : '已清除截止日期');
  }

  function openProjectSwitchMenu(anchor) {
    const items = [
      { text: '全部项目', icon: 'inbox', checked: ui.project === 'all', hint: String(projectCount('all')), onClick: () => selectProject('all') },
      { text: '收集箱', icon: 'inbox', checked: ui.project === 'inbox', hint: String(projectCount('inbox')), onClick: () => selectProject('inbox') },
      { sep: true },
      ...state.projects.map((p) => ({
        text: p.name,
        icon: 'folder',
        checked: ui.project === p.id,
        hint: String(projectCount(p.id)),
        onClick: () => selectProject(p.id),
      })),
      { sep: true },
      { text: '新建项目…', icon: 'plus', onClick: openNewProject },
    ];
    openMenu(anchor, menuItemsHTML(items));
    bindMenuItems(items);
  }

  function openProjectMoreMenu(anchor, projectId) {
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) return;
    const items = [
      { text: '重命名项目', icon: 'pen', onClick: () => openRenameProject(project) },
      { text: '删除项目', icon: 'trash', danger: true, onClick: () => confirmDeleteProject(project) },
    ];
    openMenu(anchor, menuItemsHTML(items));
    bindMenuItems(items);
  }

  function openSortMenu(anchor) {
    const items = [
      { text: '截止时间', checked: ui.sort === 'due', onClick: () => { ui.sort = 'due'; render(); } },
      { text: '优先级', checked: ui.sort === 'priority', onClick: () => { ui.sort = 'priority'; render(); } },
    ];
    openMenu(anchor, menuItemsHTML(items));
    bindMenuItems(items);
  }

  function openTaskMoreMenu(anchor) {
    const task = currentTask();
    if (!task) return;
    const items = [
      { text: '编辑任务', icon: 'pen', onClick: () => openTaskForm(task) },
      task.archived
        ? { text: '恢复到任务列表', icon: 'restore', onClick: () => restoreTask(task) }
        : { text: '归档任务', icon: 'archive', onClick: () => archiveTask(task) },
      { sep: true },
      { text: '删除任务', icon: 'trash', danger: true, onClick: () => confirmDeleteTask(task) },
    ];
    openMenu(anchor, menuItemsHTML(items));
    bindMenuItems(items);
  }

  /* ============================================================
     弹窗
     ============================================================ */

  function openQuick() {
    $('#quickInput').value = '';
    $('#quickOverlay').hidden = false;
    setTimeout(() => $('#quickInput').focus(), 0);
  }
  function closeQuick() { $('#quickOverlay').hidden = true; }

  function openTaskForm(task = null) {
    ui.editingTaskId = task ? task.id : null;
    $('#taskDialogTitle').textContent = task ? '编辑任务' : '新建任务';
    $('#taskSubmit').textContent = task ? '保存修改' : '创建任务';
    $('#tfTitle').value = task ? task.title : '';
    $('#tfDesc').value = task ? task.desc : '';
    $('#tfDue').value = task ? task.due || '' : '';
    $('#tfStatus').value = task ? task.status : 'todo';
    $('#tfPriority').value = task ? task.priority : 'p2';
    $('#tfTags').value = task ? task.tags.join('、') : '';
    const selectedProject = task ? task.projectId || '' : (ui.project !== 'all' && ui.project !== 'inbox' ? ui.project : '');
    $('#tfProject').innerHTML = `<option value="">收集箱（不属于任何项目）</option>`
      + state.projects.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    $('#tfProject').value = selectedProject;
    $('#tagOptions').innerHTML = state.tags.map((tag) => `<option value="${esc(tag)}"></option>`).join('');
    $('#tfError').textContent = '';
    $('#taskOverlay').hidden = false;
    setTimeout(() => $('#tfTitle').focus(), 0);
  }
  function closeTaskForm() {
    $('#taskOverlay').hidden = true;
    ui.editingTaskId = null;
  }

  function submitTaskForm(event) {
    event.preventDefault();
    const title = $('#tfTitle').value.trim();
    const error = $('#tfError');
    if (!title) {
      error.textContent = '标题不能为空。';
      $('#tfTitle').focus();
      return;
    }
    const tags = parseTags($('#tfTags').value);
    tags.forEach(addTagLibrary);
    const payload = {
      title,
      desc: $('#tfDesc').value.trim(),
      status: $('#tfStatus').value,
      priority: $('#tfPriority').value,
      due: $('#tfDue').value || null,
      projectId: $('#tfProject').value || null,
      tags,
    };
    if (ui.editingTaskId) {
      const task = state.tasks.find((t) => t.id === ui.editingTaskId);
      if (task) {
        Object.assign(task, payload);
        task.updatedAt = Date.now();
        ui.selectedTaskId = task.id;
        ui.view = 'tasks';
        ui.archived = false;
        ui.status = 'all';
        ui.query = '';
        if (ui.project !== 'all' && ui.project !== 'inbox' && ui.project !== task.projectId) {
          ui.project = 'all';
        }
      }
      toast('任务已更新');
    } else {
      const task = {
        id: uid('t'), ...payload,
        subtasks: [], createdAt: Date.now(), updatedAt: Date.now(), archived: false,
      };
      state.tasks.unshift(task);
      ui.selectedTaskId = task.id;
      ui.view = 'tasks';
      ui.archived = false;
      ui.status = 'all';
      ui.query = '';
      if (ui.project !== 'all' && ui.project !== 'inbox' && ui.project !== task.projectId) ui.project = 'all';
      toast('任务已创建');
    }
    save();
    closeTaskForm();
    render();
  }

  function openPrompt({ title, label, value = '', placeholder = '', submitText = '确定', onSubmit }) {
    promptSubmit = onSubmit;
    $('#promptTitle').textContent = title;
    $('#promptLabel').textContent = label;
    $('#promptInput').value = value;
    $('#promptInput').placeholder = placeholder;
    $('#promptSubmit').textContent = submitText;
    $('#promptError').textContent = '';
    $('#promptOverlay').hidden = false;
    setTimeout(() => { $('#promptInput').focus(); $('#promptInput').select(); }, 0);
  }
  function closePrompt() {
    $('#promptOverlay').hidden = true;
    promptSubmit = null;
  }
  function submitPrompt(event) {
    event.preventDefault();
    if (!promptSubmit) return;
    const value = $('#promptInput').value.trim();
    if (!value) {
      $('#promptError').textContent = '不能为空。';
      return;
    }
    const error = promptSubmit(value);
    if (error) {
      $('#promptError').textContent = error;
      return;
    }
    closePrompt();
  }

  function openConfirm({ title, message, confirmText = '确定', danger = false, onConfirm }) {
    confirmAction = onConfirm;
    $('#confirmTitle').textContent = title;
    $('#confirmMessage').textContent = message;
    $('#confirmOk').textContent = confirmText;
    $('#confirmOk').classList.toggle('danger-fill', danger);
    $('#confirmOverlay').hidden = false;
    setTimeout(() => $('#confirmOk').focus(), 0);
  }
  function closeConfirm() {
    $('#confirmOverlay').hidden = true;
    confirmAction = null;
  }

  /* ============================================================
     业务动作
     ============================================================ */

  function selectProject(id) {
    ui.project = id;
    ui.archived = false;
    if (!['tasks', 'today'].includes(ui.view)) ui.view = 'tasks';
    ui.tagOpen = false;
    render();
  }

  function selectTask(id) {
    ui.selectedTaskId = id;
    ui.detailOpen = true;
    ui.tagOpen = false;
    ui.subAdding = false;
    ui.subEditId = null;
    ui.descEditing = false;
    render();
  }

  function toggleTaskDone(task) {
    task.status = task.status === 'done' ? 'todo' : 'done';
    task.updatedAt = Date.now();
    save();
    render();
    toast(task.status === 'done' ? '任务已完成' : '已恢复为待办');
  }

  function archiveTask(task) {
    task.archived = true;
    task.updatedAt = Date.now();
    ui.tagOpen = false;
    save();
    render();
    toast('任务已归档');
  }

  function restoreTask(task) {
    task.archived = false;
    task.updatedAt = Date.now();
    ui.archived = false;
    save();
    render();
    toast('任务已恢复');
  }

  function confirmDeleteTask(task) {
    openConfirm({
      title: '删除任务？',
      message: `「${task.title}」将被永久删除，无法恢复。`,
      confirmText: '删除',
      danger: true,
      onConfirm: () => {
        state.tasks = state.tasks.filter((t) => t.id !== task.id);
        if (ui.selectedTaskId === task.id) ui.selectedTaskId = null;
        save();
        closeConfirm();
        render();
        toast('任务已删除');
      },
    });
  }

  function openNewProject() {
    openPrompt({
      title: '新建项目',
      label: '项目名称',
      placeholder: '例如：Q1 结算',
      submitText: '创建项目',
      onSubmit: (name) => {
        if (state.projects.some((p) => p.name === name)) return '已有同名项目。';
        const project = { id: uid('p'), name };
        state.projects.push(project);
        ui.project = project.id;
        ui.view = 'tasks';
        save();
        render();
        toast('项目已创建');
        return null;
      },
    });
  }

  function openRenameProject(project) {
    openPrompt({
      title: '重命名项目',
      label: '项目名称',
      value: project.name,
      submitText: '保存',
      onSubmit: (name) => {
        if (state.projects.some((p) => p.id !== project.id && p.name === name)) return '已有同名项目。';
        project.name = name;
        save();
        render();
        toast('项目已重命名');
        return null;
      },
    });
  }

  function confirmDeleteProject(project) {
    openConfirm({
      title: '删除项目？',
      message: `「${project.name}」下的任务会移到收集箱，任务本身不会被删除。`,
      confirmText: '删除项目',
      danger: true,
      onConfirm: () => {
        state.tasks.forEach((t) => { if (t.projectId === project.id) t.projectId = null; });
        state.projects = state.projects.filter((p) => p.id !== project.id);
        if (ui.project === project.id) ui.project = 'all';
        save();
        closeConfirm();
        render();
        toast('项目已删除，任务已移到收集箱');
      },
    });
  }

  function addTagToSelected(raw) {
    const task = currentTask();
    if (!task) return;
    const tag = String(raw || '').trim().replace(/^#+/, '').slice(0, 20);
    if (!tag) return;
    if (task.tags.includes(tag)) {
      ui.tagOpen = true;
      render();
      return;
    }
    if (task.tags.length >= 8) {
      toast('一个任务最多 8 个标签');
      return;
    }
    task.tags.push(tag);
    addTagLibrary(tag);
    task.updatedAt = Date.now();
    save();
    ui.tagOpen = true;
    ui.focusSel = '#tagInput';
    render();
  }

  function removeTagFromSelected(tag) {
    const task = currentTask();
    if (!task) return;
    task.tags = task.tags.filter((t) => t !== tag);
    task.updatedAt = Date.now();
    save();
    render();
  }

  function addSubtask(text) {
    const task = currentTask();
    const value = String(text || '').trim();
    if (!task || !value) return;
    task.subtasks.push({ id: uid('s'), text: value, done: false });
    task.updatedAt = Date.now();
    save();
    ui.subAdding = true;
    ui.focusSel = '#subAddInput';
    render();
  }

  function toggleSubtask(id) {
    const task = currentTask();
    const sub = task?.subtasks.find((s) => s.id === id);
    if (!sub) return;
    sub.done = !sub.done;
    task.updatedAt = Date.now();
    save();
    render();
  }

  function deleteSubtask(id) {
    const task = currentTask();
    if (!task) return;
    task.subtasks = task.subtasks.filter((s) => s.id !== id);
    task.updatedAt = Date.now();
    save();
    render();
  }

  function saveSubtaskEdit(id, value) {
    const task = currentTask();
    const sub = task?.subtasks.find((s) => s.id === id);
    if (!sub) return;
    const text = String(value || '').trim();
    if (text) sub.text = text;
    task.updatedAt = Date.now();
    ui.subEditId = null;
    save();
    render();
  }

  function saveDescription(value) {
    const task = currentTask();
    if (!task) return;
    const text = String(value || '').trim();
    if (text !== task.desc) {
      task.desc = text;
      task.updatedAt = Date.now();
      save();
    }
    ui.descEditing = false;
    render();
  }

  function submitQuick() {
    const input = $('#quickInput');
    const raw = input.value.trim();
    if (!raw) {
      input.focus();
      return;
    }
    const tagMatches = [...raw.matchAll(/#([^\s#，,]+)/g)].map((m) => m[1]).slice(0, 8);
    const title = raw.replace(/#([^\s#，,]+)/g, '').replace(/\s+/g, ' ').trim();
    if (!title) {
      input.focus();
      return;
    }
    const tags = parseTags(tagMatches.join('、'));
    tags.forEach(addTagLibrary);
    const projectId = ui.project !== 'all' && ui.project !== 'inbox' ? ui.project : null;
    const task = {
      id: uid('t'), title, desc: '', status: 'todo', priority: 'p2',
      due: null, projectId, tags, subtasks: [],
      createdAt: Date.now(), updatedAt: Date.now(), archived: false,
    };
    state.tasks.unshift(task);
    ui.view = 'tasks';
    ui.archived = false;
    ui.status = 'all';
    ui.query = '';
    ui.selectedTaskId = task.id;
    save();
    closeQuick();
    render();
    toast('已创建任务');
  }

  function selectView(view) {
    ui.view = view;
    ui.archived = false;
    ui.tagOpen = false;
    ui.subAdding = false;
    ui.subEditId = null;
    ui.descEditing = false;
    closeMenu();
    if (view === 'tasks' || view === 'today') {
      // 保持当前项目与筛选
    }
    if (view === 'knowledge') ensureNoteSelection();
    if (view === 'ideas') ensureIdeaSelection();
    render();
  }

  /* ============================================================
     动态绑定
     ============================================================ */

  function bindDynamic() {
    const search = $('#searchInput');
    if (search) {
      search.addEventListener('input', onSearchInput);
      search.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && search.value) {
          event.stopPropagation();
          ui.query = '';
          search.value = '';
          const clear = $('#searchClear');
          if (clear) clear.hidden = true;
          refreshFilteredList();
        }
      });
    }

    const tagInput = $('#tagInput');
    if (tagInput) {
      tagInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          const value = tagInput.value;
          tagInput.value = '';
          addTagToSelected(value);
        } else if (event.key === 'Escape') {
          event.stopPropagation();
          ui.tagOpen = false;
          render();
        }
      });
    }

    const subAdd = $('#subAddInput');
    if (subAdd) {
      subAdd.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          addSubtask(subAdd.value);
        } else if (event.key === 'Escape') {
          event.stopPropagation();
          ui.subAdding = false;
          render();
        }
      });
    }

    $$('[data-sub-input]').forEach((input) => {
      const id = input.dataset.subInput;
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          saveSubtaskEdit(id, input.value);
        } else if (event.key === 'Escape') {
          event.stopPropagation();
          ui.subEditId = null;
          render();
        }
      });
      input.addEventListener('blur', () => {
        setTimeout(() => {
          if (ui.subEditId === id) saveSubtaskEdit(id, input.value);
        }, 0);
      });
    });

    const desc = $('#descInput');
    if (desc) {
      desc.addEventListener('blur', () => {
        setTimeout(() => {
          if (ui.descEditing) saveDescription(desc.value);
        }, 0);
      });
      desc.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          ui.descEditing = false;
          render();
        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          saveDescription(desc.value);
        }
      });
    }

    const noteTitle = $('#noteTitle');
    if (noteTitle) {
      bindNoteInput(noteTitle, 'title');
    }
    const noteBody = $('#noteBody');
    if (noteBody) {
      bindNoteInput(noteBody, 'body');
    }

    const ideaInput = $('#ideaInput');
    if (ideaInput) {
      ideaInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          addIdea(ideaInput.value);
        }
      });
    }
  }

  function onSearchInput(event) {
    ui.query = event.target.value;
    const before = ui.selectedTaskId;
    const clear = $('#searchClear');
    if (clear) clear.hidden = !ui.query;
    refreshFilteredList();
    if (before !== ui.selectedTaskId) {
      ui.tagOpen = false;
      ui.subAdding = false;
      ui.descEditing = false;
      renderDetailOnly();
    }
  }

  function refreshFilteredList() {
    ensureTaskSelection();
    const tabs = $('#tabsWrap');
    if (tabs) tabs.innerHTML = tabsHTML();
    const list = $('#view');
    if (list) list.innerHTML = listHTML();
    const meta = $('.list-meta');
    if (meta) meta.outerHTML = listMetaHTML();
    updateDrawer();
  }

  function renderDetailOnly() {
    const detail = $('.detail');
    if (!detail) return;
    const scroll = detail.scrollTop;
    detail.outerHTML = detailHTML();
    const next = $('.detail');
    if (next) next.scrollTop = scroll;
    updateDrawer();
  }

  function bindNoteInput(input, field) {
    const note = currentNote();
    if (!note) return;
    input.addEventListener('input', () => {
      note[field] = input.value;
      note.updatedAt = Date.now();
      const status = $('#noteStatus');
      if (status) status.textContent = '保存中…';
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(() => {
        save();
        if (status) status.textContent = `已保存 · 更新于 ${relTime(note.updatedAt)}`;
      }, 320);
    });
  }

  /* ============================================================
     设置
     ============================================================ */

  function openSettings() {
    const stats = [
      `${state.tasks.length} 项任务`,
      `${state.projects.length} 个项目`,
      `${state.notes.length} 条笔记`,
      `${state.ideas.length} 个点子`,
      `${state.tags.length} 个标签`,
    ].join(' · ');
    $('#settingsStats').textContent = stats;
    $$('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.id === ui.theme));
    $('#settingsOverlay').hidden = false;
  }

  function setTheme(theme) {
    ui.theme = theme;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
    const sw = $('#themeSwitch');
    if (sw) sw.setAttribute('aria-checked', String(theme === 'dark'));
    $$('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.id === theme));
  }

  function exportData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      tasks: state.tasks, projects: state.projects,
      notes: state.notes, ideas: state.ideas, tags: state.tags,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'workbench-data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已导出 JSON');
  }

  /* ============================================================
     日历动作
     ============================================================ */

  function shiftMonth(delta) {
    const [y, m] = ui.calMonth.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    ui.calMonth = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
    render();
  }

  /* ============================================================
     知识库 / 点子动作
     ============================================================ */

  function addNote() {
    const note = {
      id: uid('n'), title: '未命名笔记', body: '',
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    state.notes.unshift(note);
    ui.selectedNoteId = note.id;
    ui.detailOpen = true;
    save();
    ui.focusSel = '#noteTitle';
    render();
  }

  function deleteNote() {
    const note = currentNote();
    if (!note) return;
    openConfirm({
      title: '删除笔记？',
      message: `「${note.title || '未命名笔记'}」将被永久删除。`,
      confirmText: '删除',
      danger: true,
      onConfirm: () => {
        state.notes = state.notes.filter((n) => n.id !== note.id);
        if (ui.selectedNoteId === note.id) ui.selectedNoteId = null;
        save();
        closeConfirm();
        render();
        toast('笔记已删除');
      },
    });
  }

  function addIdea(text) {
    const value = String(text || '').trim();
    if (!value) return;
    const idea = { id: uid('i'), text: value, createdAt: Date.now(), taskId: null };
    state.ideas.unshift(idea);
    ui.selectedIdeaId = idea.id;
    save();
    render();
    toast('点子已记录');
  }

  function convertIdea() {
    const idea = currentIdea();
    if (!idea || idea.taskId) return;
    const task = {
      id: uid('t'), title: idea.text, desc: '来自点子的落地任务。',
      status: 'todo', priority: 'p2', due: null, projectId: null,
      tags: ['点子'], subtasks: [],
      createdAt: Date.now(), updatedAt: Date.now(), archived: false,
    };
    addTagLibrary('点子');
    state.tasks.unshift(task);
    idea.taskId = task.id;
    save();
    render();
    toast('已转为任务');
  }

  function openIdeaTask() {
    const idea = currentIdea();
    if (!idea || !idea.taskId) return;
    ui.view = 'tasks';
    ui.archived = false;
    ui.project = 'all';
    ui.status = 'all';
    ui.query = '';
    ui.selectedTaskId = idea.taskId;
    ui.detailOpen = true;
    render();
  }

  function deleteIdea() {
    const idea = currentIdea();
    if (!idea) return;
    openConfirm({
      title: '删除点子？',
      message: `「${idea.text}」将被永久删除。`,
      confirmText: '删除',
      danger: true,
      onConfirm: () => {
        state.ideas = state.ideas.filter((i) => i.id !== idea.id);
        if (ui.selectedIdeaId === idea.id) ui.selectedIdeaId = null;
        save();
        closeConfirm();
        render();
        toast('点子已删除');
      },
    });
  }

  /* ============================================================
     事件分发
     ============================================================ */

  function handleAction(act, id, element, event) {
    switch (act) {
      case 'view':
        selectView(id);
        break;
      case 'project:select':
        selectProject(id);
        break;
      case 'project:menu':
        openProjectMoreMenu(element, id);
        break;
      case 'project:new':
        openNewProject();
        break;
      case 'menu:project':
        openProjectSwitchMenu(element);
        break;
      case 'menu:status':
        openStatusMenu(element);
        break;
      case 'menu:priority':
        openPriorityMenu(element);
        break;
      case 'menu:due':
        openDueMenu(element);
        break;
      case 'menu:task':
        openTaskMoreMenu(element);
        break;
      case 'sort:menu':
        openSortMenu(element);
        break;
      case 'sort:dir':
        ui.dir *= -1;
        render();
        break;
      case 'status':
        ui.status = id;
        ui.archived = false;
        ui.tagOpen = false;
        render();
        break;
      case 'task:new':
        openTaskForm();
        break;
      case 'task:select':
        selectTask(id);
        break;
      case 'task:toggle': {
        const task = state.tasks.find((t) => t.id === id);
        if (task) toggleTaskDone(task);
        break;
      }
      case 'task:edit':
        if (currentTask()) openTaskForm(currentTask());
        break;
      case 'task:archive':
        if (currentTask()) archiveTask(currentTask());
        break;
      case 'task:restore':
        if (currentTask()) restoreTask(currentTask());
        break;
      case 'task:delete':
        if (currentTask()) confirmDeleteTask(currentTask());
        break;
      case 'archive:toggle':
        ui.archived = !ui.archived;
        ui.status = 'all';
        ui.tagOpen = false;
        ui.selectedTaskId = null;
        render();
        break;
      case 'filters:clear':
        ui.query = '';
        ui.status = 'all';
        ui.project = 'all';
        render();
        toast('已清除筛选');
        break;
      case 'search:clear': {
        ui.query = '';
        const search = $('#searchInput');
        if (search) search.value = '';
        const clear = $('#searchClear');
        if (clear) clear.hidden = true;
        refreshFilteredList();
        renderDetailOnly();
        search?.focus();
        break;
      }
      case 'desc:edit':
        ui.descEditing = true;
        ui.focusSel = '#descInput';
        render();
        break;
      case 'tag:open':
        ui.tagOpen = !ui.tagOpen;
        if (ui.tagOpen) ui.focusSel = '#tagInput';
        render();
        break;
      case 'tag:pick':
        addTagToSelected(id);
        break;
      case 'tag:remove':
        removeTagFromSelected(id);
        break;
      case 'sub:add':
        ui.subAdding = true;
        ui.focusSel = '#subAddInput';
        render();
        break;
      case 'sub:add-save': {
        const input = $('#subAddInput');
        if (input) addSubtask(input.value);
        break;
      }
      case 'sub:add-cancel':
        ui.subAdding = false;
        render();
        break;
      case 'sub:toggle':
        toggleSubtask(id);
        break;
      case 'sub:edit':
        ui.subEditId = id;
        ui.focusSel = `[data-sub-input="${id}"]`;
        render();
        break;
      case 'sub:delete':
        deleteSubtask(id);
        break;
      case 'detail:close':
        ui.detailOpen = false;
        render();
        break;
      case 'quick:open':
        openQuick();
        break;
      case 'quick:close':
        closeQuick();
        break;
      case 'quick:submit':
        submitQuick();
        break;
      case 'theme:toggle':
        setTheme(ui.theme === 'dark' ? 'light' : 'dark');
        break;
      case 'theme:set':
        setTheme(id);
        break;
      case 'settings:open':
        openSettings();
        break;
      case 'settings:close':
        $('#settingsOverlay').hidden = true;
        break;
      case 'data:reset':
        openConfirm({
          title: '恢复示例数据？',
          message: '将清除本机保存的任务、项目、笔记和点子，并恢复初始示例。',
          confirmText: '恢复',
          danger: true,
          onConfirm: () => {
            allowSave = false;
            localStorage.removeItem(KEY);
            location.reload();
          },
        });
        break;
      case 'settings:export':
        exportData();
        break;
      case 'cal:prev':
        shiftMonth(-1);
        break;
      case 'cal:next':
        shiftMonth(1);
        break;
      case 'cal:today':
        ui.calMonth = todayISO().slice(0, 7);
        render();
        break;
      case 'cal:more': {
        const first = nonArchived().filter((t) => t.due === id)
          .sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority))[0];
        if (first) selectTask(first.id);
        break;
      }
      case 'note:new':
        addNote();
        break;
      case 'note:select':
        ui.selectedNoteId = id;
        ui.detailOpen = true;
        render();
        break;
      case 'note:delete':
        deleteNote();
        break;
      case 'idea:add': {
        const input = $('#ideaInput');
        addIdea(input ? input.value : '');
        break;
      }
      case 'idea:focus':
        $('#ideaInput')?.focus();
        break;
      case 'idea:select':
        ui.selectedIdeaId = id;
        ui.detailOpen = true;
        render();
        break;
      case 'idea:convert':
        convertIdea();
        break;
      case 'idea:open-task':
        openIdeaTask();
        break;
      case 'idea:delete':
        deleteIdea();
        break;
      case 'task:close':
        closeTaskForm();
        break;
      case 'prompt:close':
        closePrompt();
        break;
      default:
        break;
    }
  }

  function bindStatic() {
    document.addEventListener('click', (event) => {
      if (event.target.closest('#drawerScrim')) {
        ui.detailOpen = false;
        render();
        return;
      }
      const target = event.target.closest('[data-act]');
      if (target) {
        event.preventDefault();
        handleAction(target.dataset.act, target.dataset.id, target, event);
      }
      if (ui.tagOpen
        && !event.target.closest('.tag-pop')
        && !(target && target.dataset.act === 'tag:open')) {
        ui.tagOpen = false;
        renderDetailOnly();
      }
    });

    document.addEventListener('keydown', (event) => {
      const key = event.key;
      if (key === 'Escape') {
        if (!$('#menuLayer').hidden) { closeMenu(); return; }
        if (!$('#quickOverlay').hidden) { closeQuick(); return; }
        if (!$('#taskOverlay').hidden) { closeTaskForm(); return; }
        if (!$('#promptOverlay').hidden) { closePrompt(); return; }
        if (!$('#confirmOverlay').hidden) { closeConfirm(); return; }
        if (!$('#settingsOverlay').hidden) { $('#settingsOverlay').hidden = true; return; }
        if (ui.tagOpen) { ui.tagOpen = false; render(); return; }
        if (ui.subAdding) { ui.subAdding = false; render(); return; }
        if (ui.subEditId) { ui.subEditId = null; render(); return; }
        if (ui.descEditing) { ui.descEditing = false; render(); return; }
        if (window.matchMedia('(max-width: 900px)').matches && $('#app').classList.contains('show-detail')) {
          ui.detailOpen = false;
          render();
        }
        return;
      }
      if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'k') {
        event.preventDefault();
        if ($('#quickOverlay').hidden) openQuick();
        return;
      }
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      const activeRow = document.activeElement?.classList.contains('task-row') ? document.activeElement : null;
      if ((key === 'Enter' || key === ' ') && activeRow) {
        event.preventDefault();
        selectTask(activeRow.dataset.id);
        return;
      }
      const anyOverlayOpen = !$('#quickOverlay').hidden || !$('#taskOverlay').hidden
        || !$('#promptOverlay').hidden || !$('#confirmOverlay').hidden || !$('#settingsOverlay').hidden;
      if (key === '/' && !typing && !anyOverlayOpen) {
        const search = $('#searchInput');
        if (search && ['tasks', 'today'].includes(ui.view) && !ui.archived) {
          event.preventDefault();
          search.focus();
        }
      }
    });

    $('#quickInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        submitQuick();
      }
    });

    $('#taskForm').addEventListener('submit', submitTaskForm);
    $('#promptForm').addEventListener('submit', submitPrompt);

    $('#confirmOk').addEventListener('click', () => {
      const action = confirmAction;
      if (action) action();
    });
    $('#confirmCancel').addEventListener('click', closeConfirm);

    const overlays = [
      ['quickOverlay', closeQuick],
      ['taskOverlay', closeTaskForm],
      ['promptOverlay', closePrompt],
      ['confirmOverlay', closeConfirm],
      ['settingsOverlay', () => { $('#settingsOverlay').hidden = true; }],
    ];
    overlays.forEach(([id, closer]) => {
      const el = $(`#${id}`);
      el.addEventListener('click', (event) => {
        if (event.target === el) closer();
      });
    });

    window.addEventListener('resize', updateDrawer);
  }

  /* ============================================================
     启动
     ============================================================ */

  bindStatic();
  window.addEventListener('beforeunload', save);
  ensureTaskSelection();
  ensureNoteSelection();
  ensureIdeaSelection();
  render();
  save();

  // 首次打开时焦点放在任务列表，便于键盘操作
  window.addEventListener('load', () => {
    if (window.innerWidth > 900) $('#searchInput')?.focus({ preventScroll: true });
  });
})();
