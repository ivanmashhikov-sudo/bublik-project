import type { Category, MenuItem, ModifierGroup } from "@/lib/types";

export const CATEGORIES: Category[] = [
  { id: "breakfast", name: "Завтраки", sort_order: 1, is_active: true },
  { id: "pizza", name: "Пицца", sort_order: 2, is_active: true },
  { id: "soups", name: "Супы", sort_order: 3, is_active: true },
  { id: "salads", name: "Салаты", sort_order: 4, is_active: true },
  { id: "waffles", name: "Картофельные вафли", sort_order: 5, is_active: true },
  { id: "sandwiches", name: "Сэндвичи", sort_order: 6, is_active: true },
  { id: "pasta", name: "Пасты", sort_order: 7, is_active: true },
  { id: "mains", name: "Основные блюда", sort_order: 8, is_active: true },
  { id: "coffee", name: "Кофе", sort_order: 9, is_active: true },
  { id: "author", name: "Авторские напитки", sort_order: 10, is_active: true },
  { id: "tea", name: "Чай", sort_order: 11, is_active: true },
  { id: "drinks", name: "Другие напитки", sort_order: 12, is_active: true },
  { id: "cold", name: "Холодные напитки", sort_order: 13, is_active: true },
];

export const MENU_ITEMS: MenuItem[] = [
  // === Завтраки ===
  { id: "b1", category_id: "breakfast", name: "Омлет на молоке", weight: "150 гр", price: 230, is_stopped: false, sort_order: 1, description: null },
  { id: "b2", category_id: "breakfast", name: "Яичница из двух яиц", weight: "100 гр", price: 230, is_stopped: false, sort_order: 2, description: null },
  { id: "b3", category_id: "breakfast", name: "Яичница с беконом и томатами", weight: "170 гр", price: 330, is_stopped: false, sort_order: 3, description: null },
  { id: "b4", category_id: "breakfast", name: "Омлет с ветчиной и сыром", weight: "210 гр", price: 330, is_stopped: false, sort_order: 4, description: null },
  { id: "b5", category_id: "breakfast", name: "Омлет с лососем", weight: "240 гр", price: 420, is_stopped: false, sort_order: 5, description: null },
  { id: "b6", category_id: "breakfast", name: "Тост с авокадо", weight: "240 гр", price: 350, is_stopped: false, sort_order: 6, description: null },
  { id: "b7", category_id: "breakfast", name: "Тост с авокадо и лососем", weight: "270 гр", price: 450, is_stopped: false, sort_order: 7, description: null },
  { id: "b8", category_id: "breakfast", name: "Тост с авокадо и креветкой", weight: "270 гр", price: 500, is_stopped: false, sort_order: 8, description: null },
  { id: "b9", category_id: "breakfast", name: "Овсяная каша", weight: "170 гр", price: 230, is_stopped: false, sort_order: 9, description: null },
  { id: "b10", category_id: "breakfast", name: "Рисовая каша", weight: "200 гр", price: 230, is_stopped: false, sort_order: 10, description: null },
  { id: "b11", category_id: "breakfast", name: "Каша с сухофруктами", weight: "260 гр", price: 230, is_stopped: false, sort_order: 11, description: null },
  { id: "b12", category_id: "breakfast", name: "Каша с бананом и солёной карамелью", weight: "310 гр", price: 290, is_stopped: false, sort_order: 12, description: null },
  { id: "b13", category_id: "breakfast", name: "Сырники со сметаной", weight: "160/40/40 гр", price: 330, is_stopped: false, sort_order: 13, description: null },
  { id: "b14", category_id: "breakfast", name: "Сырники с карамелью", weight: "160/40/40 гр", price: 350, is_stopped: false, sort_order: 14, description: null },
  { id: "b15", category_id: "breakfast", name: "Сырники с малиновым соусом", weight: "360/50/50 гр", price: 350, is_stopped: false, sort_order: 15, description: null },
  { id: "b16", category_id: "breakfast", name: "Сырники с солёной карамелью и крем-чизом", weight: "360/50/50 гр", price: 350, is_stopped: false, sort_order: 16, description: null },

  // === Пицца ===
  { id: "p1", category_id: "pizza", name: "Маргарита", weight: "340 гр", price: 330, is_stopped: false, sort_order: 1, description: null },
  { id: "p2", category_id: "pizza", name: "Пепперони", weight: "300 гр", price: 350, is_stopped: false, sort_order: 2, description: null },
  { id: "p3", category_id: "pizza", name: "Ветчина-грибы", weight: "330 гр", price: 350, is_stopped: false, sort_order: 3, description: null },
  { id: "p4", category_id: "pizza", name: "4 сыра", weight: "300 гр", price: 360, is_stopped: false, sort_order: 4, description: null },
  { id: "p5", category_id: "pizza", name: "Курица-бекон", weight: "350 гр", price: 410, is_stopped: false, sort_order: 5, description: null },
  { id: "p6", category_id: "pizza", name: "Карбонара", weight: "330 гр", price: 510, is_stopped: false, sort_order: 6, description: null },
  { id: "p7", category_id: "pizza", name: "Мясная", weight: "420 гр", price: 600, is_stopped: false, sort_order: 7, description: null },
  { id: "p8", category_id: "pizza", name: "Лосось с крем-чизом", weight: "330 гр", price: 600, is_stopped: true, sort_order: 8, description: null },

  // === Супы ===
  { id: "s1", category_id: "soups", name: "Бульон куриный", weight: "300 гр", price: 200, is_stopped: false, sort_order: 1, description: null },
  { id: "s2", category_id: "soups", name: "Лапша с курицей", weight: "270/145 гр", price: 330, is_stopped: false, sort_order: 2, description: null },
  { id: "s3", category_id: "soups", name: "Окрошка с курицей", weight: "200/135 гр", price: 280, is_stopped: false, sort_order: 3, description: null },
  { id: "s4", category_id: "soups", name: "Окрошка с лососем", weight: "200/135 гр", price: 370, is_stopped: false, sort_order: 4, description: null },
  { id: "s5", category_id: "soups", name: "Сырный суп с беконом", weight: "300/30 гр", price: 360, is_stopped: false, sort_order: 5, description: null },
  { id: "s6", category_id: "soups", name: "Борщ с говядиной", weight: "300/80/40 гр", price: 385, is_stopped: false, sort_order: 6, description: null },
  { id: "s7", category_id: "soups", name: "Том Ям", weight: "300/80/40 гр", price: 385, is_stopped: false, sort_order: 7, description: null },
  { id: "s8", category_id: "soups", name: "Грибной крем-суп", weight: "300/5 гр", price: 420, is_stopped: false, sort_order: 8, description: null },
  { id: "s9", category_id: "soups", name: "Уха", weight: "300 гр", price: 460, is_stopped: false, sort_order: 9, description: null },

  // === Салаты ===
  { id: "sa1", category_id: "salads", name: "Овощной", weight: "150 гр", price: 190, is_stopped: false, sort_order: 1, description: null },
  { id: "sa2", category_id: "salads", name: "Салат с семечками", weight: "160 гр", price: 260, is_stopped: false, sort_order: 2, description: null },
  { id: "sa3", category_id: "salads", name: "Цезарь с сыром", weight: "240 гр", price: 360, is_stopped: false, sort_order: 3, description: null },
  { id: "sa4", category_id: "salads", name: "Цезарь с баклажанами", weight: "280 гр", price: 360, is_stopped: false, sort_order: 4, description: null },
  { id: "sa5", category_id: "salads", name: "Цезарь с баклажанами и курицей", weight: "280 гр", price: 360, is_stopped: false, sort_order: 5, description: null },
  { id: "sa6", category_id: "salads", name: "Греческий", weight: "250 гр", price: 360, is_stopped: false, sort_order: 6, description: null },
  { id: "sa7", category_id: "salads", name: "Цезарь с курицей", weight: "280 гр", price: 385, is_stopped: false, sort_order: 7, description: null },
  { id: "sa8", category_id: "salads", name: "Салат с лососем", weight: "200 гр", price: 470, is_stopped: false, sort_order: 8, description: null },
  { id: "sa9", category_id: "salads", name: "Салат с креветкой", weight: "200 гр", price: 470, is_stopped: false, sort_order: 9, description: null },
  { id: "sa10", category_id: "salads", name: "Салат с лососем и креветками", weight: "270 гр", price: 470, is_stopped: false, sort_order: 10, description: null },

  // === Картофельные вафли ===
  { id: "w1", category_id: "waffles", name: "Вафли с курицей", weight: "290 гр", price: 400, is_stopped: false, sort_order: 1, description: null },
  { id: "w2", category_id: "waffles", name: "Вафли с лососем", weight: "270 гр", price: 495, is_stopped: false, sort_order: 2, description: null },
  { id: "w3", category_id: "waffles", name: "Вафли с креветкой", weight: "260 гр", price: 495, is_stopped: false, sort_order: 3, description: null },

  // === Сэндвичи ===
  { id: "sw1", category_id: "sandwiches", name: "Сэндвич с ветчиной", weight: "240 гр", price: 330, is_stopped: false, sort_order: 1, description: null },
  { id: "sw2", category_id: "sandwiches", name: "Сэндвич с беконом и курицей", weight: "310 гр", price: 360, is_stopped: false, sort_order: 2, description: null },
  { id: "sw3", category_id: "sandwiches", name: "Сэндвич с лососем", weight: "270 гр", price: 360, is_stopped: false, sort_order: 3, description: null },
  { id: "sw4", category_id: "sandwiches", name: "Сэндвич Филадельфия", weight: "280 гр", price: 460, is_stopped: false, sort_order: 4, description: null },

  // === Пасты ===
  { id: "pa1", category_id: "pasta", name: "Паста с фрикадельками", weight: "300 гр", price: 350, is_stopped: false, sort_order: 1, description: null },
  { id: "pa2", category_id: "pasta", name: "Паста со сливочным соусом", weight: "280 гр", price: 390, is_stopped: false, sort_order: 2, description: null },
  { id: "pa3", category_id: "pasta", name: "Паста с овощами по-азиатски", weight: "330 гр", price: 435, is_stopped: false, sort_order: 3, description: null },
  { id: "pa4", category_id: "pasta", name: "Паста с песто и курицей", weight: "250 гр", price: 450, is_stopped: false, sort_order: 4, description: null },
  { id: "pa5", category_id: "pasta", name: "Паста с курицей и грибами", weight: "320 гр", price: 450, is_stopped: false, sort_order: 5, description: null },
  { id: "pa6", category_id: "pasta", name: "Паста Карбонара", weight: "310 гр", price: 450, is_stopped: false, sort_order: 6, description: null },
  { id: "pa7", category_id: "pasta", name: "Паста по-азиатски", weight: "360 гр", price: 450, is_stopped: false, sort_order: 7, description: null },
  { id: "pa8", category_id: "pasta", name: "Паста с креветками", weight: "310 гр", price: 495, is_stopped: false, sort_order: 8, description: null },
  { id: "pa9", category_id: "pasta", name: "Паста с лососем и брокколи", weight: "370 гр", price: 560, is_stopped: false, sort_order: 9, description: null },

  // === Основные блюда ===
  { id: "m1", category_id: "mains", name: "Картофель фри", weight: "150/50 гр", price: 210, is_stopped: false, sort_order: 1, description: null },
  { id: "m2", category_id: "mains", name: "Картофельное пюре", weight: "200 гр", price: 350, is_stopped: false, sort_order: 2, description: null },
  { id: "m3", category_id: "mains", name: "Свинина с рисом в азиатском стиле", weight: "150/130/50 гр", price: 395, is_stopped: false, sort_order: 3, description: null },
  { id: "m4", category_id: "mains", name: "Куриная котлета с фри и кетчупом", weight: "180/50 гр", price: 460, is_stopped: false, sort_order: 4, description: null },
  { id: "m5", category_id: "mains", name: "Куриная котлета с овощным миксом", weight: "140/100/30 гр", price: 460, is_stopped: false, sort_order: 5, description: null },
  { id: "m6", category_id: "mains", name: "Куриная котлета с рисом и грибным соусом", weight: "140/100/50 гр", price: 460, is_stopped: false, sort_order: 6, description: null },
  { id: "m7", category_id: "mains", name: "Стейк из свинины со сливочным соусом", weight: "160/40 гр", price: 390, is_stopped: false, sort_order: 7, description: null },
  { id: "m8", category_id: "mains", name: "Котлета по-киевски с пюре", weight: "120/180/100 гр", price: 420, is_stopped: false, sort_order: 8, description: null },
  { id: "m9", category_id: "mains", name: "Котлета по-киевски с рисом и салатом", weight: "120/150/100 гр", price: 435, is_stopped: false, sort_order: 9, description: null },
  { id: "m10", category_id: "mains", name: "Котлеты из трески с пюре", weight: "110/180/40 гр", price: 490, is_stopped: false, sort_order: 10, description: null },
  { id: "m11", category_id: "mains", name: "Треска с рисом и сливочным соусом", weight: "100/150/50 гр", price: 540, is_stopped: false, sort_order: 11, description: null },
  { id: "m12", category_id: "mains", name: "Лосось с рисом и брокколи", weight: "80/150/50 гр", price: 680, is_stopped: false, sort_order: 12, description: null },

  // === Кофе ===
  { id: "c1", category_id: "coffee", name: "Эспрессо", weight: null, price: 200, is_stopped: false, sort_order: 1, description: null },
  { id: "c2", category_id: "coffee", name: "Эспрессо-тоник", weight: "270 мл", price: 270, is_stopped: false, sort_order: 2, description: null },
  { id: "c3", category_id: "coffee", name: "Американо", weight: null, price: 220, is_stopped: false, sort_order: 3, description: null },
  { id: "c4", category_id: "coffee", name: "Капучино", weight: null, price: 220, is_stopped: false, sort_order: 4, description: null },
  { id: "c5", category_id: "coffee", name: "Латте / Айс-латте", weight: null, price: 250, is_stopped: false, sort_order: 5, description: null },
  { id: "c6", category_id: "coffee", name: "Флэт Уайт", weight: "260 мл", price: 260, is_stopped: false, sort_order: 6, description: null },
  { id: "c7", category_id: "coffee", name: "Латте-матча", weight: "260 мл", price: 260, is_stopped: false, sort_order: 7, description: null },
  { id: "c8", category_id: "coffee", name: "Какао", weight: null, price: 275, is_stopped: false, sort_order: 8, description: null },
  { id: "c9", category_id: "coffee", name: "Раф", weight: null, price: 275, is_stopped: false, sort_order: 9, description: null },
  { id: "c10", category_id: "coffee", name: "Бамбл", weight: "330 мл", price: 330, is_stopped: false, sort_order: 10, description: null },
  { id: "c11", category_id: "coffee", name: "Глясе", weight: "330 мл", price: 330, is_stopped: false, sort_order: 11, description: null },

  // === Авторские напитки ===
  { id: "a1", category_id: "author", name: "Латте мёд-корица", weight: "300 мл", price: 310, is_stopped: false, sort_order: 1, description: null },
  { id: "a2", category_id: "author", name: "Латте со ирисом", weight: "300 мл", price: 310, is_stopped: false, sort_order: 2, description: null },
  { id: "a3", category_id: "author", name: "Латте кедровый", weight: "300 мл", price: 330, is_stopped: false, sort_order: 3, description: null },
  { id: "a4", category_id: "author", name: "Латте итальянский", weight: "300 мл", price: 385, is_stopped: false, sort_order: 4, description: null },
  { id: "a5", category_id: "author", name: "Раф арахис-карамель", weight: "300 мл", price: 385, is_stopped: false, sort_order: 5, description: null },
  { id: "a6", category_id: "author", name: "Раф фисташковый", weight: "300 мл", price: 385, is_stopped: false, sort_order: 6, description: null },
  { id: "a7", category_id: "author", name: "Банановый какао", weight: "300 мл", price: 285, is_stopped: false, sort_order: 7, description: null },

  // === Чай ===
  { id: "t1", category_id: "tea", name: "Чай чашка", weight: null, price: 95, is_stopped: false, sort_order: 1, description: null },
  { id: "t2", category_id: "tea", name: "Чай чайник", weight: null, price: 220, is_stopped: false, sort_order: 2, description: null },
  { id: "t3", category_id: "tea", name: "Облепиховый чай", weight: "400 мл", price: 275, is_stopped: false, sort_order: 3, description: null },
  { id: "t4", category_id: "tea", name: "Имбирный чай", weight: "400 мл", price: 275, is_stopped: false, sort_order: 4, description: null },
  { id: "t5", category_id: "tea", name: "Чай манго-маракуйя", weight: "400 мл", price: 390, is_stopped: false, sort_order: 5, description: null },
  { id: "t6", category_id: "tea", name: "Чай ананас-банан", weight: "400 мл", price: 390, is_stopped: false, sort_order: 6, description: null },
  { id: "t7", category_id: "tea", name: "Чай с лепестками розы", weight: "400 мл", price: 390, is_stopped: false, sort_order: 7, description: null },
  { id: "t8", category_id: "tea", name: "Чай имбирь-лемонграсс", weight: "400 мл", price: 390, is_stopped: false, sort_order: 8, description: null },

  // === Другие напитки ===
  { id: "d1", category_id: "drinks", name: "Сок в ассортименте", weight: "200/300 мл", price: 200, is_stopped: false, sort_order: 1, description: null },
  { id: "d2", category_id: "drinks", name: "Компот", weight: "300 мл", price: 150, is_stopped: false, sort_order: 2, description: null },
  { id: "d3", category_id: "drinks", name: "Морс облепиховый", weight: "300 мл", price: 200, is_stopped: false, sort_order: 3, description: null },
  { id: "d4", category_id: "drinks", name: "Квас", weight: "300 мл", price: 200, is_stopped: false, sort_order: 4, description: null },
  { id: "d5", category_id: "drinks", name: "Эвервесс Кола", weight: "500 мл", price: 200, is_stopped: false, sort_order: 5, description: null },

  // === Холодные напитки ===
  { id: "cl1", category_id: "cold", name: "Смузи клубника-банан", weight: "300 мл", price: 330, is_stopped: false, sort_order: 1, description: null },
  { id: "cl2", category_id: "cold", name: "Смузи манго-кокос", weight: "300 мл", price: 330, is_stopped: false, sort_order: 2, description: null },
  { id: "cl3", category_id: "cold", name: "Смузи малина", weight: "300 мл", price: 330, is_stopped: false, sort_order: 3, description: null },
  { id: "cl4", category_id: "cold", name: "Лимонад классик", weight: "300 мл", price: 330, is_stopped: false, sort_order: 4, description: null },
  { id: "cl5", category_id: "cold", name: "Лимонад манго-маракуйя", weight: "300 мл", price: 330, is_stopped: false, sort_order: 5, description: null },
  { id: "cl6", category_id: "cold", name: "Мохито классик", weight: "300 мл", price: 330, is_stopped: false, sort_order: 6, description: null },
  { id: "cl7", category_id: "cold", name: "Мохито клубничный", weight: "300 мл", price: 330, is_stopped: false, sort_order: 7, description: null },
];

