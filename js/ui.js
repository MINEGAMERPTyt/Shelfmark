/*
  Shelfmark
  Interface components

  Every control here enhances a real form element that stays in the
  page. The native element remains the source of truth, so the page
  scripts keep reading and writing `.value`, `.disabled` and `change`
  exactly as before, and the form still works if this file fails.
*/

(() => {
  const SHEET_QUERY = window.matchMedia("(max-width: 640px)");
  const COARSE_QUERY = window.matchMedia("(pointer: coarse)");
  const SEARCHABLE_OPTION_COUNT = 10;
  const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

  let uniqueId = 0;

  function nextId(prefix) {
    uniqueId += 1;
    return `${prefix}-${uniqueId}`;
  }

  function getMotion() {
    return window.ShelfmarkSettings?.getEffectiveMotion?.() || "full";
  }

  function create(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }

  function createIcon(...paths) {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 20 20");
    icon.setAttribute("aria-hidden", "true");

    paths.forEach((definition) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", definition);
      icon.appendChild(path);
    });

    return icon;
  }

  const ICONS = {
    chevronDown: "M5.5 8 10 12.5 14.5 8",
    chevronLeft: "M12 5.5 7.5 10l4.5 4.5",
    chevronRight: "M8 5.5 12.5 10 8 14.5",
    calendar: "M4 5.5h12v11H4zM4 9h12M7.5 3.5v3.5M12.5 3.5v3.5",
    minus: "M5.5 10h9",
    plus: "M5.5 10h9M10 5.5v9",
  };

  function emit(element, ...types) {
    types.forEach((type) => {
      element.dispatchEvent(new Event(type, { bubbles: true }));
    });
  }

  function getLabel(control) {
    return control.labels?.[0] || null;
  }

  /*
    Scripts assign `.value` directly when they load a record. That does
    not fire an event, so listen on the element's own setter.
  */
  function onValueSet(element, callback) {
    const prototype = Object.getPrototypeOf(element);

    ["value", "selectedIndex"].forEach((property) => {
      const descriptor = Object.getOwnPropertyDescriptor(prototype, property);

      if (!descriptor?.set) {
        return;
      }

      Object.defineProperty(element, property, {
        configurable: true,
        enumerable: true,
        get() {
          return descriptor.get.call(element);
        },
        set(value) {
          descriptor.set.call(element, value);
          callback();
        },
      });
    });
  }

  /* ========================================
     Popover
     Anchored on larger screens, bottom sheet on phones.
  ======================================== */

  let openPopover = null;

  function showPopover({
    anchor,
    reference = anchor,
    panel,
    label,
    width,
    height = 380,
    onClose,
  }) {
    openPopover?.close({ restoreFocus: false });

    const layer = create("div", "sm-layer");
    const backdrop = create("div", "sm-backdrop");
    let sheet = SHEET_QUERY.matches;
    let closed = false;

    if (label) {
      panel.prepend(create("div", "sm-sheet-title", label));
    }

    panel.classList.add("sm-popover");
    layer.append(backdrop, panel);
    document.body.appendChild(layer);

    function place() {
      sheet = SHEET_QUERY.matches;
      layer.classList.toggle("is-sheet", sheet);

      if (sheet) {
        panel.style.cssText = "";
        return;
      }

      const rect = reference.getBoundingClientRect();
      const gap = 6;
      const margin = 10;
      const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;

      panel.style.minWidth = `${width || rect.width}px`;
      panel.style.maxHeight = "";

      const needed = Math.min(panel.scrollHeight + 2, height);
      const above = spaceBelow < needed && spaceAbove > spaceBelow;
      const room = Math.max(160, Math.min(height, above ? spaceAbove : spaceBelow));

      panel.style.maxHeight = `${room}px`;
      panel.classList.toggle("is-above", above);

      const left = Math.min(
        rect.left,
        window.innerWidth - panel.offsetWidth - margin,
      );

      panel.style.left = `${Math.max(margin, left)}px`;
      panel.style.top = above
        ? `${rect.top - gap - panel.offsetHeight}px`
        : `${rect.bottom + gap}px`;
    }

    function handleOutside(event) {
      if (!panel.contains(event.target) && !anchor.contains(event.target)) {
        close({ restoreFocus: false });
      }
    }

    function handleScroll(event) {
      if (sheet || panel.contains(event.target)) {
        return;
      }

      const rect = anchor.getBoundingClientRect();

      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        close({ restoreFocus: false });
      } else {
        place();
      }
    }

    function close({ restoreFocus = true } = {}) {
      if (closed) {
        return;
      }

      closed = true;
      openPopover = null;
      document.removeEventListener("pointerdown", handleOutside, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", place);
      onClose?.();

      if (restoreFocus) {
        anchor.focus({ preventScroll: true });
      }

      layer.classList.remove("is-open");
      layer.classList.add("is-closing");

      const delay = getMotion() === "off" ? 0 : sheet ? 240 : 130;
      window.setTimeout(() => layer.remove(), delay);
    }

    document.addEventListener("pointerdown", handleOutside, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", place);

    /*
      A tap on the sheet backdrop must not reach the page underneath,
      so the backdrop swallows the click that follows the pointerdown.
    */
    backdrop.addEventListener("click", (event) => event.stopPropagation());

    place();
    layer.getBoundingClientRect();
    layer.classList.add("is-open");

    openPopover = { close, place, anchor };
    return openPopover;
  }

  /* ========================================
     Select
  ======================================== */

  function enhanceSelect(select) {
    if (select.dataset.enhanced || select.multiple) {
      return;
    }

    select.dataset.enhanced = "true";

    const wrapper = create("div", "sm-select");
    const button = create("button", "sm-select-button");
    const valueText = create("span", "sm-select-value");
    const label = getLabel(select);
    const listId = nextId("sm-list");

    button.type = "button";
    button.id = nextId("sm-select");
    valueText.id = nextId("sm-value");
    button.setAttribute("role", "combobox");
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", listId);
    button.append(valueText, createIcon(ICONS.chevronDown));

    if (label) {
      label.id ||= nextId("sm-label");
      button.setAttribute("aria-labelledby", `${label.id} ${valueText.id}`);
    }

    if (select.required) {
      button.setAttribute("aria-required", "true");
    }

    select.before(wrapper);
    wrapper.append(select, button);
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    let popover = null;
    let options = [];
    let activeIndex = -1;
    let typed = "";
    let typedTimer = null;

    function sync() {
      const option =
        select.options[select.selectedIndex] ||
        [...select.options].find((item) => item.value === "");
      valueText.textContent = option?.textContent.trim() || "";
      button.classList.toggle("is-placeholder", !option || option.value === "");
      button.disabled = select.disabled;
      button.classList.toggle("is-invalid", select.classList.contains("is-invalid"));
      button.setAttribute(
        "aria-invalid",
        String(select.classList.contains("is-invalid")),
      );
    }

    function choose(index) {
      const changed = select.selectedIndex !== index;
      popover?.close();

      if (changed) {
        select.selectedIndex = index;
        emit(select, "input", "change");
      }
    }

    function open() {
      if (select.disabled || popover) {
        return;
      }

      const panel = create("div", "sm-select-panel");
      const list = create("div", "sm-options");
      const searchable = select.options.length > SEARCHABLE_OPTION_COUNT;
      let search = null;

      list.id = listId;
      list.setAttribute("role", "listbox");

      if (label) {
        list.setAttribute("aria-labelledby", label.id);
      }

      const rows = Array.from(select.options, (option, index) => {
        const row = create("div", "sm-option", option.textContent.trim());
        row.id = `${listId}-${index}`;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(index === select.selectedIndex));
        row.classList.toggle("is-placeholder", option.value === "");

        if (option.disabled) {
          row.setAttribute("aria-disabled", "true");
        }

        row.addEventListener("click", () => {
          if (!option.disabled) {
            choose(index);
          }
        });

        row.addEventListener("pointermove", (event) => {
          if (event.pointerType === "mouse") {
            setActive(options.indexOf(row), { scroll: false });
          }
        });

        list.appendChild(row);
        return row;
      });

      const empty = create("p", "sm-options-empty", "No matches");
      empty.hidden = true;
      list.appendChild(empty);
      options = rows;

      function setActive(index, { scroll = true } = {}) {
        options[activeIndex]?.classList.remove("is-active");
        activeIndex = Math.max(-1, Math.min(index, options.length - 1));

        const row = options[activeIndex];
        const owner = search || button;

        if (!row) {
          owner.removeAttribute("aria-activedescendant");
          return;
        }

        row.classList.add("is-active");
        owner.setAttribute("aria-activedescendant", row.id);

        if (scroll) {
          row.scrollIntoView({ block: "nearest" });
        }
      }

      function handleKeys(event) {
        const moves = {
          ArrowDown: activeIndex + 1,
          ArrowUp: Math.max(0, activeIndex - 1),
          PageDown: activeIndex + 8,
          PageUp: Math.max(0, activeIndex - 8),
        };

        if (!search) {
          moves.Home = 0;
          moves.End = options.length - 1;
        }

        if (event.key in moves) {
          event.preventDefault();
          setActive(moves[event.key]);
        } else if (event.key === "Enter" || (event.key === " " && !search)) {
          event.preventDefault();
          options[activeIndex]?.click();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          popover?.close();
        } else if (event.key === "Tab") {
          popover?.close();
        } else if (!search && event.key.length === 1) {
          typeAhead(event.key, (index) => setActive(index));
        }
      }

      if (searchable) {
        search = create("input", "sm-options-search");
        search.type = "text";
        search.placeholder = "Type to find…";
        search.autocomplete = "off";
        search.spellcheck = false;
        search.setAttribute("role", "combobox");
        search.setAttribute("aria-expanded", "true");
        search.setAttribute("aria-controls", listId);
        search.setAttribute("aria-label", "Find an option");
        search.addEventListener("keydown", handleKeys);
        search.addEventListener("input", () => {
          const term = search.value.trim().toLowerCase();
          options[activeIndex]?.classList.remove("is-active");

          options = rows.filter((row) => {
            const match = row.textContent.toLowerCase().includes(term);
            row.hidden = !match;
            return match;
          });

          empty.hidden = options.length > 0;
          activeIndex = -1;
          setActive(0);
          popover?.place();
        });
        panel.appendChild(search);
      }

      panel.appendChild(list);
      button.setAttribute("aria-expanded", "true");
      button.addEventListener("keydown", handleKeys);

      popover = showPopover({
        anchor: button,
        panel,
        label: label?.firstChild?.textContent.trim() || "",
        onClose() {
          popover = null;
          activeIndex = -1;
          button.setAttribute("aria-expanded", "false");
          button.removeAttribute("aria-activedescendant");
          button.removeEventListener("keydown", handleKeys);
        },
      });

      setActive(select.selectedIndex);
      rows[select.selectedIndex]?.scrollIntoView({ block: "center" });

      /* On touch, leave the on-screen keyboard closed until asked for. */
      if (search && !COARSE_QUERY.matches) {
        search.focus({ preventScroll: true });
      }
    }

    function typeAhead(key, apply) {
      window.clearTimeout(typedTimer);
      typed += key.toLowerCase();
      typedTimer = window.setTimeout(() => {
        typed = "";
      }, 600);

      const index = Array.from(select.options).findIndex((option) =>
        option.textContent.trim().toLowerCase().startsWith(typed),
      );

      if (index >= 0) {
        apply(index);
      }
    }

    button.addEventListener("click", () => {
      if (popover) {
        popover.close();
      } else {
        open();
      }
    });

    button.addEventListener("keydown", (event) => {
      if (popover) {
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopImmediatePropagation();
        open();
      } else if (
        event.key.length === 1 &&
        event.key !== " " &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        typeAhead(event.key, choose);
      }
    });

    /* Labels and validation focus the native element; pass it on. */
    select.addEventListener("focus", () => button.focus());
    select.addEventListener("change", sync);
    select.form?.addEventListener("reset", () => window.setTimeout(sync));
    onValueSet(select, sync);

    new MutationObserver(sync).observe(select, {
      attributes: true,
      attributeFilter: ["disabled", "class"],
      childList: true,
      subtree: true,
      characterData: true,
    });

    sync();
  }

  /* ========================================
     Date field
  ======================================== */

  const DATE_LOCALE = "en-GB";
  const MONTHS = Array.from({ length: 12 }, (_, month) =>
    new Intl.DateTimeFormat(DATE_LOCALE, { month: "long" }).format(
      new Date(2024, month, 1),
    ),
  );
  const WEEKDAYS = Array.from({ length: 7 }, (_, day) => {
    const date = new Date(2024, 0, 1 + day);
    return {
      short: new Intl.DateTimeFormat(DATE_LOCALE, { weekday: "short" }).format(date),
      long: new Intl.DateTimeFormat(DATE_LOCALE, { weekday: "long" }).format(date),
    };
  });

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function toIso(date) {
    const year = String(date.getFullYear()).padStart(4, "0");
    return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function createDate(year, month, day) {
    const date = new Date(year, month - 1, day);

    return date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
      ? date
      : null;
  }

  function fromIso(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    return match ? createDate(+match[1], +match[2], +match[3]) : null;
  }

  function parseTypedDate(value) {
    const text = value.trim();
    const iso = fromIso(text);

    if (iso) {
      return iso;
    }

    const match = /^(\d{1,2})[\s./-]+(\d{1,2})[\s./-]+(\d{4})$/.exec(text);
    const compact = /^(\d{2})(\d{2})(\d{4})$/.exec(text);
    const parts = match || compact;

    return parts ? createDate(+parts[3], +parts[2], +parts[1]) : null;
  }

  function formatTypedDate(date) {
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }

  function enhanceDate(input) {
    if (input.dataset.enhanced) {
      return;
    }

    input.dataset.enhanced = "true";

    const wrapper = create("div", "sm-date");
    const text = create("input", "sm-date-text");
    const button = create("button", "sm-date-button");
    const note = create("p", "sm-field-error", "Use day/month/year, like 24/11/2005.");
    const label = getLabel(input);

    text.type = "text";
    text.inputMode = "numeric";
    text.placeholder = "DD/MM/YYYY";
    text.autocomplete = "off";
    text.maxLength = 10;
    note.id = nextId("sm-date-error");
    note.hidden = true;

    if (label) {
      label.id ||= nextId("sm-label");
      text.setAttribute("aria-labelledby", label.id);
    }

    button.type = "button";
    button.setAttribute("aria-label", "Open calendar");
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    button.appendChild(createIcon(ICONS.calendar));

    input.before(wrapper);
    wrapper.append(input, text, button);
    wrapper.after(note);
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    input.classList.add("sm-native-date");

    let popover = null;
    let writing = false;

    function setInvalid(invalid) {
      text.classList.toggle("is-invalid", invalid);
      text.setAttribute("aria-invalid", String(invalid));
      note.hidden = !invalid;

      if (invalid) {
        text.setAttribute("aria-describedby", note.id);
      } else {
        text.removeAttribute("aria-describedby");
      }
    }

    function sync() {
      if (writing) {
        return;
      }

      const date = fromIso(input.value);
      text.value = date ? formatTypedDate(date) : "";
      text.disabled = input.disabled;
      button.disabled = input.disabled;
      setInvalid(false);
    }

    function commit(date) {
      const next = date ? toIso(date) : "";
      const changed = input.value !== next;

      writing = true;
      input.value = next;
      writing = false;

      if (changed) {
        emit(input, "input", "change");
      }
    }

    function commitText() {
      const value = text.value.trim();
      const date = value ? parseTypedDate(value) : null;
      const invalid = Boolean(value) && !date;

      commit(date);
      setInvalid(invalid);

      if (date) {
        text.value = formatTypedDate(date);
      }

      return !invalid;
    }

    function openCalendar() {
      const today = new Date();
      let selected = parseTypedDate(text.value) || fromIso(input.value);
      let cursor = new Date(selected || today);
      let mode = "days";

      const panel = create("div", "sm-calendar");
      const head = create("div", "sm-calendar-head");
      const previous = create("button", "sm-calendar-step");
      const title = create("button", "sm-calendar-title");
      const next = create("button", "sm-calendar-step");
      const body = create("div", "sm-calendar-body");
      const foot = create("div", "sm-calendar-foot");
      const clear = create("button", "sm-calendar-action", "Clear");
      const now = create("button", "sm-calendar-action", "Today");

      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "Choose a date");
      [previous, title, next, clear, now].forEach((control) => {
        control.type = "button";
      });
      previous.appendChild(createIcon(ICONS.chevronLeft));
      next.appendChild(createIcon(ICONS.chevronRight));
      title.setAttribute("aria-live", "polite");
      head.append(previous, title, next);
      foot.append(clear, now);
      panel.append(head, body, foot);

      function pick(date) {
        commit(date);
        text.value = date ? formatTypedDate(date) : "";
        setInvalid(false);
        popover?.close();
      }

      function moveCursor(date, { focus = true } = {}) {
        if (date.getFullYear() < 1900 || date.getFullYear() > 2100) {
          return;
        }

        cursor = date;
        render(focus);
      }

      /* Keep the day when stepping months, but never spill past month end. */
      function shiftMonth(date, amount) {
        const target = new Date(date.getFullYear(), date.getMonth() + amount, 1);
        const last = new Date(target.getFullYear(), target.getMonth() + 1, 0);
        target.setDate(Math.min(date.getDate(), last.getDate()));
        return target;
      }

      function renderDays(focus) {
        title.textContent = `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`;
        title.setAttribute("aria-label", `${title.textContent}, choose year`);
        previous.setAttribute("aria-label", "Previous month");
        next.setAttribute("aria-label", "Next month");

        const grid = create("div", "sm-days");

        WEEKDAYS.forEach((weekday) => {
          const cell = create("span", "sm-weekday", weekday.short.slice(0, 2));
          cell.title = weekday.long;
          grid.appendChild(cell);
        });

        const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        const offset = (first.getDay() + 6) % 7;

        for (let index = 0; index < 42; index += 1) {
          const date = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            1 - offset + index,
          );
          const iso = toIso(date);
          const day = create("button", "sm-day", String(date.getDate()));

          day.type = "button";
          day.tabIndex = iso === toIso(cursor) ? 0 : -1;
          day.classList.toggle("is-outside", date.getMonth() !== cursor.getMonth());
          day.classList.toggle("is-today", iso === toIso(today));
          day.setAttribute(
            "aria-label",
            new Intl.DateTimeFormat(DATE_LOCALE, { dateStyle: "full" }).format(date),
          );
          day.setAttribute("aria-pressed", String(Boolean(selected) && iso === toIso(selected)));
          day.addEventListener("click", () => pick(date));
          grid.appendChild(day);
        }

        body.replaceChildren(grid);

        if (focus) {
          grid.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
        }
      }

      function renderYears(focus) {
        const start = Math.floor(cursor.getFullYear() / 12) * 12;
        title.textContent = `${start} – ${start + 11}`;
        title.setAttribute("aria-label", `${title.textContent}, back to days`);
        previous.setAttribute("aria-label", "Earlier years");
        next.setAttribute("aria-label", "Later years");

        const grid = create("div", "sm-years");

        for (let year = start; year < start + 12; year += 1) {
          const cell = create("button", "sm-year", String(year));
          const current = year === cursor.getFullYear();
          cell.type = "button";
          cell.tabIndex = current ? 0 : -1;
          cell.setAttribute("aria-pressed", String(current));
          cell.addEventListener("click", () => {
            mode = "days";
            moveCursor(shiftMonth(cursor, (year - cursor.getFullYear()) * 12));
          });
          grid.appendChild(cell);
        }

        body.replaceChildren(grid);

        if (focus) {
          grid.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
        }
      }

      function render(focus = false) {
        if (mode === "days") {
          renderDays(focus);
        } else {
          renderYears(focus);
        }

        if (SHEET_QUERY.matches) {
          return;
        }

        popover?.place();
      }

      const step = () => (mode === "days" ? 1 : 144);
      previous.addEventListener("click", () =>
        moveCursor(shiftMonth(cursor, -step()), { focus: false }),
      );
      next.addEventListener("click", () =>
        moveCursor(shiftMonth(cursor, step()), { focus: false }),
      );
      title.addEventListener("click", () => {
        mode = mode === "days" ? "years" : "days";
        render(true);
      });
      clear.addEventListener("click", () => pick(null));
      now.addEventListener("click", () => pick(today));

      body.addEventListener("keydown", (event) => {
        const days = mode === "days";
        const byDays = (amount) =>
          new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + amount);
        const moves = {
          ArrowLeft: () => (days ? byDays(-1) : shiftMonth(cursor, -12)),
          ArrowRight: () => (days ? byDays(1) : shiftMonth(cursor, 12)),
          ArrowUp: () => (days ? byDays(-7) : shiftMonth(cursor, -36)),
          ArrowDown: () => (days ? byDays(7) : shiftMonth(cursor, 36)),
          PageUp: () => shiftMonth(cursor, days ? -1 : -144),
          PageDown: () => shiftMonth(cursor, days ? 1 : 144),
        };

        if (moves[event.key]) {
          event.preventDefault();
          moveCursor(moves[event.key]());
        }
      });

      panel.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          popover?.close();
        } else if (event.key === "Tab") {
          /* Loop through the calendar instead of the page behind it. */
          const stops = [
            ...panel.querySelectorAll('button:not([tabindex="-1"])'),
          ];
          const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];

          if (document.activeElement === edge) {
            event.preventDefault();
            (event.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
          }
        }
      });

      render();
      button.setAttribute("aria-expanded", "true");

      popover = showPopover({
        anchor: button,
        reference: wrapper,
        panel,
        width: 296,
        height: 440,
        onClose() {
          popover = null;
          button.setAttribute("aria-expanded", "false");
        },
      });

      body.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    }

    button.addEventListener("click", () => {
      if (popover) {
        popover.close();
      } else {
        openCalendar();
      }
    });

    text.addEventListener("input", (event) => {
      setInvalid(false);

      /* Add the slashes while typing forward, never while deleting. */
      if (event.inputType === "insertText" && /^\d{2}(\/\d{2})?$/.test(text.value)) {
        text.value += "/";
      }

      const date = parseTypedDate(text.value);

      if (date || !text.value.trim()) {
        commit(date);
      }
    });

    text.addEventListener("blur", commitText);
    text.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        openCalendar();
      }
    });

    /* Never let a half-typed date be saved silently as "no date". */
    input.form?.addEventListener(
      "submit",
      (event) => {
        if (!commitText()) {
          event.preventDefault();
          event.stopImmediatePropagation();
          text.focus();
        }
      },
      true,
    );

    input.addEventListener("focus", () => text.focus());
    input.form?.addEventListener("reset", () => window.setTimeout(sync));
    onValueSet(input, sync);
    new MutationObserver(sync).observe(input, {
      attributes: true,
      attributeFilter: ["disabled"],
    });

    sync();
  }

  /* ========================================
     Number stepper
  ======================================== */

  function enhanceNumber(input) {
    if (input.dataset.enhanced) {
      return;
    }

    input.dataset.enhanced = "true";
    input.inputMode = input.step && Number(input.step) < 1 ? "decimal" : "numeric";

    /* Scrolling the page must not change a focused number. */
    input.addEventListener(
      "wheel",
      () => {
        if (document.activeElement === input) {
          input.blur();
        }
      },
      { passive: true },
    );

    /* Prices are typed, not stepped one cent at a time. */
    if (input.step === "0.01") {
      return;
    }

    const wrapper = create("div", "sm-number");
    const buttons = create("div", "sm-number-buttons");
    const down = create("button", "sm-number-button");
    const up = create("button", "sm-number-button");
    const name = getLabel(input)?.firstChild?.textContent.trim() || "value";

    down.append(createIcon(ICONS.minus));
    up.append(createIcon(ICONS.plus));
    down.setAttribute("aria-label", `Decrease ${name}`);
    up.setAttribute("aria-label", `Increase ${name}`);
    input.before(wrapper);
    buttons.append(down, up);
    wrapper.append(input, buttons);

    function syncState() {
      const locked = input.disabled || input.readOnly;
      down.disabled = locked;
      up.disabled = locked;
    }

    function stepBy(direction) {
      const before = input.value;

      if (before === "" && input.id.includes("release-year")) {
        /* An empty year starts near the present, not at 1970. */
        input.value = String(new Date().getFullYear());
      } else if (direction > 0) {
        input.stepUp();
      } else {
        input.stepDown();
      }

      if (input.value !== before) {
        emit(input, "input", "change");
      }
    }

    [
      [down, -1],
      [up, 1],
    ].forEach(([button, direction]) => {
      let timer = null;
      let repeated = false;

      const stop = () => {
        window.clearTimeout(timer);
        timer = null;
      };

      button.type = "button";
      button.tabIndex = -1;

      button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || button.disabled) {
          return;
        }

        let delay = 130;
        repeated = false;

        const repeat = () => {
          repeated = true;
          stepBy(direction);
          delay = Math.max(35, delay * 0.9);
          timer = window.setTimeout(repeat, delay);
        };

        timer = window.setTimeout(repeat, 420);
      });

      ["pointerup", "pointerleave", "pointercancel"].forEach((type) => {
        button.addEventListener(type, stop);
      });

      button.addEventListener("contextmenu", (event) => event.preventDefault());
      button.addEventListener("click", () => {
        if (!repeated) {
          stepBy(direction);
        }

        repeated = false;
      });
    });

    new MutationObserver(syncState).observe(input, {
      attributes: true,
      attributeFilter: ["disabled", "readonly"],
    });
    syncState();
  }

  /* ========================================
     Confirm dialog and notices
  ======================================== */

  function confirmDialog({
    title,
    message = "",
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    danger = false,
  }) {
    return new Promise((resolve) => {
      const dialog = create("dialog", "sm-dialog");
      const heading = create("h2", "", title);
      const actions = create("div", "sm-dialog-actions");
      const cancel = create("button", "button button-secondary", cancelLabel);
      const accept = create(
        "button",
        `button ${danger ? "sm-button-danger" : "button-primary"}`,
        confirmLabel,
      );

      heading.id = nextId("sm-dialog-title");
      dialog.setAttribute("aria-labelledby", heading.id);
      cancel.type = "button";
      accept.type = "button";
      actions.append(cancel, accept);
      dialog.append(heading);

      if (message) {
        dialog.append(create("p", "", message));
      }

      dialog.append(actions);
      document.body.appendChild(dialog);

      const finish = (result) => {
        dialog.close();
        resolve(result);
        window.setTimeout(() => dialog.remove(), 260);
      };

      cancel.addEventListener("click", () => finish(false));
      accept.addEventListener("click", () => finish(true));
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish(false);
      });
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
          finish(false);
        }
      });

      dialog.showModal();
      cancel.focus();
    });
  }

  let noticeRegion = null;

  function notify(message, { error = false } = {}) {
    if (!noticeRegion) {
      noticeRegion = create("div", "sm-notices");
      noticeRegion.setAttribute("role", "status");
      noticeRegion.setAttribute("aria-live", "polite");
      document.body.appendChild(noticeRegion);
    }

    const notice = create("p", `sm-notice${error ? " is-error" : ""}`, message);
    noticeRegion.appendChild(notice);

    window.setTimeout(() => {
      notice.classList.add("is-leaving");
      window.setTimeout(() => notice.remove(), 220);
    }, 6000);
  }

  /* ========================================
     Grid motion
     Cards travel to their new place when a list is filtered,
     sorted or paged. Only transform and opacity are animated.
  ======================================== */

  function animateList(container, update) {
    if (!container || getMotion() !== "full" || !container.animate) {
      update();
      return;
    }

    /* Lists that rebuild their cards are matched up by item id. */
    const keyOf = (child) => child.dataset.itemId || child;
    const visible = () =>
      Array.from(container.children).filter((child) => child.offsetParent !== null);
    const onScreen = (rect) => rect.bottom > -200 && rect.top < window.innerHeight + 200;
    const before = new Map(
      visible().map((child) => [keyOf(child), child.getBoundingClientRect()]),
    );

    container.getAnimations({ subtree: false }).forEach((animation) => animation.cancel());
    update();

    let entering = 0;

    visible()
      .map((child) => [child, child.getBoundingClientRect()])
      .forEach(([child, rect]) => {
        const old = before.get(keyOf(child));

        if (!onScreen(rect) && !(old && onScreen(old))) {
          return;
        }

        if (old) {
          const x = old.left - rect.left;
          const y = old.top - rect.top;

          if (Math.abs(x) > 1 || Math.abs(y) > 1) {
            child.animate(
              [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }],
              { duration: 380, easing: EASE_OUT },
            );
          }
          return;
        }

        child.animate(
          [
            { opacity: 0, transform: "translateY(14px)" },
            { opacity: 1, transform: "none" },
          ],
          {
            duration: 420,
            delay: Math.min(entering, 11) * 28,
            easing: EASE_OUT,
            fill: "backwards",
          },
        );
        entering += 1;
      });
  }

  /* ========================================
     Platform colours
     Taken from the plastic and spine colours of each system.
  ======================================== */

  const PLATFORM_COLORS = [
    [/playstation (vita|portable)|psp|ps ?vita/i, "#3f7fd1"],
    [/playstation 2/i, "#3d62c9"],
    [/playstation 3/i, "#8b93a1"],
    [/playstation [45]/i, "#2f86dd"],
    [/playstation/i, "#a9adb0"],
    [/xbox 360/i, "#8dc641"],
    [/xbox/i, "#3f9a45"],
    [/gamecube/i, "#7468bd"],
    [/wii u/i, "#35a7c9"],
    [/wii/i, "#d5dadb"],
    [/switch/i, "#e2453c"],
    [/game boy advance/i, "#8a6fc4"],
    [/game boy color/i, "#2ba79b"],
    [/game boy/i, "#a8b070"],
    [/3ds/i, "#d8564b"],
    [/nintendo ds/i, "#b9c0c4"],
    [/super nintendo/i, "#9b86c8"],
    [/nintendo 64/i, "#dba23a"],
    [/nintendo entertainment/i, "#c5463f"],
    [/dreamcast/i, "#e58a35"],
    [/sega|mega drive|saturn/i, "#4577c4"],
    [/pc/i, "#c79a62"],
  ];

  function platformColor(platform) {
    const match = PLATFORM_COLORS.find(([pattern]) => pattern.test(platform || ""));
    return match ? match[1] : "#8d9a93";
  }

  /* ========================================
     Start
  ======================================== */

  function enhance(root = document) {
    root.querySelectorAll("select").forEach(enhanceSelect);
    root.querySelectorAll('input[type="date"]').forEach(enhanceDate);
    root.querySelectorAll('input[type="number"]').forEach(enhanceNumber);
  }

  window.ShelfmarkUI = {
    enhance,
    confirm: confirmDialog,
    notify,
    animateList,
    platformColor,
  };

  enhance();
})();
