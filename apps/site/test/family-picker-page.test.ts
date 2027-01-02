// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFamilyPicker, familyPanel, familyPickerButton, familyPickerShell } from '../src/family-picker';
import type { Example } from '../src/gallery';

// A family with one example, written out by hand: `kind` is the kind of chart its tag names.
const family = (name: string, kind = name): Example => ({ name: kind, category: 'charts', tag: kind, families: [name], render: () => '<svg></svg>', code: () => '' });
// Five families by hand, so that what a search finds is compared with what no code worked out: a bar,
// a line, prices in candlesticks, and two polar ones. All families are chosen.
const fill = () => familyPanel([family('bar'), family('line'), family('market', 'candlestick'), family('polarArea'), family('polarLine')], 'all', true);
const dialog = () => document.querySelector('dialog')!;
// Told which family was chosen; gives back whether the panel was still open then.
const chosen = vi.fn((_family: string) => dialog().open);
// Called as the panel opens; gives back what had focus then.
const focusAtOpening = vi.fn(() => document.activeElement);
// A click as a browser sends it: it bubbles from what was clicked.
const click = (on: Element) => on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
// A page with the button and the panel's empty shell, bound as the site binds them.
function page(): HTMLButtonElement {
  document.body.innerHTML = familyPickerButton('All families');
  bindFamilyPicker(fill, chosen);
  const picker = dialog();
  const open = picker.showModal.bind(picker);
  picker.showModal = () => {
    focusAtOpening();
    open();
  };
  return document.querySelector('button')!;
}
// The same page with the panel opened by a click on the button.
function opened(): HTMLDialogElement {
  click(page());
  return dialog();
}
// Types into the panel's search as a reader does.
function type(picker: HTMLDialogElement, text: string) {
  const search = picker.querySelector<HTMLInputElement>('#family-search')!;
  search.value = text;
  search.dispatchEvent(new Event('input', { bubbles: true }));
}
// Presses on one element and lets go on another: the click goes to `on`, as a browser sends it to the
// dialog when the two differ.
function press(from: Element, on: Element) {
  from.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  click(on);
}
const tileOf = (picker: HTMLDialogElement, name: string) => picker.querySelector<HTMLElement>(`[data-family="${name}"]`)!;
const shownFamilies = (picker: HTMLDialogElement) => Array.from(picker.querySelectorAll<HTMLElement>('.family-tile:not([hidden])'), (tile) => tile.dataset.family);
const shownGroups = (picker: HTMLDialogElement) => Array.from(picker.querySelectorAll('.family-group:not([hidden]) h3'), (heading) => heading.textContent);
const status = (picker: HTMLDialogElement) => picker.querySelector('[role="status"]')!;
// A touch screen: its pointer is coarse, and it says no to any other question.
const touchScreen = (query: string) => ({ matches: query === '(pointer: coarse)' }) as MediaQueryList;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

// The names and the groups are the site's own, so no example gives them.
it('names a family, and puts it in its group', () => {
  document.body.innerHTML = `<dialog>${familyPanel([family('bar'), family('surface')], 'all', true)}</dialog>`;

  expect([shownGroups(dialog()).at(-1), tileOf(dialog(), 'surface').textContent]).toEqual(['Fields and surfaces', expect.stringContaining('Surface')]);
});

describe('opening the panel of families', () => {
  it('fills the panel when the button is clicked, and opens it', () => {
    const button = page();

    expect(dialog().innerHTML).toBe('');
    click(button);

    expect(dialog().open).toBe(true);
    expect(shownFamilies(dialog())).toEqual(['all', 'bar', 'line', 'market', 'polarArea', 'polarLine']);
  });

  // Closing a panel gives focus back to what had it when it opened, and a click focuses no button in
  // WebKit: without this, a redraw after a choice would leave focus on the page.
  it('gives the button focus before the panel opens', () => {
    const button = page();

    click(button);

    expect(focusAtOpening).toHaveReturnedWith(button);
  });

  it('starts in the search field for a mouse or a trackpad', () => {
    opened();

    expect(document.activeElement?.id).toBe('family-search');
  });

  // A touch keyboard would cover half the panel.
  it('starts on the heading on a touch screen', () => {
    vi.stubGlobal('matchMedia', touchScreen);

    opened();

    expect(document.activeElement?.tagName).toBe('H2');
  });

  // A category with few families has a dropdown and no button: a panel on such a page is not bound.
  it('binds nothing on a page without the button', () => {
    document.body.innerHTML = familyPickerShell(fill());
    bindFamilyPicker(fill, chosen);

    click(tileOf(dialog(), 'bar'));

    expect(chosen).not.toHaveBeenCalled();
  });
});

