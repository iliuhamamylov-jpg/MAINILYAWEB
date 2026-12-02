// Выбирает все подходящие узлы через querySelectorAll и преобразует коллекцию в массив.
const selectAll = (selector, root = document) => [...root.querySelectorAll(selector)];
// Преобразует число в строку и дополняет его нулём до двух знаков с помощью padStart.
const twoDigits = (number) => String(number).padStart(2, "0");

// Заполняет атрибуты действий на карточке концерта и выставляет состояние кнопки избранного.
function wireConcert(card, concert) {
  setPhoto(select("img", card), concert);
  selectAll("[data-open]", card).forEach((button) => {
    button.dataset.open = concert.id;
  });
  const buy = select(".show-ticket__buy, .chart-ticket__buy, .listing-buy, .schedule-ticket__booking button, .favorite-actions [data-open]", card);
  if (buy && !canBook(concert)) buy.textContent = "О концерте →";
  const favorite = select("[data-fav]", card);
  if (favorite) {
    favorite.dataset.fav = concert.id;
    favorite.setAttribute("aria-label", "Избранное: " + concert.name);
    favorite.setAttribute("aria-pressed", account.favorites.includes(concert.id));
  }
  setText(card, "[data-venue]", concert.venue);
}

// Собирает слайдер, популярные события и рейтинг из каталога, используя map, sort, Set и DOM-шаблоны.
function initializeHome() {
  const hero = select("#hero");
  const slides = ["pharaoh", "guf", "aquarium", "t-fest", "9gramm"]
    .map((id) => concerts.find((concert) => concert.id === id))
    .filter(Boolean);
  const buttons = select(".slide-buttons", hero);
  let active = 0;
  // Нормализует индекс слайда по кругу, обновляет афишу и текущее состояние кнопок.
  function showSlide(index) {
    active = (index + slides.length) % slides.length;
    const concert = slides[active];
    select("source", hero).srcset = "assets/" + concert.image + ".jpg";
    select("img", hero).src = "assets/slide-" + concert.id + ".jpg";
    setText(hero, "h1", concert.name);
    setText(hero, "[data-date]", formatDate(concert));
    setText(hero, "[data-venue]", concert.venue);
    const buy = select("[data-open]", hero);
    buy.dataset.open = concert.id;
    buy.firstChild.textContent = canBook(concert) ? "Купить билет " : "О концерте ";
    setText(hero, ".slide-position b", twoDigits(active + 1));
    setText(hero, ".slide-position > span", "/ " + twoDigits(slides.length));
    [...buttons.children].forEach((button, position) =>
      button.setAttribute("aria-pressed", position === active),
    );
  }
  hero.hidden = !slides.length;
  if (slides.length) {
    slides.forEach((concert, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", concert.name);
      // Открывает соответствующий слайд при выборе его индикатора.
      button.onclick = () => showSlide(index);
      buttons.append(button);
    });
    selectAll("[data-slide]", hero).forEach((button) => {
      // Переходит к соседнему слайду по направлению из data-slide.
      button.onclick = () => showSlide(active + Number(button.dataset.slide));
    });
    showSlide(0);
  }

  const ranked = [...concerts].sort((a, b) => b.count - a.count);
  const rankedArtists = [...new Set(ranked.map((concert) => concert.artist))]
    .map((artist) => ranked.find((concert) => concert.artist === artist));
  const track = select("#top");
  const topCards = ranked.slice(0, 10).map((concert) => {
    const card = cloneTemplate("top-event-card");
    wireConcert(card, concert);
    setText(card, "h3 span", concert.name);
    setText(card, "time strong", formatDate(concert));
    setText(card, "time span", concert.time);
    return card;
  });
  track.replaceChildren(...topCards);
  const topPages = select(".top-events__pages");
  // Вычисляет страницу по scrollLeft и ширине ленты, затем обновляет кнопки пагинации.
  function updateTopPages() {
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const lastPage = Math.ceil(max / (track.clientWidth || 1));
    const page = max && track.scrollLeft >= max - 1
      ? lastPage
      : Math.round(track.scrollLeft / (track.clientWidth || 1));
    setText(document, ".top-events__count", twoDigits(page + 1) + " / " + twoDigits(lastPage + 1));
    if (topPages.children.length !== lastPage + 1) {
      topPages.replaceChildren(...Array.from({ length: lastPage + 1 }, (_, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("aria-label", "Страница " + (index + 1));
        // Плавно прокручивает ленту к странице, вычисленной по её индексу и ширине.
        button.onclick = () => track.scrollTo({ left: index * track.clientWidth, behavior: "smooth" });
        return button;
      }));
    }
    [...topPages.children].forEach((button, index) =>
      button.setAttribute("aria-pressed", index === page),
    );
  }
  selectAll("[data-top]").forEach((button) => {
    // Прокручивает ленту на одну видимую страницу в заданном направлении.
    button.onclick = () => track.scrollBy({
      left: Number(button.dataset.top) * track.clientWidth,
      behavior: "smooth",
    });
  });
  track.addEventListener("scroll", updateTopPages);
  new ResizeObserver(updateTopPages).observe(track);
  updateTopPages();

  rankedArtists.forEach((concert, index) => {
    const row = cloneTemplate("chart-stat-row");
    setText(row, "[data-position]", index + 1);
    setText(row, "[data-name]", concert.name);
    setText(row, "[data-count]", concert.count.toLocaleString("ru-RU"));
    select("#chart-stats tbody").append(row);
    if (index >= 10) return;
    const card = cloneTemplate("chart-ticket");
    wireConcert(card, concert);
    card.classList.toggle("chart-ticket--lead", index === 0);
    setText(card, ".chart-ticket__rank", twoDigits(index + 1));
    setText(card, "h3 button", concert.name);
    setText(card, "[data-count]", concert.count.toLocaleString("ru-RU"));
    setText(card, "time", formatDate(concert));
    select(".artist-chart__list").append(card);
  });
  // Открывает модальное окно со статистикой артистов через showModal.
  select(".artist-chart__stats").onclick = () => select("#chart-stats").showModal();
  // Хранит выбранную дату в Date, подключает переключение месяцев и отрисовывает календарь.
  initializeCalendar();
}

