// Unified LED display logic
// Rules:
// 1) If routes > 2 => vertical paging (2 routes per page)
// 2) If route name > 15 chars => horizontal scrolling for that row
// 3) If time 0 or 1 min => pulse indicator

const DISPLAY_ROWS = 2;
const NAME_WINDOW = 13; // Max chars visible in route name
const NAME_WINDOW_ANNOUNCEMENT = 25; // Wider window for announcements

const VERTICAL_PAGE_MS = 5000;
const H_SCROLL_WAIT_START_END_MS = 3000;
const H_SCROLL_STEP_MS = 1000;

const screensData = {
  "screen-static": [
    { route: "14", destination: "Mihaljevac", time: 1 },
    { route: "17", destination: "Prečko", time: 4 },
  ],
  "screen-vertical": [
    { route: "14", destination: "Mihaljevac", time: 1 },
    { route: "17", destination: "Prečko", time: 4 },
    { route: "5", destination: "Maksimir", time: 7 },
    { route: "12", destination: "Ljubljanica", time: 8 },
  ],
  "screen-horizontal": [
    { route: "4", destination: "Dubec", time: 0 },
    { route: "11", destination: "Kvaternikov trg", time: 1 },
  ],
  "announcement-horizontal": [
    { route: "12", destination: "Ljubljanica", time: 0 },
    {
      route: null,
      destination: "Linije 2, 4 i 9 voze izvanredno preko zrinjevca",
      time: null,
    },
  ],
  "announcement-horizontal-eng": [
    { route: "12", destination: "Ljubljanica", time: 10 },
    {
      route: null,
      destination: "Routes 2, 4 and 9 operate irregularly via Zrinjevac",
      time: null,
    },
  ],
};

function isAnnouncement(item) {
  return item.route === null || item.time === null;
}

function chunkRoutes(routes, size) {
  const pages = [];
  for (let i = 0; i < routes.length; i += size) {
    pages.push(routes.slice(i, i + size));
  }
  return pages.length ? pages : [[]];
}

function clearTimers(controller) {
  controller.rowTimers.forEach((id) => {
    clearTimeout(id);
    clearInterval(id);
  });
  controller.rowTimers = [];
}

function fillEmptyRow(row, isAnnouncement = false) {
  row.querySelector(".indicator").textContent = " ";
  row.querySelector(".route-number").textContent = "";
  row.querySelector(".route-name").textContent = "";
  row.querySelector(".route-time").textContent = "";
  row.querySelector(".right").style.visibility = "hidden";
  row.querySelector(".indicator").style.animation = "none";

  if (isAnnouncement) {
    row.querySelector(".indicator").style.display = "none";
    row.querySelector(".route-number").style.display = "none";
    row.querySelector(".right").style.display = "none";
  } else {
    row.querySelector(".indicator").style.display = "inline-block";
    row.querySelector(".route-number").style.display = "inline-block";
    row.querySelector(".right").style.display = "flex";
  }
}

function fillRouteRow(
  row,
  tram,
  rowIndex,
  pageIndex,
  totalPages,
  isAnnouncement = false,
) {
  if (isAnnouncement) {
    // Hide route info for announcements
    row.querySelector(".indicator").style.display = "none";
    row.querySelector(".route-number").style.display = "none";
    row.querySelector(".right").style.display = "none";
    row.querySelector(".route-name").style.width = "100%";
    row.querySelector(".route-time").textContent = "";
  } else {
    // Show route info for normal routes
    row.querySelector(".indicator").style.display = "inline-block";
    row.querySelector(".route-number").style.display = "inline-block";
    row.querySelector(".right").style.display = "flex";
    row.querySelector(".route-name").style.width = "15ch";
    row.querySelector(".route-number").textContent = tram.route;
    row.querySelector(".route-time").textContent = tram.time;
    row.querySelector(".right").style.visibility = "visible";

    const indicatorElement = row.querySelector(".indicator");

    // Determine indicator based on page position
    if (totalPages > 1) {
      // Multi-page: show which page we're on
      const isCurrentPageMarker = rowIndex === pageIndex % DISPLAY_ROWS;
      indicatorElement.textContent = isCurrentPageMarker ? "█" : "|";
    } else {
      // Single page: always show filled block
      indicatorElement.textContent = "█";
    }

    // Apply pulse animation if time <= 1
    if (tram.time <= 1) {
      indicatorElement.style.animation = "pulse 1s infinite";
    } else {
      indicatorElement.style.animation = "none";
    }
  }
}