describe('searching in the panel', () => {
  it('shows the tiles that the typed text finds, and only their groups', () => {
    const picker = opened();

    type(picker, 'candle');

    expect(shownFamilies(picker)).toEqual(['market']);
    expect(shownGroups(picker)).toEqual(['Change over time']);
  });

  // Inside the panel, where it is read out; not shown while tiles are.
  it.each([
    ['candle', '1 family'],
    ['polar', '2 families'],
  ])('says how many families "%s" finds: %s', (text, expected) => {
    const picker = opened();

    type(picker, text);

    expect(status(picker).textContent).toBe(expected);
    expect(status(picker).classList.contains('visually-hidden')).toBe(true);
  });

  // "all families" is on the tile of all families, which is no family and is found by no text.
  it.each(['zzz', 'all families'])('says and shows that "%s" finds no family', (text) => {
    const picker = opened();

    type(picker, text);

    expect(shownFamilies(picker)).toEqual([]);
    expect(status(picker).textContent).toBe('No family by that name.');
    expect(status(picker).classList.contains('visually-hidden')).toBe(false);
  });

  it('shows every tile again when the text is taken away, and counts the families without the tile of all', () => {
    const picker = opened();

    type(picker, 'line');
    type(picker, '');

    expect(picker.querySelectorAll('[hidden]').length).toBe(0);
    expect(status(picker).textContent).toBe('5 families');
  });
});

describe('closing the panel of families', () => {
  it('closes on the close button and chooses nothing', () => {
    const picker = opened();

    click(picker.querySelector('.family-close')!);

    expect(picker.open).toBe(false);
    expect(chosen).not.toHaveBeenCalled();
  });

  // A press and a click outside the panel both land on the dialog itself.
  it('closes on a click outside the panel', () => {
    const picker = opened();

    press(picker, picker);

    expect(picker.open).toBe(false);
    expect(chosen).not.toHaveBeenCalled();
  });

  // Selecting the typed text past the panel's edge ends outside it: the click then goes to the dialog.
  it('stays open when a press that began in the panel ends outside it', () => {
    const picker = opened();

    press(picker.querySelector('#family-search')!, picker);

    expect(picker.open).toBe(true);
  });

  it('stays open on a click that hits no tile', () => {
    const picker = opened();

    click(picker.querySelector('h3')!);

    expect(picker.open).toBe(true);
    expect(chosen).not.toHaveBeenCalled();
  });

  // Closing first gives focus back to the button, which a redraw of the page finds again by its id.
  it('closes on a tile, and only then tells which family was chosen', () => {
    const picker = opened();

    click(picker.querySelector('[data-family="market"] .family-name')!);

    expect(chosen).toHaveBeenCalledWith('market');
    expect(chosen).toHaveReturnedWith(false);
  });

  // The family that is chosen already needs no redraw, and keeps its page.
  it('closes on the tile that is pressed already, and chooses nothing', () => {
    const picker = opened();

    click(tileOf(picker, 'all'));

    expect(picker.open).toBe(false);
    expect(chosen).not.toHaveBeenCalled();
  });

  // Until the next redraw of the page, nothing else would take its drawings away.
  it('is empty again once it has closed', () => {
    const picker = opened();

    picker.close();

    expect(picker.innerHTML).toBe('');
  });
});
