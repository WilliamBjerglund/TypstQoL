(() => {
  const BACK_MATTER_HEADING = "References";
  const PAGE_SELECTOR = 'div[class*="_paperSheet_"]';

  let preview, navigation, page_input, page_count;
  let page_offset = 0;
  let project_path = "";
  let back_start = null;
  let outline_core, outline_callback;

  // Read compiler outline via react editor
  function find_outline_core() {
    for (const selector of [
      'div[class*="_preview_"]',
      ".cm-editor",
      '[class*="_app_"]',
    ]) {
      const element = document.querySelector(selector);
      if (!element) continue;

      const key = Object.keys(element).find((key) =>
        key.startsWith("__reactFiber"),
      );
      for (let fiber = element[key]; fiber; fiber = fiber.return) {
        const values = [fiber.memoizedProps?.value];
        for (
          let context = fiber.dependencies?.firstContext;
          context;
          context = context.next
        )
          values.push(context.memoizedValue);
        for (
          let state = fiber.memoizedState, i = 0;
          state && i < 30;
          state = state.next, i++
        )
          values.push(state.memoizedState);

        for (const value of values) {
          const core = value?.compiler?.core;
          if (
            typeof core?.onOutline === "function" &&
            typeof core.offOutline === "function"
          )
            return core;
        }
      }
    }
  }

  function subscribe_outline() {
    const core = find_outline_core();
    if (core === outline_core) return;

    outline_core?.offOutline(outline_callback);
    outline_core = core;
    if (!core) return;

    const path = project_path;
    outline_callback = (event) => {
      if (
        outline_core !== core ||
        project_path !== path ||
        !Array.isArray(event?.entries)
      )
        return;

      const heading = event.entries.find(
        (entry) =>
          typeof entry?.title === "string" &&
          entry.title.trim().toLowerCase() ===
            BACK_MATTER_HEADING.toLowerCase(),
      );
      const index = heading?.position?.index;
      back_start =
        heading?.position?.kind === "paged" &&
        Number.isInteger(index) &&
        index >= 0
          ? index
          : null;

      try {
        localStorage.setItem(
          "typst-page-nav-back:" + path,
          JSON.stringify(back_start),
        );
      } catch {}
      if (preview && navigation) update_page_number();
    };
    try {
      core.onOutline(outline_callback);
    } catch {
      outline_core = undefined;
    }
  }

  function get_report_end(pages) {
    return Number.isInteger(back_start) &&
      back_start > page_offset &&
      back_start < pages.length
      ? back_start
      : pages.length;
  }

  function get_pages() {
    return preview.querySelectorAll(PAGE_SELECTOR);
  }

  function update_page_number() {
    const pages = get_pages();
    if (!pages.length) return;

    const top = preview.getBoundingClientRect().top;
    let index = 0;

    while (
      index < pages.length - 1 &&
      pages[index].getBoundingClientRect().bottom <= top + 1
    ) {
      index++;
    }

    const end = get_report_end(pages);
    const number = index + 1 - page_offset;
    const label =
      index < page_offset
        ? `F${index + 1}`
        : index >= end
          ? `B${index - end + 1}`
          : String(number);

    if (page_input.ownerDocument.activeElement !== page_input)
      page_input.value = index < page_offset ? "" : label;

    page_input.placeholder = index < page_offset ? label : "Page";
    page_count.textContent = `/ ${Math.max(0, end - page_offset)}`;
    navigation.title =
      `Physical page ${index + 1} of ${pages.length}. Front matter: ${page_offset} pages. Back matter: ${pages.length - end} pages.` +
      (end === pages.length
        ? ` Heading "${BACK_MATTER_HEADING}" not detected.`
        : "");
  }

  function go_to_page(event) {
    if (event.key !== "Enter") return;
    event.preventDefault();

    const value = page_input.value.trim();
    const physical = /^f\d+$/i.test(value);
    const back = /^b\d+$/i.test(value);
    const number = Number(physical || back ? value.slice(1) : value);
    const pages = get_pages();
    const end = get_report_end(pages);
    const index = number - 1 + (physical ? 0 : back ? end : page_offset);
    const page = pages[index];

    if (
      !/^(?:[fb])?\d+$/i.test(value) ||
      !Number.isInteger(number) ||
      number < 1 ||
      !page ||
      (!physical && !back && index >= end)
    ) {
      page_input.setAttribute("aria-invalid", "true");
      return;
    }

    page_input.removeAttribute("aria-invalid");
    page.scrollIntoView({
      block: "start",
      inline: "nearest",
      behavior: "instant",
    });
    page_input.blur();
  }

  function set_page_offset() {
    const value = prompt("Number of pages before printed page 1:", page_offset);
    if (
      value === null ||
      !/^\d+$/.test(value.trim()) ||
      Number(value) >= get_pages().length
    )
      return;

    page_offset = Number(value);
    try {
      localStorage.setItem("typst-page-nav:" + project_path, page_offset);
    } catch {}
    update_page_number();
  }

  function init_page_navigation() {
    let path = location.pathname;
    try {
      path = window.opener?.location.pathname ?? path;
    } catch {}

    if (project_path !== path) {
      outline_core?.offOutline(outline_callback);
      outline_core = undefined;
      project_path = path;
      back_start = null;
      try {
        page_offset =
          Number(localStorage.getItem("typst-page-nav:" + project_path)) || 0;
      } catch {
        page_offset = 0;
      }
      try {
        if (window.opener)
          back_start = JSON.parse(
            localStorage.getItem("typst-page-nav-back:" + project_path),
          );
      } catch {}
    }

    if (!window.opener) subscribe_outline();

    const button = document.querySelector(
      'button[aria-label="Show preview in popup"], button[aria-label="Show preview in main window"]',
    );

    const next_preview =
      button
        ?.closest('[class*="_previewPane_"]')
        ?.querySelector('div[class*="_preview_"]') ??
      document.querySelector('div[class*="_popupPreview_"]');

    if (!button || !next_preview) return;

    if (preview !== next_preview) {
      preview?.removeEventListener("scroll", update_page_number);
      preview = next_preview;
      preview.addEventListener("scroll", update_page_number, { passive: true });
    }

    if (navigation?.parentElement !== button.parentElement.parentElement) {
      navigation?.remove();
      navigation = document.createElement("div");
      navigation.className = "page_navigation";
      navigation.innerHTML =
        '<input type="text" aria-label="Go to page"><span></span><button title="Set front matter offset">&#9881;</button>';

      page_input = navigation.querySelector("input");
      page_count = navigation.querySelector("span");

      navigation.onkeydown = (event) => event.stopPropagation();
      page_input.onkeydown = go_to_page;
      page_input.onfocus = () => page_input.select();
      page_input.onblur = update_page_number;
      page_input.oninput = () => page_input.removeAttribute("aria-invalid");
      navigation.querySelector("button").onclick = set_page_offset;

      button.parentElement.after(navigation);
    }

    update_page_number();
  }

  window.addEventListener("storage", (event) => {
    if (event.key === "typst-page-nav:" + project_path) {
      page_offset = Number(event.newValue) || 0;
    } else if (
      event.key === "typst-page-nav-back:" + project_path &&
      !outline_core
    ) {
      try {
        back_start = JSON.parse(event.newValue);
      } catch {
        back_start = null;
      }
    } else return;
    if (preview && navigation) update_page_number();
  });

  init_page_navigation();
  setInterval(init_page_navigation, 500);
})();