function initializeCalendar() {
  const today = new Date();
  const calendar = select("#calendar");
  const days = select(".days", calendar);
  const weekdays = [...days.children];
  const events = select("#calendar-events");
  let selected = today;
  // Строит дни месяца через Date и показывает концерты выбранного дня через filter и map.
  function render() {
    const year = selected.getFullYear();
    const month = selected.getMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    setText(calendar, ".month b", first.toLocaleDateString("ru-RU", { month: "long", year: "numeric" }));
    days.replaceChildren(...weekdays);
    for (let day = 1; day <= new Date(year, month + 1, 0).getDate(); day++) {
      const button = cloneTemplate("calendar-day");
      button.textContent = day;
      button.setAttribute("aria-pressed", day === selected.getDate());
      if (day === 1) button.style.gridColumnStart = offset + 1;
      // Выбирает день календаря и перерисовывает список событий на эту дату.
      button.onclick = () => {
        selected = new Date(year, month, day);
        // Читает параметры через FormData, отбирает и сортирует концерты через filter и sort, выводит страницу через slice.
        render();
        select('[aria-pressed="true"]', days).focus();
      };
      days.append(button);
    }
    setText(calendar, "#calendar-title span", selected.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }));
    const date = selected.toDateString();
    const rows = concerts.filter((concert) => concert.date.toDateString() === date).map((concert) => {
      const row = cloneTemplate("event-row");
      wireConcert(row, concert);
      setText(row, "h4", concert.name);
      setText(row, "time", concert.time);
      setText(row, "[data-price]", formatPrice(concert.price));
      return row;
    });
    events.replaceChildren(...rows);
    if (!rows.length) events.textContent = "На эту дату концертов нет.";
  }
  selectAll("[data-month]", calendar).forEach((button) => {
    // Сдвигает выбранную дату на соседний месяц и перерисовывает календарь.
    button.onclick = () => {
      selected = new Date(selected.getFullYear(), selected.getMonth() + Number(button.dataset.month), 1);
      render();
    };
  });
  render();
}

