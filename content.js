const PAGE_SELECTOR = 'div[class*="_paperSheet_"]';

let preview, navigation, page_input, page_count;
let page_offset = 0;
let project_path = '';

function get_pages() {
    return preview.querySelectorAll(PAGE_SELECTOR);
}

function update_page_number() {
    const pages = get_pages();
    if (!pages.length) return;

    const top = preview.getBoundingClientRect().top;
    let index = 0;

    while (index < pages.length - 1 && pages[index].getBoundingClientRect().bottom <= top + 1) {
        index++;
    }

    const number = index + 1 - page_offset;
    if (document.activeElement !== page_input) page_input.value = number > 0 ? number : '';

    page_input.placeholder = number > 0 ? 'Page' : `F${index + 1}`;
    page_count.textContent = `/ ${Math.max(0, pages.length - page_offset)}`;
    navigation.title = `Physical page ${index + 1} of ${pages.length}. Front matter: ${page_offset} pages.`;
}

function go_to_page(event) {
    if (event.key !== 'Enter') return;
    event.preventDefault();

    const value = page_input.value.trim();
    const physical = /^f\d+$/i.test(value);
    const number = Number(physical ? value.slice(1) : value);
    const page = get_pages()[number - 1 + (physical ? 0 : page_offset)];

    if (!Number.isInteger(number) || number < 1 || !page) {
        page_input.setAttribute('aria-invalid', 'true');
        return;
    }

    page_input.removeAttribute('aria-invalid');
    page.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
    page_input.blur();
}

function set_page_offset() {
    const value = prompt('Number of pages before printed page 1:', page_offset);
    if (value === null || !/^\d+$/.test(value.trim()) || Number(value) >= get_pages().length) return;

    page_offset = Number(value);
    try { localStorage.setItem('typst-page-nav:' + project_path, page_offset); } catch { }
    update_page_number();
}

function init_page_navigation() {
    const button = document.querySelector('button[aria-label="Show preview in popup"]');
    const next_preview = button?.closest('[class*="_previewPane_"]')?.querySelector('div[class*="_preview_"]');
    if (!next_preview) return;

    if (project_path !== location.pathname) {
        project_path = location.pathname;
        try { page_offset = Number(localStorage.getItem('typst-page-nav:' + project_path)) || 0; }
        catch { page_offset = 0; }
    }

    if (preview !== next_preview) {
        preview?.removeEventListener('scroll', update_page_number);
        preview = next_preview;
        preview.addEventListener('scroll', update_page_number, { passive: true });
    }

    if (navigation?.parentElement !== button.parentElement.parentElement) {
        navigation?.remove();
        navigation = document.createElement('div');
        navigation.className = 'page_navigation';
        navigation.innerHTML = '<input type="text" inputmode="numeric" aria-label="Go to page"><span></span><button title="Set front matter offset">&#9881;</button>';

        page_input = navigation.querySelector('input');
        page_count = navigation.querySelector('span');

        navigation.onkeydown = event => event.stopPropagation();
        page_input.onkeydown = go_to_page;
        page_input.onfocus = () => page_input.select();
        page_input.onblur = update_page_number;
        page_input.oninput = () => page_input.removeAttribute('aria-invalid');
        navigation.querySelector('button').onclick = set_page_offset;

        button.parentElement.after(navigation);
    }

    update_page_number();
}

init_page_navigation();
setInterval(init_page_navigation, 500);
