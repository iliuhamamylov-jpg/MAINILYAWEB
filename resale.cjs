const { randomUUID } = require("node:crypto");
const {
  db,
  findRow,
  findRows,
  executeStatement,
  inTransaction,
  canBookConcert,
} = require("./db.cjs");
const tickets = require("./tickets.cjs");
db.exec(`CREATE TABLE IF NOT EXISTS resale_requests(
  id TEXT PRIMARY KEY,
  offer TEXT NOT NULL UNIQUE REFERENCES resale(id) ON DELETE CASCADE,
  buyer INTEGER NOT NULL REFERENCES users(id)
)`);

// Выбрасывает исключение со статусом HTTP для отказа в операции перепродажи.
function reject(status, message) {
  throw Object.assign(Error(message), { status });
}
// Получает действующие предложения SQL-запросом с JOIN и проверкой даты через unixepoch.
function listOffers(viewer) {
  return findRows(
    `SELECT r.id,b.event,a.seat,a.faceValue AS price,b.owner=? AS mine
    FROM resale r JOIN admissions a ON a.code=r.code JOIN bookings b ON b.id=a.booking
    JOIN events e ON e.id=b.event WHERE b.status='active' AND e.cancelled=0
    AND a.usedAt IS NULL
    AND unixepoch(e.date || 'T' || e.time || ':00+03:00') > unixepoch()
    AND NOT EXISTS (SELECT 1 FROM resale_requests p WHERE p.offer=r.id)
    ORDER BY r.rowid DESC`,
    viewer ?? "",
  );
}
// Возвращает запросы покупателя без кодов и сведений о чужой брони.
function listPendingPurchases(buyer) {
  return findRows(
    `SELECT p.id,r.id AS offer,b.event,a.seat,a.faceValue AS price,
      ar.name,e.date,e.time,e.cancelled,v.name AS venue,b.status
    FROM resale_requests p JOIN resale r ON r.id=p.offer
    JOIN admissions a ON a.code=r.code JOIN bookings b ON b.id=a.booking
    JOIN events e ON e.id=b.event JOIN artists ar ON ar.id=e.artist
    JOIN venues v ON v.id=e.venue WHERE p.buyer=? ORDER BY p.rowid DESC`,
    buyer,
  ).map(({ cancelled, status, ...purchase }) => ({
    ...purchase,
    available: status === "active" && canBookConcert({ ...purchase, cancelled }),
  }));
}

// Хранит запрос отдельно от билета. Передача владельца выполняется только после подтверждения.
function changeOffer(action, user, payload) {
  return inTransaction(() => {
    if (action === "list") {
      const code = tickets.normalizeTicketCode(payload.code);
      if (
        !findRow(
          "SELECT 1 FROM admissions a JOIN bookings b ON b.id=a.booking WHERE a.code=? AND b.owner=?",
          code,
          user.id,
        )
      )
        reject(404, "Билет не найден.");
      const ticket = tickets.inspectTicket(code);
      if (!canBookConcert(ticket)) reject(409, "Концерт уже начался. Перепродажа закрыта.");
      if (ticket.status !== "valid")
        reject(409, "Этот билет нельзя выставить.");
      const id = randomUUID();
      executeStatement("INSERT INTO resale(id,code) VALUES(?,?)", id, code);
      return { id };
    }
    const offer = findRow(
      `SELECT r.code,a.seat,a.faceValue,b.*,p.id AS requestId,p.buyer
      FROM resale r JOIN admissions a ON a.code=r.code
      JOIN bookings b ON b.id=a.booking LEFT JOIN resale_requests p ON p.offer=r.id
      WHERE r.id=?`,
      payload.id,
    );
    if (!offer) reject(409, "Предложение уже недоступно.");
    if (action === "withdraw") {
      if (offer.owner !== user.id) reject(403, "Нет доступа.");
      executeStatement("DELETE FROM resale WHERE id=?", payload.id);
      return { ok: true };
    }
    if (action === "dismiss") {
      if (!offer.requestId || offer.requestId !== payload.requestId)
        reject(409, "Запрос уже изменился. Обновите страницу.");
      if (offer.owner !== user.id && offer.buyer !== user.id)
        reject(403, "Нет доступа.");
      executeStatement("DELETE FROM resale_requests WHERE id=?", offer.requestId);
      return { ok: true };
    }
    if (action === "buy" && offer.owner === user.id)
      reject(409, "Это ваш билет.");
    if (action === "confirm" && offer.owner !== user.id)
      reject(403, "Подтвердить передачу может только продавец.");
    const ticket = tickets.inspectTicket(offer.code);
    if (!canBookConcert(ticket)) reject(409, "Концерт уже начался. Перепродажа закрыта.");
    if (ticket.status !== "listed")
      reject(409, "Билет недоступен.");
    if (action === "buy") {
      if (offer.buyer === user.id)
        return { status: "pending" };
      if (offer.requestId)
        reject(409, "Другой зритель уже ждёт подтверждения продавца.");
      executeStatement(
        "INSERT INTO resale_requests(id,offer,buyer) VALUES(?,?,?)",
        randomUUID(),
        payload.id,
        user.id,
      );
      return { status: "pending" };
    }
    if (action !== "confirm") reject(404, "Действие недоступно.");
    if (!offer.requestId || offer.requestId !== payload.requestId)
      reject(409, "Запрос уже изменился. Обновите страницу.");
    const newBooking = randomUUID();
    executeStatement(
      "INSERT INTO bookings(id,owner,event,seats,total) VALUES(?,?,?,?,?)",
      newBooking,
      offer.buyer,
      offer.event,
      JSON.stringify([offer.seat]),
      offer.faceValue,
    );
    tickets.issueTickets(newBooking, [offer.seat], () => offer.faceValue);
    const moved = executeStatement(
      "UPDATE occupied SET booking=? WHERE booking=? AND event=? AND seat=?",
      newBooking,
      offer.id,
      offer.event,
      offer.seat,
    );
    if (moved.changes !== 1) reject(409, "Место недоступно.");
    executeStatement("DELETE FROM admissions WHERE code=?", offer.code);
    const remaining = JSON.parse(offer.seats).filter(
      (seat) => seat !== offer.seat,
    );
    if (remaining.length)
      executeStatement(
        "UPDATE bookings SET seats=?,total=total-? WHERE id=?",
        JSON.stringify(remaining),
        offer.faceValue,
        offer.id,
      );
    else executeStatement("DELETE FROM bookings WHERE id=?", offer.id);
    return { key: newBooking };
  });
}
module.exports = { listOffers, listPendingPurchases, changeOffer };
