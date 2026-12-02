class BookingDialog {
  // Находит окно через select, хранит выбранные кресла в Set и закрывает окно при клике по фону или кнопке закрытия.
  constructor() {
    this.panel = select("#panel");
    this.selectedSeats = new Set();
    this.panel.addEventListener("click", (event) => {
      if (event.target === this.panel || event.target.closest("[data-close]"))
        this.panel.close();
    });
  }
  // Клонирует шаблон, заменяет содержимое через replaceChildren и открывает диалог методом showModal.
  show(templateId, { concert, isWide = false } = {}) {
    const content = cloneTemplate(templateId),
      container = select(".dialog-content", this.panel);
    container.replaceChildren();
    if (concert) {
      const poster = cloneTemplate("poster");
      setPhoto(select("img", poster), concert);
      setText(poster, "strong", concert.name);
      container.append(poster);
    }
    container.append(content);
    this.panel.classList.toggle("wide", isWide);
    if (!this.panel.open) this.panel.showModal();
    return content;
  }
  // Находит концерт через findConcert, заполняет карточку и отключает переход к залу, если canBook возвращает false.
  showConcert(id) {
    this.concert = findConcert(id);
    const concert = this.concert,
      content = this.show("details", { concert });
    setText(content, "h2", "Концерт " + concert.name);
    setText(content, "[data-date]", formatDate(concert));
    setText(content, "[data-time]", concert.time);
    setText(content, "[data-venue]", concert.venue);
    setText(content, "[data-artist]", concert.name + " · " + concert.genre);
    setText(content, ".buy-row b", "от " + formatPrice(concert.price));
    if (!canBook(concert)) {
      select("[data-seats]", content).disabled = true;
      setText(content, "[data-seats]", "Бронирование закрыто");
    }
  }
  // Загружает цены и занятость через requestApi, строит 12 рядов из шаблонов и подключает управление видом.
  async openHall() {
    const concert = this.concert;
    if (!canBook(concert)) throw Error("Концерт уже начался. Бронирование закрыто.");
    const seatMap = await requestApi("hall/" + concert.id);
    if (this.concert !== concert) return;
    this.prices = seatMap.prices;
    this.selectedSeats.clear();
    const occupied = new Set(seatMap.occupied);
    const content = this.show("hall", { isWide: true });
    setText(content, "[data-hall-event]", concert.name + " · " + concert.venue);
    const rows = select("[data-rows]", content);
    for (let rowIndex = 0; rowIndex < 12; rowIndex++) {
      const row = cloneTemplate("seat-row");
      setText(row, "small", rowIndex + 1);
      for (let column = 0; column < 16; column++) {
        const index = rowIndex * 16 + column,
          button = cloneTemplate("seat");
        button.dataset.seat = index;
        button.disabled = occupied.has(index);
        setText(button, ".seat-number", column + 1);
        button.setAttribute(
          "aria-label",
          formatSeat(index) + ", " + (button.disabled ? "занято" : formatPrice(this.prices[index])),
        );
        button.title = button.getAttribute("aria-label");
        row.append(button);
      }
      rows.append(row);
    }
    setText(
      content,
      "aside small",
      "Свободно " +
        (this.prices.length - occupied.size) +
        " из " +
        this.prices.length,
    );
    bindHallView(content);
    this.updateSelection();
  }
  // Добавляет или удаляет индекс кресла в Set, меняет aria-pressed и обновляет сводку выбора.
  toggleSeat(button) {
    const index = Number(button.dataset.seat);
    if (this.selectedSeats.has(index)) this.selectedSeats.delete(index);
    else this.selectedSeats.add(index);
    button.setAttribute("aria-pressed", this.selectedSeats.has(index));
    this.updateSelection();
  }
  // Суммирует цены выбранных кресел с помощью reduce.
  get total() {
    return [...this.selectedSeats].reduce(
      (sum, index) => sum + this.prices[index],
      0,
    );
  }
  // Формирует список мест через map и join, показывает итог и отключает подтверждение при пустом выборе.
  updateSelection() {
    const summary = select("#panel [data-selected]");
    summary.textContent =
      [...this.selectedSeats]
        .map(
          (index) =>
            formatSeat(index) + " · " + formatPrice(this.prices[index]),
        )
        .join("\n") || "Выберите место на схеме.";
    setText(this.panel, "aside b", "Итого　" + formatPrice(this.total));
    select("[data-confirm]", this.panel).disabled = !this.selectedSeats.size;
  }
  // Повторно проверяет дату через canBook и показывает места и стоимость перед отправкой брони.
  confirmBooking() {
    if (!canBook(this.concert)) {
      this.showConcert(this.concert.id);
      throw Error("Концерт уже начался. Бронирование закрыто.");
    }
    const content = this.show("confirmation");
    setText(content, "h3", this.concert.name);
    setText(
      content,
      "[data-meta]",
      formatDate(this.concert) + " · " + this.concert.venue,
    );
    setText(
      content,
      "[data-selected]",
      [...this.selectedSeats].map(formatSeat).join("\n"),
    );
    setText(content, "b", formatPrice(this.total));
  }
  // Отправляет бронь через account.update, при конфликте перечитывает зал, а при закрытии показывает карточку концерта.
  async completeBooking() {
    const button = select("[data-book]", this.panel);
    if (button) button.disabled = true;
    try {
      await account.update("book", {
        id: this.concert.id,
        seats: [...this.selectedSeats],
        total: this.total,
      });
      this.show("booked");
    } catch (error) {
      if (error.code === "BOOKING_CLOSED" || !canBook(this.concert))
        this.showConcert(this.concert.id);
      else if (error.status === 409) await this.openHall();
      else this.confirmBooking();
      throw error;
    }
  }
  // Обновляет данные кабинета, находит билет через find и показывает коды входа, QR и доступные действия.
  async showTicket(key) {
    await account.refresh();
    const ticket = account.tickets.find((ticket) => ticket.key === key);
    if (!ticket) throw Error("Билет не найден.");
    const concert = findConcert(ticket.id),
      content = this.show("ticket-detail", { concert });
    setText(content, "h3", concert.name);
    setText(
      content,
      "[data-meta]",
      [formatDate(concert), concert.time, concert.venue].join(" · "),
    );
    setText(content, "[data-price]", formatPrice(ticket.total));
    setText(content, "[data-status]", ticketStatus(ticket));
    const cancel = select("[data-cancel]", content);
    cancel.dataset.cancel = key;
    cancel.hidden =
      ticket.status !== "active" ||
      ticket.admissions.some((admission) => admission.usedAt);
    for (const admission of ticket.admissions) {
      const section = cloneTemplate("admission");
      setText(section, "h3", formatSeat(admission.seat));
      setText(section, "strong", admission.code);
      if (admission.usedAt)
        setText(
          section,
          "b",
          "Использован · " + new Date(admission.usedAt).toLocaleString("ru-RU"),
        );
      else if (ticket.status === "active") {
        const image = select("img", section);
        image.hidden = Boolean(admission.offer);
        const sell = select("[data-sell]", section);
        sell.hidden = !admission.offer && !canBook(concert);
        sell.textContent = admission.offer
          ? "Снять с продажи"
          : "Выставить за " + formatPrice(admission.faceValue);
        // Подтверждает продажу, отправляет публикацию или снятие через requestApi и обновляет показанный билет.
        sell.onclick = async () => {
          if (
            !admission.offer &&
            !window.confirm(
              "Выставить билет? Пока он на продаже, вход по нему заблокирован. Когда зритель отправит запрос, подтвердите передачу в личном кабинете. Расчёты проходят вне сайта.",
            )
          )
            return;
          sell.disabled = true;
          try {
            await requestApi(
              admission.offer ? "resale/withdraw" : "resale/list",
              admission.offer
                ? { id: admission.offer }
                : { code: admission.code },
            );
            await this.showTicket(key);
          } catch (error) {
            window.alert(error.message);
          } finally {
            sell.disabled = false;
          }
        };
        if (admission.offer)
          setText(
            section,
            "b",
            "На продаже · " + formatPrice(admission.faceValue),
          );
        if (admission.requestId) {
          setText(section, "b", "Запрос от «" + admission.buyerName + "» · " + formatPrice(admission.faceValue));
          this.bindTransferDecision(section, admission, key, concert);
        }
        image.src = "/api/qr/" + admission.code;
      }
      select("[data-admissions]", content).append(section);
    }
  }
  // Отправляет решение продавца по конкретному запросу и обновляет кабинет после передачи.
  bindTransferDecision(section, admission, key, concert) {
    const confirm = select("[data-confirm-transfer]", section);
    const reject = select("[data-reject-transfer]", section);
    const sell = select("[data-sell]", section);
    confirm.hidden = !canBook(concert);
    reject.hidden = false;
    const decide = async (action, message) => {
      if (!window.confirm(message)) return;
      confirm.disabled = reject.disabled = sell.disabled = true;
      try {
        await account.update("resale/" + action, {
          id: admission.offer,
          requestId: admission.requestId,
        });
        refreshProfilePage(action === "confirm" ? "Билет передан покупателю." : "Запрос отклонён.");
        if (account.tickets.some((ticket) => ticket.key === key))
          await this.showTicket(key);
        else this.panel.close();
      } catch (error) {
        window.alert(error.message);
      } finally {
        confirm.disabled = reject.disabled = sell.disabled = false;
      }
    };
    confirm.onclick = () => decide("confirm", "Подтвердить передачу? Покупатель получит новый билет, а ваш код станет недействительным.");
    reject.onclick = () => decide("dismiss", "Отклонить запрос? Билет останется на перепродаже.");
  }
}
const bookingDialog = new BookingDialog();
// Подключает submit, собирает FormData через Object.fromEntries и выводит ошибку у формы.
function bindForm(form, submit) {
  // Перехватывает отправку, блокирует повторный клик и передаёт поля обработчику формы.
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = event.submitter || select(".pill", form);
    button.disabled = true;
    try {
      await submit(Object.fromEntries(new FormData(form)));
    } catch (error) {
      const alert = select("[role=alert]", form);
      if (alert) alert.textContent = error.message;
      else window.alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
}
// Проверяет data-page и перерисовывает кабинет через renderProfile, если он открыт.
function refreshProfilePage(message) {
  if (document.body.dataset.page === "profile") renderProfile(message);
}
// Настраивает поля входа или регистрации, отправляет данные через account.update и продолжает отложенное действие.
function showAuth(isRegister = false, onSuccess) {
  const form = bookingDialog.show("auth-form");
  select("[data-name]", form).hidden = !isRegister;
  form.elements.name.required = isRegister;
  form.elements.password.autocomplete = isRegister
    ? "new-password"
    : "current-password";
  setText(form, "h2", isRegister ? "Регистрация" : "Вход в кабинет");
  setText(form, ".pill", isRegister ? "Создать аккаунт" : "Войти");
  setText(
    form,
    ".auth-switch",
    isRegister ? "Уже есть аккаунт" : "Зарегистрироваться",
  );
  // Переключает форму входа и регистрации через showAuth.
  select(".auth-switch", form).onclick = () => showAuth(!isRegister, onSuccess);
  bindForm(form, async (values) => {
    await account.update(isRegister ? "register" : "login", values);
    bookingDialog.panel.close();
    refreshProfilePage();
    await onSuccess?.();
  });
}
// Выполняет действие для вошедшего пользователя или передаёт его в showAuth для запуска после входа.
function requireAccount(action) {
  return account.profile ? action() : showAuth(false, action);
}
// Заполняет форму текущими контактами, сохраняет через account.update и обновляет кабинет.
function editProfile() {
  const form = bookingDialog.show("edit-profile");
  for (const key of ["name", "email", "phone"])
    form.elements[key].value = account.profile[key];
  bindForm(form, async (values) => {
    await account.update("profile", values);
    bookingDialog.panel.close();
    renderProfile();
  });
}
// Меняет избранное через account.update и синхронизирует aria-pressed у кнопок с помощью querySelectorAll.
async function toggleFavorite(id) {
  await account.update("favorite", {
    id,
    enabled: !account.favorites.includes(id),
  });
  document
    .querySelectorAll("[data-fav]")
    .forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        account.favorites.includes(button.dataset.fav),
      ),
    );
  refreshProfilePage();
}
const actions = {
  // Открывает карточку концерта по идентификатору кнопки.
  open: (button) => bookingDialog.showConcert(button.dataset.open),
  // Меняет избранное после проверки входа через requireAccount.
  fav: (button) => requireAccount(() => toggleFavorite(button.dataset.fav)),
  // Открывает форму входа через showAuth.
  login: () => showAuth(),
  // Открывает форму регистрации через showAuth(true).
  register: () => showAuth(true),
  // Завершает сессию через account.update и перерисовывает кабинет.
  logout: async () => {
    await account.update("logout", {});
    renderProfile();
  },
  edit: editProfile,
  // Перечитывает состояние кабинета, чтобы показать новые запросы или полученный билет.
  refreshProfile: async () => {
    await account.refresh();
    refreshProfilePage("Данные обновлены.");
  },
  // Открывает схему зала через openHall.
  seats: () => bookingDialog.openHall(),
  // Передаёт выбранное кресло в toggleSeat.
  seat: (button) => bookingDialog.toggleSeat(button),
  // Открывает экран подтверждения брони.
  confirm: () => bookingDialog.confirmBooking(),
  // Запускает бронирование только после проверки входа.
  book: () => requireAccount(() => bookingDialog.completeBooking()),
  // Открывает билет из кабинета по его ключу.
  ticket: (button) => bookingDialog.showTicket(button.dataset.ticket),
  // Отменяет бронь через account.update, закрывает окно и обновляет кабинет.
  cancel: async (button) => {
    await account.update("cancel", { key: button.dataset.cancel });
    bookingDialog.panel.close();
    renderProfile();
  },
};
// Загружает каталог и данные аккаунта через Promise.all, запускает нужный экран и делегирует клики по data-атрибутам.
async function initializePage() {
  const page = document.body.dataset.page;
  const footer = select(".site-footer");
  select('[data-page="' + page + '"]', footer)?.setAttribute(
    "aria-current",
    "page",
  );
  // Находит кнопку в подвале через closest и открывает связанный с ней диалог.
  footer.addEventListener("click", (event) => {
    const trigger = event.target.closest("button[aria-controls]");
    if (trigger)
      document
        .getElementById(trigger.getAttribute("aria-controls"))
        .showModal();
  });
  if (page === "home" && ["#concerts", "#profile"].includes(location.hash)) {
    location.replace(location.hash.slice(1) + ".html");
    return;
  }
  const [catalog] = await Promise.all([
    requestApi("catalog"),
    account.refresh(),
  ]);
  concerts = catalog.map(parseConcert);
  if (page === "home") initializeHome();
  if (page === "catalog") {
    initializeCatalog();
    initializeResale();
  }
  if (page === "profile") renderProfile();
  // Определяет действие по dataset кнопки, вызывает обработчик из actions и показывает ошибку.
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const action = Object.keys(button.dataset).find((key) =>
      Object.hasOwn(actions, key),
    );
    if (action) {
      try {
        await actions[action](button);
      } catch (error) {
        window.alert(error.message);
      }
    }
  });
}
initializePage().catch((error) => {
  select("#main").textContent = "Не удалось загрузить афишу. " + error.message;
});