function startHorizontalScroll(
  routeNameElement,
  fullText,
  controller,
  renderToken,
  nameWindow = NAME_WINDOW,
) {
  const maxOffset = fullText.length - nameWindow;

  if (maxOffset <= 0) {
    routeNameElement.textContent = fullText;
    return;
  }

  function runCycle() {
    if (controller.renderToken !== renderToken) {
      return;
    }

    routeNameElement.textContent = fullText.slice(0, nameWindow);

    const startWait = setTimeout(() => {
      if (controller.renderToken !== renderToken) {
        return;
      }

      let offset = 0;
      const intervalId = setInterval(() => {
        if (controller.renderToken !== renderToken) {
          clearInterval(intervalId);
          return;
        }

        offset += 1;
        routeNameElement.textContent = fullText.slice(
          offset,
          offset + nameWindow,
        );

        if (offset >= maxOffset) {
          clearInterval(intervalId);

          const endWait = setTimeout(() => {
            if (controller.renderToken !== renderToken) {
              return;
            }
            runCycle();
          }, H_SCROLL_WAIT_START_END_MS);

          controller.rowTimers.push(endWait);
        }
      }, H_SCROLL_STEP_MS);

      controller.rowTimers.push(intervalId);
    }, H_SCROLL_WAIT_START_END_MS);

    controller.rowTimers.push(startWait);
  }

  runCycle();
}

function renderPage(controller) {
  clearTimers(controller);
  controller.renderToken += 1;
  const token = controller.renderToken;

  const page = controller.pages[controller.currentPageIndex] || [];
  const hasAnnouncements = page.some((item) => isAnnouncement(item));

  for (let rowIndex = 0; rowIndex < DISPLAY_ROWS; rowIndex += 1) {
    const row = controller.rows[rowIndex];
    const tram = page[rowIndex];

    if (!row) {
      continue;
    }

    if (!tram) {
      fillEmptyRow(row, hasAnnouncements);
      continue;
    }

    const itemIsAnnouncement = isAnnouncement(tram);
    fillRouteRow(
      row,
      tram,
      rowIndex,
      controller.currentPageIndex,
      controller.pages.length,
      itemIsAnnouncement,
    );

    const routeNameElement = row.querySelector(".route-name");
    const nameWindow = itemIsAnnouncement
      ? NAME_WINDOW_ANNOUNCEMENT
      : NAME_WINDOW;
    startHorizontalScroll(
      routeNameElement,
      tram.destination,
      controller,
      token,
      nameWindow,
    );
  }
}

function createDisplayController(screenId, routes) {
  const screenElement = document.getElementById(screenId);
  if (!screenElement) {
    return null;
  }

  const controller = {
    rows: Array.from(screenElement.querySelectorAll(".row")),
    pages: chunkRoutes(routes, DISPLAY_ROWS),
    currentPageIndex: 0,
    rowTimers: [],
    renderToken: 0,
    verticalIntervalId: null,
  };

  renderPage(controller);

  if (controller.pages.length > 1) {
    controller.verticalIntervalId = setInterval(() => {
      controller.currentPageIndex =
        (controller.currentPageIndex + 1) % controller.pages.length;
      renderPage(controller);
    }, VERTICAL_PAGE_MS);
  }

  return controller;
}

document.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("screens-container");
  const template = document.getElementById("screen-template");

  Object.entries(screensData).forEach(([screenId, routes]) => {
    const screenClone = template.content.cloneNode(true);
    const screenDiv =
      screenClone.querySelector(".screen") || screenClone.children[0];

    screenDiv.classList.add("screen");

    // Set screen title
    const titleDiv = screenClone.querySelector(".screen-title");
    titleDiv.textContent = screenId.replace(/-/g, " ").toUpperCase();

    // Set display id
    const displayDiv = screenClone.querySelector(".led-display");
    displayDiv.id = screenId;

    container.appendChild(screenClone);

    // Create controller for this display
    createDisplayController(screenId, routes);
  });
});
