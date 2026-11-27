/**
 * This page is the stream window (its <html> has the class `program`): the hidden window that
 * draws and mixes what viewers get. Its own module, so anything can ask without pulling in the
 * stream mix.
 */
export const inStreamWindow =
  typeof document !== 'undefined' && document.documentElement.classList.contains('program');