// Создаёт варианты фильтров из уникальных значений каталога и подключает фильтрацию и пагинацию.
function initializeCatalog() {
  const listingDate = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
  });
  const filters = select("#filters");
  const queryInput = select("#query");
  if (new URLSearchParams(location.search).has("search")) {
    queryInput.closest("label").hidden = false;
    queryInput.focus();
  }
  const results = select("#results");
  const pagination = select(".listing-pagination");
  const pageNumbers = select("[data-page-numbers]", pagination);
  const price = filters.elements.price;
  price.max = String(Math.max(10000, ...concerts.map((concert) => concert.price)));
  price.defaultValue = price.max;
  let page = 0;
  for (const field of ["venue", "genre"]) {
    const choices = select('[data-choices="' + field + '"]', filters);
    const values = [...new Set(concerts.map((concert) => concert[field]))].sort((a, b) => a.localeCompare(b, "ru"));
    for (const value of values) {
      const choice = cloneTemplate("filter-choice");
      const input = select("input", choice);
      input.name = field;
      input.value = value;
      setText(choice, "span", value);
      choices.append(choice);
    }
  }
  function render() {
    const values = new FormData(filters);
    const query = queryInput.value.trim().toLocaleLowerCase("ru");
    const venues = values.getAll("venue");
    const genres = values.getAll("genre");
    const date = values.get("date");
    const limit = Number(price.value);
    setText(filters, "#limit", limit.toLocaleString("ru-RU"));
    select(".listing-reset", filters).hidden =
      !(query || date || venues.length || genres.length || limit !== Number(price.max));
    const filtered = concerts.filter((concert) =>
      (concert.name + " " + concert.venue).toLocaleLowerCase("ru").includes(query) &&
      (!date || concert.date.toLocaleDateString("sv-SE") === date) &&
      (!venues.length || venues.includes(concert.venue)) &&
      (!genres.length || genres.includes(concert.genre)) &&
      concert.price <= limit
    );
    filtered.sort(select("#sort").value === "price"
      ? (a, b) => a.price - b.price || a.date - b.date
      : (a, b) => a.date - b.date);
    const size = Number(select("#page-size").value);
    const count = Math.max(1, Math.ceil(filtered.length / size));
    page = Math.min(Math.max(page, 0), count - 1);
    results.replaceChildren(...filtered.slice(page * size, (page + 1) * size).map((concert) => {
      const row = cloneTemplate("listing-row");
      wireConcert(row, concert);
      setText(row, "h2 button", concert.name);
      const date = select("time", row);
      date.dateTime = concert.date.toLocaleDateString("sv-SE") + "T" + concert.time;
      setText(date, "strong", listingDate.format(concert.date));
      setText(date, "span", concert.date.getFullYear() + " · " + concert.time);
      setText(row, "[data-price]", "от " + formatPrice(concert.price));
      return row;
    }));
    select(".listing-empty").hidden = Boolean(filtered.length);
    pagination.hidden = !filtered.length;
    pageNumbers.replaceChildren(...Array.from({ length: count }, (_, index) => {
      const button = cloneTemplate("listing-page");
      button.textContent = index + 1;
      if (index === page) button.setAttribute("aria-current", "page");
      // Меняет номер страницы результатов и вызывает render.
      button.onclick = () => { page = index; render(); };
      return button;
    }));
    select('[data-step="-1"]', pagination).disabled = page === 0;
    select('[data-step="1"]', pagination).disabled = page === count - 1;
  }
  // Сбрасывает индекс страницы при смене фильтров и повторно запускает render.
  function resetPage() {
    page = 0;
    render();
  }
  // Предотвращает перезагрузку страницы при отправке формы фильтров.
  filters.addEventListener("submit", (event) => event.preventDefault());
  filters.addEventListener("input", resetPage);
  // Сбрасывает пагинацию после того, как браузер восстановит значения полей.
  filters.addEventListener("reset", () => setTimeout(resetPage, 0));
  select("#page-size").onchange = resetPage;
  selectAll("[data-step]", pagination).forEach((button) => {
    // Переключает страницу результатов по направлению из data-step.
    button.onclick = () => { page += Number(button.dataset.step); render(); };
  });
  render();
}

