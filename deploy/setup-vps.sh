#!/bin/bash
# Автоматическая установка Bublik на VPS
# Запусти: curl -s https://твой-скрипт.sh | bash

set -e

echo "🔧 Установка Bublik Cafe..."

# Обновление
apt update && apt upgrade -y

# Установка пакетов
apt install -y nginx certbot python3-certbot-nginx ufw

# Создание папки
mkdir -p /var/www/bublik/dist
chown -R www-data:www-data /var/www/bublik

# Открытие портов
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "✅ Установка завершена!"
echo ""
echo "Следующие шаги:"
echo "1. Загрузи файлы проекта в /var/www/bublik/dist"
echo "2. Настрой Nginx конфиг в /etc/nginx/sites-available/bublik"
echo "3. Получи SSL: certbot --nginx -d твой-домен.ru"
echo "4. Перезагрузи Nginx: systemctl reload nginx"
