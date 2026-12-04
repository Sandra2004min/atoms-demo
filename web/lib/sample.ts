const readingStatuses = [
  ["later", "想读"],
  ["reading", "在读"],
  ["done", "已读"],
];

const starterBooks = [
  { id: "remains", title: "长日将尽", author: "石黑一雄", status: "reading", cover: "green" },
  { id: "limits", title: "始于极限", author: "上野千鹤子、铃木凉美", status: "later", cover: "red" },
  { id: "cities", title: "看不见的城市", author: "伊塔洛·卡尔维诺", status: "done", cover: "gold" },
];

function readingListDocument(searchable: boolean) {
  const search = searchable
    ? `<label class="search"><span class="sr-only">搜索书籍</span>
         <input id="search" type="search" placeholder="书名或作者" maxlength="80">
       </label>`
    : "";
  const initialBooks = starterBooks.map(({ title, author, status, cover }) => {
    const options = readingStatuses
      .map(([value, label]) => `<option value="${value}"${status === value ? " selected" : ""}>${label}</option>`)
      .join("");
    return `<li><span class="cover" data-cover="${cover}" aria-hidden="true"></span>
      <div><h2>${title}</h2><p class="author">${author}</p></div>
      <select aria-label="${title}的阅读状态">${options}</select></li>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>读书清单</title>
  <style>
    :root {
      color-scheme: light;
      --paper: #f8f5fb;
      --surface: #fdfbff;
      --ink: #30243d;
      --muted: #65566f;
      --rule: #ded3e8;
      --control-border: #b2a2c3;
      --accent: #6940a0;
      --accent-dark: #51317f;
      --wash: #eee6fa;
      font: 1rem/1.6 "Microsoft YaHei", "微软雅黑", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif;
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    body { margin: 0; color: var(--ink); background: var(--paper); }
    button, select, input { font: inherit; color: inherit; }
    button, select { cursor: pointer; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    main { max-width: 800px; padding: 34px clamp(16px, 6vw, 64px) 40px; margin: auto; }
    header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      border-bottom: 1px solid var(--control-border);
      padding: 0 0 18px;
    }
    h1 {
      margin: 0;
      font-size: 2rem;
      font-weight: 700;
      line-height: 1.15;
      letter-spacing: -.055em;
    }
    #summary { margin: 8px 0 0; color: var(--muted); font-size: 0.875rem; }
    .primary {
      border: 1px solid var(--accent);
      border-radius: 4px;
      background: var(--accent);
      color: #fff;
      padding: 7px 13px;
      min-height: 36px;
      font-size: 0.875rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .primary:hover { background: var(--accent-dark); border-color: var(--accent-dark); }
    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px 16px;
      border-bottom: 1px solid var(--rule);
    }
    nav { display: flex; gap: clamp(9px, 3vw, 23px); }
    nav button {
      padding: 11px 1px 9px;
      background: transparent;
      border: 0;
      border-bottom: 2px solid transparent;
      color: var(--muted);
      font-size: 0.875rem;
      white-space: nowrap;
    }
    nav button:hover { color: var(--ink); }
    nav button[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); font-weight: 700; }
    .search {
      display: flex;
      align-items: center;
      width: min(178px, 100%);
      min-height: 30px;
      margin: 6px 0;
      padding: 0 9px;
      border: 1px solid var(--control-border);
      border-radius: 4px;
      background: var(--surface);
    }
    .search:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
    .search input { min-width: 0; width: 100%; outline: none; border: 0; background: none; font-size: 0.875rem; }
    #books { padding: 0; margin: 0; list-style: none; }
    #books li {
      display: grid;
      grid-template-columns: 43px minmax(0, 1fr) auto;
      align-items: center;
      gap: 13px;
      padding: 14px 0;
      border-bottom: 1px solid var(--rule);
    }
    .cover {
      display: grid;
      place-items: center;
      width: 42px;
      height: 55px;
      border-radius: 2px;
      border-left: 3px solid #51317f42;
      background: #9476b6;
    }
    .cover[data-cover="red"] { background: #6940a0; }
    .cover[data-cover="gold"] { background: #b9a2d3; }
    .cover::after {
      width: 42%;
      height: 9px;
      border-block: 1px solid #f8f5fbab;
      content: "";
    }
    h2 {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      line-height: 1.22;
      overflow-wrap: anywhere;
    }
    .author { margin: 3px 0 0; color: var(--muted); font-size: 0.875rem; overflow-wrap: anywhere; }
    select {
      min-height: 34px;
      padding: 4px 6px;
      border: 1px solid var(--control-border);
      border-radius: 4px;
      background: var(--surface);
      font-size: 0.875rem;
    }
    select:hover { background: var(--wash); }
    #empty { margin: 0; padding: 24px 0; color: var(--muted); border-bottom: 1px solid var(--rule); }
    form {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
      align-items: end;
      gap: 8px 12px;
      padding: 14px 0 16px;
      border-bottom: 1px solid var(--rule);
    }
    form label { display: grid; gap: 4px; min-width: 0; font-size: 0.875rem; }
    form input {
      width: 100%;
      min-width: 0;
      min-height: 36px;
      border: 1px solid var(--control-border);
      border-radius: 4px;
      padding: 5px 8px;
      background: var(--surface);
    }
    #notice { margin: 10px 0 0; color: var(--accent); font-size: 0.875rem; }
    #notice:empty { display: none; }
    @media (max-width: 380px) {
      main { padding-top: 24px; }
      #books li { grid-template-columns: 34px minmax(0, 1fr) auto; gap: 8px; }
      .cover { width: 32px; height: 43px; }
      nav { gap: 17px; }
      .search { width: 100%; margin: 0 0 8px; }
      form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      form button { justify-self: start; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>读书清单</h1>
        <p id="summary">${starterBooks.length} 本书 · ${starterBooks.filter((book) => book.status === "done").length} 本已读</p>
      </div>
      <button id="add-book" class="primary" type="button" aria-expanded="false" aria-controls="add-form">添加书籍</button>
    </header>
    <form id="add-form" hidden>
      <label>书名<input name="title" maxlength="80" required></label>
      <label>作者<input name="author" maxlength="80"></label>
      <button class="primary" type="submit">加入清单</button>
    </form>
    <div class="toolbar">
      <nav aria-label="按阅读状态筛选">
        <button type="button" data-filter="all" aria-pressed="true">全部</button>
        <button type="button" data-filter="later" aria-pressed="false">想读</button>
        <button type="button" data-filter="reading" aria-pressed="false">在读</button>
        <button type="button" data-filter="done" aria-pressed="false">已读</button>
      </nav>
      ${search}
    </div>
    <ul id="books" aria-label="书籍">${initialBooks}</ul>
    <p id="empty" hidden></p>
    <p id="notice" role="status"></p>
  </main>
  <script>
    const storageKey = 'atoms-reading-list-v1';
    const starterBooks = ${JSON.stringify(starterBooks).replaceAll("<", "\\u003c")};
    const statuses = ${JSON.stringify(readingStatuses)};
    const list = document.getElementById('books');
    const search = document.getElementById('search');
    const notice = document.getElementById('notice');
    const summary = document.getElementById('summary');
    const empty = document.getElementById('empty');
    const add = document.getElementById('add-book');
    const form = document.getElementById('add-form');
    const filters = Array.from(document.querySelectorAll('[data-filter]'));
    let books = starterBooks;
    let filter = 'all';

    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved)) books = saved;
    } catch {
      notice.textContent = '无法读取上次保存的清单。';
    }

    function persist(nextBooks) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(nextBooks));
        books = nextBooks;
        notice.textContent = '';
        return true;
      } catch {
        notice.textContent = '无法保存这次更改，请检查浏览器存储。';
        return false;
      }
    }

    function bookRow(book) {
      const item = document.createElement('li');
      const cover = document.createElement('span');
      cover.className = 'cover';
      cover.dataset.cover = book.cover;
      cover.setAttribute('aria-hidden', 'true');

      const details = document.createElement('div');
      const title = document.createElement('h2');
      title.textContent = book.title;
      details.append(title);
      if (book.author) {
        const author = document.createElement('p');
        author.className = 'author';
        author.textContent = book.author;
        details.append(author);
      }

      const status = document.createElement('select');
      status.dataset.bookId = book.id;
      status.setAttribute('aria-label', book.title + '的阅读状态');
      for (const [value, label] of statuses) status.add(new Option(label, value));
      status.value = book.status;
      status.addEventListener('change', () => {
        const next = books.map((entry) =>
          entry.id === book.id ? { ...entry, status: status.value } : entry
        );
        if (!persist(next)) {
          status.value = book.status;
          return;
        }
        render();
        const restored = Array.from(list.querySelectorAll('select')).find(
          (control) => control.dataset.bookId === book.id
        );
        (restored || filters.find((button) => button.dataset.filter === filter))?.focus();
      });
      item.append(cover, details, status);
      return item;
    }

    function render() {
      const query = search?.value.trim().toLocaleLowerCase() || '';
      const visibleBooks = books.filter((book) =>
        (filter === 'all' || book.status === filter) &&
        (!query || (book.title + ' ' + book.author).toLocaleLowerCase().includes(query))
      );
      list.replaceChildren(...visibleBooks.map(bookRow));
      for (const button of filters) {
        button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
      }
      const finished = books.filter((book) => book.status === 'done').length;
      summary.textContent = books.length + ' 本书 · ' + finished + ' 本已读';
      empty.hidden = visibleBooks.length > 0;
      empty.textContent = query ? '没有找到匹配的书。' : '这个分类里还没有书。';
    }

    function toggleForm(open) {
      form.hidden = !open;
      add.setAttribute('aria-expanded', String(open));
      add.textContent = open ? '取消添加' : '添加书籍';
      if (open) form.elements.title.focus();
    }

    add.addEventListener('click', () => toggleForm(form.hidden));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const title = form.elements.title.value.trim();
      if (!title) {
        notice.textContent = '请输入书名。';
        form.elements.title.focus();
        return;
      }
      const book = {
        id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
        title,
        author: form.elements.author.value.trim(),
        status: 'later',
        cover: ['green', 'red', 'gold'][books.length % 3],
      };
      if (!persist([book, ...books])) return;
      form.reset();
      toggleForm(false);
      filter = 'all';
      if (search) search.value = '';
      render();
      notice.textContent = '已加入清单：' + title;
      add.focus();
    });
    for (const button of filters) {
      button.addEventListener('click', () => {
        filter = button.dataset.filter;
        render();
      });
    }
    search?.addEventListener('input', render);
    render();
  </script>
</body>
</html>`;
}

export const READING_SAMPLE_CODE = readingListDocument(false);
export const READING_SAMPLE_REVISION_CODE = readingListDocument(true);
