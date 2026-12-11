// The main screen. How it works:
//   1. `state` holds what we currently know.
//   2. After every change we reload from the server and redraw (see refresh).
//      That is simple and keeps the screen matching the database.
// User text is always inserted with textContent, never innerHTML, so nobody
// can inject HTML or scripts through a list name or item.

const state = { lists: [], items: [], selectedId: null, filter: 'all', editingId: null };

const $ = (id) => document.getElementById(id);

// Small helper to create an element with properties and children.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const selectedList = () => state.lists.find((l) => l.id === state.selectedId);

// Runs an action and shows any error at the top of the page.
async function run(action) {
  $('message').textContent = '';
  try {
    await action();
  } catch (err) {
    $('message').textContent = err.message;
  }
}

// ---------- Loading ----------

let latestRequest = 0; // lets us ignore slow, out-of-date responses

async function refresh() {
  const request = ++latestRequest;
  const lists = await api('GET', '/api/lists');
  // Keep the current selection, otherwise pick the first list.
  const wanted = lists.find((l) => l.id === state.selectedId) ?? lists[0];
  const items = wanted ? await api('GET', `/api/lists/${wanted.id}/items`) : [];
  if (request !== latestRequest) return;
  Object.assign(state, { lists, items, selectedId: wanted?.id ?? null });
  render();
}

// ---------- Drawing ----------

function render() {
  renderLists();
  const list = selectedList();
  $('empty').hidden = Boolean(list);
  $('list-view').hidden = !list;
  if (!list) return;

  $('list-title').textContent = list.name;
  $('open-count').textContent = `${list.openCount} open ${list.openCount === 1 ? 'item' : 'items'}`;
  $('clear-done').disabled = !state.items.some((i) => i.done);

  for (const button of document.querySelectorAll('[data-filter]')) {
    button.setAttribute('aria-pressed', button.dataset.filter === state.filter);
  }

  const visible = state.items.filter(
    (i) => state.filter === 'all' || i.done === (state.filter === 'done'));
  $('items').replaceChildren(...visible.map(itemRow));
  if (!visible.length) $('items').append(el('li', { className: 'muted' }, 'Nothing here.'));
}

function renderLists() {
  $('lists').replaceChildren(...state.lists.map((list) => {
    const button = el('button', { className: 'list-button' },
      el('span', {}, list.name),
      el('span', { className: 'badge', title: 'Open items' }, String(list.openCount)));
    button.setAttribute('aria-label', `${list.name}, ${list.openCount} open`);
    if (list.id === state.selectedId) button.setAttribute('aria-current', 'true');
    button.onclick = () => run(async () => {
      state.selectedId = list.id;
      state.editingId = null;
      await refresh();
    });
    return el('li', {}, button);
  }));
}

function itemRow(item) {
  if (item.id === state.editingId) return editRow(item);

  const checkbox = el('input', { type: 'checkbox', checked: item.done, id: `item-${item.id}` });
  checkbox.onchange = () => run(async () => {
    await api('PATCH', `/api/items/${item.id}`, { done: checkbox.checked });
    await refresh();
  });

  const label = el('label', { htmlFor: checkbox.id }, item.text);

  const edit = el('button', {}, 'Edit');
  edit.setAttribute('aria-label', `Edit ${item.text}`);
  edit.onclick = () => {
    state.editingId = item.id;
    render();
    $('edit-input').focus();
  };

  const remove = el('button', { className: 'danger' }, 'Delete');
  remove.setAttribute('aria-label', `Delete ${item.text}`);
  remove.onclick = () => run(async () => {
    await api('DELETE', `/api/items/${item.id}`);
    await refresh();
  });

  return el('li', { className: item.done ? 'item done' : 'item' }, checkbox, label, edit, remove);
}

// The same row while its text is being edited.
function editRow(item) {
  const input = el('input', { id: 'edit-input', value: item.text, maxLength: 500 });
  input.setAttribute('aria-label', 'Item text');
  const cancel = el('button', { type: 'button' }, 'Cancel');
  const stop = () => { state.editingId = null; render(); };
  cancel.onclick = stop;
  input.onkeydown = (e) => { if (e.key === 'Escape') stop(); };

  const form = el('form', { className: 'row' },
    input, el('button', { className: 'primary' }, 'Save'), cancel);
  form.onsubmit = (event) => {
    event.preventDefault();
    run(async () => {
      await api('PATCH', `/api/items/${item.id}`, { text: input.value });
      state.editingId = null;
      await refresh();
    });
  };
  return el('li', { className: 'item' }, form);
}

// ---------- Buttons and forms ----------

$('new-list').onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    const list = await api('POST', '/api/lists', { name: $('new-list-name').value });
    $('new-list-name').value = '';
    state.selectedId = list.id;
    await refresh();
    $('new-item-text').focus();
  });
};

$('new-item').onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    await api('POST', `/api/lists/${state.selectedId}/items`, { text: $('new-item-text').value });
    $('new-item-text').value = '';
    if (state.filter === 'done') state.filter = 'all'; // so the new item is visible
    await refresh();
  });
};

$('rename-list').onclick = () => {
  const dialog = $('rename-dialog');
  const id = state.selectedId;
  $('rename-input').value = selectedList().name;
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue !== 'ok') return;
    run(async () => {
      await api('PATCH', `/api/lists/${id}`, { name: $('rename-input').value });
      await refresh();
    });
  };
  dialog.showModal();
};

$('delete-list').onclick = () => {
  const dialog = $('delete-dialog');
  const list = selectedList();
  $('delete-text').textContent = `"${list.name}" and all its items will be permanently deleted.`;
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue !== 'ok') return;
    run(async () => {
      await api('DELETE', `/api/lists/${list.id}`);
      await refresh();
    });
  };
  dialog.showModal();
};

for (const button of document.querySelectorAll('[data-filter]')) {
  button.onclick = () => { state.filter = button.dataset.filter; render(); };
}

$('clear-done').onclick = () => run(async () => {
  await api('DELETE', `/api/lists/${state.selectedId}/completed`);
  await refresh();
});

$('logout').onclick = () => run(async () => {
  await api('POST', '/api/auth/logout');
  location.href = '/login';
});

// If the browser restores this page with the Back button, reload it so a
// logged-out user does not see old data.
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

run(async () => {
  $('user-email').textContent = (await api('GET', '/api/auth/me')).email;
  await refresh();
});