export const MODIFIER_GROUPS: ModifierGroup[] = [
  // Капучино — объём
  {
    id: "mg1", menu_item_id: "c4", name: "Объём", type: "radio", is_required: true, sort_order: 1,
    options: [
      { id: "mo1", group_id: "mg1", name: "200 мл", price_adjustment: 220, is_default: true, sort_order: 1 },
      { id: "mo2", group_id: "mg1", name: "300 мл", price_adjustment: 250, is_default: false, sort_order: 2 },
      { id: "mo3", group_id: "mg1", name: "400 мл", price_adjustment: 280, is_default: false, sort_order: 3 },
    ],
  },
  // Капучино — добавки
  {
    id: "mg2", menu_item_id: "c4", name: "Добавки", type: "checkbox", is_required: false, sort_order: 2,
    options: [
      { id: "mo4", group_id: "mg2", name: "Альтернативное молоко", price_adjustment: 80, is_default: false, sort_order: 1 },
    ],
  },
  // Латте — объём
  {
    id: "mg3", menu_item_id: "c5", name: "Объём", type: "radio", is_required: true, sort_order: 1,
    options: [
      { id: "mo5", group_id: "mg3", name: "300 мл", price_adjustment: 250, is_default: true, sort_order: 1 },
      { id: "mo6", group_id: "mg3", name: "400 мл", price_adjustment: 280, is_default: false, sort_order: 2 },
    ],
  },
  // Латте — добавки
  {
    id: "mg4", menu_item_id: "c5", name: "Добавки", type: "checkbox", is_required: false, sort_order: 2,
    options: [
      { id: "mo7", group_id: "mg4", name: "Альтернативное молоко", price_adjustment: 80, is_default: false, sort_order: 1 },
    ],
  },
  // Раф — объём
  {
    id: "mg5", menu_item_id: "c9", name: "Объём", type: "radio", is_required: true, sort_order: 1,
    options: [
      { id: "mo8", group_id: "mg5", name: "300 мл", price_adjustment: 275, is_default: true, sort_order: 1 },
      { id: "mo9", group_id: "mg5", name: "400 мл", price_adjustment: 330, is_default: false, sort_order: 2 },
    ],
  },
  // Раф — добавки
  {
    id: "mg6", menu_item_id: "c9", name: "Добавки", type: "checkbox", is_required: false, sort_order: 2,
    options: [
      { id: "mo10", group_id: "mg6", name: "Альтернативное молоко", price_adjustment: 80, is_default: false, sort_order: 1 },
    ],
  },
  // Каши — растительное молоко
  {
    id: "mg7", menu_item_id: "b9", name: "Добавки", type: "checkbox", is_required: false, sort_order: 1,
    options: [
      { id: "mo11", group_id: "mg7", name: "На растительном молоке", price_adjustment: 40, is_default: false, sort_order: 1 },
    ],
  },
  {
    id: "mg8", menu_item_id: "b10", name: "Добавки", type: "checkbox", is_required: false, sort_order: 1,
    options: [
      { id: "mo12", group_id: "mg8", name: "На растительном молоке", price_adjustment: 40, is_default: false, sort_order: 1 },
    ],
  },
  {
    id: "mg9", menu_item_id: "b11", name: "Добавки", type: "checkbox", is_required: false, sort_order: 1,
    options: [
      { id: "mo13", group_id: "mg9", name: "На растительном молоке", price_adjustment: 40, is_default: false, sort_order: 1 },
    ],
  },
  {
    id: "mg10", menu_item_id: "b12", name: "Добавки", type: "checkbox", is_required: false, sort_order: 1,
    options: [
      { id: "mo14", group_id: "mg10", name: "На растительном молоке", price_adjustment: 40, is_default: false, sort_order: 1 },
    ],
  },
];
