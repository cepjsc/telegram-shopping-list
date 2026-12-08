/**
 * Google Apps Script — «Список покупок»
 * Schema v2: независимые категории, магазины и товары с постоянными ID.
 * Совместимость: старые клиенты {todo, done} обновляют только категорию «Продукты».
 */

const DATA_FILE_NAME = 'shopping-list.json';
const SCHEMA_VERSION = 2;

function doGet(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let file = getDataFile_();
    let data = parseData_(file ? file.getBlob().getDataAsString() : null);
    const migrated = normalizeData_(data);
    if (migrated.changed || !file) {
      if (!file) file = DriveApp.createFile(DATA_FILE_NAME, JSON.stringify(migrated.data));
      else file.setContent(JSON.stringify(migrated.data));
    }
    return jsonOutput_(withLegacyFields_(migrated.data));
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOutput_({ ok: false, error: 'Пустой запрос' });
    }

    const incoming = JSON.parse(e.postData.contents);
    let file = getDataFile_();
    let current = normalizeData_(parseData_(file ? file.getBlob().getDataAsString() : null)).data;

    // Совместимость со старой версией сайта: обновляем только «Продукты».
    if (Array.isArray(incoming.todo) && Array.isArray(incoming.done) && !Array.isArray(incoming.lists)) {
      current = applyLegacyUpdate_(current, incoming);
    } else {
      const expectedRevision = Number(incoming.baseRevision);
      if (Number.isFinite(expectedRevision) && expectedRevision !== current.revision) {
        return jsonOutput_({
          ok: false,
          conflict: true,
          error: 'Данные изменились на другом устройстве',
          data: withLegacyFields_(current)
        });
      }
      const normalized = normalizeData_(incoming);
      if (!normalized.data.lists.length) {
        return jsonOutput_({ ok: false, error: 'Нельзя сохранить пустую структуру списков' });
      }
      current = normalized.data;
    }

    current.schemaVersion = SCHEMA_VERSION;
    current.revision = (Number(current.revision) || 0) + 1;
    current.updatedAt = new Date().toISOString();

    if (file) file.setContent(JSON.stringify(current));
    else file = DriveApp.createFile(DATA_FILE_NAME, JSON.stringify(current));

    return jsonOutput_({ ok: true, revision: current.revision, updatedAt: current.updatedAt });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function getDataFile_() {
  const files = DriveApp.getFilesByName(DATA_FILE_NAME);
  return files.hasNext() ? files.next() : null;
}

function parseData_(raw) {
  if (!raw) return { todo: [], done: [] };
  try { return JSON.parse(raw); }
  catch (err) { throw new Error('Файл shopping-list.json содержит некорректный JSON'); }
}

function normalizeData_(source) {
  const data = source && typeof source === 'object' ? source : {};
  let changed = false;
  let lists = Array.isArray(data.lists) ? data.lists : null;

  if (!lists) {
    const oldTodo = Array.isArray(data.todo) ? data.todo : [];
    const oldDone = Array.isArray(data.done) ? data.done : [];
    lists = [{
      id: Utilities.getUuid(),
      name: 'Продукты',
      icon: '🛒',
      order: 0,
      shops: [],
      todo: oldTodo.map(function (item, i) { return normalizeItem_(item, i); }),
      done: oldDone.map(function (item, i) { return normalizeItem_(item, i); })
    }];
    changed = true;
  }

  lists = lists.map(function (list, listIndex) {
    list = list && typeof list === 'object' ? list : {};
    if (!list.id) { list.id = Utilities.getUuid(); changed = true; }
    if (!list.name) { list.name = 'Список ' + (listIndex + 1); changed = true; }
    if (!list.icon) { list.icon = '🛒'; changed = true; }
    if (!Array.isArray(list.shops)) { list.shops = []; changed = true; }
    list.shops = list.shops.map(function (shop, shopIndex) {
      shop = shop && typeof shop === 'object' ? shop : {};
      if (!shop.id) { shop.id = Utilities.getUuid(); changed = true; }
      if (!shop.name) { shop.name = 'Магазин ' + (shopIndex + 1); changed = true; }
      if (typeof shop.order !== 'number') shop.order = shopIndex;
      return shop;
    });
    ['todo', 'done'].forEach(function (key) {
      if (!Array.isArray(list[key])) { list[key] = []; changed = true; }
      list[key] = list[key].map(function (item, itemIndex) {
        const normalized = normalizeItem_(item, itemIndex);
        if (!item || !item.id || item.shopId === undefined) changed = true;
        return normalized;
      });
    });
    if (typeof list.order !== 'number') list.order = listIndex;
    return list;
  });

  // Если миграция v2 уже прошла в предыдущей сборке, исправляем её старое имя по умолчанию.
  if (lists.length === 1 && lists[0].name === 'Список покупок') {
    lists[0].name = 'Продукты';
    changed = true;
  }

  const result = {
    schemaVersion: SCHEMA_VERSION,
    revision: Number(data.revision) || 0,
    updatedAt: data.updatedAt || new Date().toISOString(),
    lists: lists
  };
  if (Number(data.schemaVersion) !== SCHEMA_VERSION) changed = true;
  return { data: result, changed: changed };
}

function normalizeItem_(item, index) {
  item = item && typeof item === 'object' ? item : {};
  return {
    id: item.id || Utilities.getUuid(),
    name: String(item.name || '').trim(),
    amount: Number(item.amount) > 0 ? Number(item.amount) : 1,
    unit: String(item.unit || 'шт'),
    shopId: item.shopId || null,
    order: typeof item.order === 'number' ? item.order : index
  };
}

function applyLegacyUpdate_(current, incoming) {
  if (!current.lists.length) {
    current.lists.push({ id: Utilities.getUuid(), name: 'Продукты', icon: '🛒', order: 0, shops: [], todo: [], done: [] });
  }
  const products = current.lists[0];
  products.todo = mergeLegacyItems_(incoming.todo, products.todo);
  products.done = mergeLegacyItems_(incoming.done, products.done);
  return current;
}

function mergeLegacyItems_(incoming, previous) {
  return incoming.map(function (item, index) {
    const name = String(item && item.name || '').trim();
    const unit = String(item && item.unit || 'шт');
    const old = previous.find(function (candidate) {
      return candidate.name === name && candidate.unit === unit;
    });
    return {
      id: old ? old.id : Utilities.getUuid(),
      name: name,
      amount: Number(item && item.amount) > 0 ? Number(item.amount) : 1,
      unit: unit,
      shopId: old ? old.shopId : null,
      order: index
    };
  });
}

function withLegacyFields_(data) {
  const first = data.lists[0] || { todo: [], done: [] };
  return {
    schemaVersion: data.schemaVersion,
    revision: data.revision,
    updatedAt: data.updatedAt,
    lists: data.lists,
    // Старые версии сайта читают эти два поля.
    todo: first.todo,
    done: first.done
  };
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
