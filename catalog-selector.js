"use strict";

(() => {
  const catalogs = {
    verde: { label: "DroidDesk Media Verde", url: "https://carlos-ugarte-4s.github.io/droiddesk-media-catalog/", color: "verde" },
    rojo: { label: "DroidDesk Media Rojo", url: "https://carlos-ugarte-4s.github.io/droiddesk-media-rojo/", color: "rojo" },
    azul: { label: "DroidDesk Media Azul", url: "https://carlos-ugarte-4s.github.io/droiddesk-media-azul/", color: "azul" }
  };
  const current = document.documentElement.dataset.catalogCurrent;
  if (!Object.hasOwn(catalogs, current)) return;

  const trigger = document.querySelector(".catalog-selector-trigger");
  const menu = document.querySelector("#catalog-selector-menu");
  if (!trigger || !menu) return;

  const makeOption = (key, catalog) => {
    const isCurrent = key === current;
    const isUnavailable = !catalog.url;
    const option = document.createElement(isUnavailable || isCurrent ? "button" : "a");
    option.className = "catalog-selector-option";
    option.setAttribute("role", "menuitem");
    option.dataset.catalog = key;

    if (catalog.url && !isCurrent) {
      option.href = catalog.url;
    } else if (isUnavailable) {
      option.type = "button";
      option.disabled = true;
      option.setAttribute("aria-disabled", "true");
    } else {
      option.type = "button";
      option.setAttribute("aria-current", "page");
    }

    const dot = document.createElement("span");
    dot.className = `catalog-selector-dot catalog-selector-dot--${catalog.color}`;
    dot.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = catalog.label;
    option.append(dot, label);

    const status = document.createElement("span");
    status.className = "catalog-selector-status";
    status.textContent = isCurrent ? "Actual" : isUnavailable ? "Próximamente" : "";
    if (status.textContent) option.append(status);
    return option;
  };

  menu.replaceChildren(...Object.entries(catalogs).map(([key, catalog]) => makeOption(key, catalog)));
  const availableItems = () => [...menu.querySelectorAll('[role="menuitem"]:not(:disabled)')];

  function closeMenu({ restoreFocus = false } = {}) {
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus();
  }

  function openMenu() {
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    availableItems()[0]?.focus();
  }

  trigger.addEventListener("click", () => {
    if (menu.hidden) openMenu();
    else closeMenu();
  });

  trigger.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openMenu();
    }
  });

  menu.addEventListener("click", event => {
    const option = event.target.closest('[role="menuitem"]');
    if (!option || option.disabled) return;
    if (option.dataset.catalog === current) {
      event.preventDefault();
      closeMenu({ restoreFocus: true });
    }
  });

  menu.addEventListener("keydown", event => {
    const items = availableItems();
    const index = items.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu({ restoreFocus: true });
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      items[(index + direction + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items.at(-1)?.focus();
    } else if (event.key === "Tab") {
      closeMenu();
    }
  });

  document.addEventListener("pointerdown", event => {
    if (!menu.hidden && !menu.contains(event.target) && !trigger.contains(event.target)) closeMenu();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !menu.hidden) {
      event.preventDefault();
      closeMenu({ restoreFocus: true });
    }
  });
})();
