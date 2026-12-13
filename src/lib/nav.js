export const go = (to) => {
  history.pushState({}, '', to);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
};
export const link = (to) => (e) => { e.preventDefault(); go(to); };
