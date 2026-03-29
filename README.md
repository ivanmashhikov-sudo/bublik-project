# 🍩 Бублик — Cafe Delivery

Готовый сайт доставки еды (пиццерия + шаурма) с админ-панелью.

## 🚀 Деплой

См. [ПАКЕТ_ПЕРЕДАЧИ.md](./ПАКЕТ_ПЕРЕДАЧИ.md)

## 🛠 Технологии

- **Frontend:** React + TypeScript + Tailwind + Radix UI
- **Backend:** Supabase (Edge Functions)
- **База данных:** Supabase PostgreSQL
- **Карты:** Яндекс.Карты
- **Оплата:** VTB YooKassa

## 📁 Структура

```
src/
├── components/     # UI компоненты
├── pages/         # Страницы
│   ├── admin/     # Админ-панель
│   └── ...
├── hooks/         # React хуки
├── lib/           # Утилиты
└── ...

supabase/
├── functions/     # Edge Functions
└── migrations/     # SQL миграции
```

## ⚙️ Локальная разработка

```bash
npm install
npm run dev
```

## 📦 Сборка

```bash
npm run build
```

## 🔐 Переменные окружения

```
VITE_SUPABASE_URL=
VITE_SUPABASE_KEY=
```

## 📊 Админ-панель

`/admin` — управление меню, заказами, точками, клиентами, складом

`/admin/kds` — экран для кухни
