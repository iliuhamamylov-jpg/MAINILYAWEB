// Ищет первый элемент по CSS-селектору через querySelector в переданном корне или во всём документе.
const select = (selector, root = document) => root.querySelector(selector);
// Находит HTML-шаблон через getElementById и копирует его содержимое методом cloneNode.
function cloneTemplate(id) {
  return document.getElementById(id).content.firstElementChild.cloneNode(true);
}
// Находит вложенный элемент и записывает безопасный текст в textContent.
function setText(root, selector, value) {
  select(selector, root).textContent = value;
}
// Форматирует число методом toLocaleString для русской локали и добавляет знак рубля.
const formatPrice = (amount) => amount.toLocaleString("ru-RU") + " ₽";
// Выводит день, месяц и год через toLocaleDateString и удаляет сокращение года методом replace.
const formatDate = (concert) =>
  concert.date
    .toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .replace(" г.", "");
// Преобразует индекс в ряд и место: Math.floor делит на 16, остаток определяет место в ряду.
const formatSeat = (index) =>
  "Ряд " + (1 + Math.floor(index / 16)) + ", место " + (1 + (index % 16));
// Уточняет момент начала через Date.parse с часовым поясом и преобразует дату события в Date.
function parseConcert(record) {
  return {
    ...record,
    startsAt: record.startsAt ?? Date.parse(record.date + "T" + record.time + ":00+03:00"),
    date: new Date(record.date + "T12:00:00"),
  };
}
// Сравнивает время начала с Date.now и исключает отменённые концерты.
const canBook = (concert) => !concert.cancelled && concert.startsAt > Date.now();
// Отправляет GET или JSON POST через fetch, читает response.json и передаёт HTTP-ошибку с кодом.
async function requestApi(route, payload) {
  const options =
    payload === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        };
  const response = await fetch("/api/" + route, options);
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(result.error || "Не удалось выполнить запрос."),
      { status: response.status, code: result.code },
    );
  return result;
}
class Account {
  // Получает состояние аккаунта через requestApi и преобразует архив событий методом map.
  async refresh() {
    const state = await requestApi("account");
    this.profile = state.profile;
    this.tickets = state.tickets;
    this.pendingPurchases = state.pendingPurchases;
    this.favorites = state.favorites;
    this.archive = state.archived.map(parseConcert);
  }
  // Отправляет изменение через requestApi и перечитывает состояние через refresh.
  async update(route, payload) {
    await requestApi(route, payload);
    await this.refresh();
  }
}
const account = new Account();
let concerts = [];
// Ищет концерт по идентификатору методом find в каталоге и архиве аккаунта.
function findConcert(id) {
  return (
    concerts.find((concert) => concert.id === id) ||
    account.archive.find((concert) => concert.id === id)
  );
}
// Формирует путь к постеру из имени изображения концерта и назначает его свойству src.
function setPhoto(element, concert) {
  element.src = "assets/" + concert.image + ".jpg";
}
