// Shared content styles for the education workspace. Banners and navigation stay independent.
export const educationPanelClass = 'education-panel min-w-0 overflow-hidden';

export const educationSectionHeaderClass = 'education-section-header px-4 py-3 sm:px-5';

export const educationPanelBodyClass = 'min-w-0 p-4 sm:p-5';

export const educationFilterClass = 'education-filter min-w-0 rounded-lg p-3 sm:p-4';

export const educationInputClass = 'education-input min-h-11 w-full min-w-0 max-w-full rounded-lg px-3.5 py-2 text-base disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm';

const educationButtonClass = 'inline-flex min-h-11 min-w-0 max-w-full items-center justify-center gap-2 whitespace-normal break-words rounded-lg px-4 py-2 text-center text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:shrink-0';

export const educationPrimaryButtonClass = `education-primary-button ${educationButtonClass}`;
export const educationSecondaryButtonClass = `education-secondary-button ${educationButtonClass}`;

export const educationTableHeadClass = 'education-table-head text-xs font-semibold';
export const educationTableRowClass = 'education-table-row transition-colors last:border-b-0';
