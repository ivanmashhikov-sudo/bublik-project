# 💳 Интеграция ВТБ ЮKassa

## Общая схема

```
Заказ → process-payment → VTB ЮKassa API → Payment ID
                    ↓
            YooKassa webhook → payment-webhook → Обновление статуса
```

## Шаг 1: Регистрация в ВТБ ЮKassa

1. Зайди на https://yookassa.ru
2. Зарегистрируй аккаунт ВТБ
3. Создай **отдельный магазин** для каждой точки:
   - Магазин 1: "ИП Петров (Пиццерия)"
   - Магазин 2: "ИП Сидоров (Шаурма)"

4. Получи для каждого магазина:
   - **Shop ID** (например: `895001`)
   - **Секретный ключ** (например: `test_XXXXXXXXXXXXXXXXXXXX`)

---

## Шаг 2: Настройка в ЛК ЮKassa

### Для каждого магазина:

1. **Способ подключения:** API
2. **Авторизация:** Токен (выдаётся в ЛК)
3. **Callback URL:** `https://nwmuudlhbywxjftxrfce.supabase.co/functions/v1/payment-webhook`
4. **Idempotence Key:** включить

---

## Шаг 3: Добавь секреты в Supabase

**Edge Functions → Secrets:**

```
VTB_SHOP_ID_1=895001
VTB_SECRET_KEY_1=test_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
VTB_SHOP_ID_2=895002
VTB_SECRET_KEY_2=test_yyyyyyyyyyyyyyyyyyyyyyyyyyyy
```

---

## Шаг 4: Настрой базу данных

```sql
-- 1. Выполни миграцию
-- supabase/migrations/20260330000001_multi_location_legal_entities.sql

-- 2. Привяжи точки к юрлицам
-- Сначала узнай ID юрлиц:
SELECT id, name FROM public.legal_entities;

-- Обнови точки:
UPDATE public.locations 
SET legal_entity_id = 'ID_ЮРЛИЦА_ПИЦЦЕРИИ',
    vtb_shop_id = '895001'
WHERE name ILIKE '%пицц%';

UPDATE public.locations 
SET legal_entity_id = 'ID_ЮРЛИЦА_ШАУРМЫ',
    vtb_shop_id = '895002'
WHERE name ILIKE '%шаурм%';

-- 3. Заполни типы товаров для точек
-- Узнай ID типов:
SELECT id, slug FROM public.product_types;

-- Привяжи типы к точкам:
-- Точка 1 (пиццерия)
INSERT INTO public.location_product_types (location_id, product_type_id)
SELECT l.id, pt.id
FROM public.locations l
CROSS JOIN public.product_types pt
WHERE l.name ILIKE '%пицц%'
  AND pt.slug IN ('pizza', 'drinks', 'bakery', 'salads');

-- Точка 2 (шаурма)
INSERT INTO public.location_product_types (location_id, product_type_id)
SELECT l.id, pt.id
FROM public.locations l
CROSS JOIN public.product_types pt
WHERE l.name ILIKE '%шаурм%'
  AND pt.slug IN ('shawarma', 'burgers', 'drinks', 'salads');
```

---

## Шаг 5: Проверка webhook

После настройки проверь webhook:

```bash
# Тестовый webhook (mock)
curl -X POST https://nwmuudlhbywxjftxrfce.supabase.co/functions/v1/payment-webhook \
  -H "Content-Type: application/json" \
  -d '{
    "object": {
      "id": "test_payment_id",
      "status": "succeeded",
      "metadata": { "order_id": "YOUR_ORDER_ID" }
    }
  }'
```

---

## Тестовый режим vs Продакшн

### Тестовый (Sandbox)
```bash
VTB_SHOP_ID_1=test_895001
VTB_SECRET_KEY_1=test_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
```
- Платежи не настоящие
- Деньги не списываются
- Для тестирования

### Продакшн
```bash
VTB_SHOP_ID_1=895001
VTB_SECRET_KEY_1=live_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
```
- Настоящие платежи
- Деньги списываются

---

## FAQ

### Q: Что если у точки нет VTB реквизитов?
**A:** Используется fallback mock-платеж

### Q: Можно ли переключить магазин после создания заказа?
**A:** Нет, заказ привязывается к магазину при создании

### Q: Как разделить деньги между юрлицами?
**A:** Каждый магазин = отдельный расчётный счёт в ВТБ

### Q: Что с чеками (54-ФЗ)?
**A:** ВТБ ЮKassa автоматически формирует чеки через ОФД

---

## Схема потока денег

```
Клиент → ВТБ (ЮKassa) → Расчётный счёт ИП Петров (пиццерия)
                          Расчётный счёт ИП Сидоров (шаурма)
```

---

## Проверка интеграции

1. Создай тестовый заказ с пиццей
2. Выбери "Онлайн оплата"
3. Должен открыться checkout ВТБ ЮKassa
4. После оплаты - webhook обновит статус на "paid"
