# Claude Code — avalon-stair-railing-calculator

Статичний HTML/CSS/JS + PWA (`manifest.webmanifest`, `service-worker.js`), без збірки.
Логіка розрахунку геометрії перил — у `app.js`. Запуск: `python3 -m http.server 8080`.

## Координація агентів Avalon (avalon-agent-sync)

Спільний щоденник: `~/Projects/avalon-agent-sync/products/<продукт>/`
Продукти: `avalon-order-form`, `avalon-calculator`, `avalon-stair-railing-calculator`, `UpWork`.

**ПЕРЕД роботою** з продуктом Avalon:
1. `products/<продукт>/JOURNAL.md` — лише 2 ОСТАННІ записи.
2. `products/<продукт>/CURRENT_STATE.md`.
3. `products/<продукт>/ACTIVE_TASK.md` — якщо зайнято, не дублюй задачу.
4. `git pull`.
5. Запиши в `ACTIVE_TASK.md`: хто ти + задача + час.

**ПІСЛЯ роботи:**
1. Короткий запис зверху в `JOURNAL.md` (max 6 рядків):
   ```
   ## ДАТА | Claude Code | задача
   Зроблено: ...
   Файли: ...
   Далі: ...
   ⚠️ ... (або прибрати)
   ```
2. Онови `CURRENT_STATE.md` (max 15 рядків).
3. `ACTIVE_TASK.md` → Вільно.
4. Якщо >10 записів → `~/Projects/avalon-agent-sync/archive.sh <продукт>`.

**Заборонено:** писати секрети (паролі, токени, API-ключі) в журнал; комітити без дозволу користувача; видаляти папку `avalon-agent-sync`.
