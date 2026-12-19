// Show the most recent weeks first when a calendar needs horizontal scrolling.
export function scrollToRecent(element) {
  if (element && window.matchMedia('(max-width: 760px)').matches) {
    element.scrollLeft = element.scrollWidth - element.clientWidth;
  }
}
