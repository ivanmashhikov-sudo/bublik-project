# Безопасный деплой — Чеклист

## Перед деплоем

### 1. Секреты в Supabase Edge Functions
```bash
# Зайти в Supabase Dashboard → Edge Functions → Secrets
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
SUPABASE_ANON_KEY=your_anon_key
TELEGRAM_BOT_TOKEN=your_telegram_token
TELEGRAM_CHAT_ID=your_chat_id
ALLOWED_ORIGINS=https://yourdomain.ru,https://www.yourdomain.ru

# Для webhook (когда подключишь платёжную систему)
YOOKASSA_SECRET_KEY=your_yookassa_secret
STRIPE_WEBHOOK_SECRET=your_stripe_secret
TELEGRAM_SECRET_TOKEN=your_telegram_secret
```

### 2. Выполнить SQL миграции
```sql
-- Зайти в Supabase Dashboard → SQL Editor
-- Выполнить по порядку:
-- 1. 20260329000000_security_hardening.sql
-- 2. 20260329000001_fix_order_ownership.sql
-- 3. 20260329000002_quick_security_fix.sql
-- 4. 20260330000000_security_logging.sql (новый)
```

### 3. Заменить домен
```bash
# В файлах:
grep -r "YOUR_DOMAIN" . --include="*.ts"
grep -r "bublik-menu-builder" . --include="*.ts"
```

## Деплой на сервер

### Nginx
```bash
# Скопировать nginx.conf
sudo cp nginx.conf /etc/nginx/sites-available/bublik
sudo ln -s /etc/nginx/sites-available/bublik /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### SSL (Let's Encrypt)
```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.ru -d www.yourdomain.ru
```

### Проверка HTTPS
```bash
curl -I https://yourdomain.ru
# Должны быть: Strict-Transport-Security, X-Frame-Options, etc.
```

## После деплоя

### 1. Проверить security headers
```bash
curl -I https://yourdomain.ru | grep -E "(X-|Strict-Transport|Content-Security)"
```

### 2. Проверить CORS
```bash
# Запрос с другого origin должен быть заблокирован
curl -X OPTIONS https://yourdomain.ru/functions/v1/create-order \
  -H "Origin: https://evil.ru" \
  -H "Access-Control-Request-Method: POST"
# Должен вернуть 403 или только разрешённый origin
```

### 3. Проверить rate limiting
```bash
# Отправить 6 запросов OTP быстро
for i in {1..6}; do
  curl -X POST https://yourdomain.ru/functions/v1/send-otp \
    -H "Content-Type: application/json" \
    -d '{"phone":"+79001234567"}'
done
# 6й должен вернуть 429
```

### 4. Настроить мониторинг

#### Supabase Dashboard
- [ ] Включить ежедневные бэкапы (Settings → Database → Backups)
- [ ] Настроить уведомления об ошибках Edge Functions
- [ ] Проверить логи: Dashboard → Logs Explorer

#### Серверный мониторинг
```bash
# Установить Prometheus + Grafana
# Или использовать现有的:
# - Cloudflare Analytics
# - Nginx logs → Logwatch
```

### 5. Настроить оповещения

```sql
-- Создать функцию для проверки подозрительной активности
CREATE OR REPLACE FUNCTION check_anomaly_and_alert()
RETURNS void AS $$
DECLARE
    v_failed_logins INTEGER;
    v_rate_limits INTEGER;
BEGIN
    -- Проверка: более 20 неудачных логинов за час
    SELECT COUNT(*) INTO v_failed_logins
    FROM login_attempts
    WHERE created_at > NOW() - INTERVAL '1 hour'
      AND success = FALSE;
    
    IF v_failed_logins > 20 THEN
        RAISE NOTICE 'ALERT: High failed login count: %', v_failed_logins;
    END IF;
    
    -- Проверка: более 100 rate limits за 5 минут
    SELECT COUNT(*) INTO v_rate_limits
    FROM rate_limit_log
    WHERE created_at > NOW() - INTERVAL '5 minutes';
    
    IF v_rate_limits > 100 THEN
        RAISE NOTICE 'ALERT: High rate limit triggers: %', v_rate_limits;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Запускать каждую минуту через pg_cron
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- SELECT cron.schedule('check-anomaly', '* * * * *', 'SELECT check_anomaly_and_alert()');
```

## Мониторинг — ключевые метрики

### Нормальное поведение
| Метрика | Норма | Тревога |
|---------|-------|---------|
| Failed logins/hour | < 10 | > 20 |
| Rate limits/min | < 50 | > 100 |
| 5xx errors/hour | < 5 | > 20 |
| API latency p99 | < 2s | > 5s |

### Действия при тревоге
1. Проверить логи → определить IP источника
2. Заблокировать IP в firewall
3. Проверить, не скомпрометирован ли аккаунт
4. Уведомить администраторов через Telegram

## Бэкапы

### Supabase (автоматические)
- [ ] Ежедневные бэкапы включены
- [ ] Точка восстановления: 7 дней
- [ ] Протестировать восстановление на тестовом проекте

### Ручные бэкапы
```bash
# Экспорт данных через Supabase CLI
supabase db dump -p your-password > backup_$(date +%Y%m%d).sql
```

## Preview Deployments

Если используется Vercel/GitHub Actions:
```
Preview environment → Read-only database access
Production environment → Full database access (только через Service Role)
```
