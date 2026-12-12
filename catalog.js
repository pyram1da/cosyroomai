// Демонстрационные модели. Цены указаны в рублях, внешние габариты в сантиметрах.
// Для кроватей магазин фильтрует размер матраса, а план комнаты учитывает весь каркас.
// Ссылки открывают подборки похожих товаров. Цены и наличие уточняйте в магазине.
// Стили: 0 — скандинавский, 1 — минимализм, 2 — лофт.
window.CATALOG = [
  {
    id: 'sofa-0', kind: 'sofa', name: 'Диван «Лён»',
    price: 16990, w: 170, d: 85, style: 0, color: '#b4bfaa',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/divan-170sm/',
  },
  {
    id: 'sofa-1', kind: 'sofa', name: 'Диван «Фьорд»',
    price: 26990, w: 200, d: 94, style: 0, color: '#799695',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/divany-dlina-200-sm',
  },
  {
    id: 'sofa-2', kind: 'sofa', name: 'Диван «Контур»',
    price: 15990, w: 160, d: 82, style: 1, color: '#d3c7b9',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/divany-160-sm/',
  },
  {
    id: 'sofa-3', kind: 'sofa', name: 'Диван «Линия»',
    price: 23490, w: 190, d: 92, style: 1, color: '#979da3',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/promo/divany-190-sm/',
  },
  {
    id: 'sofa-4', kind: 'sofa', name: 'Диван «Терра»',
    price: 18990, w: 180, d: 88, style: 2, color: '#b67755',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/promo/divany-180-sm/',
  },
  {
    id: 'sofa-5', kind: 'sofa', name: 'Диван «Графит»',
    price: 28990, w: 210, d: 98, style: 2, color: '#616268',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/pramye-divany',
  },

  {
    id: 'bed-0', kind: 'bed', name: 'Кровать «Сосна»',
    price: 16490, w: 148, d: 207, style: 0, color: '#d5b990',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/krovati-140h200/',
  },
  {
    id: 'bed-1', kind: 'bed', name: 'Кровать «Облако»',
    price: 28490, w: 172, d: 215, style: 0, color: '#d6cbbd',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/krovati-dvuspalnye-160-200-sm-s-myagkim-izgolovem',
  },
  {
    id: 'bed-2', kind: 'bed', name: 'Кровать «Рама»',
    price: 15490, w: 126, d: 205, style: 1, color: '#e0ded7',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/krovat-120h200/',
  },
  {
    id: 'bed-3', kind: 'bed', name: 'Кровать «Плато»',
    price: 25490, w: 168, d: 210, style: 1, color: '#b7b9bd',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/krovati-s-podemnym-mekhanizmom-160-200',
  },
  {
    id: 'bed-4', kind: 'bed', name: 'Кровать «Орех»',
    price: 17990, w: 146, d: 208, style: 2, color: '#a57655',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/promo/online/byudshetnye-resheniya/krovati_i_matrasy/krovaty/?razmer=140h200_sm',
  },
  {
    id: 'bed-5', kind: 'bed', name: 'Кровать «Сланец»',
    price: 26490, w: 170, d: 212, style: 2, color: '#67696b',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/krovati-dvuspalnye-160-200-sm',
  },

  {
    id: 'desk-0', kind: 'desk', name: 'Письменный стол «Ясень»',
    price: 4790, w: 100, d: 55, style: 0, color: '#d4b68c',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/promo/pismennye-stoly-s-dlinoj-100-sm/',
  },
  {
    id: 'desk-1', kind: 'desk', name: 'Письменный стол «Ольха»',
    price: 9490, w: 125, d: 62, style: 0, color: '#bd9b77',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/pismennye-stoly',
  },
  {
    id: 'desk-2', kind: 'desk', name: 'Письменный стол «Лист»',
    price: 4290, w: 90, d: 50, style: 1, color: '#e7e5df',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/pismennyy-stol-90-sm/',
  },
  {
    id: 'desk-3', kind: 'desk', name: 'Письменный стол «Грань»',
    price: 8490, w: 120, d: 60, style: 1, color: '#bdbdba',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/kompyuternyy-stol-120-sm/',
  },
  {
    id: 'desk-4', kind: 'desk', name: 'Письменный стол «Цех»',
    price: 5490, w: 105, d: 56, style: 2, color: '#956749',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/promo/pismennye_stoly/?stil=loft',
  },
  {
    id: 'desk-5', kind: 'desk', name: 'Письменный стол «Атлас»',
    price: 10490, w: 135, d: 65, style: 2, color: '#755038',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/stoly-pismennye-i-kompyuternye',
  },

  {
    id: 'shelf-0', kind: 'shelf', name: 'Стеллаж «Берёза»',
    price: 3490, w: 60, d: 30, style: 0, color: '#dcc196',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/stellazh-shirina-60-sm/',
  },
  {
    id: 'shelf-1', kind: 'shelf', name: 'Стеллаж «Снег»',
    price: 7290, w: 80, d: 35, style: 0, color: '#eae7dd',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/belye-derevyannye-stellazhi/',
  },
  {
    id: 'shelf-2', kind: 'shelf', name: 'Стеллаж «Мел»',
    price: 3290, w: 60, d: 28, style: 1, color: '#e6e5df',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/stellazh-belyy-60-sm/',
  },
  {
    id: 'shelf-3', kind: 'shelf', name: 'Стеллаж «Ритм»',
    price: 6490, w: 85, d: 32, style: 1, color: '#d8d6cf',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/stellazh-otkrytyy-belyy/',
  },
  {
    id: 'shelf-4', kind: 'shelf', name: 'Стеллаж «Каркас»',
    price: 4490, w: 65, d: 33, style: 2, color: '#947055',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/stellazhi/?stil=loft',
  },
  {
    id: 'shelf-5', kind: 'shelf', name: 'Стеллаж «Уголь»',
    price: 10490, w: 90, d: 38, style: 2, color: '#484a4b',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/chernye-stellazhi',
  },

  {
    id: 'lamp-0', kind: 'lamp', name: 'Торшер «Луна»',
    price: 2490, w: 32, d: 32, style: 0, color: '#ebd9b8',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/torshery/',
  },
  {
    id: 'lamp-1', kind: 'lamp', name: 'Торшер «Тренога»',
    price: 6690, w: 47, d: 47, style: 0, color: '#c5a374',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/torshery',
  },
  {
    id: 'lamp-2', kind: 'lamp', name: 'Торшер «Луч»',
    price: 2190, w: 25, d: 25, style: 1, color: '#e9e9e6',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/tovary_dlya_doma/osveschenie/torshery/?tsvet=belyy',
  },
  {
    id: 'lamp-3', kind: 'lamp', name: 'Торшер «Дуга»',
    price: 5890, w: 42, d: 55, style: 1, color: '#b9bcbc',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/gostinaya/osveschenie_dlya_gostinoy/torshery/',
  },
  {
    id: 'lamp-4', kind: 'lamp', name: 'Торшер «Медь»',
    price: 2790, w: 29, d: 29, style: 2, color: '#af7452',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/tovary_dlya_doma/osveschenie/torshery/?stil=loft',
  },
  {
    id: 'lamp-5', kind: 'lamp', name: 'Торшер «Прожектор»',
    price: 7490, w: 46, d: 46, style: 2, color: '#525355',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/tovary_dlya_doma/osveschenie/torshery/',
  },

  {
    id: 'chair-0', kind: 'chair', name: 'Кресло «Шалфей»',
    price: 7490, w: 72, d: 76, style: 0, color: '#a4b19a',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/kresla-v-skandinavskom-stile/',
  },
  {
    id: 'chair-1', kind: 'chair', name: 'Кресло «Мох»',
    price: 20990, w: 84, d: 89, style: 0, color: '#76846a',
    shop: 'Divan.ru', url: 'https://www.divan.ru/category/kresla-v-skandinavskom-stile',
  },
  {
    id: 'chair-2', kind: 'chair', name: 'Кресло «Куб»',
    price: 6790, w: 68, d: 72, style: 1, color: '#a7a9ac',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/gostinaya/kresla/?tsvet=seryy',
  },
  {
    id: 'chair-3', kind: 'chair', name: 'Кресло «Овал»',
    price: 13490, w: 82, d: 84, style: 1, color: '#d6cfc3',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/kresla-sovremennye/',
  },
  {
    id: 'chair-4', kind: 'chair', name: 'Кресло «Седло»',
    price: 8490, w: 74, d: 78, style: 2, color: '#a26c48',
    shop: 'Ozon', url: 'https://www.ozon.ru/category/kreslo-mebelnoe/',
  },
  {
    id: 'chair-5', kind: 'chair', name: 'Кресло «Табак»',
    price: 16490, w: 86, d: 92, style: 2, color: '#755342',
    shop: 'Hoff', url: 'https://hoff.ru/catalog/gostinaya/kresla/',
  },
];
