// Находит элементы управления залом, подключает кнопки 2D и 3D и настраивает масштаб через CSS-переменную.
function bindHallView(content) {
  const viewport = select(".hall-viewport", content);
  const zoomControls = select(".hall-zoom", content);
  const zoomButtons = [...zoomControls.querySelectorAll("[data-hall-zoom]")];
  const reset = select("[data-hall-reset]", content);
  let zoom = 1;

  // Считывает размеры через getBoundingClientRect и применяет масштаб и scrollTo, удерживая выбранное кресло в области просмотра.
  function setZoom(value) {
    const selected = select('[data-seat][aria-pressed="true"]', viewport);
    const bounds = viewport.getBoundingClientRect();
    const anchor = selected?.getBoundingClientRect();
    const x = anchor ? anchor.left + anchor.width / 2 - bounds.left : viewport.clientWidth / 2;
    const y = anchor ? anchor.top + anchor.height / 2 - bounds.top : viewport.clientHeight / 2;
    const ratio = value / zoom;
    const left = (viewport.scrollLeft + x) * ratio - x;
    const top = (viewport.scrollTop + y) * ratio - y;

    zoom = value;
    viewport.style.setProperty("--hall-zoom", zoom);
    viewport.scrollTo(zoom === 1 ? 0 : left, zoom === 1 ? 0 : top);
    zoomButtons[0].disabled = zoom === 1;
    zoomButtons[1].disabled = zoom === 2.5;
    reset.disabled = zoom === 1;
  }

  for (const button of content.querySelectorAll("[data-hall-mode]")) {
    // Меняет режим в dataset, обновляет aria-pressed и возвращает стандартный масштаб.
    button.onclick = () => {
      const mode = button.dataset.hallMode;
      viewport.dataset.mode = mode;
      for (const option of content.querySelectorAll("[data-hall-mode]"))
        option.setAttribute("aria-pressed", option === button);
      zoomControls.hidden = mode === "2d";
      setZoom(1);
    };
  }

  for (const button of zoomButtons)
    // Изменяет масштаб на полшага в направлении, заданном в dataset.
    button.onclick = () => setZoom(zoom + Number(button.dataset.hallZoom) * 0.5);
  // Возвращает стандартный масштаб через setZoom.
  reset.onclick = () => setZoom(1);
  setZoom(1);
}