// Подключает переключение вкладок по hashchange и запускает загрузку предложений перепродажи.
function initializeResale() {
  const market = select("#resale");
  const status = select("#market-status");
  // Определяет активную вкладку, запрашивает предложения через requestApi и строит карточки покупки.
  async function openTab() {
    const selling = location.hash === "#resale";
    market.hidden = !selling;
    select("#primary-listing").hidden = selling;
    selectAll(".market-tabs a").forEach((link) => {
      if (link.hash === location.hash || (!selling && !link.hash)) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    if (!selling) return;
    try {
      const offers = await requestApi("resale");
      status.textContent = offers.length ? "" : "Пока нет билетов на перепродаже.";
      select("#offers").replaceChildren(...offers.map((offer) => {
        const concert = findConcert(offer.event);
        const row = cloneTemplate("market-row");
        setPhoto(select("img", row), concert);
        setText(row, "h3", concert.name);
        setText(row, "[data-meta]", formatDate(concert) + " · " + concert.venue);
        setText(row, "[data-seat]", formatSeat(offer.seat));
        setText(row, "strong", formatPrice(offer.price));
        const buy = select("[data-buy-offer]", row);
        buy.disabled = Boolean(offer.mine);
        // Регистрирует запрос на покупку и показывает ожидание решения продавца.
        buy.onclick = async () => {
          buy.disabled = true;
          try {
            await requireAccount(async () => {
              await account.update("resale/buy", { id: offer.id });
              await openTab();
              status.textContent = "Запрос отправлен. Статус можно проверить в личном кабинете. Билет появится после подтверждения продавцом.";
            });
          } catch (error) {
            status.textContent = error.message;
          } finally {
            buy.disabled = false;
          }
        };
        return row;
      }));
    } catch (error) {
      status.textContent = error.message;
    }
  }
  window.addEventListener("hashchange", openTab);
  openTab();
}

// Проверяет состояние брони, дату события и признаки использования билетов и возвращает подпись для кабинета.
function ticketStatus(ticket) {
  if (ticket.status === "event-cancelled") return "Концерт отменён";
  if (ticket.status === "cancelled") return "Бронь отменена";
  if (ticket.status === "active" && ticket.admissions.every((admission) => admission.usedAt) && ticket.admissions.length)
    return "Билет использован";
  if (ticket.admissions.some((admission) => admission.requestId))
    return "Есть запрос на покупку";
  if (ticket.status === "active" && ticket.admissions.some((admission) => admission.offer))
    return "На перепродаже";
  return "Забронировано";
}

// Клонирует шаблон кабинета и заполняет профиль, список билетов и избранное из состояния аккаунта.
function renderProfile(message = "") {
  const content = cloneTemplate("account-layout");
  select("#main").replaceChildren(content);
  const profile = account.profile;
  select(".account-identity", content).hidden = !profile;
  select(".account-welcome", content).hidden = Boolean(profile);
  if (profile) {
    setText(content, "[data-account-name]", profile.name);
    setText(content, ".account-role", profile.role === "admin" ? "Администратор" : "Зритель");
    setText(content, "[data-email]", profile.email);
    setText(content, "[data-phone]", profile.phone || "Не указан");
    select("[data-admin]", content).hidden = profile.role !== "admin";
  }
  select("[data-account-sections]", content).hidden = !profile;
  if (!profile) return;
  const notice = select("[data-account-message]", content);
  notice.textContent = message;
  notice.hidden = !message;
  renderPendingPurchases(content);
  const tickets = account.tickets.filter((ticket) => findConcert(ticket.id));
  setText(content, "[data-ticket-count]", String(tickets.length).padStart(2, "0"));
  select("[data-empty-tickets]", content).hidden = tickets.length > 0;
  tickets.forEach((ticket) => {
    const concert = findConcert(ticket.id);
    const row = cloneTemplate("account-ticket");
    setPhoto(select("img", row), concert);
    setText(row, "h3", concert.name);
    setText(row, "[data-date]", formatDate(concert));
    setText(row, "[data-time]", concert.time);
    setText(row, "[data-venue]", concert.venue);
    setText(row, "[data-status]", ticketStatus(ticket));
    const seats = ticket.seats.map(formatSeat).join("; ");
    setText(row, "[data-seats]", seats);
    select("[data-seats]", row).title = seats;
    setText(row, "[data-total]", formatPrice(ticket.total));
    select("[data-ticket]", row).dataset.ticket = ticket.key;
    row.classList.toggle("is-cancelled", ticket.status !== "active");
    select(".account-tickets", content).append(row);
  });
  const favorites = concerts.filter((concert) => account.favorites.includes(concert.id));
  setText(content, "[data-favorite-count]", String(favorites.length).padStart(2, "0"));
  select("[data-empty-favorites]", content).hidden = favorites.length > 0;
  favorites.forEach((concert) => {
    const row = cloneTemplate("account-favorite");
    setPhoto(select("img", row), concert);
    setText(row, "h3 button", concert.name);
    setText(row, "[data-date]", formatDate(concert) + " · " + concert.time);
    setText(row, "[data-price]", "от " + formatPrice(concert.price));
    wireConcert(row, concert);
    select("[data-fav]", row).setAttribute("aria-label", "Убрать из избранного: " + concert.name);
    select(".account-favorites", content).append(row);
  });
}

// Показывает ожидающие запросы отдельно от действительных билетов и позволяет покупателю их отозвать.
function renderPendingPurchases(content) {
  const section = select("[data-pending-purchases]", content);
  const list = select("[data-pending-list]", section);
  section.hidden = !account.pendingPurchases.length;
  for (const purchase of account.pendingPurchases) {
    const row = cloneTemplate("account-pending");
    const concert = parseConcert(purchase);
    setText(row, "h3", concert.name);
    setText(row, "[data-transfer-details]", [
      formatDate(concert), concert.time, concert.venue,
      formatSeat(purchase.seat), formatPrice(purchase.price),
    ].join(" · "));
    setText(row, "[data-transfer-status]", purchase.available
      ? "Ожидает подтверждения продавца. Билет пока недействителен."
      : "Передача недоступна. Билет по этому запросу не выдан.");
    const button = select("[data-withdraw-request]", row);
    button.onclick = async () => {
      button.disabled = true;
      try {
        await account.update("resale/dismiss", { id: purchase.offer, requestId: purchase.id });
        renderProfile("Запрос отозван.");
      } catch (error) {
        window.alert(error.message);
      } finally {
        button.disabled = false;
      }
    };
    list.append(row);
  }
}
