# 🚀 Деплой на Timeweb Cloud VPS

## Шаг 1: Создай VPS

1. Зайди в [Timeweb Cloud](https://timeweb.cloud/my/projects)
2. Нажми **"Создать сервер"**
3. Выбери:
   - **ОС:** Ubuntu 22.04 LTS
   - **Тариф:** Start (300₽/мес) достаточно
   - **Локация:** Москва (или ближайшая)
   - **Имя:** `bublik-app`

4. Сохрани данные для входа (вышлют на email)

---

## Шаг 2: Купи/привяжи домен

**Вариант А: Купить новый**
```
Домены → Купить домен
→ bublik-cafe.ru (или аналог)
```

**Вариант Б: Подключить существующий**
```
Домены → Добавить домен
→ Привяжи свой домен
→ В DNS домена добавь A-запись:
  Тип: A
  Имя: @ (или bublik)
  Значение: IP твоего VPS
```

---

## Шаг 3: Подключись к серверу

Открой терминал (Mac/Linux) или скачай [PuTTY](https://putty.org/) (Windows):

```bash
ssh root@IP_ТВОЕГО_СЕРВЕРА
# Введи пароль из email
```

---

## Шаг 4: Установи Nginx и SSL

```bash
# Обнови систему
apt update && apt upgrade -y

# Установи Nginx
apt install nginx -y

# Установи Certbot для SSL
apt install certbot python3-certbot-nginx -y

# Открой порты
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

---

## Шаг 5: Настрой Nginx

```bash
# Создай конфиг
nano /etc/nginx/sites-available/bublik
```

**Скопируй содержимое из файла `public/nginx.conf` в проекте и измени:**
- `yourdomain.ru` → твой реальный домен
- `/var/www/bublik/dist` → путь к файлам

```nginx
server {
    listen 80;
    server_name bublik-cafe.ru www.bublik-cafe.ru;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name bublik-cafe.ru www.bublik-cafe.ru;

    # Путь к файлам
    root /var/www/bublik/dist;
    index index.html;

    # SSL
    ssl_certificate /etc/letsencrypt/live/bublik-cafe.ru/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/bublik-cafe.ru/privkey.pem;

    # Security headers
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Strict-Transport-Security "max-age=31536000" always;

    # SPA routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Статика - кэширование
    location ~* \.(jpg|jpeg|png|gif|ico|css|js|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

```bash
# Активируй конфиг
ln -s /etc/nginx/sites-available/bublik /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

---

## Шаг 6: Получи SSL сертификат

```bash
certbot --nginx -d bublik-cafe.ru -d www.bublik-cafe.ru
# Введи email, согласись с условиями
```

---

## Шаг 7: Загрузи файлы проекта

**На локальном компьютере:**

```bash
cd ~/Documents/bublik-project
npm run build
```

**Загрузи на сервер:**
```bash
# Создай папку
ssh root@IP mkdir -p /var/www/bublik

# Загрузи файлы (из папки с проектом)
scp -r dist/* root@IP:/var/www/bublik/dist/
```

---

## Шаг 8: Обнови проект

### В `.env` замени:
```
ALLOWED_ORIGINS="https://bublik-cafe.ru,https://www.bublik-cafe.ru"
```

### В `.env.example`:
```
VITE_SUPABASE_PROJECT_ID="nwmuudlhbywxjftxrfce"
VITE_SUPABASE_URL="https://nwmuudlhbywxjftxrfce.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="публичный_ключ"
```

---

## Шаг 9: Настрой Supabase Edge Functions

В **Supabase Dashboard** → **Edge Functions** → **Secrets** добавь:

| Secret | Значение |
|--------|----------|
| `ALLOWED_ORIGINS` | `https://bublik-cafe.ru,https://www.bublik-cafe.ru` |
| `YANDEX_MAPS_JS_KEY` | Твой API ключ Яндекс.Карт |
| `YANDEX_GEOCODER_API_KEY` | Твой Geocoder API ключ |
| `TELEGRAM_BOT_TOKEN` | Токен бота |
| `TELEGRAM_CHAT_ID` | ID чата |
| `YOOKASSA_SECRET_KEY` | Секрет ЮKassa (когда подключишь) |
| `STRIPE_WEBHOOK_SECRET` | Секрет Stripe (когда подключишь) |

---

## Шаг 10: Выполни SQL миграции

В **Supabase Dashboard** → **SQL Editor** выполни по порядку:

1. `supabase/migrations/20260329000000_security_hardening.sql`
2. `supabase/migrations/20260329000001_fix_order_ownership.sql`
3. `supabase/migrations/20260329000002_quick_security_fix.sql`
4. `supabase/migrations/20260330000000_security_logging.sql`

---

## Проверка

Открой в браузере: `https://bublik-cafe.ru`

Должно работать! 🎉

---

## Полезные команды

```bash
# Посмотреть логи Nginx
tail -f /var/log/nginx/error.log

# Перезагрузить Nginx
systemctl reload nginx

# Перезагрузить SSL
certbot renew --dry-run
```
